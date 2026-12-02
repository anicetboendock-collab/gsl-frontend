import { NextResponse, type NextRequest } from "next/server";
import { importSPKI, jwtVerify } from "jose";
import { ACCESS_TOKEN_COOKIE_NAME, REFRESH_TOKEN_COOKIE_NAME } from "@/lib/cookies";
import { canAccessPath, deniedRedirectPath, isProtectedPath } from "@/lib/role-routes";
import { publicUrl } from "@/lib/public-origin";
import { adminRequestAllowed, isAdminPath } from "@/lib/admin-access";
import type { SessionRole } from "@/hooks/use-session";
import { isBackendReachable } from "@/lib/offline-mock/backend-probe";
import { getSelectedMockProfile, handleMockApiRequest } from "@/lib/offline-mock/mock-router";

/**
 * Middleware Next.js (Edge runtime) execute avant toute Route/Server Component
 * pour les chemins du `matcher` ci-dessous : gate d'authentification pour les
 * espaces prives (redirection vers /connexion), garde de role par espace (audit
 * F2 : `SPACE_ACCESS` de lib/role-routes.ts, roles lus dans le jeton signe
 * uniquement, refus par defaut), isolement optionnel de /admin (ADMIN_HOSTS,
 * ADMIN_ALLOWED_IPS : lib/admin-access.ts) et generation de la CSP a
 * nonce (WEB-03). Toutes les redirections sont construites sur l'origine
 * publique (audit F6 : lib/public-origin.ts), jamais sur l'adresse interne.
 * Ne remplace pas les controles RBAC fins par requete (AUTH-06,
 * `assertPermission()`), qui restent appliques dans chaque route API - ce
 * fichier ne fait qu'empecher l'affichage de pages protegees sans session
 * valide ou reservees a d'autres roles.
 */
export const config = {
  matcher: [
    // toutes les routes sauf assets statiques Next.js et fichiers publics
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icons/).*)",
  ],
};

// Prefixes des espaces prives et roles admis : `PROTECTED_PREFIXES` et `SPACE_ACCESS` (lib/role-routes.ts).

/**
 * WEB-03 : Content-Security-Policy stricte, nonce genere par requete
 * (impossible a predire => impossible a exploiter via injection de script
 * statique). script-src n'autorise ni 'unsafe-inline' ni 'unsafe-eval' en
 * production - seuls les scripts portant le nonce du jour peuvent s'executer.
 * style-src conserve 'unsafe-inline' : limitation assumee et documentee
 * (docs/security/security-controls-mapping.md, WEB-03) car Next.js et les
 * librairies UI (framer-motion notamment) modifient des styles inline au
 * runtime via la CSSOM, ce que 'style-src' ne peut pas noncer dynamiquement.
 *
 * Prerequis pour que le nonce fonctionne (sinon toute l'hydratation React
 * est bloquee silencieusement) :
 * 1) le nonce et la CSP doivent etre ecrits a la fois sur les en-tetes de la
 *    REQUETE (via NextResponse.next({request:{headers}})) et de la reponse -
 *    Next.js lit le nonce depuis la requete pour l'appliquer a ses <script> ;
 * 2) au moins un Server Component de l'arbre doit lire `headers()` (voir
 *    app/layout.tsx) pour forcer le rendu dynamique par requete ;
 * 3) `export const dynamic = "force-dynamic"` dans le layout racine
 *    desactive tout cache de route qui figerait un nonce perime.
 */
function buildCsp(nonce: string): string {
  const isDev = process.env.NODE_ENV === "development";
  const directives = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: https:`,
    // Apercu des captures KYU (video de presence) et lecture par le verificateur : objets blob: uniquement.
    `media-src 'self' blob:`,
    // Module Documents : lecture a l'ecran d'un PDF filigrane, lu en memoire puis affiche par une adresse blob: locale.
    `frame-src 'self' blob:`,
    `font-src 'self' data:`,
    `connect-src 'self'${isDev ? " ws:" : ""}`,
    `frame-ancestors 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `object-src 'none'`,
    `upgrade-insecure-requests`,
  ];
  return directives.join("; ");
}

let publicKeyPromise: Promise<Awaited<ReturnType<typeof importSPKI>> | null> | null = null;

/**
 * Cle publique RS256 du service d'identite Django (variable JWT_PUBLIC_KEY, posee par
 * infra/vps-mono/release.sh ; le backend n'expose pas de JWKS). La cle privee ne quitte jamais le
 * backend. Cle absente ou invalide : null, et le middleware echoue ferme (aucun espace prive servi).
 */
function accessTokenPublicKey(): Promise<Awaited<ReturnType<typeof importSPKI>> | null> {
  publicKeyPromise ??= (async () => {
    const pem = (process.env.JWT_PUBLIC_KEY ?? "").replace(/\\n/g, "\n").trim();
    if (!pem) {
      console.error("JWT_PUBLIC_KEY absente : espaces prives refuses (middleware ferme).");
      return null;
    }
    try {
      return await importSPKI(pem, "RS256");
    } catch {
      console.error("JWT_PUBLIC_KEY invalide : espaces prives refuses (middleware ferme).");
      return null;
    }
  })();
  return publicKeyPromise;
}

/**
 * Verifie uniquement la signature/expiration du JWT (signature RS256 emise par Django) et renvoie
 * les roles qu'il porte (null sans session valide). Ce garde decide seulement si l'utilisateur peut
 * voir la page (redirection vers /connexion, ou vers son propre espace pour un espace reserve a
 * d'autres roles : `canAccessPath`), pas ce qu'il a le droit d'y faire. Le RBAC fin par
 * ressource (AUTH-06, `assertPermission()`/`canAccessGuichet()`) reste applique independamment
 * dans chaque route API appelee depuis la page.
 */
async function sessionRoles(req: NextRequest): Promise<SessionRole["role"][] | null> {
  const token = req.cookies.get(ACCESS_TOKEN_COOKIE_NAME)?.value;
  if (!token) return null;
  const key = await accessTokenPublicKey();
  if (!key) return null;
  try {
    const { payload } = await jwtVerify(token, key, {
      issuer: "gcl-platform",
      audience: "gcl-platform-api",
      algorithms: ["RS256"],
    });
    // Seule source des roles pour la garde de route (audit F2) : jamais /auth/me ni la reponse de connexion.
    return Array.isArray(payload.roles) ? payload.roles.filter((r): r is SessionRole["role"] => typeof r === "string") : [];
  } catch {
    return null;
  }
}

const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:8000";

/**
 * Chargement complet d'une page (saisie d'URL, rechargement, nouvel onglet) : seul cas ou le
 * middleware renouvelle lui-meme la session. Les requetes RSC et les prechargements de liens
 * partent en parallele : les laisser rafraichir ferait reutiliser le meme jeton de
 * rafraichissement, ce que le backend traite comme un vol (revocation de toute la famille).
 */
function isDocumentRequest(req: NextRequest): boolean {
  if (req.headers.get("rsc") || req.headers.get("next-router-prefetch") || req.headers.get("purpose") === "prefetch") return false;
  const dest = req.headers.get("sec-fetch-dest");
  if (dest) return dest === "document";
  return (req.headers.get("accept") ?? "").includes("text/html");
}

/**
 * Jeton d'acces expire (15 min) mais jeton de rafraichissement present : echange aupres de
 * l'API Django (rotation) et renvoie les cookies a poser, ou null si la session est perdue.
 * L'adresse du client posee par Nginx (X-Forwarded-For) est retransmise pour la limite de debit.
 */
async function refreshSession(req: NextRequest): Promise<string[] | null> {
  const refresh = req.cookies.get(REFRESH_TOKEN_COOKIE_NAME)?.value;
  if (!refresh) return null;
  const headers: Record<string, string> = { cookie: `${REFRESH_TOKEN_COOKIE_NAME}=${refresh}` };
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) headers["x-forwarded-for"] = forwarded;
  try {
    const res = await fetch(`${API_INTERNAL_URL}/api/v1/auth/refresh`, { method: "POST", headers, cache: "no-store" });
    if (!res.ok) return null;
    const setCookies = res.headers.getSetCookie();
    return setCookies.length > 0 ? setCookies : null;
  } catch {
    return null;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const redirectTo = (path: string) => NextResponse.redirect(publicUrl(path, req.headers, req.nextUrl.origin));

  // --- Gestion du mode HORS-LIGNE (Backend Django non lance ou injoignable) ---
  // Developpement seulement : ce mode accorde l'acces d'apres un cookie de profil fictif, sans jeton.
  // En production il n'est jamais active, meme si l'API ne repond pas (refus par defaut).
  const backendOnline = process.env.NODE_ENV === "production" || (await isBackendReachable());

  if (!backendOnline) {
    const activeMock = getSelectedMockProfile(req);

    // Si la requete vise l'API `/api/v1/*`, on repond immediatement avec les donnees fictives
    if (pathname.startsWith("/api/v1")) {
      let bodyText: string | undefined;
      if (req.method === "POST" || req.method === "PUT" || req.method === "PATCH") {
        try {
          bodyText = await req.text();
        } catch {}
      }
      return handleMockApiRequest(pathname, req.method, req, activeMock, bodyText);
    }

    // Pour les routes protegees en mode hors-ligne, on accorde l'acces avec le role du profil simule
    const isProtected = isProtectedPath(pathname);
    if (isProtected) {
      const mockRoles: SessionRole["role"][] = [activeMock.role];
      if (!canAccessPath(pathname, mockRoles)) {
        return redirectTo(deniedRedirectPath(pathname, mockRoles));
      }
    }

    const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
    const csp = buildCsp(nonce);

    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-nonce", nonce);
    requestHeaders.set("Content-Security-Policy", csp);
    requestHeaders.set("x-gcl-backend-offline", "true");

    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set("Content-Security-Policy", csp);
    response.headers.set("x-gcl-backend-offline", "true");
    return response;
  }
  // --- Fin de la branche hors-ligne ---

  // Back-office sur son sous-domaine (et ses adresses) seulement, si ADMIN_HOSTS est pose : 404 ailleurs.
  if (isAdminPath(pathname) && !adminRequestAllowed(req.headers)) {
    return new NextResponse(null, { status: 404 });
  }

  const isProtected = isProtectedPath(pathname);
  const roles = isProtected ? await sessionRoles(req) : null;
  if (isProtected && !roles) {
    // Cle publique absente ou invalide : pas de renouvellement (il bouclerait), connexion seulement.
    if (isDocumentRequest(req) && (await accessTokenPublicKey())) {
      const cookies = await refreshSession(req);
      if (cookies) {
        // Session renouvelee : on recharge la meme adresse avec les nouveaux cookies.
        const again = redirectTo(`${pathname}${search}`);
        for (const cookie of cookies) again.headers.append("set-cookie", cookie);
        return again;
      }
    }
    const loginUrl = publicUrl("/connexion", req.headers, req.nextUrl.origin);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Garde de role (audit F2) : espace reserve a d'autres roles, ou chemin protege sans entree (refus
  // par defaut) => renvoi vers la page equivalente de son espace, sinon vers son propre espace.
  if (roles && !canAccessPath(pathname, roles)) {
    return redirectTo(deniedRedirectPath(pathname, roles));
  }

  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const csp = buildCsp(nonce);

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}
