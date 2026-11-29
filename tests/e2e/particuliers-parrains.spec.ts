import { expect, test } from "@playwright/test";
import { loginViaUi } from "../support/auth";
import { DEMO_PASSWORD } from "../support/internal";
import { V75_ACCOUNTS } from "../support/v75";

/** Dossier v7.5 : profils Particuliers et Parrains, institutions acheteurs publics. Prérequis : `manage.py seed_demo`. */

test("le particulier ne voit que les rubriques de ses usages et peut seulement « Être informé » de Cash-Flow Direct", async ({ page }) => {
  await loginViaUi(page, V75_ACCOUNTS.particulier.email, DEMO_PASSWORD, "/particulier");
  await expect(page.getByRole("link", { name: "Mes dons" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Mon idée et orientation" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Mon mentorat" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Mon enfant" })).toHaveCount(0);
  await expect(page.getByText("Un don n'est pas un investissement", { exact: false }).first()).toBeVisible();
  const interest = page.getByRole("button", { name: "Être informé" });
  if (await interest.isVisible()) await interest.click();
  await expect(page.getByText("Votre intérêt est enregistré").first()).toBeVisible();
});

test("le parrain voit des données agrégées et toute tentative d'accès à un dossier est refusée", async ({ page }) => {
  await loginViaUi(page, V75_ACCOUNTS.parrain.email, DEMO_PASSWORD, "/parrain");
  await expect(page.getByText("Bilan anonymisé du RUP", { exact: false })).toBeVisible();
  await expect(page.getByTestId("national-indicators")).toBeVisible();
  for (const url of ["/api/v1/admin/users", "/api/v1/suivi-memoire/projets", "/api/v1/problems"]) {
    const res = await page.request.get(url);
    expect([403, 404]).toContain(res.status());
  }
  // Espaces cloisonnés du dossier v7.5 : un parrain est renvoyé vers son propre espace.
  await page.goto("/espace-ecoute");
  await expect(page).toHaveURL(/\/parrain/);
});

test("l'acheteur public validé accède au calculateur TCO donneur d'ordre", async ({ page }) => {
  await loginViaUi(page, V75_ACCOUNTS.acheteurPublic.email, DEMO_PASSWORD, "/institution");
  await expect(page.getByText("Type validé par l'Incubateur")).toBeVisible();
  await page.getByRole("link", { name: "Ouvrir le calculateur TCO donneur d'ordre" }).click();
  await expect(page).toHaveURL(/\/institution\/tco/);
});
