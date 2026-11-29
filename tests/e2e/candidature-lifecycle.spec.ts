import { test, expect } from "@playwright/test";
import { registerAndLogin } from "../support/auth";
import { makeValidPdf } from "../support/pdf";
import { grantEndorsements } from "../support/encadrement";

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

  await page.goto("/etudiant/candidatures/nouvelle");

  // Attend le chargement des cartes de guichets puis clique la premiere.
  const guichetCard = page.locator('main button[type="button"]').filter({ hasText: /./ }).first();
  await expect(guichetCard).toBeVisible({ timeout: 15_000 });
  await guichetCard.click();

  // Regex specifique a un UUID : la page de depart est deja
  // /etudiant/candidatures/nouvelle, qui satisferait aussi un motif generique
  // [^/]+$ et ferait resoudre waitForURL avant meme la navigation reelle.
  await page.waitForURL(/\/etudiant\/candidatures\/[0-9a-f-]{36}$/i, { timeout: 15_000 });
  const candidatureUrl = page.url();

  // Le formulaire dynamique (schema par defaut) doit etre charge : au moins
  // le champ obligatoire "cv" (input file) est present dans le DOM. Le champ
  // est intentionnellement invisible (class="hidden", declenche par un
  // bouton "Choisir un fichier" stylise - voir DynamicFormRenderer) : on
  // verifie sa presence (attached), pas sa visibilite, et setInputFiles
  // fonctionne directement sur un input cache.
  await expect(page.locator('input[type="file"]').first()).toBeAttached({ timeout: 15_000 });

  await page.locator("#motivation").fill("Je souhaite rejoindre ce guichet pour contribuer au programme GCL.");

  // Champs texte par defaut (voir DEFAULT_APPLICATION_FORM_SCHEMA).
  const university = "Universite de Kinshasa";
  await page.locator("#field-university").fill(university);
  await page.locator("#field-faculty").fill("Sciences Informatiques");
  await page.locator("#field-program").fill("Genie Logiciel");
  await page.locator("#field-level").selectOption("LICENCE");
  await page.locator("#field-skills").fill("TypeScript, Node.js");

  // Upload d'un vrai PDF valide pour le champ obligatoire "cv" - c'est le
  // premier input[type=file] du formulaire (ordre du schema : cv puis
  // memoire). Le pipeline serveur reconstruit/valide reellement le PDF donc
  // un buffer factice serait rejete.
  const cvBuffer = await makeValidPdf("CV de test");
  const fileInputs = page.locator('input[type="file"]');
  await fileInputs.first().setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer: cvBuffer });
  await expect(page.getByText("cv.pdf")).toBeVisible({ timeout: 15_000 });

  // Enregistrer le brouillon.
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await expect(page.getByText("Brouillon enregistré")).toBeVisible({ timeout: 10_000 });

  // La persistance survit a un rechargement complet de la page.
  await page.reload();
  await expect(page.locator("#field-university")).toHaveValue(university, { timeout: 15_000 });
  // Apres rechargement, le fichier deja televerse est bien reference (le
  // widget affiche un etat "fichier attache" avec un bouton de suppression),
  // meme si son libelle affiche redevient generique ("Document") plutot que
  // le nom de fichier original - c'est un artefact du composant cote client
  // qui ne recharge pas les metadonnees du document, pas une perte de
  // donnees serveur (voir src/components/forms/dynamic-form-renderer.tsx).
  await expect(page.getByRole("button", { name: "Retirer le fichier" }).first()).toBeVisible();

  // Sans l'accord de l'encadreur et du centre de recherche, la soumission est impossible.
  await expect(page.getByTestId("submit-blocked")).toContainText("Choisissez l'encadreur de votre mémoire.");
  await expect(page.getByRole("button", { name: "Soumettre ma candidature" })).toBeDisabled();
  grantEndorsements(candidatureUrl.split("/").pop()!);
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
  await expect(page.getByRole("button", { name: "Enregistrer le brouillon" })).not.toBeVisible();
  await expect(page.getByText(university)).toBeVisible();
  await expect(page.getByText("cv.pdf")).toBeVisible(); // documents joints, nom reel du fichier

  expect(page.url()).toBe(candidatureUrl);
});
