import { test, expect } from "@playwright/test";
import { registerAndLogin, loginViaUi, nextRegistrationStep, ROLE_DASHBOARD } from "../support/auth";
import { newIsolatedSession } from "../support/context";
import { createValidatedStudent } from "../support/kyu";
import { makeValidPdf, TEST_PASSWORD, uniqueEmail } from "../support/pdf";
import { invitationLinkFor } from "../support/encadrement";
import { throttle } from "../support/rate-limit";

/**
 * Encadrement des memoires (Parcours 1), de bout en bout :
 * l'etudiant designe un professeur inscrit (recherche par nom) et invite par e-mail un centre de
 * recherche absent de la plateforme ; il ne peut pas soumettre. Le professeur accepte depuis
 * « Demandes d'encadrement ». Le responsable du centre s'inscrit par le lien d'invitation (role
 * impose, centre cree en attente de verification), voit la demande et l'accepte. L'etudiant peut
 * alors soumettre sa candidature.
 */
test("a student picks a supervisor, invites a research centre, both accept, then the student submits", async ({ browser }) => {
  test.setTimeout(360_000);

  // --- 1. Un professeur inscrit (il sera trouve par son nom) ---------------------------------------
  const professor = await newIsolatedSession(browser);
  const professorUser = await registerAndLogin(professor.page, "PROFESSOR", "enc-prof");

  // --- 2. L'etudiant prepare son brouillon ------------------------------------------------------------
  const student = await newIsolatedSession(browser);
  const { email, password } = createValidatedStudent("enc-student");
  await loginViaUi(student.page, email, password, ROLE_DASHBOARD.STUDENT);
  await student.page.goto("/etudiant/candidatures/nouvelle");
  const guichetCard = student.page.locator('main button[type="button"]').filter({ hasText: /./ }).first();
  await expect(guichetCard).toBeVisible({ timeout: 15_000 });
  await guichetCard.click();
  await student.page.waitForURL(/\/etudiant\/candidatures\/[0-9a-f-]{36}$/i, { timeout: 15_000 });

  await student.page.locator("#motivation").fill("Mon memoire porte sur le traitement des eaux d'exhaure.");
  await student.page.locator("#field-university").fill("Universite de Lubumbashi");
  await student.page.locator("#field-faculty").fill("Faculte Polytechnique");
  await student.page.locator("#field-program").fill("Genie minier");
  await student.page.locator("#field-level").selectOption("MASTER");
  await student.page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer: await makeValidPdf("CV de test") });
  await expect(student.page.getByText("cv.pdf")).toBeVisible({ timeout: 15_000 });

  // Encadreur : recherche par nom (jamais d'adresse e-mail affichee).
  await student.page.locator("#supervisor-search").fill(professorUser.fullName);
  const supervisors = student.page.getByRole("listbox", { name: "Encadreurs trouvés" });
  await expect(supervisors).toContainText(professorUser.fullName, { timeout: 15_000 });
  await expect(supervisors).not.toContainText(professorUser.email);
  await supervisors.getByRole("button", { name: new RegExp(professorUser.fullName) }).click();

  // Centre : absent de la plateforme, invite par e-mail.
  const centerEmail = uniqueEmail("enc-centre");
  const centerName = `Laboratoire d'Hydrologie E2E ${Date.now()}`;
  await student.page.locator("#center-search").fill(centerName);
  await expect(student.page.getByRole("listbox", { name: "Centres trouvés" })).toContainText("Aucun centre trouvé", { timeout: 15_000 });
  await student.page.getByRole("button", { name: "Inviter ce centre par e-mail" }).click();
  await student.page.locator("#center-invite-name").fill(centerName);
  await student.page.locator("#center-invite-acronym").fill("LHE");
  await student.page.locator("#center-invite-email").fill(centerEmail);
  await student.page.getByRole("button", { name: "Inviter ce centre", exact: true }).click();

  await student.page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await expect(student.page.getByText("Brouillon enregistré")).toBeVisible({ timeout: 10_000 });
  await expect(student.page.getByTestId("endorsement-supervisor")).toContainText("En attente", { timeout: 15_000 });
  await expect(student.page.getByTestId("endorsement-center")).toContainText(`Invitation enregistrée pour ${centerEmail}`);
  await expect(student.page.getByTestId("submit-blocked")).toContainText("n'a pas encore accepté votre demande");
  await expect(student.page.getByRole("button", { name: "Soumettre ma candidature" })).toBeDisabled();

  // --- 3. Le professeur accepte -------------------------------------------------------------------------
  await professor.page.goto("/professeur/encadrements");
  const request = professor.page.getByTestId("endorsement-request").filter({ hasText: "Test STUDENT" });
  await expect(request).toHaveCount(1, { timeout: 15_000 });
  await request.click();
  await expect(professor.page.getByText("Mon memoire porte sur le traitement des eaux d'exhaure.")).toBeVisible();
  await expect(professor.page.getByText("cv.pdf")).toBeVisible();
  await expect(professor.page.getByTestId("endorsement-decision")).not.toContainText(email);
  await professor.page.locator("#endorsement-comment").fill("Sujet en plein dans mon domaine.");
  await professor.page.getByRole("button", { name: "Accepter" }).click();
  await expect(professor.page.getByText("Réponse enregistrée")).toBeVisible({ timeout: 10_000 });

  // --- 4. Le responsable du centre s'inscrit par le lien d'invitation ----------------------------------
  const centre = await newIsolatedSession(browser);
  const invitationLink = invitationLinkFor(centerEmail);
  await centre.page.goto(invitationLink);
  await expect(centre.page.getByTestId("invitation-banner")).toContainText(centerName, { timeout: 15_000 });
  await expect(centre.page.locator("#role")).toBeDisabled();
  await centre.page.locator("#fullName").fill("Dr. Responsable LHE");
  await centre.page.locator("#email").fill(centerEmail);
  await nextRegistrationStep(centre.page);
  await centre.page.locator("#password").fill(TEST_PASSWORD);
  // Case « J'accepte les Conditions d'utilisation et la Politique de confidentialité » (obligatoire, non pré-cochée).
  await centre.page.locator("#acceptTerms").check();
  await centre.page.locator("#acceptPolicies").check(); // dossier v7.5 : politiques acceptees en ligne
  await throttle("register", 6, 70_000);
  await centre.page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(centre.page.getByText("Votre compte est prêt")).toBeVisible({ timeout: 15_000 });

  await loginViaUi(centre.page, centerEmail, TEST_PASSWORD, "/centre-recherche");
  await expect(centre.page.getByText("Votre centre attend la vérification de l'administration")).toBeVisible({ timeout: 15_000 });
  await centre.page.goto("/centre-recherche/demandes");
  const hosting = centre.page.getByTestId("endorsement-request").filter({ hasText: "Test STUDENT" });
  await expect(hosting).toHaveCount(1, { timeout: 15_000 });
  await hosting.click();
  await expect(centre.page.getByText(professorUser.fullName)).toBeVisible(); // l'encadreur a deja accepte
  await centre.page.getByRole("button", { name: "Accepter" }).click();
  await expect(centre.page.getByText("Réponse enregistrée")).toBeVisible({ timeout: 10_000 });

  // --- 5. L'etudiant peut soumettre ----------------------------------------------------------------------
  await student.page.reload();
  await expect(student.page.getByTestId("endorsement-supervisor")).toContainText("Accepté", { timeout: 15_000 });
  await expect(student.page.getByTestId("endorsement-supervisor")).toContainText("Sujet en plein dans mon domaine.");
  await expect(student.page.getByTestId("endorsement-center")).toContainText("Accepté");
  await student.page.getByRole("button", { name: "Soumettre ma candidature" }).click();
  await expect(student.page.getByText("Candidature soumise")).toBeVisible({ timeout: 15_000 });
  await expect(student.page.getByText("Soumise", { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(student.page.getByTestId("endorsement-summary")).toContainText(centerName);

  // Le lien d'invitation ne sert qu'une fois.
  const anon = await newIsolatedSession(browser);
  await anon.page.goto(invitationLink);
  await expect(anon.page.getByTestId("invitation-invalid")).toBeVisible({ timeout: 15_000 });

  await Promise.all([professor.context.close(), student.context.close(), centre.context.close(), anon.context.close()]);
});
