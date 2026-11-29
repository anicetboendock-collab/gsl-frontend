import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { djangoShell } from "./arbitrage-accounts";
import { sessionWithTokens } from "./encadrement";

/**
 * Outils E2E des calculateurs TCO (tests/e2e/tco.spec.ts).
 *
 * Les montants affiches par le serveur sont mis en forme comme `Intl.NumberFormat("fr-FR")` :
 * separateur de milliers U+202F (espace fine insecable). `fr("1 041 361")` ecrit l'attendu.
 */
export const fr = (text: string) => text.replace(/ /g, " ");

const TOKENS_CODE = `
import json, os, uuid
from accounts.models import User
from accounts.services import _issue_tokens
user = User.objects.get(email=os.environ["E2E_EMAIL"])
access, refresh, _ = _issue_tokens(user, uuid.uuid4(), record_client=False)
print("E2E_JSON=" + json.dumps({"accessToken": access, "refreshToken": refresh}))
`;

/** Session navigateur d'un compte existant (jetons emis cote serveur, sans passer par /auth/login). */
export async function sessionForEmail(browser: Browser, email: string): Promise<{ context: BrowserContext; page: Page }> {
  const output = djangoShell(TOKENS_CODE, { E2E_EMAIL: email });
  const line = output.split("\n").find((l) => l.startsWith("E2E_JSON="));
  if (!line) throw new Error(`Sortie inattendue du shell Django :\n${output}`);
  return sessionWithTokens(browser, JSON.parse(line.slice("E2E_JSON=".length)));
}

/** Cree un dossier depuis la liste de l'espace (`base`), sur l'onglet `tabLabel`, et renvoie son identifiant. */
export async function createDossier(page: Page, base: string, title: string, tabLabel?: string): Promise<string> {
  await page.goto(base);
  await page.getByRole("button", { name: "Nouveau dossier" }).first().click();
  const dialog = page.getByRole("dialog");
  if (tabLabel) await dialog.getByLabel(tabLabel, { exact: true }).check();
  await dialog.getByLabel("Intitulé du dossier").fill(title);
  await dialog.getByRole("button", { name: "Créer le dossier" }).click();
  await page.waitForURL(new RegExp(`${base}/[0-9a-f-]{36}$`));
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  return page.url().split("/").pop()!;
}

/** Enregistre la saisie courante comme nouvelle version et attend « Version n sur n ». */
export async function saveVersion(page: Page, expected: number, note?: string): Promise<void> {
  await page.getByRole("button", { name: "Enregistrer une version" }).click();
  const dialog = page.getByRole("dialog");
  if (note) await dialog.getByLabel("Note de version (facultatif)").fill(note);
  await dialog.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByTestId("tco-version-number")).toHaveText(`Version ${expected} sur ${expected}`);
  await expect(page.getByTestId("tco-dirty")).toHaveCount(0);
}

/** Signe et soumet la derniere version au Jury Special. */
export async function submitDossier(page: Page, signerName?: string | RegExp): Promise<void> {
  await page.getByRole("button", { name: "Soumettre au Jury" }).click();
  const dialog = page.getByRole("dialog");
  if (signerName) await expect(dialog.getByTestId("tco-signer")).toHaveText(signerName);
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Signer et soumettre" }).click();
  await expect(page.getByTestId("tco-status")).toHaveText("Soumis au Jury Spécial");
}

export interface DossierApi {
  status: string;
  latestVersionNumber: number | null;
  latestVersion: { number: number; fingerprint: string; paramsVersion: number } | null;
}

export async function readDossier(page: Page, id: string): Promise<DossierApi> {
  const res = await page.request.get(`/api/v1/tco/dossiers/${id}`);
  expect(res.status()).toBe(200);
  return ((await res.json()) as { data: DossierApi }).data;
}
