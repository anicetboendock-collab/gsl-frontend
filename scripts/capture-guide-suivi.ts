/**
 * Captures du guide utilisateur pour le suivi des boursiers (bourse versee par livrable, commit
 * bdc532b) : chapitre « Suivi des boursiers et versement de la bourse par livrable ».
 *
 *   E2E_BASE_URL=http://localhost:3000 npx tsx scripts/capture-guide-suivi.ts
 *
 * Deux dossiers :
 * - celui du jeu de demonstration (Chantal Ilunga, backend/core/demo/followup_seed.py) : ecrans
 *   d'etat de chaque acteur ; il n'est jamais modifie (les formulaires d'avis et de decision y sont
 *   remplis pour la capture, jamais envoyes), pour rester presentable en demonstration ;
 * - celui de Grace Kalala, retenue au parcours 1 (Virunga Energie, Prof. Albert Mbaya,
 *   LHA-UNIKIN) : ouvert et conduit pour de vrai par l'interface (fiche, plan, convention, depot,
 *   avis, decision ; depuis le dossier v3.1, le paiement de la tranche passe par le circuit de la depense,
 *   conduit par scripts/capture-guide-v31.ts). Bourse de demonstration, montants fictifs.
 *
 * Re-executable sans doublon : chaque etape verifie d'abord l'etat du dossier en base ; une etape
 * deja faite n'est pas rejouee et sa capture « pendant la saisie » est conservee.
 */
import { chromium, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { ADMIN, captured, cardByTitle, djangoShell, goto, loadTestIds, sessionFor, shoot, BASE_URL } from "./guide-capture-lib";

const CHANTAL = "chantal.ilunga@etu.unikin.ac.cd";
const GRACE = "grace.kalala@etu.unikin.ac.cd";
const PROFESSOR = "albert.mbaya@unikin.ac.cd";
const LAB = "ler.unikin@recherche.demo.cd";
const AGROCONGO = "contact@agrocongo-transformation.cd";
const VIRUNGA = "contact@virunga-energie.cd";
const GRACE_PROBLEM = "Prévision des crues et protection de la prise d'eau";

const GRACE_FILE = {
  title: "Prévision des crues de la rivière et protection de la prise d'eau de la micro-centrale (démonstration)",
  objective:
    "Mettre en service un modèle de prévision des crues à 48 heures pour la prise d'eau de la micro-centrale de Virunga Énergie, " +
    "avec une alerte automatique avant toute crue susceptible d'endommager la grille. Montants de la bourse : fictifs, de démonstration.",
  total: "3600",
  reference: "DEMO-CONV-2026-002",
  tutor: "Ingénieur d'exploitation de Virunga Énergie",
};

function py<T>(code: string): T {
  const out = djangoShell(`import json\n${code}\nprint("JSON=" + json.dumps(result, default=str))`);
  const line = out.split("\n").find((l) => l.startsWith("JSON="));
  if (!line) throw new Error(`Sortie inattendue :\n${out}`);
  return JSON.parse(line.slice(5)) as T;
}

interface State {
  application: string | null;
  followUp: string | null;
  status: string | null;
  total: string | null;
  signed: boolean;
  deliverables: { order: number; status: string; versions: number; opinions: string[]; decisions: number; payments: number }[];
}

function graceState(): State {
  return py<State>(`
from applications.models import Application
from followup.models import FollowUp
a = Application.objects.filter(user__email=${JSON.stringify(GRACE)}, status="VALIDATED", problem__title__startswith=${JSON.stringify(GRACE_PROBLEM)}).first()
f = FollowUp.objects.filter(application=a).first() if a else None
result = {"application": str(a.id) if a else None, "followUp": str(f.id) if f else None, "status": f.status if f else None,
  "total": str(f.total_amount) if f and f.total_amount else None, "signed": bool(f and f.convention_document_id and f.status != "EN_PREPARATION"),
  "deliverables": [{"order": d.order, "status": d.status, "versions": d.versions.count(),
     "opinions": [o.role for v in d.versions.all() for o in v.opinions.all()],
     "decisions": sum(v.decisions.count() for v in d.versions.all()), "payments": d.payments.count()} for d in f.deliverables.order_by("order")] if f else []}
`);
}

function chantal(): { followUp: string; application: string } {
  return py(`
from followup.models import FollowUp
f = FollowUp.objects.get(scholar__email=${JSON.stringify(CHANTAL)}, convention_reference="DEMO-CONV-2026-001")
result = {"followUp": str(f.id), "application": str(f.application_id)}
`);
}

async function pdf(title: string, lines: string[]): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  page.drawText(title, { x: 60, y: 770, size: 16, font: bold });
  lines.forEach((line, i) => page.drawText(line, { x: 60, y: 730 - i * 18, size: 11, font }));
  page.drawText("Document fictif de démonstration.", { x: 60, y: 120, size: 9, font });
  return Buffer.from(await doc.save());
}

async function wait(page: Page, ms = 1500) {
  await page.waitForTimeout(ms);
}

async function main() {
  loadTestIds();
  const browser = await chromium.launch();
  const demo = chantal();
  let state = graceState();
  if (!state.application) throw new Error("Candidature retenue de Grace Kalala (parcours 1) introuvable");

  console.log("== Administration : vue d'ensemble, grille, dossier de demonstration ==");
  {
    const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
    await goto(page, "/admin");
    await shoot(page, "120-admin-accueil-suivi", { element: page.getByTestId("admin-home-suivi") });
    if (!state.followUp) {
      await goto(page, `/admin/candidatures/${state.application}`);
      await shoot(page, "121-admin-candidature-ouvrir", { element: page.getByTestId("follow-up-card") });
    }
    await goto(page, "/admin/suivi");
    await shoot(page, "122-admin-suivi", { fullPage: true, maxHeight: 1900 });
    await goto(page, "/admin/suivi/grilles");
    await shoot(page, "123-admin-suivi-grilles", { fullPage: true, maxHeight: 1700 });
    await goto(page, `/admin/suivi/${demo.followUp}`);
    await shoot(page, "124-admin-suivi-dossier", { fullPage: true, maxHeight: 2200 });
    // Decision du Programme sur le rapport a mi-parcours : formulaire rempli pour la capture, jamais envoye.
    const decision = page.getByTestId("decision-form-2");
    if (await decision.count()) {
      await decision.getByLabel("Décision").selectOption("A_CORRIGER");
      await decision.getByLabel("Motivation").fill("Compléter les résultats de la seconde coopérative pilote et joindre les relevés de pluviométrie utilisés.");
      await wait(page, 400);
      await shoot(page, "125-admin-suivi-decision", { element: page.getByTestId("deliverable-2") });
    }
    // Contre-passation : fenetre ouverte et motif saisi pour la capture, puis « Annuler ».
    const reverse = page.getByRole("button", { name: /^Contre-passer / }).first();
    if (await reverse.count()) {
      await reverse.click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Motif").fill("Versement enregistré deux fois : la référence DEMO-MM-0001 correspond à un seul transfert.");
      await wait(page, 400);
      await shoot(page, "126-admin-suivi-contre-passation", { element: dialog });
      await dialog.getByRole("button", { name: "Annuler" }).click();
    }
    await shoot(page, "127-admin-suivi-historique", { element: page.getByTestId("event-history") });
    await goto(page, `/admin/candidatures/${demo.application}`);
    await shoot(page, "128-admin-candidature-suivi", { element: page.getByTestId("follow-up-card") });
    await context.close();
  }

  // Nouvelle session : le jeton d'acces expire au bout de 15 minutes et un chargement complet
  // de page ne le renouvelle pas (redirection vers /connexion).
  {
    const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
    console.log("== Administration : ouverture du dossier de Grace Kalala ==");
    if (!state.followUp) {
      await goto(page, "/admin/suivi");
      const item = page.getByTestId("eligible-applications").locator("li").filter({ hasText: "Grace Kalala" }).filter({ hasText: "Prévision des crues" });
      await item.getByRole("button", { name: "Ouvrir le dossier" }).click();
      await page.waitForURL(/\/admin\/suivi\/[0-9a-f-]{36}$/, { timeout: 30_000 });
      state = graceState();
    }
    const graceUrl = `/admin/suivi/${state.followUp}`;
    if (state.status === "EN_PREPARATION") {
      await goto(page, graceUrl);
      await shoot(page, "129-admin-suivi-ouvert", { fullPage: true, maxHeight: 1500 });
      const fiche = cardByTitle(page, "Fiche du dossier");
      await page.locator("#fu-title").fill(GRACE_FILE.title);
      await page.locator("#fu-objective").fill(GRACE_FILE.objective);
      await page.locator("#fu-total").fill(GRACE_FILE.total);
      await page.locator("#fu-tutor-name").fill(GRACE_FILE.tutor);
      await page.locator("#fu-conv-ref").fill(GRACE_FILE.reference);
      await page.locator("#fu-conv-date").fill(new Date().toISOString().slice(0, 10));
      await page.locator("#fu-conv-file").setInputFiles({
        name: "convention-tripartite-DEMO-CONV-2026-002.pdf",
        mimeType: "application/pdf",
        buffer: await pdf("Convention tripartite (démonstration)", [`Convention n° ${GRACE_FILE.reference}.`, "Virunga Énergie SARL, Grace Kalala, Programme GCL."]),
      });
      await shoot(page, "130-admin-suivi-fiche", { element: fiche });
      await page.getByRole("button", { name: "Enregistrer la fiche" }).click();
      await page.getByText("Fiche enregistrée").first().waitFor({ timeout: 30_000 });
      await wait(page, 2000);
      await page.getByRole("button", { name: "Répartir à parts égales" }).click();
      await wait(page, 500);
      await shoot(page, "131-admin-suivi-plan", { element: cardByTitle(page, "Plan de livrables et tranches") });
      await page.getByRole("button", { name: "Enregistrer le plan" }).click();
      await page.getByText("Plan enregistré").first().waitFor({ timeout: 30_000 });
      await wait(page, 2000);
      await page.getByRole("button", { name: "Marquer la convention signée" }).click();
      await wait(page, 500);
      await shoot(page, "132-admin-suivi-signature", { element: page.getByRole("dialog") });
      await page.getByRole("dialog").getByRole("button", { name: "Confirmer" }).click();
      await page.getByTestId("follow-up-status").filter({ hasText: "Convention signée" }).waitFor({ timeout: 30_000 });
      state = graceState();
    }
    await context.close();
  }

  console.log("== Boursiere : depot du plan de recherche (Grace Kalala) ==");
  if (state.deliverables[0] && state.deliverables[0].versions === 0) {
    const { context, page } = await sessionFor(browser, GRACE);
    await goto(page, "/etudiant/suivi");
    await page.getByRole("button", { name: "Déposer ce livrable" }).first().click();
    const deposit = page.getByTestId("deposit-form-1");
    await deposit.getByLabel("Fichier (PDF, Word…)").setInputFiles({
      name: "plan-de-recherche-D1-grace-kalala.pdf",
      mimeType: "application/pdf",
      buffer: await pdf("Plan de recherche (modèle D1) - démonstration", ["Objectif : prévision des crues à 48 heures.", "Indicateurs, calendrier, livrables."]),
    });
    await deposit.getByLabel("Note aux évaluateurs (facultatif)").fill("Plan relu avec le Prof. Mbaya et l'ingénieur d'exploitation de Virunga Énergie.");
    await shoot(page, "133-etudiant-suivi-depot", { element: page.getByTestId("deliverable-1") });
    await deposit.getByRole("button", { name: "Déposer" }).click();
    await page.getByText("Livrable déposé").first().waitFor({ timeout: 30_000 });
    await context.close();
    state = graceState();
  }

  const scores = (ratios: string[]) => ratios;
  async function opinion(email: string, base: string, comment: string, values: string[], shotName: string) {
    const { context, page } = await sessionFor(browser, email);
    await goto(page, `${base}/${state.followUp}`);
    const form = page.getByTestId("opinion-form-1");
    await form.waitFor({ timeout: 20_000 });
    const selects = form.locator("select");
    const n = await selects.count();
    for (let i = 0; i < n - 1; i++) await selects.nth(i).selectOption(values[i] ?? "4");
    await form.getByLabel("Commentaire").fill(comment);
    await form.getByLabel("Recommandation").selectOption("VALIDER");
    await shoot(page, shotName, { element: form });
    await form.getByRole("button", { name: "Envoyer mon avis" }).click();
    await page.getByText("Avis enregistré").first().waitFor({ timeout: 30_000 });
    await context.close();
    state = graceState();
  }

  console.log("== Avis de l'encadreur et du tuteur sur le plan de Grace ==");
  if (state.deliverables[0] && !state.deliverables[0].opinions.includes("ENCADREUR")) {
    await opinion(PROFESSOR, "/professeur/suivi", "Plan solide : la méthode de prévision et les indicateurs de fiabilité sont clairement définis.", scores(["4", "5", "4", "4"]), "134-professeur-suivi-avis");
  }
  if (state.deliverables[0] && !state.deliverables[0].opinions.includes("TUTEUR")) {
    await opinion(VIRUNGA, "/entreprise/suivi", "Le calendrier est compatible avec la saison des pluies ; nous fournirons les relevés de débit de la prise d'eau.", scores(["4", "4", "5", "4"]), "135-entreprise-suivi-avis-tuteur");
  }

  console.log("== Administration : decision et versement (dossier de Grace) ==");
  {
    const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
    const graceUrl = `/admin/suivi/${state.followUp}`;
    if (state.deliverables[0] && state.deliverables[0].decisions === 0) {
      await goto(page, graceUrl);
      const decision = page.getByTestId("decision-form-1");
      await decision.getByLabel("Décision").selectOption("VALIDE");
      await decision.getByLabel("Motivation").fill("Plan de recherche conforme au modèle D1, validé par l'encadreur et le tuteur industriel.");
      await shoot(page, "136-admin-suivi-decision-valide", { element: page.getByTestId("deliverable-1") });
      await decision.getByRole("button", { name: "Enregistrer la décision" }).click();
      // Dossier v3.1 : la decision valide la tranche et cree la demande de paiement dans le circuit de la
      // depense (pieces, validation, paiement), conduit par scripts/capture-guide-v31.ts.
      await page.getByText("Tranche validée").first().waitFor({ timeout: 30_000 });
      state = graceState();
    }
    await context.close();
  }

  console.log("== Boursiere (Chantal Ilunga) ==");
  {
    const { context, page } = await sessionFor(browser, CHANTAL);
    await goto(page, "/etudiant");
    await shoot(page, "139-etudiant-bienvenue-suivi");
    await goto(page, "/etudiant/suivi");
    await shoot(page, "140-etudiant-suivi", { fullPage: true, maxHeight: 2200 });
    await shoot(page, "141-etudiant-suivi-tranches", { element: page.getByTestId("tranche-summary") });
    await goto(page, "/etudiant/documents");
    const official = page.locator("section, div.rounded-2xl").filter({ hasText: "Attestation de validation de livrable" }).filter({ has: page.locator("h2, h3") }).last();
    await shoot(page, "142-etudiant-documents-attestation", (await official.count()) ? { element: official } : { fullPage: true, maxHeight: 2000 });
    await context.close();
  }

  console.log("== Encadreur, laboratoire, entreprise financeuse ==");
  {
    const { context, page } = await sessionFor(browser, PROFESSOR);
    await goto(page, "/professeur/suivi");
    await shoot(page, "143-professeur-suivi-liste");
    await goto(page, `/professeur/suivi/${demo.followUp}`);
    // Avis sur le rapport a mi-parcours : grille remplie pour la capture, jamais envoyee.
    const form = page.getByTestId("opinion-form-2");
    if (await form.count()) {
      const selects = form.locator("select");
      const n = await selects.count();
      for (let i = 0; i < n - 1; i++) await selects.nth(i).selectOption(["4", "3", "4", "5"][i] ?? "4");
      await form.getByLabel("Commentaire").fill("Résultats encourageants sur la première coopérative ; la seconde doit être documentée.");
      await form.getByLabel("Recommandation").selectOption("CORRIGER");
    }
    await shoot(page, "144-professeur-suivi-dossier", { fullPage: true, maxHeight: 2200 });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, LAB);
    await goto(page, "/centre-recherche/suivi");
    await shoot(page, "145-centre-suivi-liste");
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, AGROCONGO);
    await goto(page, "/entreprise/suivi");
    await shoot(page, "146-entreprise-suivi-liste");
    await goto(page, `/entreprise/suivi/${demo.followUp}`);
    await shoot(page, "147-entreprise-suivi-dossier", { fullPage: true, maxHeight: 2200 });
    await context.close();
  }

  await browser.close();
  console.log(`\nTerminé : ${captured.length} captures (${BASE_URL})`, captured.join(", "));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
