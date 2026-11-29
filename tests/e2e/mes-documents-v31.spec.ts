import { test, expect } from "@playwright/test";
import { createArbitrageAccounts, sessionFor } from "../support/arbitrage-accounts";
import { BASE_URL } from "../support/context";

/**
 * Dossier v3.1 : fichiers du pack developpeur proposes en telechargement dans « Mes documents » et
 * dans la section « Outils » (classeurs vierges, note methodologique TCO, modeles Word D1 et D2).
 * Prerequis : `python manage.py load_library_documents` (lance par seed_demo et a chaque mise en ligne).
 */
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

test("MPME : grille IVP-MPME (version 4) vierge téléchargeable depuis Mes documents et les outils", async ({ browser }) => {
  const [sme] = createArbitrageAccounts(["SME"], "v31-pme");
  const { page, context } = await sessionFor(browser, sme!);
  await page.goto("/tableau-de-bord/pme/documents");
  const row = page.getByTestId("consult-grille-ivp-pme");
  await expect(row).toContainText("Grille IVP-MPME (version 4, Excel vierge)", { timeout: 15_000 });
  const file = await page.request.get(`${BASE_URL}/api/v1/bibliotheque/code/classeur-ivp-mpme-v4/fichier`);
  expect(file.status()).toBe(200);
  expect(file.headers()["content-type"]).toContain(XLSX);
  // Le classeur du plan de conformite est reserve aux donneurs d'ordre.
  expect((await page.request.get(`${BASE_URL}/api/v1/bibliotheque/code/classeur-pcl/fichier`)).status()).toBe(403);
  await page.goto("/tableau-de-bord/pme");
  await expect(page.getByTestId("dashboard-tools").getByRole("link", { name: /Grille IVP-MPME \(version 4, Excel vierge\)/ })).toHaveAttribute(
    "href",
    "/api/v1/bibliotheque/code/classeur-ivp-mpme-v4/fichier",
  );
  // Rubrique « Vos outils » (dossier v7.5) : une carte par outil, glossaire des sigles.
  await page.goto("/tableau-de-bord/pme/outils");
  await expect(page.getByTestId("tools-welcome")).toContainText("Règle commune", { timeout: 15_000 });
  await expect(page.getByTestId("tool-card-ivp-mpme")).toContainText("Grille IVP-MPME version 4");
  await expect(page.getByTestId("tool-card-qsp")).toContainText("Outil en cours d'intégration");
  await context.close();
});

test("donneur d'ordre : classeur PCL et note méthodologique TCO ; D1 et D2 en Word", async ({ browser }) => {
  const [principal, researcher, lab] = createArbitrageAccounts(["PRINCIPAL", "RESEARCHER", "RESEARCH_CENTER"], "v31-docs");
  const owner = await sessionFor(browser, principal!);
  for (const code of ["classeur-pcl", "note-methodologique-tco"]) {
    const res = await owner.page.request.get(`${BASE_URL}/api/v1/bibliotheque/code/${code}/fichier`);
    expect(res.status(), code).toBe(200);
  }
  await owner.page.goto("/tableau-de-bord/donneur-ordre/documents");
  await expect(owner.page.getByTestId("consult-calculateur-tco")).toContainText("Note méthodologique", { timeout: 15_000 });
  await expect(owner.page.getByTestId("consult-calculateur-tco")).not.toContainText("À paraître");

  const student = await sessionFor(browser, researcher!);
  const d1 = await student.page.request.get(`${BASE_URL}/api/v1/modeles/D1`);
  expect(d1.status()).toBe(200);
  expect(d1.headers()["content-type"]).toContain("wordprocessingml");
  const center = await sessionFor(browser, lab!);
  expect((await center.page.request.get(`${BASE_URL}/api/v1/modeles/D2`)).status()).toBe(200);
  expect((await center.page.request.get(`${BASE_URL}/api/v1/modeles/D1`)).status()).toBe(403);
  await Promise.all([owner.context.close(), student.context.close(), center.context.close()]);
});
