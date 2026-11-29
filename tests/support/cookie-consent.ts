import type { BrowserContext } from "@playwright/test";

/**
 * Bandeau cookies (src/components/cookies/cookie-banner.tsx) dans les tests Playwright.
 *
 * Le bandeau n'est rendu par le serveur que si le cookie `gcl_cookie_consent` est absent.
 * Pour qu'il ne masque pas le bas des pages (boutons, captures de reference), toutes les
 * suites partent avec un choix deja enregistre :
 *
 * - `playwright.config.ts` et `playwright.visual.config.ts` : `use.storageState =
 *   cookieConsentStorageState(baseURL)` (contextes crees par le test runner) ;
 * - `newIsolatedSession()` (tests/support/context.ts) : meme etat pour les contextes crees
 *   a la main avec `browser.newContext()`, qui n'heritent pas de `use` ;
 * - autre contexte cree a la main : `await presetCookieConsent(context)`.
 *
 * Pour tester le bandeau lui-meme, repartir d'un etat vide :
 *   test.use({ storageState: { cookies: [], origins: [] } });
 * (voir tests/e2e/cookie-banner.spec.ts).
 */
export const COOKIE_CONSENT_NAME = "gcl_cookie_consent";
export const DEFAULT_BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

type StorageState = {
  cookies: {
    name: string;
    value: string;
    domain: string;
    path: string;
    expires: number;
    httpOnly: boolean;
    secure: boolean;
    sameSite: "Lax" | "Strict" | "None";
  }[];
  origins: { origin: string; localStorage: { name: string; value: string }[] }[];
};

function consentCookie(baseURL: string, value: "accepted" | "refused") {
  const url = new URL(baseURL);
  return {
    name: COOKIE_CONSENT_NAME,
    value,
    domain: url.hostname,
    path: "/",
    expires: Math.floor(Date.now() / 1000) + 180 * 24 * 60 * 60,
    httpOnly: false,
    secure: url.protocol === "https:",
    sameSite: "Lax" as const,
  };
}

/** Etat de stockage avec un choix « Refuser » deja enregistre (aucun cookie d'audience n'existe de toute facon). */
export function cookieConsentStorageState(baseURL: string = DEFAULT_BASE_URL): StorageState {
  return { cookies: [consentCookie(baseURL, "refused")], origins: [] };
}

/** Pose le cookie de choix sur un contexte cree a la main. */
export async function presetCookieConsent(context: BrowserContext, baseURL: string = DEFAULT_BASE_URL): Promise<void> {
  await context.addCookies([consentCookie(baseURL, "refused")]);
}
