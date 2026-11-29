import { test, expect, type Page } from "@playwright/test";
import { INTERNAL_OFFICERS, loginInternalOfficer } from "../support/internal";

/**
 * Tableau de bord interne du responsable du suivi-évaluation du Parcours PME (dossier v3.1,
 * Partie C §2), sur les données de démonstration (`seed_demo`, core/demo/pme_followup_seed.py) :
 * connexion avec double authentification (TOTP), indicateurs et alertes, liste filtrable des PME,
 * fiche d'une PME (diagnostics, étapes clôturées sur pièces, plan de mise à niveau), dossiers
 * d'Attestation GCL. Le responsable du suivi ne décide jamais une attestation (décision de
 * l'Incubateur, `pme-followup:decide`) : l'API le lui refuse (403).
 */

const officer = INTERNAL_OFFICERS.pme;
const DEMO_PME = "Atelier Mecanique Tshikala SARL";

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe("Suivi-évaluation du Parcours PME", () => {
  test("les routes internes exigent une session", async ({ request }) => {
    const response = await request.get("/api/v1/suivi-pme/pme");
    expect(response.status()).toBe(401);
  });

  test("vue d'ensemble, liste filtrée, fiche PME et dossiers d'attestation", async ({ page }) => {
    await loginInternalOfficer(page, officer.email, officer.secret);
    await page.goto(officer.home);
    await expect(page.getByRole("heading", { level: 1, name: "Suivi-évaluation du Parcours MPME" })).toBeVisible();
    await expect(page.getByText("MPME suivies").first()).toBeVisible();
    await expect(page.getByText("Coût moyen d'accompagnement par MPME")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Alertes" })).toBeVisible();

    // Liste filtrée par classe : la PME de démonstration de classe A.
    await page.getByRole("link", { name: "MPME suivies" }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "MPME suivies" })).toBeVisible();
    await page.getByLabel("Classe IVP-MPME").selectOption("A");
    const row = page.getByTestId("pme-table").getByRole("row").filter({ hasText: DEMO_PME });
    await expect(row).toBeVisible();
    await row.getByRole("link", { name: /Fiche/ }).click();

    // Fiche : étapes clôturées sur pièces, diagnostics, plan, attestation.
    await expect(page.getByRole("heading", { level: 1, name: DEMO_PME })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Parcours et clôtures d'étape" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Historique des diagnostics IVP-MPME" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Plan de mise à niveau" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Attestation GCL" })).toBeVisible();
    await expect(page.getByText("Franchie le").first()).toBeVisible();

    // Dossiers d'attestation : le responsable ne voit jamais de formulaire de décision.
    await page.getByRole("link", { name: "Attestations GCL" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Dossiers d'Attestation GCL" })).toBeVisible();
    await expect(page.locator('[data-testid^="decision-form-"]')).toHaveCount(0);
  });

  test("le responsable du suivi ne peut pas décider une Attestation GCL", async ({ page }) => {
    await loginInternalOfficer(page, officer.email, officer.secret);
    const list = await page.request.get("/api/v1/suivi-pme/attestations?status=SOUMIS");
    expect(list.status()).toBe(200);
    const dossiers = (await list.json()).data as { id: string; canDecide: boolean }[];
    for (const dossier of dossiers) expect(dossier.canDecide).toBe(false);
    const target = dossiers[0]?.id ?? "00000000-0000-0000-0000-000000000000";
    const response = await page.request.post(`/api/v1/suivi-pme/attestations/${target}/decision`, {
      data: { outcome: "ACCORDEE", motivation: "Tentative du responsable du suivi" },
    });
    expect(response.status()).toBe(403);
  });

  test("pages lisibles à 375 px sans défilement horizontal", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await loginInternalOfficer(page, officer.email, officer.secret);
    for (const path of ["/suivi-pme", "/suivi-pme/pme", "/suivi-pme/attestations"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await noHorizontalScroll(page);
    }
    await page.goto("/suivi-pme/pme");
    await page.getByRole("link", { name: /Fiche/ }).first().click();
    await expect(page.getByRole("heading", { name: "Parcours et clôtures d'étape" })).toBeVisible();
    await noHorizontalScroll(page);
  });
});
