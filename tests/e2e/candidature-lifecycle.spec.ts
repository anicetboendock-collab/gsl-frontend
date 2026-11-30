import { test, expect } from "@playwright/test";
import { registerAndLogin } from "../support/auth";
import { makeValidPdf } from "../support/pdf";
import { grantEndorsements } from "../support/encadrement";
import { createCandidatureOnFirstGuichet, fillDraftSteps, reopenDraft, saveDraft } from "../support/candidature";

/**
 * Cycle de vie complet d'une candidature etudiante : creation via le
 * selecteur de guichet, remplissage du formulaire dynamique (y compris
 * upload d'un vrai PDF pour le champ obligatoire `cv`), enregistrement en
 * brouillon, persistance apres rechargement, puis soumission. La soumission attend l'accord de
 * l'encadreur et du centre de recherche (Parcours 1, couvert de bout en bout par encadrement.spec.ts) :
 * ici les accords sont accordes directement en base.
 */
test("student can draft, persist, and submit a candidature", async ({ page }) => {
  // Le throttling volontaire de tests/support/rate-limit.ts (pour respecter
  // le rate limiting anonyme reel de /api/v1/auth/{register,login}, 5/60s/IP)
  // peut inserer une attente allant jusqu'a ~65s avant un appel - au dela du
  // timeout par defaut (30s, playwright.config.ts) qu'on ne modifie pas.
  test.setTimeout(180_000);

  await registerAndLogin(page, "STUDENT", "candidature");

  // Creation via la modale « Nouvelle candidature » ; la modale de saisie du brouillon s'ouvre d'elle-meme.
  const applicationId = await createCandidatureOnFirstGuichet(page);
  const candidatureUrl = page.url().split("?")[0]!;

  const university = "Universite de Kinshasa";
  const cvBuffer = await makeValidPdf("CV de test");
  await fillDraftSteps(page, {
    fields: {
      motivation: "Je souhaite rejoindre ce guichet pour contribuer au programme GCL.",
      "field-university": university,
      "field-faculty": "Sciences Informatiques",
      "field-program": "Genie Logiciel",
      "field-level": "LICENCE",
      "field-skills": "TypeScript, Node.js",
    },
    cv: { name: "cv.pdf", mimeType: "application/pdf", buffer: cvBuffer },
  });
  await saveDraft(page);

  // La persistance survit a un rechargement complet : le CV obligatoire est coche dans la liste des pieces.
  await page.reload();
  await expect(page.getByTestId("document-cv")).toContainText("Joint", { timeout: 15_000 });
  await expect(page.getByTestId("document-memoire")).toContainText("Facultatif");
  await reopenDraft(page);
  await expect(page.locator("#field-university")).toHaveValue(university, { timeout: 15_000 });
  await page.keyboard.press("Escape");

  // Le controle de completude passe (CV joint) ; seul l'accord de l'encadrement bloque encore.
  await expect(page.getByTestId("submit-incomplete")).toHaveCount(0);
  // Sans l'accord de l'encadreur et du centre de recherche, la soumission est impossible.
  await expect(page.getByTestId("submit-blocked")).toContainText("Choisissez l'encadreur de votre mémoire.");
  await expect(page.getByRole("button", { name: "Soumettre ma candidature" })).toBeDisabled();
  grantEndorsements(applicationId);
  await page.reload();
  await expect(page.getByTestId("endorsement-supervisor")).toContainText("Accepté", { timeout: 15_000 });
  await expect(page.getByTestId("endorsement-center")).toContainText("Accepté");
  await expect(page.getByTestId("submit-blocked")).toHaveCount(0);

  // Soumission de la candidature.
  await page.getByRole("button", { name: "Soumettre ma candidature" }).click();
  await expect(page.getByText("Candidature soumise")).toBeVisible({ timeout: 15_000 });

  // L'UI reflete l'etat non editable : le formulaire de brouillon disparait
  // au profit d'un resume en lecture seule avec le statut "Soumise".
  await expect(page.getByText("Soumise", { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("button", { name: "Soumettre ma candidature" })).not.toBeVisible();
  await expect(page.getByRole("button", { name: "Compléter ma candidature" })).not.toBeVisible();
  // Cycle de revue visible (soumise -> en revue -> decision) et message de statut.
  await expect(page.getByTestId("review-timeline")).toContainText("En revue");
  await expect(page.getByTestId("decision-panel")).toContainText("Candidature soumise");
  await expect(page.getByText(university)).toBeVisible();
  await expect(page.getByText("cv.pdf")).toBeVisible(); // documents joints, nom reel du fichier

  expect(page.url().split("?")[0]).toBe(candidatureUrl);
});
