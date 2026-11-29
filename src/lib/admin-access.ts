import { firstHeaderValue, hostname, parseList, requestHost } from "@/lib/public-origin";

/**
 * Isolement du back-office (decision du client) : /admin servi seulement sur un sous-domaine dedie,
 * eventuellement depuis une liste d'adresses IP. Desactive tant que les variables ne sont pas posees
 * (comportement actuel) :
 * - ADMIN_HOSTS : noms d'hote separes par des virgules (ex. « admin.gcl.cd ») ; si posee, /admin
 *   repond 404 sur tout autre hote (X-Forwarded-Host pose par Nginx, sinon Host) ;
 * - ADMIN_ALLOWED_IPS : adresses exactes ou plages IPv4 CIDR (ex. « 41.243.0.10,10.0.0.0/8 ») ; si
 *   posee EN PLUS de ADMIN_HOSTS, l'adresse du client (X-Real-IP pose par Nginx, sinon la premiere de
 *   X-Forwarded-For, ecrasee par Nginx) doit y figurer.
 * Masquage seulement : l'autorisation reste celle du jeton (role ADMIN) et de l'API.
 */

type Env = Record<string, string | undefined>;

function ipv4ToInt(ip: string): number | undefined {
  const parts = ip.split(".");
  if (parts.length !== 4) return undefined;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part) || Number(part) > 255) return undefined;
    value = value * 256 + Number(part);
  }
  return value;
}

/** Adresse IPv4 transportee en IPv6 (« ::ffff:1.2.3.4 ») ramenee a sa forme IPv4. */
function normalizeIp(ip: string): string {
  const lower = ip.trim().toLowerCase();
  return lower.startsWith("::ffff:") && lower.includes(".") ? lower.slice(7) : lower;
}

/** `ip` correspond-elle a `entry` (adresse exacte, IPv4 ou IPv6, ou plage IPv4 CIDR « a.b.c.d/n ») ? */
export function ipMatches(ip: string, entry: string): boolean {
  const address = normalizeIp(ip);
  const [range = "", bitsText] = entry.trim().toLowerCase().split("/");
  if (bitsText === undefined) return address === normalizeIp(range);
  const bits = Number(bitsText);
  const a = ipv4ToInt(address);
  const b = ipv4ToInt(range);
  if (a === undefined || b === undefined || !/^\d{1,2}$/.test(bitsText) || bits > 32) return false;
  // Comparaison des `bits` premiers bits par division (et non en bits signes 32 : pas de debordement, /0 compris).
  const block = 2 ** (32 - bits);
  return Math.floor(a / block) === Math.floor(b / block);
}

/** Adresse du client vue par Nginx (X-Real-IP, sinon premiere valeur de X-Forwarded-For). */
export function clientIp(headers: Headers): string | undefined {
  return firstHeaderValue(headers.get("x-real-ip")) ?? firstHeaderValue(headers.get("x-forwarded-for"));
}

/** /admin peut-il etre servi pour cette requete ? Toujours vrai si ADMIN_HOSTS n'est pas pose. */
export function adminRequestAllowed(headers: Headers, env: Env = process.env): boolean {
  const hosts = parseList(env.ADMIN_HOSTS);
  if (hosts.length === 0) return true;
  const host = requestHost(headers);
  if (!host || !hosts.includes(hostname(host))) return false;
  const allowedIps = parseList(env.ADMIN_ALLOWED_IPS);
  if (allowedIps.length === 0) return true;
  const ip = clientIp(headers);
  return !!ip && allowedIps.some((entry) => ipMatches(ip, entry));
}

/** Segment /admin (comparaison par segment : /administration n'en fait pas partie). */
export function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}
