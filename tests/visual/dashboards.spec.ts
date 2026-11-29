import { test, expect } from "@playwright/test";
import { registerAndLogin, loginViaUi, ADMIN_CREDENTIALS, ROLE_DASHBOARD } from "../support/auth";
import { createArbitrageAccounts, sessionFor } from "../support/arbitrage-accounts";
import { createDossier, fr } from "../support/tco";

async function stableGoto(page: import("@playwright/test").Page, path: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(path);
  await page.waitForLoadState("load");
  await page.waitForTimeout(200);
}

test.describe("admin dashboards", () => {
  test("admin screenshots: /admin and /admin/guichets", async ({ page }) => {
    test.setTimeout(120_000); // throttling volontaire (tests/support/rate-limit.ts) peut attendre jusqu'a ~65s
    await page.emulateMedia({ reducedMotion: "reduce" });
    await loginViaUi(page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, ROLE_DASHBOARD.ADMIN);

    await stableGoto(page, "/admin");
    await expect(page).toHaveScreenshot("admin-home.png", { fullPage: true });

    await stableGoto(page, "/admin/guichets");
    await expect(page).toHaveScreenshot("admin-guichets.png", { fullPage: true });
  });
});

test.describe("student dashboards", () => {
  test("student screenshots: /etudiant and /etudiant/candidatures/nouvelle", async ({ page }) => {
    test.setTimeout(120_000); // throttling volontaire (tests/support/rate-limit.ts) peut attendre jusqu'a ~65s
    await page.emulateMedia({ reducedMotion: "reduce" });
    await registerAndLogin(page, "STUDENT", "visual-student");

    await stableGoto(page, "/etudiant");
    // Les problematiques recentes dependent des donnees (la suite E2E en publie) : contenu masque.
    await page.getByTestId("recent-problems").waitFor();
    await expect(page).toHaveScreenshot("etudiant-home.png", { fullPage: true, mask: [page.getByTestId("recent-problems")] });

    await stableGoto(page, "/etudiant/candidatures/nouvelle");
    await expect(page).toHaveScreenshot("etudiant-candidatures-nouvelle.png", { fullPage: true });
  });
});

test.describe("TCO calculators", () => {
  test("TCO editor: exemple Équipement du donneur d'ordre", async ({ browser }) => {
    test.setTimeout(120_000);
    const [principal] = createArbitrageAccounts(["PRINCIPAL"], "visual-tco");
    const { context, page } = await sessionFor(browser, principal!);
    // Contexte cree a la main : la taille d'ecran de la configuration ne s'applique pas.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await createDossier(page, "/tableau-de-bord/donneur-ordre/tco", "Pompes de process — dossier de référence visuelle", "Équipement");
    await page.getByRole("button", { name: "Charger l'exemple" }).click();
    await expect(page.getByTestId("tco-verdict").first()).toContainText(fr("1 041 361"));
    // Notification « Dossier créé » refermee d'elle-meme apres 5 s.
    await expect(page.getByText("Dossier créé")).toHaveCount(0, { timeout: 10_000 });
    // Porteur, date de creation, compte connecte, taux du jour et version des parametres : propres a chaque execution.
    await expect(page).toHaveScreenshot("tco-editor-equipement.png", {
      fullPage: true,
      mask: [
        page.getByText(/^Porteur :/),
        page.getByTestId("tco-rate"),
        page.getByTestId("tco-equivalent"),
        page.getByTestId("tco-live-params-version"),
        page.locator("aside"),
      ],
    });
    await context.close();
  });
});
