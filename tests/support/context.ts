import type { Browser, BrowserContext, Page } from "@playwright/test";
import { cookieConsentStorageState } from "./cookie-consent";

/**
 * playwright.config.ts definit `use.baseURL`, mais celui-ci n'est applique
 * automatiquement qu'aux fixtures `context`/`page`/`request` fournies par le
 * test runner - un `browser.newContext()` cree manuellement (pour simuler
 * une deuxieme session utilisateur dans le meme test) doit le recevoir
 * explicitement, sinon `page.goto("/chemin-relatif")` echoue.
 */
export const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export interface IsolatedSession {
  context: BrowserContext;
  page: Page;
}

export async function newIsolatedSession(browser: Browser): Promise<IsolatedSession> {
  // Choix du bandeau cookies preenregistre, comme pour les contextes du test runner (voir cookie-consent.ts).
  const context = await browser.newContext({ baseURL: BASE_URL, storageState: cookieConsentStorageState(BASE_URL) });
  const page = await context.newPage();
  return { context, page };
}
