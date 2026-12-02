import { test, expect } from "@playwright/test";
import { registerAndLogin, loginViaUi, ADMIN_CREDENTIALS, ROLE_DASHBOARD } from "../support/auth";
import { newIsolatedSession, BASE_URL } from "../support/context";

/**
 * Verrou publie sans le nom de l'entreprise (fiche B7, charte de confidentialite §2) :
 * l'entreprise coche « Publier sans le nom de l'entreprise », l'administration publie,
 * le catalogue etudiant affiche « Entreprise confidentielle » et jamais le nom reel.
 */
test("un verrou anonyme apparaît comme « Entreprise confidentielle » dans le catalogue étudiant", async ({ browser }) => {
  test.setTimeout(300_000);

  const company = await newIsolatedSession(browser);
  const owner = await registerAndLogin(company.page, "COMPANY", "verrou-anonyme");
  await company.page.goto("/entreprise/problematiques/nouvelle");
  const title = `Verrou anonyme ${Date.now()}`;
  await company.page.locator("#guichetId").selectOption({ index: 1 });
  await company.page.locator("#title").fill(title);
  await company.page.locator("#description").fill("Nous importons ce réactif et l'achèterions localement s'il existait.");
  await company.page.locator("#challenge").fill("Formuler et produire localement un réactif équivalent au même coût complet.");
  await company.page.getByRole("button", { name: "Suivant" }).click();
  await company.page.getByRole("button", { name: "Suivant" }).click();
  await company.page.getByLabel("Publier sans le nom de l'entreprise").check();
  await company.page.getByRole("button", { name: "Publier la problématique" }).click();
  await company.page.waitForURL(/\/entreprise\/problematiques\/[0-9a-f-]{36}$/i, { timeout: 15_000 });
  const problemId = company.page.url().split("/").pop()!;
  // Le proprietaire voit son choix et peut le modifier.
  await expect(company.page.getByTestId("anonymity-settings").locator("#isAnonymousToggle")).toBeChecked();
  await company.context.close();

  const admin = await newIsolatedSession(browser);
  await loginViaUi(admin.page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, ROLE_DASHBOARD.ADMIN);
  await admin.page.goto(`/admin/problematiques/${problemId}`);
  // L'administration voit le nom reel.
  await expect(admin.page.getByText(owner.fullName).first()).toBeVisible({ timeout: 15_000 });
  await admin.page.getByRole("button", { name: "Prendre une décision" }).click();
  await admin.page.locator("#decision").selectOption("PUBLISHED");
  await admin.page.locator("#comment").fill("Publication validée après relecture (e2e).");
  await admin.page.getByRole("button", { name: "Enregistrer la décision" }).click();
  await expect(admin.page.getByText("Décision enregistrée")).toBeVisible({ timeout: 10_000 });
  await admin.context.close();

  const student = await newIsolatedSession(browser);
  await registerAndLogin(student.page, "STUDENT", "verrou-anonyme-etu");
  await student.page.goto("/etudiant/problematiques");
  const card = student.page.getByTestId("problem-card").filter({ hasText: title });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card).toContainText("Entreprise confidentielle");
  await expect(card).not.toContainText(owner.fullName);
  await card.click();
  await expect(student.page.getByText("Entreprise confidentielle").first()).toBeVisible({ timeout: 15_000 });
  await expect(student.page.getByText(owner.fullName)).toHaveCount(0);
  await student.context.close();

  // API publique : ni nom, ni identifiant du profil entreprise.
  const anon = await newIsolatedSession(browser);
  const response = await anon.page.request.get(`${BASE_URL}/api/v1/problematiques/${problemId}`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.data.company).toEqual({ name: "Entreprise confidentielle" });
  expect(body.data.companyId).toBeUndefined();
  expect(JSON.stringify(body)).not.toContain(owner.fullName);
  await anon.context.close();
});
