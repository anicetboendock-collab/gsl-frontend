import { defineConfig, devices } from "@playwright/test";
import { cookieConsentStorageState } from "./tests/support/cookie-consent";

/**
 * Suite E2E fonctionnelle (36. Tests et recette du cahier des charges).
 * Cible un serveur de production locale (`npm run build && npm run start`)
 * pour tester le comportement reel livre aux utilisateurs, CSP stricte
 * incluse - pas le serveur de developpement (qui autorise unsafe-eval).
 */
/*
 * Backend pour la suite (KYU, voir tests/support/kyu.ts) : lancer `runserver` et le
 * worker celery avec SMS_DEMO_ECHO=true (code OTP renvoye par l'API) et
 * KYU_WEBAUTHN_ORIGIN=<E2E_BASE_URL> (cle de securite virtuelle) ; DJANGO_DEBUG=true
 * (ou KYU_TEST_TOOLS_ENABLED=true) pour `kyu_create_validated_student` ;
 * RATE_LIMIT_USER_PER_MINUTE=200 (au lieu de 50, API-03) : le parcours KYU automatise
 * envoie pieces et video en quelques secondes (le front reessaie sinon apres 15 s). Servir le
 * front sur `localhost` (contexte securise exige par WebAuthn et getUserMedia).
 * Ces reglages sont propres aux tests : jamais en production.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/support/global-setup.ts",
  globalTeardown: "./tests/support/global-teardown.ts",
  fullyParallel: false, // les tests partagent une base de donnees ; l'isolation vient des comptes generes par test, pas du parallelisme
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["html", { open: "never", outputFolder: "playwright-report" }], ["list"]],
  // Genereux (90s) : plusieurs tests partagent un unique compte de rate
  // limiting anonyme cote serveur (login/register, voir tests/support/rate-limit.ts)
  // et peuvent legitimement patienter en file avant de soumettre une requete -
  // un timeout de test trop court transformerait une attente saine en echec.
  timeout: 90_000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    // Choix du bandeau cookies deja enregistre : le bandeau ne masque ni boutons ni captures (tests/support/cookie-consent.ts).
    storageState: cookieConsentStorageState(process.env.E2E_BASE_URL ?? "http://localhost:3000"),
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
