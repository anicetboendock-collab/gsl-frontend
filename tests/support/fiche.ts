import { expect, type Locator, type Page } from "@playwright/test";

/**
 * « Ma fiche d'enregistrement » s'ouvre d'elle-même en modale à étapes (Candidature, une étape par section,
 * Pièces, Déclarations). Ces aides parcourent les étapes avec « Suivant » ; la validation par étape refuse
 * d'avancer tant qu'une rubrique obligatoire de l'étape manque : remplir la fiche (ou passer par l'API) d'abord.
 */
export function ficheDialog(page: Page): Locator {
  return page.getByRole("dialog", { name: "Ma fiche d'enregistrement" });
}

/** Avance avec « Suivant » jusqu'à l'étape dont le libellé contient `label` (ex. « Pièces », « Déclarations »). */
export async function goToFicheStep(page: Page, label: string, maxSteps = 20): Promise<void> {
  const dialog = ficheDialog(page);
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  const indicator = dialog.getByText(new RegExp(`Étape \\d+ sur \\d+ : ${label}`));
  for (let i = 0; i < maxSteps; i++) {
    if (await indicator.isVisible()) return;
    await dialog.getByRole("button", { name: "Suivant" }).click();
    await page.waitForTimeout(400);
  }
  await expect(indicator).toBeVisible();
}

/** Avance avec « Suivant » jusqu'à ce que `target` (champ ou texte de la fiche) soit visible. */
export async function goToFicheField(page: Page, target: Locator, maxSteps = 20): Promise<void> {
  const dialog = ficheDialog(page);
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  for (let i = 0; i < maxSteps; i++) {
    if (await target.first().isVisible()) return;
    await dialog.getByRole("button", { name: "Suivant" }).click();
    await page.waitForTimeout(400);
  }
  await expect(target.first()).toBeVisible();
}
