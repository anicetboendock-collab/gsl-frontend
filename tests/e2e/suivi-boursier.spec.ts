import { test, expect, type Page } from "@playwright/test";
import { djangoShell } from "../support/arbitrage-accounts";
import { sessionWithTokens } from "../support/encadrement";
import { makeValidPdf, uniqueEmail } from "../support/pdf";

/**
 * Suivi et evaluation des boursiers (bourse d'amorcage versee par livrable), de bout en bout :
 * l'administration ouvre le dossier depuis une candidature retenue, fixe la bourse (4 000 USD),
 * repartit les 4 livrables minimaux a parts egales et marque la convention signee ; le boursier
 * depose son plan de recherche ; l'encadreur donne son avis (grille) sans jamais voir de montant ;
 * l'administration verifie la conformite et valide la tranche (dossier v3.1) : la demande de paiement
 * part dans le circuit de la depense (module `finance`, qui doit etre installe) ; l'execution du
 * paiement est simulee par le signal `payment_executed` ; le boursier voit la tranche « payee » et
 * l'attestation de validation dans « Mes documents ». Aucun versement ne se saisit sur la plateforme.
 */

interface Accounts {
  studentName: string;
  admin: { accessToken: string; refreshToken: string };
  student: { accessToken: string; refreshToken: string };
  professor: { accessToken: string; refreshToken: string };
}

const SETUP = `
import json, os, uuid
from django.utils import timezone
from accounts.models import CompanyProfile, User, UserRoleAssignment
from accounts.services import _issue_tokens
from applications.models import Application, ApplicationEndorsement
from guichets.models import Guichet
from problems.models import Problem
from research.models import ResearchCenter, ResearchCenterMember
spec = json.loads(os.environ["E2E_SPEC"])
def user(email, name, role):
    u = User.objects.create(email=email, password_hash="!", full_name=name, status="ACTIVE", email_verified_at=timezone.now())
    UserRoleAssignment.objects.create(user=u, role=role)
    return u
admin = user(spec["admin"], "Admin Suivi E2E", "ADMIN")
student = user(spec["student"], spec["studentName"], "STUDENT")
professor = user(spec["professor"], "Prof. Encadreur E2E", "PROFESSOR")
company_user = user(spec["company"], "Entreprise E2E", "COMPANY")
company = CompanyProfile.objects.create(user=company_user, name="Entreprise Financeuse E2E")
center = ResearchCenter.objects.create(name="Laboratoire E2E " + spec["stamp"], status="ACTIVE")
ResearchCenterMember.objects.create(center=center, user=user(spec["center"], "Centre E2E", "RESEARCH_CENTER"))
guichet = Guichet.objects.filter(status="ACTIVE", is_sensitive=False).order_by("order").first()
problem = Problem.objects.create(company=company, guichet=guichet, title="Verrou E2E " + spec["stamp"], description="d", challenge="c", status="PUBLISHED")
application = Application.objects.create(user=student, guichet=guichet, problem=problem, status="VALIDATED", form_data={},
                                         submitted_at=timezone.now(), decided_at=timezone.now())
now = timezone.now()
ApplicationEndorsement.objects.create(application=application, kind="SUPERVISOR", user=professor, status="ACCEPTED", decided_at=now)
ApplicationEndorsement.objects.create(application=application, kind="RESEARCH_CENTER", research_center=center, status="ACCEPTED", decided_at=now)
def tokens(u):
    access, refresh, _ = _issue_tokens(u, uuid.uuid4(), record_client=False)
    return {"accessToken": access, "refreshToken": refresh}
print("E2E_JSON=" + json.dumps({"admin": tokens(admin), "student": tokens(student), "professor": tokens(professor)}))
`;

function createAccounts(): Accounts {
  const stamp = String(Date.now());
  const studentName = `Boursière E2E ${stamp}`;
  const spec = {
    stamp,
    studentName,
    admin: uniqueEmail("suivi-admin"),
    student: uniqueEmail("suivi-etu"),
    professor: uniqueEmail("suivi-prof"),
    company: uniqueEmail("suivi-entreprise"),
    center: uniqueEmail("suivi-centre"),
  };
  const output = djangoShell(SETUP, { E2E_SPEC: JSON.stringify(spec) });
  const line = output.split("\n").find((l) => l.startsWith("E2E_JSON="));
  if (!line) throw new Error(`Preparation impossible :\n${output}`);
  return { studentName, ...JSON.parse(line.slice("E2E_JSON=".length)) };
}

async function expectNoAmount(page: Page) {
  await expect(page.getByTestId("follow-up-amounts")).toHaveCount(0);
  await expect(page.getByTestId("tranche-1")).toHaveCount(0);
  const text = await page.locator("main").innerText();
  expect(text).not.toMatch(/1\s?000|4\s?000|\$US|USD|Bourse d'amorçage/);
}

test("le Programme suit un boursier, valide la tranche d'un livrable (paiement par le circuit de la dépense) ; l'encadreur ne voit aucun montant", async ({ browser }) => {
  test.setTimeout(240_000);
  const accounts = createAccounts();
  const admin = await sessionWithTokens(browser, accounts.admin);
  const student = await sessionWithTokens(browser, accounts.student);
  const professor = await sessionWithTokens(browser, accounts.professor);

  // --- 1. L'administration ouvre le dossier depuis la candidature retenue -------------------------------------
  await admin.page.goto("/admin/suivi");
  const eligible = admin.page.getByTestId("eligible-applications").locator("li").filter({ hasText: accounts.studentName });
  await expect(eligible).toHaveCount(1, { timeout: 20_000 });
  await eligible.getByRole("button", { name: "Ouvrir le dossier" }).click();
  await admin.page.waitForURL(/\/admin\/suivi\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  await expect(admin.page.getByTestId("follow-up-status")).toHaveText("En préparation", { timeout: 15_000 });
  await expect(admin.page.getByTestId("deliverable-timeline").locator(":scope > li")).toHaveCount(4);

  // Bourse, convention et fichier signe.
  await admin.page.getByTestId("fiche-open").click();
  const fiche = admin.page.getByRole("dialog");
  await fiche.getByRole("button", { name: "Suivant" }).click();
  await fiche.locator("#fu-total").fill("4000");
  await fiche.locator("#fu-conv-ref").fill("CONV-E2E-001");
  await fiche.locator("#fu-conv-date").fill(new Date().toISOString().slice(0, 10));
  await fiche.locator("#fu-conv-file").setInputFiles({ name: "convention.pdf", mimeType: "application/pdf", buffer: await makeValidPdf("Convention E2E") });
  await fiche.getByRole("button", { name: "Suivant" }).click();
  await fiche.getByRole("button", { name: "Enregistrer la fiche" }).click();
  await expect(admin.page.getByText("Fiche enregistrée")).toBeVisible({ timeout: 15_000 });

  // Plan : 4 livrables, repartition a parts egales (1 000 chacun), somme egale au total.
  await admin.page.getByTestId("plan-open").click();
  await expect(admin.page.getByTestId("plan-sum")).toContainText("Écart", { timeout: 10_000 });
  await admin.page.getByRole("button", { name: "Répartir à parts égales" }).click();
  await expect(admin.page.getByTestId("plan-sum")).toContainText("Équilibré");
  await admin.page.getByRole("dialog").getByRole("button", { name: "Enregistrer le plan" }).click();
  await expect(admin.page.getByText("Plan enregistré")).toBeVisible({ timeout: 15_000 });

  // Convention sans validation du tuteur industriel : celle du directeur de memoire suffit.
  await admin.page.getByTestId("fiche-open").click();
  const fiche2 = admin.page.getByRole("dialog");
  await fiche2.getByRole("button", { name: "Suivant" }).click();
  await fiche2.locator("#fu-tutor-validation").uncheck();
  await fiche2.getByRole("button", { name: "Suivant" }).click();
  await fiche2.getByRole("button", { name: "Enregistrer la fiche" }).click();
  await expect(admin.page.getByText("Fiche enregistrée").first()).toBeVisible({ timeout: 15_000 });
  await admin.page.getByRole("button", { name: "Marquer la convention signée" }).click();
  await admin.page.getByRole("dialog").getByRole("button", { name: "Confirmer" }).click();
  await expect(admin.page.getByTestId("follow-up-status")).toHaveText("Convention signée", { timeout: 15_000 });
  await expect(admin.page.getByTestId("tranche-status-1")).toHaveText("En attente");

  // --- 2. Le boursier depose son plan de recherche ---------------------------------------------------------------
  await student.page.goto("/etudiant/suivi");
  await expect(student.page.getByRole("heading", { level: 1, name: "Mon projet et ma bourse" })).toBeVisible({ timeout: 20_000 });
  await expect(student.page.getByTestId("tranche-summary")).toBeVisible();
  // Le depot se fait dans une modale ouverte depuis le livrable.
  await student.page.getByTestId("deposit-open-1").click();
  const deposit = student.page.getByRole("dialog");
  await deposit.getByLabel("Fichier (PDF, Word…)").setInputFiles({ name: "plan-recherche.pdf", mimeType: "application/pdf", buffer: await makeValidPdf("Plan de recherche") });
  await deposit.getByLabel("Note aux évaluateurs (facultatif)").fill("Plan validé avec mon encadreur.");
  await deposit.getByRole("button", { name: "Déposer" }).click();
  await expect(student.page.getByTestId("tranche-status-1")).toBeVisible({ timeout: 15_000 });
  await expect(student.page.getByTestId("deliverable-status-1")).toHaveText("Déposé");
  await expect(student.page.getByTestId("follow-up-status")).toHaveText("En cours");

  // --- 3. L'encadreur donne son avis, sans voir aucun montant --------------------------------------------------------
  await professor.page.goto("/professeur/suivi");
  const item = professor.page.getByTestId("follow-up-item").filter({ hasText: accounts.studentName });
  await expect(item).toHaveCount(1, { timeout: 20_000 });
  await item.click();
  await professor.page.waitForURL(/\/professeur\/suivi\/[0-9a-f-]{36}$/);
  await expect(professor.page.getByTestId("opinion-open-1")).toBeVisible({ timeout: 15_000 });
  await expectNoAmount(professor.page);
  // Avis en modale a deux etapes : notes de la grille, puis commentaire et recommandation.
  await professor.page.getByTestId("opinion-open-1").click();
  const opinion = professor.page.getByRole("dialog");
  for (const label of [/Conformité au plan/, /Qualité scientifique/, /Utilité pour l'entreprise/, /Respect des délais/]) {
    await opinion.getByLabel(label).selectOption("4");
  }
  await opinion.getByRole("button", { name: "Suivant" }).click();
  await opinion.getByLabel("Commentaire").fill("Plan rigoureux, indicateurs mesurables.");
  await opinion.getByLabel("Recommandation").selectOption("VALIDER");
  await opinion.getByRole("button", { name: "Envoyer mon avis" }).click();
  await expect(professor.page.getByText("Avis enregistré")).toBeVisible({ timeout: 15_000 });
  await expect(professor.page.getByTestId("opinion-ENCADREUR")).toBeVisible();

  // --- 4. Controle de conformite : la tranche est validee, la demande de paiement part en finance ------------------
  await admin.page.reload();
  await expect(admin.page.getByTestId("deliverable-status-1")).toHaveText("En évaluation", { timeout: 15_000 });
  await expect(admin.page.getByTestId("payment-form-1")).toHaveCount(0);
  await admin.page.getByTestId("decision-open-1").click();
  const decision = admin.page.getByRole("dialog");
  await decision.getByLabel("Décision").selectOption("VALIDE");
  await decision.getByLabel("Motivation").fill("Plan de recherche conforme au modèle D1.");
  await decision.getByRole("button", { name: "Enregistrer la décision" }).click();
  await expect(admin.page.getByTestId("tranche-status-1")).toHaveText("Validé", { timeout: 15_000 });
  await expect(admin.page.getByTestId("payment-request-1")).toBeVisible();
  // Paiement execute par les fonctions financieres : signal du circuit de la depense.
  djangoShell(
    `
from followup.finance_bridge import on_payment_executed
from followup.models import Deliverable
d = Deliverable.objects.get(follow_up__scholar__full_name=${JSON.stringify(accounts.studentName)}, order=1)
on_payment_executed(origin="FOLLOWUP_TRANCHE", origin_id=d.id, amount=d.tranche_amount, currency=d.follow_up.currency,
                    paid_at=None, reference="E2E-PAIEMENT", payment_request_id=d.payment_request_id)
`,
  );
  await admin.page.reload();
  await expect(admin.page.getByTestId("tranche-status-1")).toContainText("Payé", { timeout: 15_000 });

  // --- 5. Le boursier voit la tranche versee et l'attestation dans « Mes documents » -------------------------------------
  await student.page.reload();
  await expect(student.page.getByTestId("tranche-status-1")).toContainText("Payé", { timeout: 15_000 });
  await expect(student.page.getByTestId("decision-1")).toContainText("Plan de recherche conforme au modèle D1.");
  await expect(student.page.getByTestId("opinion-ENCADREUR")).toBeVisible();
  await student.page.goto("/etudiant/documents");
  await expect(student.page.getByText("Attestation de validation de livrable").first()).toBeVisible({ timeout: 15_000 });
  await expect(student.page.getByText("Convention tripartite signée").first()).toBeVisible();

  // L'encadreur ne voit toujours aucun montant, versement compris.
  await professor.page.reload();
  await expect(professor.page.getByTestId("deliverable-status-1")).toHaveText("Validé", { timeout: 15_000 });
  await expectNoAmount(professor.page);

  await Promise.all([admin, student, professor].map((s) => s.context.close()));
});
