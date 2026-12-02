import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Candidature étudiant / chercheur en modales (règle « tout formulaire s'ouvre en modale ») :
 * - « Nouvelle candidature » : modale à étapes Guichet (ou Problématique) puis Encadrement ;
 *   « Créer ma candidature » crée le brouillon et ouvre sa modale de saisie ;
 * - modale de saisie du brouillon : Votre candidature, champs du formulaire, Documents, Encadrement,
 *   le dernier bouton est « Enregistrer le brouillon ».
 * Le nombre d'étapes de champs dépend du schéma du guichet : ces assistants avancent d'étape en étape
 * jusqu'à l'étape voulue plutôt que de supposer un nombre fixe.
 */

export const UUID_URL = (base: string) => new RegExp(`${base}/candidatures/[0-9a-f-]{36}$`, "i");

export function dialogOf(page: Page): Locator {
  return page.getByRole("dialog");
}

async function currentStepLabel(page: Page): Promise<string> {
  const text = (await dialogOf(page).getByRole("navigation", { name: "Progression du formulaire" }).locator("p").first().textContent()) ?? "";
  return text.replace(/^Étape \d+ sur \d+ : /, "").trim();
}

export async function clickNext(page: Page): Promise<void> {
  await dialogOf(page).getByRole("button", { name: "Suivant" }).click();
}

/** Ouvre « Nouvelle candidature » depuis la liste (`base` = `/etudiant` ou `/chercheur`). */
export async function openNewCandidature(page: Page, base = "/etudiant"): Promise<void> {
  await page.goto(`${base}/candidatures`);
  await page.getByRole("button", { name: "Nouvelle candidature" }).first().click();
  await expect(dialogOf(page)).toBeVisible({ timeout: 15_000 });
}

/** Choisit un guichet (le premier ouvert), passe à l'encadrement puis crée le brouillon. */
export async function createCandidatureOnFirstGuichet(page: Page, base = "/etudiant"): Promise<string> {
  await openNewCandidature(page, base);
  const dialog = dialogOf(page);
  const firstGuichet = dialog.getByRole("radio").first();
  await expect(firstGuichet).toBeVisible({ timeout: 15_000 });
  await firstGuichet.check();
  await clickNext(page);
  await dialog.getByRole("button", { name: "Créer ma candidature" }).click();
  await page.waitForURL(UUID_URL(base), { timeout: 15_000 });
  await expect(dialogOf(page)).toBeVisible({ timeout: 15_000 }); // la modale de saisie du brouillon s'ouvre d'elle-même
  return page.url().split("/").pop()!.split("?")[0]!;
}

/** Depuis la modale « Proposer mon mémoire » (ouverte par le lien de la problématique) : crée le brouillon. */
export async function createCandidatureFromProblemModal(page: Page, base = "/etudiant"): Promise<string> {
  const dialog = dialogOf(page);
  await expect(dialog.getByTestId("problem-summary")).toBeVisible({ timeout: 15_000 });
  await clickNext(page);
  await dialog.getByRole("button", { name: "Créer ma candidature" }).click();
  await page.waitForURL(UUID_URL(base), { timeout: 15_000 });
  await expect(dialogOf(page)).toBeVisible({ timeout: 15_000 });
  return page.url().split("/").pop()!.split("?")[0]!;
}

export interface DraftValues {
  /** Valeurs par identifiant de champ (`#motivation`, `#field-university`…) : texte, ou liste (`select`). */
  fields: Record<string, string>;
  cv?: { name: string; mimeType: string; buffer: Buffer };
}

/**
 * Parcourt la modale de saisie du brouillon : remplit à chaque étape les champs visibles, téléverse le CV
 * sur l'étape qui porte un champ fichier, et s'arrête sur l'étape `stopAt` (par défaut « Encadrement »).
 * Les champs absents du schéma du guichet sont ignorés.
 */
export async function fillDraftSteps(page: Page, values: DraftValues, stopAt = "Encadrement"): Promise<void> {
  const dialog = dialogOf(page);
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  let cvDone = !values.cv;
  for (let guard = 0; guard < 10; guard += 1) {
    for (const [id, value] of Object.entries(values.fields)) {
      const field = dialog.locator(`#${id}`);
      if (!(await field.isVisible())) continue;
      if ((await field.evaluate((el) => el.tagName)) === "SELECT") await field.selectOption(value);
      else await field.fill(value);
    }
    const fileInput = dialog.locator('section:not([hidden]) input[type="file"]').first();
    if (!cvDone && (await fileInput.count()) > 0) {
      await fileInput.setInputFiles(values.cv!);
      await expect(dialog.getByText(values.cv!.name)).toBeVisible({ timeout: 60_000 });
      cvDone = true;
    }
    if ((await currentStepLabel(page)) === stopAt) return;
    await clickNext(page);
  }
  throw new Error(`Étape « ${stopAt} » introuvable dans la modale de candidature.`);
}

/** Dernière étape de la modale de saisie : enregistre le brouillon (les demandes d'encadrement partent). */
export async function saveDraft(page: Page): Promise<void> {
  await dialogOf(page).getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await expect(page.getByText("Brouillon enregistré")).toBeVisible({ timeout: 10_000 });
  await expect(dialogOf(page)).toHaveCount(0, { timeout: 10_000 });
}

/** Rouvre la modale de saisie d'un brouillon depuis sa page (« Compléter ma candidature »). */
export async function reopenDraft(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Compléter ma candidature" }).click();
  await expect(dialogOf(page)).toBeVisible();
}

/** Demande d'encadrement reçue (professeur, centre) : « Répondre à la demande » ouvre une modale simple. */
export async function respondToRequest(page: Page, decision: "Accepter" | "Décliner", comment?: string): Promise<void> {
  await page.getByRole("button", { name: "Répondre à la demande" }).click();
  const dialog = dialogOf(page);
  await expect(dialog).toBeVisible();
  if (comment) await dialog.locator("#endorsement-comment").fill(comment);
  await dialog.getByRole("button", { name: decision }).click();
}
