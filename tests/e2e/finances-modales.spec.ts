import { test, expect } from "@playwright/test";
import { financeSession } from "../support/finance";

/**
 * Saisies financières en modale (C-10), sur les données de démonstration EXEMPLE : engagement en
 * trois étapes (Précédent / Suivant, validation par étape), rappel « aucun paiement en ligne »,
 * comptabilité synchronisée marquée fictive. Aucune écriture : on ouvre, on valide à vide, on annule.
 */
test.describe("Finances : saisies en modale", () => {
  test("l'engagement d'une dépense s'ouvre en modale à trois étapes et bloque une étape incomplète", async ({ browser }) => {
    const session = await financeSession(browser, "manager");
    const page = session.page;
    await page.goto("/finances/depenses");
    await page.getByRole("button", { name: "Engager une dépense" }).click();
    const dialog = page.getByRole("dialog", { name: "Engager une dépense" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Étape 1 sur 3")).toBeVisible();
    await dialog.getByRole("button", { name: "Suivant" }).click();
    await expect(dialog.getByText("Choisissez la ligne budgétaire à imputer.")).toBeVisible();
    await expect(dialog.getByText("Étape 1 sur 3")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await session.context.close();
  });

  test("la saisie d'un versement rappelle qu'il n'y a aucun paiement en ligne", async ({ browser }) => {
    const session = await financeSession(browser, "manager");
    const page = session.page;
    await page.goto("/finances/recettes");
    await page.getByTestId("receipt-open").click();
    const dialog = page.getByRole("dialog", { name: "Saisir un versement reçu" });
    await expect(dialog.getByTestId("no-payment-notice")).toContainText("aucun argent");
    await dialog.getByRole("button", { name: "Annuler" }).click();
    await expect(dialog).toBeHidden();
    await session.context.close();
  });

  test("la comptabilité synchronisée est signalée comme fictive (EXEMPLE)", async ({ browser }) => {
    const session = await financeSession(browser, "manager");
    const page = session.page;
    await page.goto("/finances/synchronisation");
    await expect(page.getByTestId("sync-example-warning")).toContainText("fictifs");
    await expect(page.getByTestId("sync-example-notice")).toBeVisible();
    await session.context.close();
  });
});
