import { test, expect } from "@playwright/test";
import { loginViaUi, ADMIN_CREDENTIALS, ROLE_DASHBOARD } from "../support/auth";
import { newIsolatedSession } from "../support/context";
import { createArbitrageAccounts, sessionFor } from "../support/arbitrage-accounts";
import { createValidatedStudent } from "../support/kyu";

/**
 * Un donneur d'ordre est avant tout une entreprise : depuis son espace, il soumet une
 * problematique ; l'administrateur la publie ; l'etudiant la decouvre dans le catalogue
 * « Problematiques ». Le compte PRINCIPAL est cree en base (tests/support/arbitrage-accounts.ts) ;
 * sa declaration d'entite aligne son profil entreprise (raison sociale affichee aux etudiants).
 */
test("a donneur d'ordre submits a problem, admin publishes it, a student finds it in the catalogue", async ({ browser }) => {
  test.setTimeout(300_000);
  const [account] = createArbitrageAccounts(["PRINCIPAL"], "dop");
  const principal = await sessionFor(browser, account!);
  const stamp = Date.now();
  const companyName = `Cuivre du Lualaba E2E ${stamp}`;
  const declared = await principal.page.request.post("/api/v1/arbitrage/entites", { data: { name: companyName } });
  expect(declared.status()).toBe(201);

  // --- 1. Soumission depuis l'espace donneur d'ordre -------------------------------------------
  await principal.page.goto("/tableau-de-bord/donneur-ordre");
  await expect(principal.page.getByTestId("problems-summary")).toBeVisible({ timeout: 15_000 });
  await principal.page.getByRole("link", { name: "Nouvelle problématique" }).first().click();
  await principal.page.waitForURL(/\/tableau-de-bord\/donneur-ordre\/problematiques\/nouvelle$/, { timeout: 15_000 });
  // L'ancienne route ouvre la modale de dépôt (étapes Le besoin / Détails / Diffusion et pièces).
  await expect(principal.page.getByRole("dialog", { name: "Nouvelle problématique" })).toBeVisible();
  const title = `Recuperation du cobalt E2E ${stamp}`;
  await principal.page.locator("#guichetId").selectOption({ index: 1 });
  await principal.page.locator("#title").fill(title);
  await principal.page
    .locator("#description")
    .fill("Nos rejets de lixiviation contiennent encore du cobalt que le circuit actuel ne recupere pas.");
  await principal.page
    .locator("#challenge")
    .fill("Concevoir un procede de recuperation du cobalt residuel adapte aux volumes du site.");
  await principal.page.getByRole("button", { name: "Suivant" }).click();
  await principal.page.getByRole("button", { name: "Suivant" }).click();
  await principal.page.getByRole("button", { name: "Publier la problématique" }).click();
  await principal.page.waitForURL(/\/tableau-de-bord\/donneur-ordre\/problematiques\/[0-9a-f-]{36}$/i, { timeout: 15_000 });
  const problemId = principal.page.url().split("/").pop()!;
  await expect(principal.page.getByTestId("retained-candidates")).toContainText("Aucun candidat retenu", { timeout: 15_000 });

  await principal.page.goto("/tableau-de-bord/donneur-ordre/problematiques");
  await expect(principal.page.getByText(title)).toBeVisible({ timeout: 15_000 });

  // --- 2. Publication par l'administrateur ------------------------------------------------------
  const admin = await newIsolatedSession(browser);
  await loginViaUi(admin.page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, ROLE_DASHBOARD.ADMIN);
  await admin.page.goto(`/admin/problematiques/${problemId}`);
  await expect(admin.page.getByText(title)).toBeVisible({ timeout: 15_000 });
  await admin.page.getByRole("button", { name: "Prendre une décision" }).click();
  await admin.page.locator("#decision").selectOption("PUBLISHED");
  await admin.page.locator("#comment").fill("Publication validée après relecture (e2e).");
  await admin.page.getByRole("button", { name: "Enregistrer la décision" }).click();
  await expect(admin.page.getByText("Décision enregistrée")).toBeVisible({ timeout: 10_000 });
  await admin.context.close();

  // La vue d'ensemble du donneur d'ordre compte la problematique publiee.
  await principal.page.goto("/tableau-de-bord/donneur-ordre");
  await expect(principal.page.getByTestId("problems-summary")).toContainText("Publiées", { timeout: 15_000 });

  // --- 3. L'etudiant la trouve dans le catalogue -------------------------------------------------
  const student = await newIsolatedSession(browser);
  const { email, password } = createValidatedStudent("dop-student");
  await loginViaUi(student.page, email, password, ROLE_DASHBOARD.STUDENT);
  await student.page.goto("/etudiant/problematiques");
  await student.page.locator("#problem-search").fill(title);
  const card = student.page.getByTestId("problem-card").filter({ hasText: title });
  await expect(card).toHaveCount(1, { timeout: 15_000 });
  await expect(card).toContainText(companyName);
  await card.click();
  await student.page.waitForURL(new RegExp(`/etudiant/problematiques/${problemId}$`), { timeout: 15_000 });
  await expect(student.page.getByRole("heading", { name: title })).toBeVisible();

  await Promise.all([principal.context.close(), student.context.close()]);
});
