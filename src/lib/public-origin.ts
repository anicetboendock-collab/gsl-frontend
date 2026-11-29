/**
 * Audit F6 : origine publique des redirections construites par le middleware.
 *
 * En production, Next tourne en mode standalone sur 127.0.0.1:3000 derriere Nginx : `req.url` et
 * `req.nextUrl` portent alors l'adresse interne (http://localhost:3000), qui fuyait dans l'en-tete
 * Location. Une Location relative n'est pas possible depuis le middleware (Next la reanalyse avec
 * `new URL` sans base). Ordre de preference :
 * 1) `APP_URL` (pose par infra/vps-mono/release.sh dans .env.production.local) ; un hote de
 *    `ADMIN_HOSTS` recu en X-Forwarded-Host est conserve (meme schema), pour que le sous-domaine
 *    d'administration reste sur lui-meme ;
 * 2) X-Forwarded-Host / X-Forwarded-Proto, poses (ecrases) par Nginx, donc fiables derriere lui ;
 * 3) l'origine de la requete (developpement local, sans proxy).
 * Pas de dependance : fonctions pures, testees par public-origin.test.ts.
 */

type Env = Record<string, string | undefined>;

/** Premiere valeur d'un en-tete a valeurs multiples (« a, b »). */
export function firstHeaderValue(value: string | null | undefined): string | undefined {
  const first = value?.split(",")[0]?.trim();
  return first ? first : undefined;
}

/** Liste separee par des virgules (variables ADMIN_HOSTS, ADMIN_ALLOWED_IPS). */
export function parseList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

const HOST_PATTERN = /^[a-z0-9.-]+(:\d{1,5})?$/;

/** Hote recu de Nginx (X-Forwarded-Host, sinon Host), en minuscules, ou undefined s'il est mal forme. */
export function requestHost(headers: Headers): string | undefined {
  const host = firstHeaderValue(headers.get("x-forwarded-host") ?? headers.get("host"))?.toLowerCase();
  return host && HOST_PATTERN.test(host) ? host : undefined;
}

/** Nom d'hote sans port. */
export function hostname(host: string): string {
  return host.replace(/:\d+$/, "");
}

export function publicOrigin(headers: Headers, fallbackOrigin: string, env: Env = process.env): string {
  const forwardedHost = firstHeaderValue(headers.get("x-forwarded-host"))?.toLowerCase();
  const validForwarded = forwardedHost && HOST_PATTERN.test(forwardedHost) ? forwardedHost : undefined;
  let appUrl: URL | undefined;
  try {
    appUrl = env.APP_URL ? new URL(env.APP_URL) : undefined;
  } catch {
    appUrl = undefined;
  }
  if (appUrl) {
    if (validForwarded && parseList(env.ADMIN_HOSTS).includes(hostname(validForwarded))) {
      return `${appUrl.protocol}//${validForwarded}`;
    }
    return appUrl.origin;
  }
  if (validForwarded) {
    const proto = firstHeaderValue(headers.get("x-forwarded-proto")) === "http" ? "http" : "https";
    return `${proto}://${validForwarded}`;
  }
  return fallbackOrigin;
}

/** URL absolue de `path` (chemin et requete) sur l'origine publique. */
export function publicUrl(path: string, headers: Headers, fallbackOrigin: string, env: Env = process.env): URL {
  return new URL(path, publicOrigin(headers, fallbackOrigin, env));
}
