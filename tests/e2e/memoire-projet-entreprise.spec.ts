import { test, expect, type Page } from "@playwright/test";
import { registerAndLogin, loginViaUi, ADMIN_CREDENTIALS, ROLE_DASHBOARD } from "../support/auth";
import { newIsolatedSession, BASE_URL } from "../support/context";
import { createValidatedStudent } from "../support/kyu";
import { makeValidPdf } from "../support/pdf";
import { createResearchCenterAccount, sessionWithTokens } from "../support/encadrement";

/**
 * Programme « Mémoire-Projet d'Entreprise », de bout en bout et a travers trois sessions :
 * l'entreprise publie une problematique, l'administrateur la publie, l'etudiant la decouvre dans
 * « Problematiques », propose son memoire dessus (candidature pre-remplie), designe son encadreur et
 * son centre de recherche, qui acceptent chacun depuis leur espace, puis la soumet ;
 * l'administrateur la valide ; l'entreprise voit l'etudiant dans « Candidats retenus » et recoit
 * la notification. Les sessions entreprise et administrateur restent ouvertes pour limiter les
 * connexions (5/min/IP, voir tests/support/rate-limit.ts).
 */

/** L'encadreur ou le centre ouvre la demande recue pour `candidate` et l'accepte. */
async function acceptRequest(page: Page, listPath: string, candidate: string) {
  await page.goto(listPath);
  const card = page.getByTestId("endorsement-request").filter({ hasText: candidate });
  await expect(card).toHaveCount(1, { timeout: 15_000 });
  await card.click();
  await page.locator("#endorsement-comment").fill("D'accord pour travailler sur ce mémoire.");
  await page.getByRole("button", { name: "Accepter" }).click();
  await expect(page.getByText("Réponse enregistrée")).toBeVisible({ timeout: 10_000 });
}

async function decide(page: Page, decision: string) {
  await page.getByRole("button", { name: "Prendre une décision" }).click();
  await page.locator("#decision").selectOption(decision);
  await page.locator("#comment, #decisionComment").fill("Décision prise après relecture (e2e).");
  await page.getByRole("button", { name: "Enregistrer la décision" }).click();
  await expect(page.getByText("Décision enregistrée")).toBeVisible({ timeout: 10_000 });
}

test("a student proposes his thesis on a published company problem, and the company sees him once validated", async ({
  browser,
}) => {
  test.setTimeout(300_000);

  // --- 1. L'entreprise soumet une problematique publique -------------------------------------------
  const company = await newIsolatedSession(browser);
  await registerAndLogin(company.page, "COMPANY", "mpe-company");
  await company.page.goto("/entreprise/problematiques/nouvelle");
  const title = `Maintenance predictive E2E ${Date.now()}`;
  await company.page.locator("#guichetId").selectOption({ index: 1 });
  await company.page.locator("#title").fill(title);
  await company.page
    .locator("#description")
    .fill("Nos concasseurs primaires tombent en panne sans signe avant-coureur exploitable par l'equipe de maintenance.");
  await company.page
    .locator("#challenge")
    .fill("Predire les pannes a partir des vibrations et temperatures relevees sur les equipements critiques.");
  await company.page.getByRole("button", { name: "Suivant" }).click();
  await company.page.getByRole("button", { name: "Suivant" }).click();
  await company.page.getByRole("button", { name: "Publier la problématique" }).click();
  await company.page.waitForURL(/\/entreprise\/problematiques\/[0-9a-f-]{36}$/i, { timeout: 15_000 });
  const problemUrl = company.page.url();
  const problemId = problemUrl.split("/").pop()!;
  // Pas encore publiee : section presente, sans candidat.
  await expect(company.page.getByTestId("retained-candidates")).toContainText("Aucun candidat retenu", { timeout: 15_000 });

  // --- 2. L'administrateur publie la problematique -------------------------------------------------
  const admin = await newIsolatedSession(browser);
  await loginViaUi(admin.page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, ROLE_DASHBOARD.ADMIN);
  await admin.page.goto(`/admin/problematiques/${problemId}`);
  await expect(admin.page.getByText(title)).toBeVisible({ timeout: 15_000 });
  await decide(admin.page, "PUBLISHED");

  // --- 2 bis. Encadreur (professeur inscrit) et centre de recherche verifie ------------------------
  const professor = await newIsolatedSession(browser);
  const professorUser = await registerAndLogin(professor.page, "PROFESSOR", "mpe-prof");
  const center = createResearchCenterAccount("mpe-centre");

  // --- 3. L'etudiant la decouvre dans « Problematiques » et propose son memoire --------------------
  const student = await newIsolatedSession(browser);
  const { email, password } = createValidatedStudent("mpe-student");
  await loginViaUi(student.page, email, password, ROLE_DASHBOARD.STUDENT);
  await student.page.getByRole("link", { name: "Problématiques", exact: true }).first().click();
  await student.page.waitForURL(/\/etudiant\/problematiques$/, { timeout: 15_000 });
  await student.page.locator("#problem-search").fill(title);
  const card = student.page.getByTestId("problem-card").filter({ hasText: title });
  await expect(card).toHaveCount(1, { timeout: 15_000 });
  await card.click();
  await student.page.waitForURL(new RegExp(`/etudiant/problematiques/${problemId}$`), { timeout: 15_000 });
  await expect(student.page.getByRole("heading", { name: title })).toBeVisible();
  await expect(student.page.getByText("Le défi à résoudre")).toBeVisible();

  await student.page.getByRole("link", { name: "Proposer mon mémoire sur cette problématique" }).click();
  await student.page.waitForURL(new RegExp(`/etudiant/candidatures/nouvelle\\?problematique=${problemId}$`));
  const summary = student.page.getByTestId("problem-summary");
  await expect(summary).toContainText(title, { timeout: 15_000 });
  await expect(summary).toContainText("Guichet :");
  await student.page.getByRole("button", { name: "Créer ma candidature" }).click();
  await student.page.waitForURL(/\/etudiant\/candidatures\/[0-9a-f-]{36}$/i, { timeout: 15_000 });
  const applicationId = student.page.url().split("/").pop()!;

  await expect(student.page.getByTestId("linked-problem")).toContainText(title, { timeout: 15_000 });
  await expect(student.page.locator("#problemId")).toHaveValue(problemId);
  await student.page.locator("#motivation").fill("Mon memoire de master modelise la maintenance predictive des concasseurs.");
  await student.page.locator("#field-university").fill("Universite de Lubumbashi");
  await student.page.locator("#field-faculty").fill("Faculte Polytechnique");
  await student.page.locator("#field-program").fill("Genie minier");
  await student.page.locator("#field-level").selectOption("MASTER");
  await student.page.locator("#field-skills").fill("Analyse vibratoire, Python");
  await student.page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer: await makeValidPdf("CV de test") });
  await expect(student.page.getByText("cv.pdf")).toBeVisible({ timeout: 15_000 });

  // Encadrement : l'etudiant designe son encadreur et son centre, puis enregistre (les demandes partent).
  await student.page.locator("#supervisor-search").fill(professorUser.fullName);
  await student.page
    .getByRole("listbox", { name: "Encadreurs trouvés" })
    .getByRole("button", { name: new RegExp(professorUser.fullName) })
    .click();
  await student.page.locator("#center-search").fill(center.centerName);
  await student.page.getByRole("listbox", { name: "Centres trouvés" }).getByRole("button", { name: new RegExp(center.centerName) }).click();
  await student.page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await expect(student.page.getByText("Brouillon enregistré")).toBeVisible({ timeout: 10_000 });
  await expect(student.page.getByTestId("endorsement-supervisor")).toContainText("En attente", { timeout: 15_000 });
  await expect(student.page.getByRole("button", { name: "Soumettre ma candidature" })).toBeDisabled();

  await acceptRequest(professor.page, "/professeur/encadrements", "Test STUDENT");
  const centerSession = await sessionWithTokens(browser, center);
  await acceptRequest(centerSession.page, "/centre-recherche/demandes", "Test STUDENT");

  await student.page.reload();
  await expect(student.page.getByTestId("endorsement-supervisor")).toContainText("Accepté", { timeout: 15_000 });
  await expect(student.page.getByTestId("endorsement-center")).toContainText("Accepté");
  await student.page.getByRole("button", { name: "Soumettre ma candidature" }).click();
  await expect(student.page.getByText("Candidature soumise")).toBeVisible({ timeout: 15_000 });
  await expect(student.page.getByText("Soumise", { exact: true })).toBeVisible({ timeout: 10_000 });

  // La liste des candidatures affiche la problematique visee.
  await student.page.goto("/etudiant/candidatures");
  await expect(student.page.getByText(title)).toBeVisible({ timeout: 15_000 });
  // Une seconde candidature sur la meme problematique est refusee : la page renvoie vers la premiere.
  await student.page.goto(`/etudiant/problematiques/${problemId}`);
  await expect(student.page.getByRole("link", { name: /Voir ma candidature/ })).toBeVisible({ timeout: 15_000 });

  // --- 4. L'administrateur voit la problematique dans la file et valide ----------------------------
  await admin.page.goto("/admin/candidatures");
  await expect(admin.page.getByRole("link", { name: new RegExp(title) })).toBeVisible({ timeout: 15_000 });
  await admin.page.goto(`/admin/candidatures/${applicationId}`);
  await expect(admin.page.getByRole("link", { name: "Ouvrir la problématique" })).toHaveAttribute(
    "href",
    `/admin/problematiques/${problemId}`,
  );
  await decide(admin.page, "VALIDATED");

  // --- 5. L'entreprise voit l'etudiant dans « Candidats retenus » et a ete notifiee ----------------
  await company.page.goto(problemUrl);
  const retained = company.page.getByTestId("retained-candidates");
  await expect(retained).toContainText("Test STUDENT", { timeout: 15_000 });
  await expect(retained).toContainText("Mon memoire de master modelise la maintenance predictive");
  await expect(retained).not.toContainText(email); // jamais les coordonnees

  // Notification (in-app + email) : creee par le worker Celery, on l'attend.
  await expect
    .poll(
      async () => {
        const res = await company.page.request.get(`${BASE_URL}/api/v1/notifications`);
        const body = await res.json();
        const items: { title: string; body: string }[] = Array.isArray(body.data) ? body.data : (body.data?.items ?? []);
        return items.some((n) => n.title === "Un candidat retenu pour votre problématique" && n.body.includes(title));
      },
      { timeout: 30_000 },
    )
    .toBe(true);

  await Promise.all([
    company.context.close(),
    admin.context.close(),
    student.context.close(),
    professor.context.close(),
    centerSession.context.close(),
  ]);
});

test("admin adds a public guichet resource, anyone downloads it, then admin removes it", async ({ browser }) => {
  test.setTimeout(180_000);
  const admin = await newIsolatedSession(browser);
  await loginViaUi(admin.page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, ROLE_DASHBOARD.ADMIN);

  // Premier guichet public : son slug et son identifiant viennent de l'API publique.
  const anon = await newIsolatedSession(browser);
  const guichets = (await (await anon.page.request.get(`${BASE_URL}/api/v1/guichets`)).json()).data as {
    id: string;
    slug: string;
  }[];
  const guichet = guichets[0]!;

  await admin.page.goto(`/admin/guichets/${guichet.id}`);
  const section = admin.page.getByTestId("guichet-resources-admin");
  await expect(section).toBeVisible({ timeout: 15_000 });
  const resourceTitle = `Modele de note E2E ${Date.now()}`;
  // Le formulaire d'ajout s'ouvre en modale (hors de la section) depuis le bouton « Ajouter une ressource ».
  await section.getByRole("button", { name: "Ajouter une ressource" }).click();
  const dialog = admin.page.getByRole("dialog");
  await dialog.locator("#resource-title").fill(resourceTitle);
  await dialog
    .locator("#resource-file")
    .setInputFiles({ name: "modele-note.pdf", mimeType: "application/pdf", buffer: await makeValidPdf("Modele de note") });
  await dialog.getByRole("button", { name: "Ajouter la ressource" }).click();
  await expect(admin.page.getByText("Ressource ajoutée")).toBeVisible({ timeout: 15_000 });
  await expect(section.getByText(resourceTitle)).toBeVisible();

  // Page publique : la ressource devient un lien de telechargement des que l'analyse antivirale est passee.
  const link = anon.page.getByRole("link", { name: new RegExp(resourceTitle) });
  await expect
    .poll(
      async () => {
        await anon.page.goto(`/guichets/${guichet.slug}`);
        return link.count();
      },
      { timeout: 60_000, intervals: [2_000] },
    )
    .toBe(1);
  await expect(link).toContainText("PDF");
  const href = await link.getAttribute("href");
  expect(href).toMatch(/\/api\/v1\/guichets\/[0-9a-f-]{36}\/ressources\/[0-9a-f-]{36}\/telechargement$/);
  const download = await anon.page.request.get(`${BASE_URL}${href}`);
  expect(download.status()).toBe(200);
  expect(download.headers()["content-type"]).toBe("application/pdf");
  expect(download.headers()["content-disposition"]).toContain("attachment");
  expect(download.headers()["x-content-type-options"]).toBe("nosniff");
  expect((await download.body()).subarray(0, 4).toString()).toBe("%PDF");

  // Retrait par l'administrateur : la ressource disparait et le lien public ne repond plus.
  await admin.page.getByRole("button", { name: `Retirer la ressource ${resourceTitle}` }).click();
  await admin.page.getByRole("button", { name: "Confirmer le retrait" }).click();
  await expect(admin.page.getByText("Ressource retirée")).toBeVisible({ timeout: 10_000 });
  await expect(section.getByText(resourceTitle)).toHaveCount(0);
  expect((await anon.page.request.get(`${BASE_URL}${href}`)).status()).toBe(404);
  await anon.page.goto(`/guichets/${guichet.slug}`);
  await expect(anon.page.getByText(resourceTitle)).toHaveCount(0);

  await Promise.all([admin.context.close(), anon.context.close()]);
});
