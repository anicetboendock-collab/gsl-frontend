/**
 * Choix du bandeau cookies (dossier des contenus v1.8 : B11 Confidentialite §9 et note p. 62).
 *
 * Le site n'utilise aujourd'hui que des cookies strictement necessaires (session, securite,
 * langue) : aucun cookie de mesure d'audience n'est depose, que l'utilisateur accepte ou
 * refuse. Le choix est garde dans un cookie interne, lisible par le serveur (le bandeau n'est
 * alors pas rendu du tout : aucun saut de mise en page) ; il servira de condition le jour ou
 * un outil de mesure d'audience sera ajoute (`audienceAllowed()`).
 */
export const COOKIE_CONSENT_NAME = "gcl_cookie_consent";
export const COOKIE_CONSENT_VALUES = ["accepted", "refused"] as const;
export type CookieConsentChoice = (typeof COOKIE_CONSENT_VALUES)[number];
/** Six mois : le choix (y compris un refus) est redemande ensuite. */
export const COOKIE_CONSENT_MAX_AGE_SECONDS = 180 * 24 * 60 * 60;
/** Evenement a declencher (ex. lien « Gérer les cookies » du pied de page) pour rouvrir le bandeau. */
export const COOKIE_PREFERENCES_EVENT = "gcl:cookie-preferences";

export function isCookieConsentChoice(value: unknown): value is CookieConsentChoice {
  return typeof value === "string" && (COOKIE_CONSENT_VALUES as readonly string[]).includes(value);
}

export function readCookieConsent(): CookieConsentChoice | null {
  if (typeof document === "undefined") return null;
  const entry = document.cookie.split("; ").find((part) => part.startsWith(`${COOKIE_CONSENT_NAME}=`));
  const value = entry ? decodeURIComponent(entry.slice(COOKIE_CONSENT_NAME.length + 1)) : null;
  return isCookieConsentChoice(value) ? value : null;
}

export function writeCookieConsent(choice: CookieConsentChoice): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIE_CONSENT_NAME}=${choice}; Max-Age=${COOKIE_CONSENT_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;
}

/** Vrai seulement apres un « Accepter » explicite : condition de tout futur cookie de mesure d'audience. */
export function audienceAllowed(): boolean {
  return readCookieConsent() === "accepted";
}

export function openCookiePreferences(): void {
  window.dispatchEvent(new Event(COOKIE_PREFERENCES_EVENT));
}
