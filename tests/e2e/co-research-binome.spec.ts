import { test, expect } from "@playwright/test";
import { loginViaUi, ADMIN_CREDENTIALS } from "../support/auth";
import { newIsolatedSession, BASE_URL } from "../support/context";
import { DEMO_PASSWORD } from "../support/internal";

/**
 * Guichet Co-Research & Tech Transfer (Guichet international, note de presentation fiche 13) :
 * section publique, binome de demonstration a l'etape 3 vu par ses deux membres, administration
 * (validation en direct de la regle des 51 / 49) et isolement des donnees.
 * Prerequis : seed de demonstration (`seed_demo`), binome entre `detenteur@technologie.demo.cd`
 * et `binome.chercheur@recherche.demo.cd`.
 */
const HOLDER = "detenteur@technologie.demo.cd";
const CANDIDATE = "binome.chercheur@recherche.demo.cd";

test("site public : section Co-Research du Guichet international (FR et EN)", async ({ page }) => {
  await page.goto("/guichet-international");
  const section = page.locator("#co-research");
  await expect(section.getByRole("heading", { level: 2, name: "Guichet Co-Research & Tech Transfer" })).toBeVisible();
  await expect(section).toContainText("Binôme d'Innovation & Co-Création de MPME Technologiques");
  await expect(section).toContainText("51 % minimum");
  await expect(section).toContainText("49 % maximum");
  await expect(section).toContainText("à titre indicatif");
  await expect(section.getByRole("listitem").filter({ hasText: "Passation du contrat de sous-traitance" })).toBeVisible();
  // Chiffre de marche non verifie : jamais publie.
  await expect(page.locator("body")).not.toContainText("2,5 milliards");
  // Les textes v3.1 de la fiche B3 restent en place.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Guichet international : Transfert de technologie");

  await page.goto("/en/international-desk");
  await expect(page.locator("#co-research").getByRole("heading", { level: 2, name: "Co-Research & Tech Transfer Desk" })).toBeVisible();
  await expect(page.locator("#co-research")).toContainText("indicative");
  await expect(page.locator("body")).not.toContainText("2.5 billion");
});

test("binôme de démonstration : vu par le détenteur et par le membre congolais", async ({ browser }) => {
  test.setTimeout(180_000);
  const holder = await newIsolatedSession(browser);
  await loginViaUi(holder.page, HOLDER, DEMO_PASSWORD, "/detenteur");
  await holder.page.getByRole("link", { name: "Mon binôme Co-Research" }).click();
  await expect(holder.page).toHaveURL(/\/detenteur\/binome$/);
  await expect(holder.page.getByText(/COR-\d{4}-\d{4}/)).toBeVisible({ timeout: 15_000 });
  await expect(holder.page.locator('[aria-current="step"]')).toContainText("Immersion & co-création");
  await expect(holder.page.getByText("Grâce Mbuyi").first()).toBeVisible();
  await expect(holder.page.getByText("Chercheur étranger : 49 %")).toBeVisible();

  const candidate = await newIsolatedSession(browser);
  await loginViaUi(candidate.page, CANDIDATE, DEMO_PASSWORD, "/chercheur");
  await candidate.page.getByRole("link", { name: "Mon binôme Co-Research" }).click();
  await expect(candidate.page).toHaveURL(/\/chercheur\/binome$/);
  await expect(candidate.page.getByText("Rechargement laser des pièces d'usure de broyeurs").first()).toBeVisible({ timeout: 15_000 });
  await expect(candidate.page.getByRole("heading", { name: "Welcoming Package" })).toBeVisible();
  // Lecture seule : aucune action d'administration.
  await expect(candidate.page.getByRole("button", { name: "Passer à l'étape suivante" })).toHaveCount(0);

  const list = await candidate.page.request.get(`${BASE_URL}/api/v1/co-research/binomes`);
  const binomeId = (await list.json()).data[0].id as string;
  // Pas d'acces a l'administration pour un membre.
  expect((await candidate.page.request.get(`${BASE_URL}/api/v1/admin/co-research/binomes/${binomeId}`)).status()).toBe(403);
  await holder.context.close();
  await candidate.context.close();
});

test("administration : liste, fiche et validation en direct du capital (51 / 49)", async ({ browser }) => {
  test.setTimeout(180_000);
  const admin = await newIsolatedSession(browser);
  const { page } = admin;
  await loginViaUi(page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, "/admin");
  await page.goto("/admin/technologies/binomes");
  await expect(page.getByRole("heading", { level: 1, name: /Binômes Co-Research/ })).toBeVisible();
  await expect(page.getByText("À confirmer par la direction")).toBeVisible();
  // Une seule entree de menu active : la plus precise (« Binômes Co-Research », pas aussi « Technologies »).
  const active = page.locator("aside").first().locator("a[aria-current='page']");
  await expect(active).toHaveCount(1);
  await expect(active).toHaveText("Binômes Co-Research");
  await page.getByRole("link", { name: /COR-\d{4}-\d{4}/ }).first().click();
  await page.waitForURL(/\/admin\/technologies\/binomes\/[0-9a-f-]{36}$/i);

  await page.locator("#cap-candidate").fill("40");
  await page.locator("#cap-foreign").fill("50");
  await expect(page.getByText("L'actionnariat étranger est limité à 49 %.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Enregistrer la répartition" })).toBeDisabled();
  await page.locator("#cap-candidate").fill("41");
  await page.locator("#cap-foreign").fill("49");
  await expect(page.getByText("L'actionnariat étranger est limité à 49 %.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Enregistrer la répartition" })).toBeEnabled();

  // Etape 3 -> 4 tant que le memoire n'est pas remis : bouton desactive, conditions listees.
  await expect(page.getByText("Mémoire d'entreprise appliqué remis")).toBeVisible();
  await expect(page.getByRole("button", { name: "Passer à l'étape suivante" })).toBeDisabled();

  // Un tiers authentifie ne voit pas le binome.
  const id = page.url().split("/").pop()!;
  const outsider = await newIsolatedSession(browser);
  await loginViaUi(outsider.page, "dr.kalombo@recherche.demo.cd", DEMO_PASSWORD, "/chercheur");
  expect((await outsider.page.request.get(`${BASE_URL}/api/v1/co-research/binomes/${id}`)).status()).toBe(404);
  await admin.context.close();
  await outsider.context.close();
});
