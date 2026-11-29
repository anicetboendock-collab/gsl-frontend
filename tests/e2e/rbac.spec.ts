import { test, expect } from "@playwright/test";
import { registerAndLogin, loginViaUi, ADMIN_CREDENTIALS, ROLE_DASHBOARD } from "../support/auth";
import { newIsolatedSession, BASE_URL } from "../support/context";

const PROTECTED_PREFIXES = ["/etudiant", "/professeur", "/entreprise", "/investisseur", "/partenaire", "/admin"];

test.describe("access control", () => {
  for (const prefix of PROTECTED_PREFIXES) {
    test(`unauthenticated visit to ${prefix} redirects to /connexion`, async ({ page }) => {
      await page.goto(prefix);
      await expect(page).toHaveURL(/\/connexion(\?|$)/);
    });
  }

  test("an investor cannot open the partner space and is sent back to his own space", async ({ browser }) => {
    // Inscription + connexion : peut attendre le throttling de tests/support/rate-limit.ts.
    test.setTimeout(180_000);
    const investor = await newIsolatedSession(browser);
    await registerAndLogin(investor.page, "INVESTOR", "rbac-partner");
    // Chargement complet : le middleware lit les roles du jeton d'acces et renvoie vers l'espace du role.
    for (const path of ["/partenaire", "/partenaire/transparence"]) {
      await investor.page.goto(path);
      await expect(investor.page).toHaveURL(/\/investisseur$/);
      await expect(investor.page.getByRole("link", { name: "Réseau de transparence" })).toHaveCount(0);
    }
    await investor.context.close();
  });

  test("exactly 12 guichets are public, GCL-DSEC with its special provisions; IHGE and WASH stay archived", async ({ page, browser }) => {
    // Le throttling volontaire de tests/support/rate-limit.ts peut inserer
    // une attente allant jusqu'a ~65s avant l'appel de login admin.
    test.setTimeout(180_000);

    // Dossier des contenus v1.8 (fiche B14) : 12 guichets exactement, DSEC compris.
    const anonApiResponse = await page.request.get("/api/v1/guichets");
    expect(anonApiResponse.status()).toBe(200);
    const anonGuichets = (await anonApiResponse.json()).data as { code: string; isSensitive: boolean }[];
    expect(anonGuichets.map((g) => g.code)).toEqual([
      "GCL-MVCS",
      "GCL-BLAS",
      "GCL-GIC",
      "GCL-RAIT",
      "GCL-HGTT",
      "GCL-CEIDA",
      "GCL-DFIC",
      "GCL-ATRC",
      "GCL-HCRC",
      "GCL-SMAP",
      "GCL-SECE",
      "GCL-DSEC",
    ]);
    expect(anonGuichets.find((g) => g.code === "GCL-DSEC")?.isSensitive).toBe(true);

    // Page publique : DSEC presente avec ses dispositions particulieres ; aucun ancien sigle.
    await page.goto("/guichets");
    await expect(page.getByRole("heading", { level: 1, name: "Les 12 guichets sectoriels" })).toBeVisible();
    const publicPageText = await page.locator("body").innerText();
    expect(publicPageText).toContain("GCL-DSEC · Défense, sécurité et ingénierie tactique");
    expect(publicPageText).toContain("Dispositions particulières");
    for (const old of ["GCL-IHGE", "GCL-WASH", "GCL-ACBA", "GCL-SSGH", "GCL-MSPS", "GCL-TREVT"]) {
      expect(publicPageText).not.toContain(old);
    }
    // Ancienne adresse d'un guichet renomme : redirection permanente vers le nouveau sigle.
    await page.goto("/guichets/gcl-acba");
    await expect(page).toHaveURL(/\/guichets\/gcl-ceida$/);

    // Session admin : les guichets archives restent visibles dans l'administration.
    const admin = await newIsolatedSession(browser);
    await loginViaUi(admin.page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, ROLE_DASHBOARD.ADMIN);

    const adminApiResponse = await admin.page.request.get(`${BASE_URL}/api/v1/guichets`);
    expect(adminApiResponse.status()).toBe(200);
    const adminBody = await adminApiResponse.text();
    expect(adminBody).toContain("GCL-DSEC");

    await admin.page.goto("/admin/guichets");
    await expect(admin.page.getByText("GCL-DSEC")).toBeVisible({ timeout: 15_000 });
    await expect(admin.page.getByText("Sensible")).toBeVisible();

    await admin.context.close();
  });

  test("a student cannot read another student's candidature via the API", async ({ browser }) => {
    // Deux inscriptions/connexions (A puis B) : peut declencher deux attentes
    // de throttling successives (voir tests/support/rate-limit.ts).
    test.setTimeout(240_000);

    const studentA = await newIsolatedSession(browser);
    await registerAndLogin(studentA.page, "STUDENT", "rbac-a");

    await studentA.page.goto("/etudiant/candidatures/nouvelle");
    const guichetCard = studentA.page.locator('main button[type="button"]').filter({ hasText: /./ }).first();
    await expect(guichetCard).toBeVisible({ timeout: 15_000 });
    await guichetCard.click();
    // Regex specifique a un UUID : la page de depart .../candidatures/nouvelle
    // satisferait aussi un motif generique [^/]+$ et ferait resoudre
    // waitForURL avant la navigation reelle (bogue constate et corrige ici).
    await studentA.page.waitForURL(/\/etudiant\/candidatures\/[0-9a-f-]{36}$/i, { timeout: 15_000 });
    const candidatureId = studentA.page.url().split("/").pop()!;

    // A bien acces a sa propre candidature.
    const ownResponse = await studentA.page.request.get(`${BASE_URL}/api/v1/candidatures/${candidatureId}`);
    expect(ownResponse.status()).toBe(200);

    await studentA.context.close();

    const studentB = await newIsolatedSession(browser);
    await registerAndLogin(studentB.page, "STUDENT", "rbac-b");

    const crossAccessResponse = await studentB.page.request.get(`${BASE_URL}/api/v1/candidatures/${candidatureId}`);
    expect([403, 404]).toContain(crossAccessResponse.status());
    const body = await crossAccessResponse.json();
    expect(body.data).toBeUndefined();

    await studentB.context.close();
  });
});
