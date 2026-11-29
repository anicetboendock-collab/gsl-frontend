/**
 * WEB-06 : tout cookie de session est HttpOnly, Secure, SameSite=Strict,
 * Path=/, avec le prefixe __Host- (qui impose lui-meme Secure + Path=/ + pas
 * de Domain, cote navigateur). Le prefixe __Host- exige HTTPS : en
 * developpement local (http://localhost), on utilise le nom sans prefixe et
 * Secure=false pour rester utilisable, mais la configuration de production
 * (voir docker/nginx) sert toujours l'application en HTTPS.
 */
const isProd =
  process.env.COOKIE_SECURE !== undefined ? process.env.COOKIE_SECURE === "true" : process.env.NODE_ENV === "production";

export const ACCESS_TOKEN_COOKIE_NAME = isProd ? "__Host-gcl_access_token" : "gcl_access_token";
export const REFRESH_TOKEN_COOKIE_NAME = isProd ? "__Host-gcl_refresh_token" : "gcl_refresh_token";

export interface CookieOptions {
  name: string;
  value: string;
  maxAgeSeconds: number;
}

/** Options a passer a `cookies().set()` pour poser un cookie de session conforme WEB-06. */
export function sessionCookieOptions({ name, value, maxAgeSeconds }: CookieOptions) {
  return {
    name,
    value,
    httpOnly: true,
    secure: isProd,
    sameSite: "strict" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

/** `maxAge: 0` force le navigateur a supprimer immediatement le cookie (utilise a la deconnexion, AUTH-09). */
export function expiredCookieOptions(name: string) {
  return {
    name,
    value: "",
    httpOnly: true,
    secure: isProd,
    sameSite: "strict" as const,
    path: "/",
    maxAge: 0,
  };
}
