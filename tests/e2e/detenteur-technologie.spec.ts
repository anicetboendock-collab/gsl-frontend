import { test, expect } from "@playwright/test";
import { loginViaUi, makeTestUser, nextRegistrationStep, ADMIN_CREDENTIALS, ROLE_DASHBOARD } from "../support/auth";
import { newIsolatedSession, BASE_URL } from "../support/context";
import { throttle } from "../support/rate-limit";

/**
 * Guichet international (fiche B3, Partie C) : inscription d'un detenteur de technologie avec
 * consentement, accord de confidentialite exige avant la fiche FE-GCL-BREVET-2026, soumission,
 * rapprochement par l'administration avec un verrou publie, rapport d'appariement visible du detenteur.
 * Prerequis : au moins un verrou publie (seed de demonstration).
 */
test("détenteur : inscription, accord de confidentialité, fiche, appariement et rapport", async ({ browser }) => {
  test.setTimeout(360_000);
  const holder = await newIsolatedSession(browser);
  const { page } = holder;
  const user = makeTestUser("TECH_HOLDER", "detenteur");

  // --- 1. Inscription : profil preselectionne par ?profil=detenteur, consentement obligatoire --------
  await page.goto("/inscription?profil=detenteur");
  await expect(page.locator("#role")).toHaveValue("TECH_HOLDER");
  await nextRegistrationStep(page);
  await page.locator("#fullName").fill(user.fullName);
  await page.locator("#email").fill(user.email);
  await page.locator("#phone").fill("+51987654321");
  await page.locator("#organization").fill("Procédés Andins E2E");
  await page.locator("#holderType").selectOption("INDUSTRIAL_COMPANY");
  await page.locator("#country").fill("Pérou");
  await nextRegistrationStep(page);
  await page.locator("#password").fill(user.password);
  await expect(page.locator("#acceptTerms")).not.toBeChecked(); // jamais pre-cochee
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText("Vous devez accepter les Conditions d'utilisation et la Politique de confidentialité.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Conditions d'utilisation" })).toHaveAttribute("href", "/conditions-utilisation");
  await expect(page.getByRole("link", { name: "Politique de confidentialité" })).toHaveAttribute("href", "/confidentialite");
  await page.locator("#acceptTerms").check();
  await page.locator("#acceptPolicies").check(); // dossier v7.5 : politiques acceptees en ligne
  await throttle("register", 6, 70_000);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText("Vérifiez votre boîte mail")).toBeVisible({ timeout: 15_000 });
  await loginViaUi(page, user.email, user.password, "/detenteur");

  // --- 2. Accord de confidentialite exige avant la fiche ------------------------------------------
  await page.goto("/detenteur/technologie");
  await expect(page.getByTestId("nda-required")).toBeVisible({ timeout: 15_000 });
  const refused = await page.request.post(`${BASE_URL}/api/v1/technologies`, { data: { title: "Sans accord" } });
  expect(refused.status()).toBe(403);

  await page.getByRole("button", { name: "Lire et signer l'accord" }).click();
  // Version 1 deja publiee en base (jamais modifiee) : elle peut encore porter l'ancien tiret long.
  await expect(page.getByTestId("nda-text")).toContainText(/Projet\s*(—\s*)?à valider par la direction/);
  // La signature s'ouvre en modale.
  await page.getByRole("button", { name: "Signer l'accord" }).click();
  await page.locator("#signatureName").fill(user.fullName);
  await page.locator("#ndaAccept").check();
  await page.getByRole("button", { name: "Confirmer la signature" }).click();
  await expect(page.getByTestId("nda-accepted")).toBeVisible({ timeout: 10_000 });

  // --- 3. Fiche FE-GCL-BREVET-2026 : brouillon enregistre automatiquement, puis soumission ---------
  await page.goto("/detenteur/technologie");
  await page.getByRole("button", { name: "Présenter ma technologie" }).first().click();
  await page.waitForURL(/\/detenteur\/technologie\/[0-9a-f-]{36}$/i, { timeout: 15_000 });
  const technologyId = page.url().split("/").pop()!;
  const title = `Rechargement laser E2E ${Date.now()}`;
  await page.locator("#title").fill(title);
  await page
    .locator("#description")
    .fill("Procédé de rechargement laser de pièces d'usure de broyeurs, exploité depuis 2019 dans des mines de cuivre.");
  // La fiche s'ouvre en modale à étapes.
  const next = page.getByRole("button", { name: "Suivant" });
  await next.click();
  await page.locator("#trl").selectOption("9");
  await page.locator("#maturityEvidence").fill("Exploitation industrielle continue depuis 2019.");
  await next.click();
  await page.locator("#applications").fill("Revêtements de broyeurs à boulets et de concasseurs.");
  await page.locator("#sector-MINES_METALLURGIE").check();
  await page.locator("#industrialReferences").fill("Trois concentrateurs de cuivre au Pérou (2019-2026).");
  await next.click();
  await page.locator("#patentStatus").selectOption("NONE");
  await page.locator("#licenceConditions").fill("Licence non exclusive, redevance sur le chiffre d'affaires.");
  await expect(page.getByTestId("autosave-status")).toContainText("Brouillon enregistré à", { timeout: 15_000 });
  // Attend que le dernier champ saisi soit enregistre cote serveur avant de recharger.
  await expect
    .poll(
      async () => {
        const res = await page.request.get(`/api/v1/technologies/${technologyId}`);
        return (await res.json()).data?.licenceConditions ?? "";
      },
      { timeout: 15_000 },
    )
    .toContain("redevance");
  // Brouillon retrouve apres rechargement (enregistrement automatique).
  await page.reload();
  await expect(page.locator("#title")).toHaveValue(title, { timeout: 15_000 });
  for (let i = 0; i < 4; i++) await next.click();
  await page.getByRole("button", { name: "Soumettre la fiche" }).click();
  await expect(page.getByText("Fiche soumise").first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Soumise", { exact: true }).first()).toBeVisible();
  await holder.context.close();

  // --- 4. L'administration rapproche la technologie d'un verrou publie et publie le rapport --------
  const admin = await newIsolatedSession(browser);
  await loginViaUi(admin.page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, ROLE_DASHBOARD.ADMIN);
  await admin.page.goto("/admin/technologies");
  await admin.page.getByRole("link", { name: title }).click();
  await admin.page.waitForURL(new RegExp(`/admin/technologies/${technologyId}$`), { timeout: 15_000 });
  await admin.page.locator("#match-problem").selectOption({ index: 1 });
  await admin.page.locator("#match-rationale").fill("Le rechargement laser répond au besoin de pièces d'usure fabriquées localement.");
  await admin.page.getByRole("button", { name: "Rapprocher ce verrou" }).click();
  await expect(admin.page.getByText("Verrou rapproché")).toBeVisible({ timeout: 10_000 });
  await admin.page.locator("#report-summary").fill("Votre technologie correspond à un verrou du secteur minier.");
  await admin.page.getByRole("button", { name: "Publier le rapport d'appariement" }).click();
  await expect(admin.page.getByText("Rapport publié").first()).toBeVisible({ timeout: 10_000 });
  await admin.context.close();

  // --- 5. Le detenteur consulte le rapport d'appariement -------------------------------------------
  const back = await newIsolatedSession(browser);
  await loginViaUi(back.page, user.email, user.password, "/detenteur");
  await back.page.goto(`/detenteur/technologie/${technologyId}`);
  await expect(back.page.getByTestId("match-report-available")).toBeVisible({ timeout: 15_000 });
  await back.page.getByRole("link", { name: "Rapport d'appariement" }).click();
  await expect(back.page.getByTestId("match-report")).toContainText("Votre technologie correspond à un verrou du secteur minier.");
  await expect(back.page.getByTestId("match-card")).toHaveCount(1);
  await back.page.goto("/detenteur/verrous");
  await expect(back.page.getByTestId("match-card").first()).toContainText("Le rechargement laser répond");
  await back.context.close();
});
