import { test, expect } from "@playwright/test";
import { registerAndLogin, loginViaUi, ADMIN_CREDENTIALS, ROLE_DASHBOARD } from "../support/auth";
import { newIsolatedSession, BASE_URL } from "../support/context";

/**
 * Pipeline complet soumission -> moderation -> publication, a travers deux
 * sessions distinctes (entreprise puis admin), avec verification finale sur
 * une surface publique (API non authentifiee).
 */
test("company submits a problem, admin publishes it, and it becomes publicly visible", async ({ browser }) => {
  // Deux connexions (entreprise puis admin) : peut declencher deux attentes
  // de throttling successives (voir tests/support/rate-limit.ts).
  test.setTimeout(240_000);

  const company = await newIsolatedSession(browser);

  await registerAndLogin(company.page, "COMPANY", "problem-company");

  await company.page.goto("/entreprise/problematiques/nouvelle");
  // Une seule entree de menu active : « Nouvelle problématique », pas aussi « Mes problématiques ».
  const activeNav = company.page.locator("aside").first().locator("a[aria-current='page']");
  await expect(activeNav).toHaveCount(1);
  await expect(activeNav).toHaveText("Nouvelle problématique");

  const title = `Probleme test ${Date.now()}`;
  await company.page.locator("#guichetId").selectOption({ index: 1 });
  await company.page.locator("#title").fill(title);
  await company.page
    .locator("#description")
    .fill("Description detaillee du probleme industriel soumis pour les besoins du test end-to-end.");
  await company.page
    .locator("#challenge")
    .fill("Le defi technique a resoudre consiste a batir une preuve de concept fonctionnelle.");
  // confidentiality reste sur la valeur par defaut "Publique" pour que la
  // problematique soit eligible a la visibilite publique une fois publiee.

  await company.page.getByRole("button", { name: "Suivant" }).click();
  await company.page.getByRole("button", { name: "Suivant" }).click();
  // Chaque niveau de confidentialité est expliqué sous la liste.
  await expect(company.page.getByTestId("confidentiality-explainer")).toContainText("catalogue");
  await company.page.locator("#confidentiality").selectOption("CONFIDENTIAL");
  await expect(company.page.getByTestId("confidentiality-explainer")).toContainText("aucune diffusion");
  await company.page.locator("#confidentiality").selectOption("PUBLIC");
  await company.page.getByRole("button", { name: "Publier la problématique" }).click();
  // Regex specifique a un UUID : la page de depart .../problematiques/nouvelle
  // satisferait aussi un motif generique [^/]+$ et ferait resoudre
  // waitForURL avant la navigation reelle.
  await company.page.waitForURL(/\/entreprise\/problematiques\/[0-9a-f-]{36}$/i, { timeout: 15_000 });
  const problemId = company.page.url().split("/").pop()!;
  // Détail : cycle de revue (soumise) et niveau de confidentialité lisibles.
  await expect(company.page.getByTestId("problem-lifecycle")).toContainText("Soumise", { timeout: 15_000 });
  await expect(company.page.getByTestId("confidentiality-badge").first()).toHaveText("Publique");

  // Apparait bien dans "mes problematiques".
  await company.page.goto("/entreprise/problematiques");
  await expect(company.page.getByText(title)).toBeVisible({ timeout: 15_000 });

  await company.context.close();

  // Session admin distincte.
  const admin = await newIsolatedSession(browser);
  await loginViaUi(admin.page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, ROLE_DASHBOARD.ADMIN);

  await admin.page.goto(`/admin/problematiques/${problemId}`);
  await expect(admin.page.getByText(title)).toBeVisible({ timeout: 15_000 });

  await admin.page.getByRole("button", { name: "Enregistrer une décision" }).click();
  await admin.page.locator("#decision").selectOption("PUBLISHED");
  await admin.page.locator("#comment").fill("Validee pour publication (test e2e).");
  await admin.page.getByRole("button", { name: "Enregistrer la décision" }).click();
  await expect(admin.page.getByText("Décision enregistrée")).toBeVisible({ timeout: 10_000 });

  await admin.context.close();

  // Verification finale sur une surface publique non authentifiee : la
  // problematique publiee doit apparaitre dans le catalogue public, via une
  // troisieme session vierge (sans aucun cookie) pour prouver qu'aucune
  // authentification n'est requise.
  const anon = await newIsolatedSession(browser);
  const anonResponse = await anon.page.request.get(`${BASE_URL}/api/v1/problematiques?scope=public`);
  expect(anonResponse.status()).toBe(200);
  const body = await anonResponse.json();
  const ids: string[] = (body.data ?? []).map((p: { id: string }) => p.id);
  expect(ids).toContain(problemId);
  await anon.context.close();
});
