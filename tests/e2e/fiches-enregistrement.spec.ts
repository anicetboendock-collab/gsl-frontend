import { test, expect, type Page } from "@playwright/test";
import { loginViaUi, makeTestUser, nextRegistrationStep, acceptTermsOnRegistration, ADMIN_CREDENTIALS } from "../support/auth";
import { newIsolatedSession } from "../support/context";
import { makeValidPdf } from "../support/pdf";
import { throttle } from "../support/rate-limit";
import { ficheDialog, goToFicheField, goToFicheStep } from "../support/fiche";

/**
 * Fiches d'enregistrement des profils : un chercheur independant s'inscrit (profil preselectionne par
 * le lien « Chercheurs indépendants »), complete sa fiche FE-GCL-ETUDIANT-2026 dans « Ma fiche
 * d'enregistrement » (enregistrement automatique, pieces, declarations, signature), la soumet ; un
 * administrateur l'examine dans /admin/fiches-enregistrement et la declare « Recevable » ; le
 * chercheur voit la decision.
 *
 * La fiche s'ouvre d'elle-meme en modale a etapes (« Suivant » / « Precedent », validation par etape) :
 * voir `tests/support/fiche.ts`.
 */

type Field = {
  name: string;
  type: string;
  options: { value: string; precision: boolean }[];
  rows: { name: string; input: string }[];
  columns: { name: string; options: { value: string }[] }[];
  minimum: number | null;
  linked: boolean;
};

/** Reponses completes, comme `registration.testing.sample_answers` (cases « Non » si possible). */
function answersFor(sections: { fields: Field[] }[], readonly: string[]): Record<string, unknown> {
  const answers: Record<string, unknown> = {};
  for (const field of sections.flatMap((s) => s.fields)) {
    // Nom du compte conserve (il sert a retrouver la fiche) ; case « aucun sujet » laissee decochee.
    if (readonly.includes(field.name) || field.name === "sans_sujet" || field.name === "nom_prenom") continue;
    switch (field.type) {
      case "checkbox":
        answers[field.name] = true;
        break;
      case "choice": {
        const values = field.options.map((o) => o.value);
        answers[field.name] = values.includes("NON") ? "NON" : (field.options.find((o) => !o.precision) ?? field.options[0])?.value;
        break;
      }
      case "multi":
        answers[field.name] = [field.options[0]?.value];
        break;
      case "number":
        answers[field.name] = (field.minimum ?? 0) >= 1900 ? 2005 : 2;
        break;
      case "date":
        answers[field.name] = "1994-09-12";
        break;
      case "email":
        answers[field.name] = "contact@exemple.cd";
        break;
      case "phone":
        answers[field.name] = "+243812345678";
        break;
      case "matrix":
        answers[field.name] = Object.fromEntries(field.rows.map((r) => [r.name, Object.fromEntries(field.columns.map((c) => [c.name, c.options[0]?.value]))]));
        break;
      case "table":
        answers[field.name] = Object.fromEntries(field.rows.map((r) => [r.name, r.input === "number" ? 3 : "En cours de structuration"]));
        break;
      default:
        answers[field.name] = `Réponse E2E (${field.name})`;
    }
  }
  return answers;
}

async function uploadPiece(page: Page, slot: string) {
  await page.getByTestId(`fiche-file-${slot}`).setInputFiles({
    name: `${slot}.pdf`,
    mimeType: "application/pdf",
    buffer: await makeValidPdf(`Pièce ${slot}`),
  });
  await expect(page.locator(`#fiche-doc-${slot}`).getByText(`${slot}.pdf`)).toBeVisible({ timeout: 20_000 });
}

test("chercheur indépendant : fiche FE-GCL-ETUDIANT-2026 remplie, soumise puis déclarée recevable", async ({ browser }) => {
  test.setTimeout(360_000);
  const researcher = await newIsolatedSession(browser);
  const { page } = researcher;
  const user = makeTestUser("RESEARCHER", "fiche-chercheur");

  // --- 1. Inscription legere : profil preselectionne, fiche annoncee ------------------------------
  await page.goto("/inscription?profil=chercheur-independant");
  await expect(page.locator("#role")).toHaveValue("RESEARCHER");
  await expect(page.getByText("vous compléterez votre fiche d'enregistrement FE-GCL-ETUDIANT-2026 dans votre espace")).toBeVisible();
  await nextRegistrationStep(page);
  await page.locator("#fullName").fill(user.fullName);
  await page.locator("#email").fill(user.email);
  await page.locator("#phone").fill("+243812345678");
  await nextRegistrationStep(page);
  await page.locator("#password").fill(user.password);
  await acceptTermsOnRegistration(page);
  await throttle("register", 6, 70_000);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText("Vérifiez votre boîte mail")).toBeVisible({ timeout: 15_000 });
  await loginViaUi(page, user.email, user.password, "/chercheur");

  // --- 2. Le menu de l'espace mene a la fiche des la premiere connexion (le message court
  // « Compléter ma fiche d'enregistrement » ne remplace le message de bienvenue qu'aux connexions suivantes).
  await expect(page.getByRole("link", { name: "Ma fiche d'enregistrement" }).first()).toHaveAttribute(
    "href",
    "/chercheur/fiche-enregistrement",
    { timeout: 15_000 },
  );
  await page.goto("/chercheur/fiche-enregistrement");
  await expect(page.getByTestId("fiche-form-code")).toHaveText("FE-GCL-ETUDIANT-2026");
  await expect(page.getByText("Confidentialité et utilisation des données")).toBeVisible();
  await expect(page.getByText("ENCADRÉ DE VÉRIFICATION")).toHaveCount(0);
  // Statut de la section 1 : celui du compte (chercheur independant), non modifiable.
  const independent = page.locator("#fiche-statut_candidat-INDEPENDANT");
  await expect(independent).toBeChecked();
  await expect(independent).toBeDisabled();

  // --- 3. Reponses par l'API de la session (memes regles que le formulaire) : la validation par etape
  // de la modale refuse « Suivant » tant qu'une rubrique obligatoire de l'etape manque. -------------------
  await expect(ficheDialog(page)).toBeVisible({ timeout: 15_000 });
  const state = await (await page.request.get("/api/v1/fiches-enregistrement/etudiant")).json();
  const answers = answersFor(state.data.definition.sections, state.data.fiche.readonlyFields);
  Object.assign(answers, {
    statut_academique: "DIPLOME",
    statut_academique_precision: "Master en chimie, 2019",
    majorite: "MAJEUR",
    filiere: "Chimie des procédés",
  });
  const saved = await page.request.patch("/api/v1/fiches-enregistrement/etudiant", { data: { answers } });
  expect(saved.ok()).toBeTruthy();
  await page.reload();

  // Saisie dans le formulaire (etape de la section concernee) : enregistrement automatique du brouillon.
  const filiere = page.locator("#fiche-filiere");
  await goToFicheField(page, filiere);
  await expect(filiere).toHaveValue("Chimie des procédés");
  await filiere.fill("Chimie");
  await filiere.fill("Chimie des procédés");
  await filiere.blur();
  await expect(page.getByTestId("fiche-autosave")).toContainText("Brouillon enregistré à", { timeout: 15_000 });

  // --- 4. Soumission refusee tant que pieces, declarations et signature manquent ---------------------
  const dialog = ficheDialog(page);
  await goToFicheStep(page, "Pièces");
  await dialog.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByTestId("fiche-missing")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("fiche-missing")).toContainText("Curriculum vitae");

  for (const slot of ["carte_ou_diplome", "releve_notes", "cv", "lettre_motivation", "recommandation_professeur", "recommandation_seconde"]) {
    await uploadPiece(page, slot);
  }
  await dialog.getByRole("button", { name: "Suivant" }).click();
  await goToFicheStep(page, "Déclarations");
  for (const declaration of ["decl_devise", "decl_disponibilite", "decl_honneur", "decl_verification", "decl_donnees"]) {
    const box = page.locator(`#fiche-${declaration}`);
    await expect(box).not.toBeChecked(); // jamais pre-cochee
    await box.check();
  }
  await page.locator("#fiche-signatory_name").fill(user.fullName);
  await page.locator("#fiche-signatory_name").blur();
  await expect(page.getByText("Toutes les rubriques obligatoires sont renseignées")).toBeVisible({ timeout: 15_000 });

  await dialog.getByRole("button", { name: "Soumettre ma fiche" }).click();
  await expect(page.getByTestId("fiche-status")).toHaveText("Soumise, en cours d'examen", { timeout: 15_000 });
  const decisionPanel = page.getByTestId("fiche-decision");
  await expect(decisionPanel).toContainText(/Dossier n° FE-ETU-\d{4}-\d{6}/);
  const reference = ((await decisionPanel.textContent()) ?? "").match(/FE-ETU-\d{4}-\d{6}/)?.[0] ?? "";

  // --- 5. Examen par l'administration : Cadre reserve a GCL, decision « Recevable » ------------------
  const admin = await newIsolatedSession(browser);
  await loginViaUi(admin.page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, "/admin");
  await admin.page.goto("/admin/fiches-enregistrement");
  await admin.page.locator("#fiche-filter-kind").selectOption("ETUDIANT");
  await admin.page.locator("#fiche-filter-q").fill(reference);
  const table = admin.page.getByTestId("admin-fiches-table");
  await expect(table).toContainText(user.fullName, { timeout: 15_000 });
  await table.getByRole("link", { name: new RegExp(user.fullName) }).click();
  const detail = admin.page.getByTestId("admin-fiche-detail");
  await expect(detail).toContainText("FE-GCL-ETUDIANT-2026");
  await expect(detail).toContainText("Chimie des procédés");
  await expect(detail).toContainText("cv.pdf");
  await admin.page.getByTestId("fiche-review-open").click();
  const review = admin.page.getByRole("dialog");
  await review.locator("#decision-RECEVABLE").check();
  await review.getByRole("button", { name: "Suivant" }).click();
  await review.locator("#fiche-review-filiere_confirmee").fill("Chimie / Environnement");
  await review.locator("#fiche-review-jalon-J1").check();
  await review.getByRole("button", { name: "Suivant" }).click();
  await review.locator("#review-follow-up").fill("Orientation vers un binôme Ingénierie / Mines.");
  await review.locator("#review-message").fill("Bienvenue dans la Voie Recherche.");
  await review.getByRole("button", { name: "Enregistrer la décision" }).click();
  await expect(admin.page.getByTestId("fiche-review")).toContainText("Historique des décisions", { timeout: 15_000 });
  await expect(detail.getByText("Recevable").first()).toBeVisible();

  // --- 6. Le candidat voit la decision, le message et son jalon, jamais le cadre interne -----------------
  await page.reload();
  await expect(page.getByTestId("fiche-status")).toHaveText("Recevable", { timeout: 15_000 });
  await expect(decisionPanel).toContainText("Recevabilité : Recevable");
  await expect(decisionPanel).toContainText("Bienvenue dans la Voie Recherche.");
  await expect(decisionPanel).toContainText("J1 (dépôt du sujet)");
  await expect(page.getByText("Orientation vers un binôme Ingénierie / Mines.")).toHaveCount(0);

  await admin.context.close();
  await researcher.context.close();
});
