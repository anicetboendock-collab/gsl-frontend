/**
 * Parcours de demonstration du guide utilisateur : execute pour de vrai, par
 * l'interface et avec le compte de chaque acteur, les scenarios de bout en
 * bout, et capture chaque etape (docs/user-guide/screenshots/s<N>-*.png).
 *
 *   E2E_BASE_URL=http://localhost:3004 npx tsx scripts/capture-guide-scenarios.ts [1 2 4 5 7 8 9 10 11 12] [menus]
 *
 * Scenarios (cle de la section dans scripts/guide-scenarios-content.ts) :
 *   1  memoire-projet d'entreprise, encadrement compris (encadreur et centre de recherche) ;
 *   7  un donneur d'ordre soumet une problematique ;
 *   8  un chercheur : inscription, profil, candidature avec son centre de recherche ;
 *   2  licence sociale d'operer de bout en bout ;  4  doleance citoyenne ;  5  integrite et controle ;
 *   9  calculateur TCO du donneur d'ordre et Jury Special ;  10  argumentaire de la PME importatrice, saisie en CDF ;
 *   11 fiche de viabilite d'un chercheur, lue par son encadrement ;  12  administration TCO et verification publique.
 * Le scenario 3 (appels d'offres et depouillement) a ete retire avec la fonctionnalite (11/10/2026).
 * `menus` actualise le menu lateral des captures « pendant l'action » des scenarios 2 et 4, qui ne
 * peuvent pas etre rejouees (voir `refreshSidebar` dans guide-capture-lib.ts).
 *
 * Le parcours KYU (un etudiant de l'inscription au compte valide) a besoin d'une camera
 * simulee et d'une cle de securite virtuelle : il est capture par scripts/capture-guide-kyu.ts.
 *
 * Re-executable sans doublon : chaque action verifie d'abord en base (lecture
 * seule, `manage.py shell`) si elle a deja ete faite. Une action deja faite
 * n'est pas rejouee et sa capture « avant/pendant » est conservee ; les
 * captures d'etat (listes, tableaux de bord) sont reprises a chaque passage.
 *
 * Donnees creees (fictives, contenu realiste) : voir DATA ci-dessous.
 * Exceptions a l'interface :
 * - les formulaires des menages (scenario 2) viennent normalement de l'application mobile des
 *   brigades ; ils sont envoyes ici par la vraie API de l'application (photo puis
 *   synchronisation), avec le compte de la brigade, et quelques votes USSD passent par le
 *   simulateur *404# (compte administrateur) ;
 * - le lien d'invitation du centre de recherche (scenario 1) part par e-mail et seule son
 *   empreinte est stockee : un nouveau jeton est emis en base (equivalent du lien recu), comme
 *   dans les tests E2E (tests/support/encadrement.ts).
 */
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { PDFDocument as PDFLibDocument, StandardFonts } from "pdf-lib";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  ACCOUNTS,
  ADMIN,
  OUT_DIR,
  ROOT,
  cardByTitle,
  djangoShell,
  goto,
  loadTestIds,
  newContext,
  refreshSidebar,
  sessionFor,
  settle,
  shoot,
  shootRegion,
  shootTop,
} from "./guide-capture-lib";

const SCRATCH = join(ROOT, "test-results", "guide-scenarios");
mkdirSync(SCRATCH, { recursive: true });

const DATA = {
  s1: {
    company: "contact@virunga-energie.cd",
    guichet: "GCL-GIC",
    guichetSlug: "gcl-gic",
    problemTitle: "Prévision des crues et protection de la prise d'eau d'une micro-centrale hydroélectrique",
    supervisorSearch: "Mbaya",
    supervisorName: "Albert Mbaya",
    // Centre absent de la plateforme : invite par e-mail, son responsable s'inscrit par le lien recu.
    center: {
      name: "Laboratoire d'Hydraulique Appliquée de l'UNIKIN (démonstration)",
      acronym: "LHA-UNIKIN",
      email: "lha.unikin@recherche.demo.cd",
      responsible: "Dr. Aimée Kabasele",
      password: "Hydraulique!2026#LHA",
    },
  },
  s7: {
    guichetLabel: "GCL-MVCS ·",
    problemTitle: "Formulation locale d'un réactif de flottation pour le concentrateur de Kolwezi",
  },
  s8: {
    email: "sylvie.mujinga@recherche.demo.cd",
    password: "Mujinga!2026#Recherche",
    fullName: "Dr. Sylvie Mujinga",
    phone: "+243 991 000 415",
    centerSearch: "Hydrométallurgie",
    supervisorSearch: "Nsimba",
  },
  s9: { title: "Pompe de process 250 kW : circuit de lixiviation de Kolwezi" },
  s10: { title: "Revêtements de broyeur : offre au concentrateur de Kolwezi (saisie en CDF)" },
  s11: { title: "Réactif de flottation formulé localement : concentrateur de Kolwezi" },
  s12: {
    paramsNote: "Note du facteur f7 complétée : attentes au poste frontière de Kipushi (démonstration).",
    f7Note: "casse, vol, surestaries, attente à Kasumbalesa et à Kipushi",
    rate: "2 846,35",
    rateNote: "Taux indicatif publié par la BCC, saisi pour la démonstration",
  },
  s2: {
    email: "dg@bilanga-cuivre.demo.cd",
    password: "Bilanga!2026#Concession",
    fullName: "Direction Générale - Bilanga Cuivre",
    entity: {
      name: "Bilanga Cuivre SARL",
      rccm: "CD/KZI/RCCM/24-B-01187",
      nif: "A2401187B",
      arspNumber: "ARSP/DO/2026/0201",
      sector: "Extraction et concentration de minerais de cuivre",
      territory: "Mutshatsha, Lualaba",
    },
    owners: [
      { name: "Odette Mwamba Kasanji", nationality: "RD Congo", share: "55" },
      { name: "Thomas Verbeke", nationality: "Belgique", share: "25" },
      { name: "Amani Juma Mrisho", nationality: "Tanzanie", share: "20" },
    ],
    campaignTitle: "Baromètre IAC 2026 - Concession Bilanga (Mutshatsha)",
    chefferies: ["Kalenda", "Musoka", "Tshibamba"],
    // [latitude, longitude] : perimetre fictif a l'ouest de Kolwezi.
    vertices: [
      ["-10.6200", "25.2000"],
      ["-10.5700", "25.2400"],
      ["-10.5800", "25.3100"],
      ["-10.6400", "25.3000"],
      ["-10.6500", "25.2300"],
    ],
    households: 106,
    ussdVotes: 14,
    ussdFavorable: 11,
  },
  s4: { concession: "Kitoko Mining Resources SARL", marker: "poussière soulevée par les camions de minerai" },
  s5: { contestationMarker: "travaux de sous-traitance réalisés pour deux concessions" },
};

// --- Lecture de l'etat en base (lecture seule) -------------------------------------------

function py<T>(code: string): T {
  const out = djangoShell(`import json\n${code}\nprint("OUT=" + json.dumps(result, default=str))`);
  const line = out.split("\n").find((l) => l.startsWith("OUT="));
  if (!line) throw new Error(`Lecture impossible :\n${out}`);
  return JSON.parse(line.slice(4)) as T;
}

interface ApplicationState {
  id: string;
  status: string;
  docs: number;
  /** Demande courante par type (SUPERVISOR, RESEARCH_CENTER) : PENDING, ACCEPTED, DECLINED. */
  endorsements: Record<string, string>;
}

interface TcoState {
  id: string;
  status: string;
  versions: number;
  fingerprint: string | null;
  reviews: number;
  comments: number;
}

const q = {
  problem: (title = DATA.s1.problemTitle) =>
    py<{ id: string; status: string } | null>(
      `from problems.models import Problem\np = Problem.objects.filter(title=${JSON.stringify(title)}).first()\nresult = {"id": str(p.id), "status": p.status} if p else None`,
    ),
  application: (email: string = ACCOUNTS.student, title: string = DATA.s1.problemTitle) =>
    py<ApplicationState | null>(
      `from applications.models import Application\nfrom applications.endorsements import current_endorsements\n` +
        `a = Application.objects.filter(user__email=${JSON.stringify(email)}, problem__title=${JSON.stringify(title)}).order_by("-created_at").first()\n` +
        `result = None\nif a:\n    cur = current_endorsements(a)\n    result = {"id": str(a.id), "status": a.status, "docs": a.documents.count(), "endorsements": {k: v.status for k, v in cur.items() if v}}`,
    ),
  userExists: (email: string) => py<boolean>(`from accounts.models import User\nresult = User.objects.filter(email=${JSON.stringify(email)}).exists()`),
  centerStatus: (name: string) =>
    py<string | null>(`from research.models import ResearchCenter\nc = ResearchCenter.objects.filter(name=${JSON.stringify(name)}).first()\nresult = c.status if c else None`),
  researcherProfileDone: (email: string) =>
    py<boolean>(
      `from accounts.models import ResearcherProfile\np = ResearcherProfile.objects.filter(user__email=${JSON.stringify(email)}).first()\nresult = bool(p and p.institution and p.research_center_id)`,
    ),
  tco: (owner: string, title: string) =>
    py<TcoState | null>(
      `from tco.models import TcoDossier\nd = TcoDossier.objects.filter(owner__email=${JSON.stringify(owner)}, title=${JSON.stringify(title)}).first()\nresult = None\n` +
        `if d:\n    v = d.versions.order_by("-number").first()\n    result = {"id": str(d.id), "status": d.status, "versions": d.versions.count(), "fingerprint": v.fingerprint if v else None, "reviews": d.reviews.count(), "comments": d.comments.count()}`,
    ),
  paramsPublished: () =>
    py<boolean>(`from tco.models import ReferenceParameterSet\nresult = ReferenceParameterSet.objects.filter(note=${JSON.stringify(DATA.s12.paramsNote)}).exists()`),
  /** Taux saisi pour la demonstration, ou date libre la plus recente (un seul taux saisi par date). */
  rate: () =>
    py<{ recorded: boolean; freeDate: string }>(
      `import datetime\nfrom tco.models import ExchangeRate\nrecorded = ExchangeRate.objects.filter(note=${JSON.stringify(DATA.s12.rateNote)}).exists()\n` +
        `d = datetime.date.today()\nwhile ExchangeRate.objects.filter(date=d, source="BCC_MANUAL").exists():\n    d -= datetime.timedelta(days=1)\n` +
        `result = {"recorded": recorded, "freeDate": d.isoformat()}`,
    ),
  principal: () =>
    py<{ user: boolean; entity: string | null; owners: number }>(
      `from accounts.models import User\nfrom arbitrage.models import EvaluatedEntity\nu = User.objects.filter(email=${JSON.stringify(DATA.s2.email)}).first()\ne = EvaluatedEntity.objects.filter(name=${JSON.stringify(DATA.s2.entity.name)}).first()\nresult = {"user": bool(u), "entity": str(e.id) if e else None, "owners": e.beneficial_owners.count() if e else 0}`,
    ),
  evaluation: (grid: string) =>
    py<{ id: string; status: string; scores: number } | null>(
      `from arbitrage.models import Evaluation\ne = Evaluation.objects.filter(entity__name=${JSON.stringify(DATA.s2.entity.name)}, grid__code=${JSON.stringify(grid)}).exclude(status="SUPERSEDED").order_by("-created_at").first()\nresult = {"id": str(e.id), "status": e.status, "scores": e.scores.count()} if e else None`,
    ),
  campaign: () =>
    py<{ id: string; status: string; surveyors: number; accepted: number; votes: number; iac: string | null } | null>(
      `from collecte.models import Campaign\nfrom arbitrage.models import Evaluation\nc = Campaign.objects.filter(title=${JSON.stringify(DATA.s2.campaignTitle)}).first()\n` +
        `result = None\nif c:\n    ev = Evaluation.objects.filter(campaign=c).exclude(status="SUPERSEDED").first()\n    result = {"id": str(c.id), "status": c.status, "surveyors": c.assignments.count(), "accepted": c.submissions.filter(status="ACCEPTED").count(), "votes": c.ussd_votes.count(), "iac": ev.status if ev else None}`,
    ),
  decision: () =>
    py<{ id: string; hash: string; certificate: boolean } | null>(
      `from arbitrage.models import Decision\nd = Decision.objects.filter(entity__name=${JSON.stringify(DATA.s2.entity.name)}).order_by("-decided_at").first()\nresult = {"id": str(d.id), "hash": d.content_hash, "certificate": bool(d.certificate_id)} if d else None`,
    ),
  grievance: () =>
    py<{ code: string; status: string } | null>(
      `from doleances.models import Grievance\ng = Grievance.objects.filter(entity__name=${JSON.stringify(DATA.s4.concession)}, description__contains=${JSON.stringify(DATA.s4.marker)}).first()\nresult = {"code": g.tracking_code, "status": g.status} if g else None`,
    ),
  invitation: () =>
    py<boolean>(
      `from arbitrage.models import AuditorInvitation\nresult = AuditorInvitation.objects.filter(entity__name=${JSON.stringify(DATA.s2.entity.name)}, auditor__email=${JSON.stringify(ACCOUNTS.auditor)}, revoked_at__isnull=True).exists()`,
    ),
  pclAudit: () =>
    py<{ certifications: number; status: string } | null>(
      `from arbitrage.models import Evaluation\ne = Evaluation.objects.filter(entity__name=${JSON.stringify(DATA.s2.entity.name)}, grid__code="PCL").exclude(status="SUPERSEDED").order_by("-created_at").first()\n` +
        `result = {"certifications": e.certifications.count(), "status": e.status} if e else None`,
    ),
  kayembeContest: () =>
    py<{ evaluation: string; status: string; contestation: string | null } | null>(
      `from arbitrage.models import Evaluation, Contestation\ne = Evaluation.objects.filter(entity__name="Transports Kayembe & Fils SARL", grid__code="IIAC").exclude(status="SUPERSEDED").order_by("-created_at").first()\n` +
        `c = Contestation.objects.filter(evaluation__entity__name="Transports Kayembe & Fils SARL", reason__contains=${JSON.stringify(DATA.s5.contestationMarker)}).first()\n` +
        `result = {"evaluation": str(e.id), "status": e.status, "contestation": c.status if c else None} if e else None`,
    ),
};

// --- Outils ------------------------------------------------------------------------------

async function clickButton(page: Page, name: string | RegExp) {
  await page.getByRole("button", { name }).first().click();
}


/** Remplit toutes les notes d'une grille a une fraction de leur maximum (arrondi a l'entier, au moins 1). */
async function fillGrid(page: Page, ratio: (ref: string, index: number) => number) {
  const inputs = page.locator('input[id^="score-"]');
  const count = await inputs.count();
  for (let i = 0; i < count; i++) {
    const input = inputs.nth(i);
    const ref = ((await input.getAttribute("id")) ?? "").replace("score-", "");
    const max = Number((await input.getAttribute("max")) ?? "0");
    const value = Math.max(1, Math.min(max, Math.round(max * ratio(ref, i))));
    await input.fill(String(value));
  }
  return count;
}

async function openBell(page: Page) {
  await page.getByRole("button", { name: "Notifications" }).first().click();
  await page.waitForTimeout(1500);
}

/** CV d'une page (texte ASCII : polices standard du PDF). */
const CV_GRACE: [string, number, boolean][] = [
  ["Grace Kalala", 20, true],
  ["Etudiante en Master - Genie civil, option hydraulique - Universite de Kinshasa", 10, false],
  ["", 10, false],
  ["Formation", 13, true],
  ["2025-2027  Master en genie civil (hydraulique), Faculte Polytechnique, UNIKIN", 10, false],
  ["2021-2024  Licence en sciences de l'ingenieur, Faculte Polytechnique, UNIKIN", 10, false],
  ["", 10, false],
  ["Competences", 13, true],
  ["Hydrologie et hydraulique des ouvrages, modelisation HEC-RAS, capteurs IoT (LoRaWAN),", 10, false],
  ["traitement de series temporelles (Python), AutoCAD, SIG (QGIS).", 10, false],
  ["", 10, false],
  ["Experience", 13, true],
  ["2025  Stage de 3 mois - releves de debit et de turbidite sur un affluent de la Ndjili.", 10, false],
  ["2024  Projet de fin de licence - dimensionnement d'un dessableur pour une prise d'eau rurale.", 10, false],
];

const CV_MUJINGA: [string, number, boolean][] = [
  ["Dr. Sylvie Mujinga", 20, true],
  ["Chef de travaux - Chimie des procedes et mineralurgie - Universite de Lubumbashi", 10, false],
  ["", 10, false],
  ["Formation", 13, true],
  ["2019  Doctorat en sciences appliquees (chimie des procedes), Universite de Lubumbashi", 10, false],
  ["2013  Ingenieur civil des mines, option metallurgie, Universite de Lubumbashi", 10, false],
  ["", 10, false],
  ["Travaux", 13, true],
  ["Flottation des minerais oxydes de cuivre-cobalt ; formulation de collecteurs a base", 10, false],
  ["d'huiles vegetales locales ; essais en cellule Denver et en colonne pilote.", 10, false],
  ["", 10, false],
  ["Experience", 13, true],
  ["2020-2026  Chef de travaux, Centre de Recherche en Hydrometallurgie (CRH-UNILU).", 10, false],
  ["2016-2019  Ingenieure procedes, concentrateur de Likasi (stage doctoral).", 10, false],
];

async function makeCvPdf(lines: [string, number, boolean][] = CV_GRACE): Promise<Buffer> {
  const doc = await PDFLibDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595, 842]);
  lines = [...lines, ["", 10, false], ["Document de demonstration - Guide utilisateur GCL (personne et donnees fictives).", 8, false]];
  let y = 790;
  for (const [text, size, isBold] of lines) {
    page.drawText(text, { x: 50, y, size, font: isBold ? bold : font });
    y -= size + 9;
  }
  return Buffer.from(await doc.save());
}

function header(title: string) {
  console.log(`\n== ${title} ==`);
}

// --- Scenario 1 : du besoin industriel a la candidature validee -----------------------------

async function scenario1(browser: Browser) {
  header("Scenario 1 : du besoin industriel à la candidature validée");
  const admin = await sessionFor(browser, ADMIN.email, ADMIN.password);
  let problem = q.problem();
  if (!problem) {
    await goto(admin.page, "/admin");
    await shoot(admin.page, "s1-00-admin-compteurs-avant");
  }

  // 1) L'entreprise publie la problematique.
  const company = await sessionFor(browser, DATA.s1.company);
  if (!problem) {
    await goto(company.page, "/entreprise/problematiques/nouvelle");
    const p = company.page;
    // Guichet GCL-GIC : l'ancien guichet des infrastructures hydrauliques (GCL-IHGE) y est rattache depuis le dossier v1.8.
    const option = p.locator("#guichetId option", { hasText: `${DATA.s1.guichet} ·` }).first();
    await p.selectOption("#guichetId", { value: (await option.getAttribute("value"))! });
    await p.fill("#title", DATA.s1.problemTitle);
    await p.fill(
      "#description",
      "Notre micro-centrale de 1,2 MW sur la rivière Lusilube (Nord-Kivu, données fictives) alimente 4 000 foyers. " +
        "En saison des pluies, des crues soudaines charrient troncs et galets jusqu'à la prise d'eau : la centrale est arrêtée " +
        "en urgence trois à cinq fois par an et la grille de la prise a déjà été arrachée deux fois.",
    );
    await p.fill(
      "#challenge",
      "Prévoir les crues quelques heures à l'avance à partir de mesures de pluie et de niveau sur le bassin versant, " +
        "alerter l'exploitant et dimensionner une protection de la prise d'eau (dégrilleur, vanne de chasse) adaptée au site.",
    );
    // Modale à étapes : Le besoin -> Détails (facultatifs) -> Diffusion et pièces.
    await p.getByRole("button", { name: "Suivant" }).click();
    await p.fill("#constraints", "Site isolé sans réseau filaire ; maintenance par des techniciens locaux ; budget matériel limité.");
    await p.fill("#requiredSkills", "Hydrologie, hydraulique des ouvrages, modélisation HEC-RAS, capteurs IoT, énergie solaire");
    await p.fill(
      "#deliverables",
      "Modèle de prévision calé sur deux saisons, réseau de capteurs installé, procédure d'alerte et note de dimensionnement de la protection.",
    );
    await p.fill("#location", "Territoire de Beni, Nord-Kivu");
    await p.fill("#budgetIndicative", "22000");
    await p.fill("#deadline", "2027-06-30");
    await shoot(p, "s1-01-entreprise-formulaire", { fullPage: true, maxHeight: 1700 });
    await p.getByRole("button", { name: "Suivant" }).click();
    await clickButton(p, "Publier la problématique");
    await p.waitForURL(/\/entreprise\/problematiques\/[0-9a-f-]{36}$/, { timeout: 20_000 }).catch(() => {});
    await settle(p);
    await shoot(p, "s1-02-entreprise-problematique-soumise");
    problem = q.problem();
  }
  if (!problem) throw new Error("Problematique non creee.");

  // 2) L'administrateur la passe en revue puis la publie.
  if (problem.status === "SUBMITTED") {
    await goto(admin.page, "/admin/problematiques");
    await shoot(admin.page, "s1-03-admin-file-problematiques");
    await goto(admin.page, `/admin/problematiques/${problem.id}`);
    await admin.page.selectOption("#decision", "UNDER_REVIEW");
    await admin.page.fill("#comment", "Problématique recevable : revue technique par le responsable du guichet GCL-GIC.");
    await shoot(admin.page, "s1-04-admin-mise-en-revue", { fullPage: true, maxHeight: 1500 });
    await clickButton(admin.page, "Enregistrer la décision");
    await admin.page.waitForTimeout(2500);
    problem = q.problem()!;
  }
  if (problem.status === "UNDER_REVIEW") {
    await goto(admin.page, `/admin/problematiques/${problem.id}`);
    await admin.page.selectOption("#decision", "PUBLISHED");
    await admin.page.fill(
      "#comment",
      "Publication validée : besoin clairement formulé, budget et livrables cohérents. Visible par les étudiants, professeurs et investisseurs.",
    );
    await shoot(admin.page, "s1-05-admin-publication", { fullPage: true, maxHeight: 1500 });
    await clickButton(admin.page, "Enregistrer la décision");
    await admin.page.waitForTimeout(2500);
    await settle(admin.page);
    await shoot(admin.page, "s1-06-admin-problematique-publiee");
    problem = q.problem()!;
  }

  // 3) Effets visibles : notification de l'entreprise, guichet public, espace investisseur.
  await goto(company.page, "/entreprise");
  await openBell(company.page);
  await shoot(company.page, "s1-07-entreprise-notification");
  await company.context.close();
  {
    const context = await newContext(browser);
    const page = await context.newPage();
    await goto(page, `/guichets/${DATA.s1.guichetSlug}`);
    await shoot(page, "s1-08-guichet-public");
    await context.close();
  }
  const investor = await sessionFor(browser, ACCOUNTS.investor);
  await goto(investor.page, "/investisseur/opportunites");
  await shoot(investor.page, "s1-09-investisseur-problematique-visible");
  await investor.context.close();

  // 4) L'etudiante decouvre la problematique dans « Problematiques » et propose son memoire dessus.
  const student = await sessionFor(browser, ACCOUNTS.student);
  let application = q.application();
  if (!application) {
    await goto(student.page, "/etudiant/problematiques");
    const guichetOption = student.page.locator("#problem-guichet option", { hasText: DATA.s1.guichet }).first();
    await student.page.selectOption("#problem-guichet", { value: (await guichetOption.getAttribute("value"))! });
    await student.page.waitForTimeout(800);
    await shoot(student.page, "s1-10-etudiant-problematiques", { fullPage: true, maxHeight: 1300 });
    await goto(student.page, `/etudiant/problematiques/${problem.id}`);
    await shoot(student.page, "s1-11-etudiant-problematique-detail", { fullPage: true, maxHeight: 1500 });
    await student.page.getByRole("link", { name: "Proposer mon mémoire sur cette problématique" }).click();
    await student.page.getByTestId("problem-summary").waitFor({ timeout: 20_000 });
    await settle(student.page);
    await shoot(student.page, "s1-12-etudiant-proposer-memoire");
    await clickButton(student.page, "Créer ma candidature");
    await student.page.waitForURL(/\/etudiant\/candidatures\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    application = q.application();
  }
  if (!application) throw new Error("Candidature non creee.");
  const s = DATA.s1;
  const detail = `/etudiant/candidatures/${application.id}`;
  if (application.status === "DRAFT" && !application.endorsements.SUPERVISOR) {
    await goto(student.page, detail);
    const p = student.page;
    await p.fill(
      "#motivation",
      "Mon mémoire de master porte sur la prévision des crues des petits bassins versants. Je propose un réseau de " +
        "pluviomètres et de capteurs de niveau alimentés par panneau solaire, transmis en LoRaWAN, un modèle HEC-RAS calé " +
        "sur deux saisons des pluies pour alerter l'exploitant plusieurs heures avant la crue, et le dimensionnement d'un " +
        "dégrilleur et d'une vanne de chasse pour la prise d'eau.",
    );
    await p.fill("#field-university", "Université de Kinshasa").catch(() => {});
    await p.fill("#field-faculty", "Faculté Polytechnique").catch(() => {});
    await p.fill("#field-program", "Génie civil - option hydraulique").catch(() => {});
    await p.selectOption("#field-level", "MASTER").catch(() => {});
    await p.fill("#field-skills", "Hydrologie, hydraulique des ouvrages, HEC-RAS, capteurs IoT, Python, QGIS").catch(() => {});
    await p.fill(
      "#field-experience",
      "Stage de 3 mois de relevés de débit et de turbidité ; projet de fin de licence sur le dimensionnement d'un dessableur.",
    ).catch(() => {});
    if (application.docs === 0) {
      const cv = await makeCvPdf(CV_GRACE);
      await p.locator('input[type="file"]').first().setInputFiles({ name: "CV-Grace-Kalala.pdf", mimeType: "application/pdf", buffer: cv });
      await p.getByText("CV-Grace-Kalala.pdf").first().waitFor({ timeout: 60_000 });
    }
    await shoot(p, "s1-13-etudiant-brouillon", { fullPage: true, maxHeight: 1900 });

    // Encadrement : le professeur est inscrit (recherche par son nom), le centre ne l'est pas (invitation par e-mail).
    const section = p.getByTestId("encadrement-section");
    await p.fill("#supervisor-search", s.supervisorSearch);
    const supervisors = p.getByRole("listbox", { name: "Encadreurs trouvés" });
    await supervisors.getByRole("button", { name: new RegExp(s.supervisorName) }).waitFor({ timeout: 20_000 });
    await shoot(p, "s1-14-etudiant-choix-encadreur", { element: section });
    await supervisors.getByRole("button", { name: new RegExp(s.supervisorName) }).click();
    await p.fill("#center-search", "Hydraulique Appliquée");
    await p.getByRole("listbox", { name: "Centres trouvés" }).getByText("Aucun centre trouvé").waitFor({ timeout: 20_000 });
    await p.getByRole("button", { name: "Inviter ce centre par e-mail" }).click();
    await p.fill("#center-invite-name", s.center.name);
    await p.fill("#center-invite-acronym", s.center.acronym);
    await p.fill("#center-invite-email", s.center.email);
    await shoot(p, "s1-15-etudiant-invitation-centre", { element: section });
    await p.getByRole("button", { name: "Inviter ce centre", exact: true }).click();
    await clickButton(p, "Enregistrer le brouillon");
    await p.getByTestId("endorsement-supervisor").getByText("En attente").waitFor({ timeout: 20_000 });
    await p.getByTestId("endorsement-center").waitFor({ timeout: 20_000 });
    await p.waitForTimeout(1500);
    await shootRegion(p, "s1-16-etudiant-demandes-envoyees", section, p.getByRole("button", { name: "Soumettre ma candidature" }));
    application = q.application()!;
  }

  // 5) Le professeur, prevenu, accepte d'encadrer le memoire.
  if (application.status === "DRAFT" && application.endorsements.SUPERVISOR === "PENDING") {
    const professor = await sessionFor(browser, ACCOUNTS.professor);
    await goto(professor.page, "/professeur");
    await professor.page.waitForTimeout(2000);
    await openBell(professor.page);
    await shoot(professor.page, "s1-17-professeur-notification");
    await goto(professor.page, "/professeur/encadrements");
    await shoot(professor.page, "s1-18-professeur-demandes");
    await professor.page.getByTestId("endorsement-request").filter({ hasText: s.problemTitle }).first().click();
    await professor.page.waitForURL(/\/professeur\/encadrements\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    await settle(professor.page);
    await professor.page.fill(
      "#endorsement-comment",
      "Sujet en plein dans les travaux du laboratoire. Premier rendez-vous de cadrage la semaine prochaine : apportez les relevés de pluie disponibles.",
    );
    await shoot(professor.page, "s1-19-professeur-reponse", { fullPage: true, maxHeight: 1800 });
    await clickButton(professor.page, "Accepter");
    await professor.page.getByText("Réponse enregistrée").first().waitFor({ timeout: 20_000 });
    await professor.context.close();
    application = q.application()!;
  }

  // 6) Le responsable du centre invite s'inscrit par le lien recu, puis accepte d'accueillir le memoire.
  if (application.status === "DRAFT" && application.endorsements.RESEARCH_CENTER === "PENDING") {
    if (!q.userExists(s.center.email)) {
      const token = py<string>(
        `from research.models import PlatformInvitation\nfrom research.services import reissue_invitation_token\n` +
          `inv = PlatformInvitation.objects.filter(email=${JSON.stringify(s.center.email)}, accepted_at__isnull=True, revoked_at__isnull=True).latest("created_at")\n` +
          `result = reissue_invitation_token(inv)`,
      );
      const context = await newContext(browser);
      const page = await context.newPage();
      await goto(page, `/inscription?invitation=${encodeURIComponent(token)}`);
      await page.getByTestId("invitation-banner").waitFor({ timeout: 20_000 });
      await page.fill("#fullName", s.center.responsible);
      await page.fill("#email", s.center.email);
      await page.fill("#password", s.center.password);
      await page.check("#acceptTerms");
      await page.check("#acceptPolicies"); // Dossier v7.5 : politiques anticorruption et tolerance zero.
      await shoot(page, "s1-20-centre-inscription-invitation", { fullPage: true, maxHeight: 1300 });
      await clickButton(page, "Créer mon compte");
      await page.getByText("Votre compte est prêt").waitFor({ timeout: 90_000 });
      await context.close();
    }
    const center = await sessionFor(browser, s.center.email, s.center.password);
    await goto(center.page, "/centre-recherche");
    await shoot(center.page, "s1-21-centre-tableau-de-bord");
    await goto(center.page, "/centre-recherche/demandes");
    await center.page.getByTestId("endorsement-request").filter({ hasText: s.problemTitle }).first().click();
    await center.page.waitForURL(/\/centre-recherche\/demandes\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    await settle(center.page);
    await center.page.fill(
      "#endorsement-comment",
      "Le laboratoire accueille ce travail : banc d'essai hydraulique et pluviographes disponibles pour l'étalonnage des capteurs.",
    );
    await shoot(center.page, "s1-22-centre-reponse", { fullPage: true, maxHeight: 1800 });
    await clickButton(center.page, "Accepter");
    await center.page.getByText("Réponse enregistrée").first().waitFor({ timeout: 20_000 });
    await center.context.close();
    application = q.application()!;
  }

  // 7) Les deux accords sont acquis : l'etudiante soumet.
  if (application.status === "DRAFT") {
    await goto(student.page, detail);
    const p = student.page;
    await p.getByTestId("endorsement-center").getByText("Accepté").waitFor({ timeout: 20_000 });
    await shootRegion(p, "s1-23-etudiant-accords", p.getByTestId("encadrement-section"), p.getByRole("button", { name: "Soumettre ma candidature" }));
    await clickButton(p, "Soumettre ma candidature");
    await p.waitForTimeout(3000);
    await settle(p);
    await shoot(p, "s1-24-etudiant-candidature-soumise", { fullPage: true, maxHeight: 1700 });
    application = q.application()!;
    if (application.status === "DRAFT") console.warn("  /!\\ candidature toujours en brouillon apres soumission");
  }

  // 8) L'administrateur examine puis valide la candidature.
  if (application.status === "SUBMITTED") {
    await goto(admin.page, "/admin/candidatures");
    await shoot(admin.page, "s1-25-admin-file-candidatures");
    await goto(admin.page, `/admin/candidatures/${application.id}`);
    await admin.page.selectOption("#decision", "UNDER_REVIEW");
    await admin.page.fill("#decisionComment", "Dossier complet ; transmis au comité du guichet GCL-GIC pour évaluation.");
    await clickButton(admin.page, "Enregistrer la décision");
    await admin.page.waitForTimeout(2500);
    application = q.application()!;
  }
  if (application.status === "UNDER_REVIEW") {
    await goto(admin.page, `/admin/candidatures/${application.id}`);
    await admin.page.selectOption("#decision", "VALIDATED");
    await admin.page.fill("#score", "86");
    await admin.page.fill(
      "#decisionComment",
      "Candidature retenue : approche de prévision réaliste, directement liée à la problématique de Virunga Énergie, " +
        "avec un encadrement acquis. Mise en relation avec l'entreprise.",
    );
    await shoot(admin.page, "s1-26-admin-validation-candidature", { fullPage: true, maxHeight: 2100 });
    await clickButton(admin.page, "Enregistrer la décision");
    await admin.page.waitForTimeout(2500);
    application = q.application()!;
  }
  await goto(admin.page, "/admin");
  await shoot(admin.page, "s1-27-admin-compteurs-apres");

  // 9) Le centre invite est verifie par l'administration (il devient selectionnable par les autres candidats).
  if (q.centerStatus(s.center.name) === "PENDING") {
    await goto(admin.page, "/admin/centres-recherche");
    await admin.page.selectOption("#admin-center-status", "PENDING");
    await admin.page.waitForTimeout(1500);
    const item = admin.page.getByTestId("admin-research-centers").locator("li", { hasText: s.center.acronym }).first();
    await shoot(admin.page, "s1-28-admin-verification-centre");
    await item.getByRole("button", { name: "Vérifier" }).click();
    await admin.page.waitForTimeout(2500);
  }
  await admin.context.close();

  // 10) L'entreprise est prevenue et voit l'etudiante parmi ses « candidats retenus ».
  const companyAfter = await sessionFor(browser, DATA.s1.company);
  await goto(companyAfter.page, "/entreprise");
  await companyAfter.page.waitForTimeout(3000); // notification envoyee par le worker
  await openBell(companyAfter.page);
  await shoot(companyAfter.page, "s1-29-entreprise-notification-candidat");
  await goto(companyAfter.page, `/entreprise/problematiques/${problem.id}`);
  await companyAfter.page.getByTestId("retained-candidates").waitFor({ timeout: 20_000 });
  await shoot(companyAfter.page, "s1-30-entreprise-candidats-retenus", {
    element: companyAfter.page.getByTestId("retained-candidates"),
  });
  await companyAfter.context.close();

  // 11) L'etudiante voit la decision et la notification.
  await goto(student.page, "/etudiant");
  await shoot(student.page, "s1-31-etudiant-tableau-de-bord");
  await openBell(student.page);
  await shoot(student.page, "s1-32-etudiant-notification");
  await goto(student.page, detail);
  await shoot(student.page, "s1-33-etudiant-decision", { fullPage: true, maxHeight: 2100 });
  await student.context.close();
}

// --- Scenario 2 : licence sociale d'operer de bout en bout -------------------------------

async function principalSession(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  return sessionFor(browser, DATA.s2.email, DATA.s2.password);
}

async function scenario2(browser: Browser) {
  header("Scenario 2 : licence sociale d'opérer de bout en bout");
  const s = DATA.s2;
  let state = q.principal();

  // 1) Inscription du donneur d'ordre.
  if (!state.user) {
    const context = await newContext(browser);
    const page = await context.newPage();
    await goto(page, "/inscription");
    await page.selectOption("#role", "PRINCIPAL");
    await page.fill("#fullName", s.fullName);
    await page.fill("#email", s.email);
    await page.fill("#phone", "+243 970 000 412");
    await page.fill("#password", s.password);
    await page.check("#acceptTerms");
    await page.check("#acceptPolicies"); // Dossier v7.5 : politiques anticorruption et tolerance zero.
    await shoot(page, "s2-01-inscription");
    await page.click('button[type="submit"]');
    await page.getByText("Vérifiez votre boîte mail").waitFor({ timeout: 90_000 });
    await shoot(page, "s2-02-inscription-confirmee");
    await context.close();
    state = q.principal();
  }
  const principal = await principalSession(browser);
  if (!state.entity) {
    await goto(principal.page, "/tableau-de-bord/donneur-ordre");
    const p = principal.page;
    await p.fill("#entity-name", s.entity.name);
    await p.fill("#entity-rccm", s.entity.rccm);
    await p.fill("#entity-nif", s.entity.nif);
    await p.fill("#entity-arspNumber", s.entity.arspNumber);
    await p.fill("#entity-sector", s.entity.sector);
    await p.fill("#entity-territory", s.entity.territory);
    await shoot(p, "s2-03-declaration-entite");
    await clickButton(p, "Déclarer l'entité");
    await p.waitForTimeout(3000);
    state = q.principal();
  }
  if (state.owners === 0) {
    await goto(principal.page, "/tableau-de-bord/donneur-ordre/profil");
    const p = principal.page;
    for (const [i, o] of s.owners.entries()) {
      await p.fill("#bo-name", o.name);
      await p.fill("#bo-nat", o.nationality);
      await p.fill("#bo-share", o.share);
      if (i === s.owners.length - 1) await shoot(p, "s2-04-beneficiaires-saisie", { element: cardByTitle(p, "Bénéficiaires effectifs") });
      await clickButton(p, "Ajouter");
      await p.waitForTimeout(2500);
    }
    state = q.principal();
  }
  await goto(principal.page, "/tableau-de-bord/donneur-ordre/profil");
  await shoot(principal.page, "s2-05-profil-beneficiaires", { element: cardByTitle(principal.page, "Bénéficiaires effectifs") });

  // 2) Auto-evaluation PCL, soumise et scellee.
  let pcl = q.evaluation("PCL");
  if (!pcl) {
    await goto(principal.page, "/tableau-de-bord/donneur-ordre/evaluations");
    await principal.page.selectOption("#start-grid", "PCL");
    await principal.page.fill("#start-period", "2026");
    await clickButton(principal.page, "Nouvelle évaluation");
    await principal.page.waitForURL(/evaluations\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    pcl = q.evaluation("PCL");
  }
  if (pcl && pcl.status === "DRAFT") {
    await goto(principal.page, `/tableau-de-bord/donneur-ordre/evaluations/${pcl.id}`);
    const p = principal.page;
    await fillGrid(p, (_ref, i) => [0.9, 0.85, 0.8, 1, 0.75][i % 5]!);
    await p.locator('textarea[id^="comment-"]').first().fill("Plan de contenu local 2026-2028 déposé à l'ARSP le 10/03/2026 (copie jointe au dossier).");
    await shoot(p, "s2-06-pcl-saisie");
    await clickButton(p, "Enregistrer le brouillon");
    await p.waitForTimeout(2000);
    await clickButton(p, "Soumettre");
    await p.waitForTimeout(500);
    await shoot(p, "s2-07-pcl-confirmation", { element: p.locator("div.rounded-2xl").filter({ hasText: "Soumission définitive" }).first() });
    await clickButton(p, "Confirmer la soumission");
    await p.waitForTimeout(3000);
    await settle(p);
    await shoot(p, "s2-08-pcl-scellee");
    pcl = q.evaluation("PCL");
  }

  // 3) Le regulateur note l'IIAC et valide le PCL.
  const regulator = await sessionFor(browser, ACCOUNTS.regulator);
  const entityId = q.principal().entity!;
  let iiac = q.evaluation("IIAC");
  if (!iiac) {
    await goto(regulator.page, `/tableau-de-bord/regulateur/entites/${entityId}`);
    await shoot(regulator.page, "s2-09-regulateur-fiche-entite", { fullPage: true, maxHeight: 1700 });
    await regulator.page.selectOption("#start-grid", "IIAC");
    await regulator.page.fill("#start-period", "2026");
    await clickButton(regulator.page, "Nouvelle évaluation");
    await regulator.page.waitForURL(/evaluations\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    iiac = q.evaluation("IIAC");
  }
  if (iiac && iiac.status === "DRAFT") {
    await goto(regulator.page, `/tableau-de-bord/regulateur/evaluations/${iiac.id}`);
    const p = regulator.page;
    await fillGrid(p, (_ref, i) => [0.8, 0.75, 1, 0.7][i % 4]!);
    await p.locator('textarea[id^="comment-"]').first().fill("Registre des bénéficiaires effectifs déposé et concordant avec le RCCM ; aucune personne politiquement exposée.");
    await shoot(p, "s2-10-iiac-saisie");
    await clickButton(p, "Enregistrer le brouillon");
    await p.waitForTimeout(2000);
    await clickButton(p, "Soumettre");
    await p.waitForTimeout(500);
    await clickButton(p, "Confirmer la soumission");
    await p.waitForTimeout(3000);
    iiac = q.evaluation("IIAC");
  }
  if (iiac && iiac.status === "SUBMITTED") {
    await goto(regulator.page, `/tableau-de-bord/regulateur/evaluations/${iiac.id}`);
    await clickButton(regulator.page, "Valider l'évaluation");
    await regulator.page.waitForTimeout(2500);
  }
  pcl = q.evaluation("PCL");
  if (pcl && pcl.status === "SUBMITTED") {
    await goto(regulator.page, "/tableau-de-bord/regulateur/contestations");
    await shoot(regulator.page, "s2-11-regulateur-file-validation");
    await goto(regulator.page, `/tableau-de-bord/regulateur/evaluations/${pcl.id}`);
    await shoot(regulator.page, "s2-12-regulateur-validation-pcl", { element: cardByTitle(regulator.page, "Actions") });
    await clickButton(regulator.page, "Valider l'évaluation");
    await regulator.page.waitForTimeout(2500);
  }

  // 4) Campagne IAC.
  const admin = await sessionFor(browser, ADMIN.email, ADMIN.password);
  let campaign = q.campaign();
  if (!campaign) {
    await goto(admin.page, "/admin/arbitrage/campagnes");
    const p = admin.page;
    await clickButton(p, "Nouvelle campagne");
    await p.waitForTimeout(500);
    const option = p.locator("#c-entity option", { hasText: s.entity.name }).first();
    await p.selectOption("#c-entity", { value: (await option.getAttribute("value"))! });
    await p.fill("#c-period", "2026");
    await p.fill("#c-title", s.campaignTitle);
    await p.fill("#c-territory", s.entity.territory);
    await p.fill("#c-supervisor", "Plateforme citoyenne de suivi minier de Mutshatsha (supervision indépendante, organisme fictif)");
    await p.fill("#c-chefferies", s.chefferies.join(", "));
    while ((await p.locator('input[id^="lat-"]').count()) < s.vertices.length) {
      await clickButton(p, "Ajouter un sommet");
    }
    for (const [i, [lat, lon]] of s.vertices.entries()) {
      await p.fill(`#lat-${i}`, lat!);
      await p.fill(`#lon-${i}`, lon!);
    }
    await p.waitForTimeout(500);
    await shoot(p, "s2-13-admin-nouvelle-campagne", { fullPage: true, maxHeight: 1800 });
    await clickButton(p, "Créer la campagne");
    await p.waitForURL(/campagnes\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    campaign = q.campaign();
  }
  if (!campaign) throw new Error("Campagne non creee.");
  if (campaign.surveyors === 0) {
    await goto(admin.page, `/admin/arbitrage/campagnes/${campaign.id}`);
    const option = admin.page.locator("#surveyor option", { hasText: ACCOUNTS.surveyor }).first();
    await admin.page.selectOption("#surveyor", { value: (await option.getAttribute("value"))! });
    await clickButton(admin.page, "Affecter");
    await admin.page.waitForTimeout(2500);
    campaign = q.campaign()!;
  }
  if (campaign.status === "DRAFT") {
    await goto(admin.page, `/admin/arbitrage/campagnes/${campaign.id}`);
    await shoot(admin.page, "s2-14-admin-campagne-brouillon", { fullPage: true, maxHeight: 1500 });
    await clickButton(admin.page, "Ouvrir la collecte");
    await admin.page.waitForTimeout(2500);
    campaign = q.campaign()!;
  }

  // Collecte : formulaires des menages par la vraie API de l'application des brigades.
  if (campaign.status === "OPEN" && campaign.accepted < s.households) {
    const brigade = await sessionFor(browser, ACCOUNTS.surveyor);
    await goto(brigade.page, "/tableau-de-bord/brigade");
    await shoot(brigade.page, "s2-15-brigade-campagne-ouverte");
    // tsx (esbuild, keepNames) entoure les fonctions nommees de `__name(...)` : shim dans la page.
    await brigade.page.evaluate("window.__name = (f) => f");
    const result = await brigade.page.evaluate(
      async ({ campaignId, chefferies, households, vertices }) => {
        const api = async (path: string, init?: RequestInit) => {
          let res = await fetch(`/api/v1${path}`, { credentials: "include", ...init });
          if (res.status === 401) {
            await fetch("/api/v1/auth/refresh", { method: "POST", credentials: "include" });
            res = await fetch(`/api/v1${path}`, { credentials: "include", ...init });
          }
          if (!res.ok) throw new Error(`${path} : ${res.status} ${await res.text()}`);
          return res.json();
        };
        const detail = (await api(`/collecte/campagnes/${campaignId}`)).data;
        const questions: string[] = (detail.questions ?? []).map((x: { ref: string }) => x.ref);
        let seed = 20260930;
        const rand = () => {
          seed = (seed * 1103515245 + 12345) % 2147483648;
          return seed / 2147483648;
        };
        const lats = vertices.map((v: string[]) => Number(v[0]));
        const lons = vertices.map((v: string[]) => Number(v[1]));
        // Point dans le polygone (lancer de rayon), a plus de ~50 m des autres.
        const inside = (lat: number, lon: number) => {
          let c = false;
          for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
            const [yi, xi] = [lats[i]!, lons[i]!];
            const [yj, xj] = [lats[j]!, lons[j]!];
            if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
          }
          return c;
        };
        const points: [number, number][] = [];
        const point = () => {
          for (;;) {
            const lat = Math.min(...lats) + rand() * (Math.max(...lats) - Math.min(...lats));
            const lon = Math.min(...lons) + rand() * (Math.max(...lons) - Math.min(...lons));
            if (inside(lat, lon) && points.every(([a, b]) => Math.abs(a - lat) + Math.abs(b - lon) > 0.0006)) {
              points.push([lat, lon]);
              return [lat, lon];
            }
          }
        };
        const photo = async (label: string) => {
          const canvas = document.createElement("canvas");
          canvas.width = 320;
          canvas.height = 240;
          const ctx = canvas.getContext("2d")!;
          ctx.fillStyle = `rgb(${90 + Math.floor(rand() * 70)},${80 + Math.floor(rand() * 50)},${50 + Math.floor(rand() * 40)})`;
          ctx.fillRect(0, 0, 320, 240);
          for (let k = 0; k < 14; k++) {
            ctx.fillStyle = `rgb(${Math.floor(rand() * 255)},${Math.floor(rand() * 255)},70)`;
            ctx.fillRect(rand() * 300, rand() * 220, 8 + rand() * 50, 6 + rand() * 30);
          }
          ctx.fillStyle = "rgba(0,0,0,0.6)";
          ctx.fillRect(0, 214, 320, 26);
          ctx.fillStyle = "#fff";
          ctx.font = "11px sans-serif";
          ctx.fillText(label, 6, 231);
          const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), "image/jpeg", 0.85));
          const form = new FormData();
          form.append("file", blob, `${label}.jpg`);
          return (await api("/collecte/photos", { method: "POST", body: form })).data as { id: string; originalSha256: string };
        };
        const uuid = () => crypto.randomUUID();
        const submissions = [];
        const now = Date.now();
        for (let i = 0; i < households; i++) {
          const chefferie = chefferies[i % chefferies.length]!;
          const [lat, lon] = point();
          const shots = [await photo(`BLG-${i + 1}-1`), await photo(`BLG-${i + 1}-2`)];
          const answers: Record<string, number> = {};
          for (const ref of questions) {
            const g = (rand() + rand() + rand() - 1.5) * 1.4;
            answers[ref] = Math.max(0, Math.min(4, Math.round(3.05 + g)));
          }
          submissions.push({
            clientSubmissionId: uuid(),
            campaignId,
            householdId: `BLG-${chefferie.slice(0, 3).toUpperCase()}-${String(i + 1).padStart(4, "0")}`,
            chefferie,
            latitude: lat!.toFixed(6),
            longitude: lon!.toFixed(6),
            gpsAccuracyM: (4 + rand() * 4).toFixed(2),
            deviceCapturedAt: new Date(now - (20 + Math.floor(rand() * 600)) * 60_000).toISOString().replace(/\.\d{3}Z$/, "Z"),
            answers,
            photoIds: shots.map((x) => x.id),
            photoHashes: shots.map((x) => x.originalSha256).sort(),
            informedConsent: true,
          });
        }
        const verdicts: { status: string; reasons: string[] }[] = [];
        for (let k = 0; k < submissions.length; k += 50) {
          const res = await api("/collecte/synchronisation", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ submissions: submissions.slice(k, k + 50) }),
          });
          verdicts.push(...res.data);
        }
        return {
          accepted: verdicts.filter((v) => v.status === "ACCEPTED").length,
          rejected: verdicts.filter((v) => v.status !== "ACCEPTED").map((v) => v.reasons.join(" ; ")),
        };
      },
      { campaignId: campaign.id, chefferies: s.chefferies, households: s.households - campaign.accepted, vertices: s.vertices },
    );
    console.log(`  formulaires synchronises : ${result.accepted} acceptes, ${result.rejected.length} refuses`, result.rejected.slice(0, 3));
    await goto(brigade.page, "/tableau-de-bord/brigade");
    await shoot(brigade.page, "s2-16-brigade-avancement");
    await brigade.context.close();
    campaign = q.campaign()!;
  }

  // Votes USSD par le simulateur *404# (compte administrateur, numeros fictifs).
  if (campaign.status === "OPEN" && campaign.votes < s.ussdVotes) {
    await admin.page.evaluate("window.__name = (f) => f");
    const transcript = await admin.page.evaluate(
      async ({ entityName, from, total, favorable }) => {
        const call = async (sessionId: string, phone: string, text: string) => {
          // 50 requetes/min par compte : un appel toutes les 1,4 s.
          await new Promise((r) => setTimeout(r, 1400));
          const res = await fetch("/api/v1/ussd/simulateur", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId, phoneNumber: phone, serviceCode: "*404#", text }),
          });
          if (!res.ok) throw new Error(`simulateur : ${res.status} ${await res.text()}`);
          return (await res.json()).data.reply as string;
        };
        const log: string[] = [];
        for (let i = from; i < total; i++) {
          const session = `guide-bilanga-${i}`;
          const phone = `+24399777${String(i).padStart(4, "0")}`;
          let text = "";
          let reply = await call(session, phone, text);
          if (i === from) log.push(reply);
          if (reply.includes("Choisissez la concession")) {
            const line = reply.split("\n").find((l) => l.includes(entityName));
            text = line ? line.split(".")[0]!.trim() : "1";
            reply = await call(session, phone, text);
            if (i === from) log.push(reply);
          }
          for (const answer of [i < favorable ? "1" : "2", i % 3 === 0 ? "2" : "1", i % 2 === 0 ? "1" : "2"]) {
            text = text ? `${text}*${answer}` : answer;
            reply = await call(session, phone, text);
            if (i === from) log.push(reply);
          }
        }
        return log;
      },
      { entityName: s.entity.name, from: campaign.votes, total: s.ussdVotes, favorable: s.ussdFavorable },
    );
    writeFileSync(join(SCRATCH, "ussd-transcript.txt"), transcript.join("\n---\n"));
    console.log("  votes USSD :", transcript.at(-1));
    campaign = q.campaign()!;
  }
  if (campaign.status === "OPEN") {
    await goto(admin.page, `/admin/arbitrage/campagnes/${campaign.id}`);
    await shoot(admin.page, "s2-17-admin-quorum-atteint", { element: cardByTitle(admin.page, "Avancement et recevabilité") });
    await clickButton(admin.page, "Clore la collecte");
    await admin.page.waitForTimeout(2500);
    campaign = q.campaign()!;
  }
  if (campaign.status === "CLOSED" && !campaign.iac) {
    await goto(admin.page, `/admin/arbitrage/campagnes/${campaign.id}`);
    await clickButton(admin.page, "Calculer l'IAC");
    await admin.page.waitForTimeout(3000);
    await shoot(admin.page, "s2-18-admin-iac-calcule", { fullPage: true, maxHeight: 1100 });
    campaign = q.campaign()!;
  }
  await admin.context.close();
  const iac = q.evaluation("IAC");
  if (iac && iac.status === "SUBMITTED") {
    await goto(regulator.page, `/tableau-de-bord/regulateur/evaluations/${iac.id}`);
    await shoot(regulator.page, "s2-19-regulateur-validation-iac");
    await clickButton(regulator.page, "Valider l'évaluation");
    await regulator.page.waitForTimeout(2500);
  }

  // 5) Decision LSO.
  let decision = q.decision();
  if (!decision) {
    await goto(regulator.page, `/tableau-de-bord/regulateur/entites/${entityId}`);
    const panel = cardByTitle(regulator.page, "Décision LSO");
    await regulator.page.fill("#decision-period", "2026");
    await shoot(regulator.page, "s2-20-regulateur-rendre-decision", { element: panel });
    await clickButton(regulator.page, "Rendre la décision");
    await regulator.page.waitForURL(/decisions\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    decision = q.decision();
  }
  if (!decision) throw new Error("Decision non rendue.");
  await goto(regulator.page, `/tableau-de-bord/regulateur/decisions/${decision.id}`);
  await shoot(regulator.page, "s2-21-decision-lso", { fullPage: true, maxHeight: 1400 });
  await shoot(regulator.page, "s2-22-decision-histogramme", { element: cardByTitle(regulator.page, "Engagements déclarés") });
  await regulator.context.close();

  // 6) Le donneur d'ordre telecharge son certificat.
  for (let i = 0; i < 20 && !q.decision()!.certificate; i++) await principal.page.waitForTimeout(3000);
  await goto(principal.page, "/tableau-de-bord/donneur-ordre");
  await openBell(principal.page);
  await shoot(principal.page, "s2-23-donneur-ordre-notification");
  await goto(principal.page, `/tableau-de-bord/donneur-ordre/decisions/${decision.id}`);
  const downloadPromise = principal.page.waitForEvent("download", { timeout: 30_000 });
  await clickButton(principal.page, "Télécharger le certificat");
  const download = await downloadPromise;
  const pdfPath = join(SCRATCH, "certificat-bilanga.pdf");
  await download.saveAs(pdfPath);
  await shoot(principal.page, "s2-24-donneur-ordre-decision");
  execFileSync("pdftoppm", ["-r", "110", "-png", "-f", "1", "-l", "1", "-singlefile", pdfPath, join(OUT_DIR, "s2-25-certificat-pdf")]);
  console.log("  captured: s2-25-certificat-pdf (rendu du PDF telecharge)");
  await principal.context.close();

  // 7) Verification publique (cible du QR code).
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, `/lso/verification/${decision.hash}`);
  await shoot(page, "s2-26-verification-publique");
  await goto(page, `/lso/verification/${decision.hash.replace(/.$/, (c) => (c === "0" ? "1" : "0"))}`, { allowError: true });
  await shoot(page, "s2-27-verification-falsifie");
  await context.close();
}

// --- Scenario 4 : doleance citoyenne ----------------------------------------------------

async function scenario4(browser: Browser) {
  header("Scenario 4 : doléance citoyenne");
  const s = DATA.s4;
  let grievance = q.grievance();
  if (!grievance) {
    const context = await newContext(browser);
    const page = await context.newPage();
    await goto(page, "/doleances");
    const option = page.locator("#g-entity option", { hasText: s.concession }).first();
    await page.selectOption("#g-entity", { value: (await option.getAttribute("value"))! });
    await page.fill("#g-chefferie", "Panda");
    await page.getByRole("button", { name: "Suivant" }).click();
    await page.selectOption("#g-category", "NUISANCES");
    await page.fill(
      "#g-description",
      `Depuis trois semaines, la ${s.marker} sur la piste qui longe l'école primaire de Panda recouvre les salles de classe ` +
        "et les étals du marché. Plusieurs enfants toussent. Nous demandons l'arrosage régulier de la piste et la limitation " +
        "de la vitesse des camions aux heures d'entrée et de sortie des classes.",
    );
    await page.getByRole("button", { name: "Suivant" }).click();
    await page.fill("#g-contact", "+243 990 000 123");
    await shoot(page, "s4-01-depot-doleance", { fullPage: true, maxHeight: 1200 });
    await page.getByRole("button", { name: "Envoyer le signalement" }).click();
    await page.getByTestId("tracking-code").waitFor({ timeout: 90_000 });
    await shoot(page, "s4-02-code-de-suivi");
    await context.close();
    grievance = q.grievance();
  }
  if (!grievance) throw new Error("Doleance non deposee.");

  const kitoko = await sessionFor(browser, ACCOUNTS.principalDiscordance);
  const item = () => kitoko.page.locator("li", { hasText: s.marker }).first();
  if (grievance.status === "RECEIVED") {
    await goto(kitoko.page, "/tableau-de-bord/donneur-ordre/doleances");
    await shoot(kitoko.page, "s4-03-concession-doleance-recue", { fullPage: true, maxHeight: 1300 });
    await item().getByRole("button", { name: "Traiter" }).click();
    await item().locator("select").selectOption("ACKNOWLEDGED");
    await item().locator("textarea").fill(
      "Nous accusons réception de votre doléance. Notre responsable environnement se rendra à Panda le 5 octobre 2026 " +
        "avec le chef de groupement pour constater la situation sur la piste de l'école.",
    );
    await shoot(kitoko.page, "s4-04-prise-en-compte", { element: item() });
    await item().getByRole("button", { name: "Enregistrer" }).click();
    await kitoko.page.waitForTimeout(2500);
    grievance = q.grievance()!;
  }
  if (grievance.status === "ACKNOWLEDGED") {
    await goto(kitoko.page, "/tableau-de-bord/donneur-ordre/doleances");
    await item().getByRole("button", { name: "Traiter" }).click();
    await item().locator("select").selectOption("RESOLVED");
    await item().locator("textarea").fill(
      "Constat fait sur place le 5 octobre avec le chef de groupement. Depuis le 7 octobre, un camion-citerne arrose la piste " +
        "trois fois par jour et la vitesse des camions est limitée à 20 km/h entre 7 h et 8 h et entre 12 h et 13 h. " +
        "Un dos-d'âne a été posé devant l'école. Un point de suivi est prévu avec le comité des parents dans un mois.",
    );
    await shoot(kitoko.page, "s4-05-resolution", { element: item() });
    await item().getByRole("button", { name: "Enregistrer" }).click();
    await kitoko.page.waitForTimeout(2500);
    grievance = q.grievance()!;
  }
  await goto(kitoko.page, "/tableau-de-bord/donneur-ordre/doleances");
  await shoot(kitoko.page, "s4-06-concession-doleance-resolue", { fullPage: true, maxHeight: 1300 });
  await kitoko.context.close();
  {
    const context = await newContext(browser);
    const page = await context.newPage();
    await goto(page, `/doleances/suivi?code=${encodeURIComponent(grievance.code)}`);
    await page.locator("code", { hasText: grievance.code }).waitFor({ timeout: 15_000 }).catch(() => {});
    await shoot(page, "s4-07-suivi-citoyen");
    await context.close();
  }
  // Decision du 14 novembre 2026 : les signalements du Barometre et leurs photos sont lus par le Programme seul.
  const programme = await sessionFor(browser, ADMIN.email, ADMIN.password);
  await goto(programme.page, "/admin/barometre");
  await shoot(programme.page, "s4-08-programme-signalements", { fullPage: true, maxHeight: 1400 });
  await programme.context.close();
}

// --- Scenario 5 : integrite et controle -------------------------------------------------

async function scenario5(browser: Browser) {
  header("Scenario 5 : intégrité et contrôle");
  const s2 = DATA.s2;
  const regulator = await sessionFor(browser, ACCOUNTS.regulator);
  const entityId = q.principal().entity!;

  // 1) Invitation de l'auditeur.
  if (!q.invitation()) {
    await goto(regulator.page, `/tableau-de-bord/regulateur/auditeurs?entite=${entityId}`);
    const p = regulator.page;
    const option = p.locator("#inv-auditor option", { hasText: ACCOUNTS.auditor }).first();
    await p.selectOption("#inv-auditor", { value: (await option.getAttribute("value"))! });
    await p.selectOption("#inv-entity", entityId);
    await p.fill(
      "#inv-mission",
      "Audit des engagements déclarés dans le PCL 2026 de Bilanga Cuivre : vérification des pièces relatives à l'emploi local, " +
        "aux achats auprès des PME congolaises et à la formation, sur échantillon de contrats 2025-2026.",
    );
    await p.fill("#inv-days", "45");
    await shoot(p, "s5-01-invitation-auditeur", { element: cardByTitle(p, "Nouvelle invitation") });
    await clickButton(p, "Inviter");
    await p.waitForTimeout(2500);
  }
  await goto(regulator.page, "/tableau-de-bord/regulateur/auditeurs");
  await shoot(regulator.page, "s5-02-invitations", { element: cardByTitle(regulator.page, "Invitations") });

  // 2) Declenchement d'un audit sur le PCL.
  let pcl = q.evaluation("PCL")!;
  if (["SUBMITTED", "VALIDATED"].includes(pcl.status) && q.pclAudit()!.certifications === 0) {
    await goto(regulator.page, `/tableau-de-bord/regulateur/evaluations/${pcl.id}`);
    const actions = cardByTitle(regulator.page, "Actions");
    if (await regulator.page.getByRole("button", { name: "Déclencher un audit" }).count()) {
      await clickButton(regulator.page, "Déclencher un audit");
      await regulator.page.locator("textarea").last().fill(
        "Écart à vérifier entre l'emploi local déclaré (pilier P1) et les effectifs transmis à l'inspection du travail ; " +
          "certification par l'auditeur invité avant toute nouvelle validation.",
      );
      await shoot(regulator.page, "s5-03-declencher-audit", { element: actions });
      await clickButton(regulator.page, "Déclencher l'audit");
      await regulator.page.waitForTimeout(2500);
    } else {
      console.warn("  /!\\ bouton « Déclencher un audit » absent de l'interface");
    }
    pcl = q.evaluation("PCL")!;
  }
  await goto(regulator.page, `/tableau-de-bord/regulateur/evaluations/${pcl.id}`);
  await shoot(regulator.page, "s5-04-evaluation-en-audit");

  // 3) L'auditeur consulte et certifie.
  const auditor = await sessionFor(browser, ACCOUNTS.auditor);
  await goto(auditor.page, "/tableau-de-bord/auditeur");
  await openBell(auditor.page);
  await shoot(auditor.page, "s5-05-auditeur-notification");
  await goto(auditor.page, `/tableau-de-bord/auditeur/entites/${entityId}`);
  await shoot(auditor.page, "s5-06-auditeur-entite", { fullPage: true, maxHeight: 1500 });
  if (q.pclAudit()!.certifications === 0) {
    await goto(auditor.page, `/tableau-de-bord/auditeur/evaluations/${pcl.id}`);
    await auditor.page.selectOption("#opinion", "CONFORME_AVEC_RESERVES");
    await auditor.page.fill(
      "#report",
      "Pièces examinées : registre du personnel, 12 contrats de sous-traitance 2025-2026, attestations de formation. " +
        "Constats : l'emploi local déclaré est corroboré (78 % des effectifs). Réserve : deux contrats de sous-traitance " +
        "attribués à une société enregistrée hors RDC sont comptés à tort comme achats locaux ; le pilier P2 est surévalué " +
        "d'environ 2 points.",
    );
    await shoot(auditor.page, "s5-07-certification", { element: cardByTitle(auditor.page, "Actions") });
    await clickButton(auditor.page, "Signer la certification");
    await auditor.page.waitForTimeout(2500);
  }
  await goto(auditor.page, `/tableau-de-bord/auditeur/evaluations/${pcl.id}`);
  await shoot(auditor.page, "s5-08-certification-signee", { element: cardByTitle(auditor.page, "Certifications d'auditeurs") });
  await auditor.context.close();

  pcl = q.evaluation("PCL")!;
  if (pcl.status === "UNDER_AUDIT") {
    await goto(regulator.page, "/tableau-de-bord/regulateur/contestations");
    await shoot(regulator.page, "s5-09-file-apres-audit");
    await goto(regulator.page, `/tableau-de-bord/regulateur/evaluations/${pcl.id}`);
    await clickButton(regulator.page, "Valider l'évaluation");
    await regulator.page.waitForTimeout(2500);
  }

  // 4) Une PME conteste, le regulateur tranche.
  let k = q.kayembeContest()!;
  const kayembe = await sessionFor(browser, "contact@kayembe-transports.demo.cd");
  if (!k.contestation && k.status === "VALIDATED") {
    await goto(kayembe.page, `/tableau-de-bord/pme/evaluations/${k.evaluation}`);
    const actions = cardByTitle(kayembe.page, "Actions");
    await clickButton(kayembe.page, "Contester");
    await kayembe.page.locator("textarea").last().fill(
      "Critère AC2.3 : la note de 2 ne tient pas compte de nos procès-verbaux d'ouverture publique des offres pour les " +
        `${DATA.s5.contestationMarker} en 2026 (pièces jointes à la déclaration). Nous demandons la révision de ce critère.`,
    );
    await shoot(kayembe.page, "s5-10-pme-contestation", { element: actions });
    await clickButton(kayembe.page, "Envoyer la contestation");
    await kayembe.page.waitForTimeout(2500);
    k = q.kayembeContest()!;
  }
  if (k.contestation === "OPEN") {
    await goto(regulator.page, "/tableau-de-bord/regulateur/contestations");
    const li = regulator.page.locator("li", { hasText: DATA.s5.contestationMarker }).first();
    await li.getByRole("button", { name: "Trancher" }).click();
    await li.locator("textarea").fill(
      "Les procès-verbaux produits concernent des marchés de 2024, hors de la période évaluée (2026). La note du critère " +
        "AC2.3 est maintenue ; la PME pourra produire les pièces 2026 lors de la prochaine évaluation.",
    );
    await shoot(regulator.page, "s5-11-regulateur-tranche", { element: li });
    await li.getByRole("button", { name: "Enregistrer la décision" }).click();
    await regulator.page.waitForTimeout(2500);
    k = q.kayembeContest()!;
  }
  await goto(kayembe.page, `/tableau-de-bord/pme/evaluations/${k.evaluation}`);
  await shoot(kayembe.page, "s5-12-pme-decision-contestation", { element: cardByTitle(kayembe.page, "Contestations") });
  await kayembe.context.close();
  if (k.status === "SUBMITTED") {
    // Contestation rejetee : l'evaluation revient « soumise » et doit etre validee de nouveau.
    await goto(regulator.page, `/tableau-de-bord/regulateur/evaluations/${k.evaluation}`);
    await clickButton(regulator.page, "Valider l'évaluation");
    await regulator.page.waitForTimeout(2500);
  }
  await regulator.context.close();
  void s2;
}

// --- Scenario 7 : un donneur d'ordre soumet une problematique ---------------------------------

async function scenario7(browser: Browser) {
  header("Scenario 7 : un donneur d'ordre soumet une problématique");
  const s = DATA.s7;
  const nzuri = await sessionFor(browser, ACCOUNTS.principal);
  const p = nzuri.page;
  let problem = q.problem(s.problemTitle);
  if (!problem) {
    await goto(p, "/tableau-de-bord/donneur-ordre");
    await shoot(p, "s7-01-do-vue-ensemble", { element: p.getByTestId("problems-summary") });
    await p.getByRole("link", { name: "Nouvelle problématique" }).first().click();
    await p.waitForURL(/\/tableau-de-bord\/donneur-ordre\/problematiques\/nouvelle$/, { timeout: 20_000 });
    await settle(p);
    const option = p.locator("#guichetId option", { hasText: s.guichetLabel }).first();
    await p.selectOption("#guichetId", { value: (await option.getAttribute("value"))! });
    await p.fill("#title", s.problemTitle);
    await p.fill(
      "#description",
      "Le concentrateur de Kolwezi (données fictives) consomme 600 tonnes par an d'un collecteur de flottation importé, " +
        "acheté 2 400 USD la tonne FOB. Les délais d'approvisionnement atteignent quatre mois et deux ruptures en 2026 ont " +
        "obligé à réduire le débit de l'usine.",
    );
    await p.fill(
      "#challenge",
      "Mettre au point, à partir d'intrants disponibles en RDC, une formulation de collecteur aux performances de récupération " +
        "équivalentes, la qualifier en laboratoire puis en essai pilote, et en évaluer la viabilité économique pour une production locale.",
    );
    await p.getByRole("button", { name: "Suivant" }).click();
    await p.fill("#constraints", "Récupération du cuivre au moins égale à l'actuelle ; fiche de données de sécurité ; essais sur le minerai du site.").catch(() => {});
    await p.fill("#requiredSkills", "Chimie des procédés, minéralurgie, flottation, génie chimique").catch(() => {});
    await p.fill("#deliverables", "Formulation documentée, rapport d'essais pilotes, dossier de qualification et fiche de viabilité économique.").catch(() => {});
    await p.fill("#location", "Kolwezi, Lualaba").catch(() => {});
    await p.fill("#budgetIndicative", "120000").catch(() => {});
    await p.fill("#deadline", "2027-09-30").catch(() => {});
    await shoot(p, "s7-02-do-formulaire", { fullPage: true, maxHeight: 1700 });
    await p.getByRole("button", { name: "Suivant" }).click();
    await clickButton(p, "Publier la problématique");
    await p.waitForURL(/\/tableau-de-bord\/donneur-ordre\/problematiques\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    await settle(p);
    await shoot(p, "s7-03-do-problematique-soumise");
    problem = q.problem(s.problemTitle);
  }
  if (!problem) throw new Error("Problematique du donneur d'ordre non creee.");
  if (problem.status === "SUBMITTED") {
    const admin = await sessionFor(browser, ADMIN.email, ADMIN.password);
    await goto(admin.page, `/admin/problematiques/${problem.id}`);
    await admin.page.selectOption("#decision", "PUBLISHED");
    await admin.page.fill(
      "#comment",
      "Publication validée : besoin industriel précis, budget et livrables cohérents. Visible par les étudiants, chercheurs, professeurs et investisseurs.",
    );
    await shoot(admin.page, "s7-04-admin-publication", { fullPage: true, maxHeight: 1500 });
    await clickButton(admin.page, "Enregistrer la décision");
    await admin.page.waitForTimeout(2500);
    await admin.context.close();
  }
  await goto(p, "/tableau-de-bord/donneur-ordre/problematiques");
  await shoot(p, "s7-05-do-problematiques");
  await goto(p, "/tableau-de-bord/donneur-ordre");
  await shoot(p, "s7-06-do-compteurs", { element: p.getByTestId("problems-summary") });
  await nzuri.context.close();
}

// --- Scenario 8 : un chercheur, de l'inscription a la candidature soumise ----------------------

async function scenario8(browser: Browser) {
  header("Scenario 8 : un chercheur, de l'inscription à la candidature");
  const s = DATA.s8;
  const problemTitle = DATA.s7.problemTitle;
  if (!q.userExists(s.email)) {
    const context = await newContext(browser);
    const page = await context.newPage();
    await goto(page, "/inscription");
    await page.selectOption("#role", "RESEARCHER");
    await page.fill("#fullName", s.fullName);
    await page.fill("#email", s.email);
    await page.fill("#phone", s.phone);
    await page.fill("#password", s.password);
    await page.check("#acceptTerms");
    await page.check("#acceptPolicies"); // Dossier v7.5 : politiques anticorruption et tolerance zero.
    await shoot(page, "s8-01-inscription", { fullPage: true, maxHeight: 1100 });
    await page.click('button[type="submit"]');
    await page.getByText("Vérifiez votre boîte mail").waitFor({ timeout: 90_000 });
    await context.close();
  }
  const r = await sessionFor(browser, s.email, s.password);
  const p = r.page;
  await goto(p, "/chercheur");
  await shoot(p, "s8-02-chercheur-vue-ensemble");

  if (!q.researcherProfileDone(s.email)) {
    await goto(p, "/chercheur/profil");
    const card = p.getByTestId("researcher-profile");
    await p.fill("#researcher-institution", "Université de Lubumbashi");
    await p.fill("#researcher-center", s.centerSearch);
    await card.getByRole("button", { name: /CRH-UNILU/ }).first().click();
    await p.selectOption("#researcher-grade", { label: "Chef de travaux" });
    await p.selectOption("#researcher-degree", { label: "Doctorat" });
    await p.fill("#researcher-domains", "Flottation, chimie des procédés, valorisation des minerais cuivre-cobalt");
    await p.fill("#researcher-years", "11");
    await p.fill(
      "#researcher-bio",
      "Chef de travaux à l'Université de Lubumbashi. Mes travaux portent sur la flottation des minerais oxydés de cuivre-cobalt " +
        "et la formulation de collecteurs à partir d'huiles végétales produites en RDC.",
    );
    await shoot(p, "s8-03-chercheur-profil", { element: card });
    await clickButton(p, "Enregistrer mon profil chercheur");
    await p.waitForTimeout(2500);
  }

  const problem = q.problem(problemTitle);
  if (!problem || problem.status !== "PUBLISHED") throw new Error("Lancer d'abord le scenario 7 (problematique publiee).");
  let application = q.application(s.email, problemTitle);
  if (!application) {
    await goto(p, "/chercheur/problematiques");
    await p.fill("#problem-search", "flottation");
    await p.waitForTimeout(1500);
    await shoot(p, "s8-04-chercheur-problematiques", { fullPage: true, maxHeight: 1100 });
    await goto(p, `/chercheur/problematiques/${problem.id}`);
    await shoot(p, "s8-05-chercheur-problematique-detail", { fullPage: true, maxHeight: 1500 });
    await p.getByRole("link", { name: "Proposer mon mémoire sur cette problématique" }).click();
    await p.getByTestId("problem-summary").waitFor({ timeout: 20_000 });
    await clickButton(p, "Créer ma candidature");
    await p.waitForURL(/\/chercheur\/candidatures\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    application = q.application(s.email, problemTitle);
  }
  if (!application) throw new Error("Candidature du chercheur non creee.");
  const detail = `/chercheur/candidatures/${application.id}`;
  if (application.status === "DRAFT" && !application.endorsements.RESEARCH_CENTER) {
    await goto(p, detail);
    await p.fill(
      "#motivation",
      "Mes travaux au CRH-UNILU portent sur des collecteurs de flottation formulés à partir d'huiles végétales produites au " +
        "Katanga. Je propose de qualifier une formulation sur le minerai du concentrateur de Kolwezi, en laboratoire puis en " +
        "colonne pilote, et d'établir avec l'entreprise la viabilité d'une production locale.",
    );
    await p.fill("#field-institution", "Université de Lubumbashi").catch(() => {});
    await p.selectOption("#field-grade", "Chef de travaux").catch(() => {});
    await p.selectOption("#field-highest_degree", "Doctorat").catch(() => {});
    await p.fill("#field-research_domains", "Flottation, chimie des procédés, valorisation des minerais cuivre-cobalt").catch(() => {});
    await p.fill("#field-skills", "Formulation de réactifs, essais de flottation en cellule et en colonne, plans d'expériences").catch(() => {});
    await p.fill(
      "#field-experience",
      "Six ans de recherche sur les collecteurs biosourcés ; stage doctoral au concentrateur de Likasi.",
    ).catch(() => {});
    if (application.docs === 0) {
      const cv = await makeCvPdf(CV_MUJINGA);
      await p.locator('input[type="file"]').first().setInputFiles({ name: "CV-Sylvie-Mujinga.pdf", mimeType: "application/pdf", buffer: cv });
      await p.getByText("CV-Sylvie-Mujinga.pdf").first().waitFor({ timeout: 60_000 });
    }
    await shoot(p, "s8-06-chercheur-brouillon", { fullPage: true, maxHeight: 2000 });
    const section = p.getByTestId("encadrement-section");
    await p.fill("#center-search", s.centerSearch);
    await p.getByRole("listbox", { name: "Centres trouvés" }).getByRole("button", { name: /CRH-UNILU/ }).click();
    if (!application.endorsements.SUPERVISOR) {
      await p.fill("#supervisor-search", s.supervisorSearch);
      await p.getByRole("listbox", { name: "Encadreurs trouvés" }).getByRole("button", { name: /Nsimba/ }).click();
    }
    await shoot(p, "s8-07-chercheur-encadrement", { element: section });
    await clickButton(p, "Enregistrer le brouillon");
    await p.getByTestId("endorsement-center").getByText("En attente").waitFor({ timeout: 20_000 });
    await p.waitForTimeout(1500);
    await shootRegion(p, "s8-08-chercheur-demandes-envoyees", section, p.getByRole("button", { name: "Soumettre ma candidature" }));
    application = q.application(s.email, problemTitle)!;
  }
  await r.context.close();

  // Le centre de recherche, puis l'encadreur facultatif choisi par la chercheuse, acceptent.
  if (application.status === "DRAFT" && application.endorsements.RESEARCH_CENTER === "PENDING") {
    const center = await sessionFor(browser, ACCOUNTS.centerUnilu);
    await goto(center.page, "/centre-recherche/demandes");
    await shoot(center.page, "s8-09-centre-demandes");
    await center.page.getByTestId("endorsement-request").filter({ hasText: s.fullName }).first().click();
    await center.page.waitForURL(/\/centre-recherche\/demandes\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    await settle(center.page);
    await center.page.fill(
      "#endorsement-comment",
      "Le CRH-UNILU accueille ce travail : cellule de flottation Denver et colonne pilote réservées pour le premier semestre 2027.",
    );
    await shoot(center.page, "s8-10-centre-reponse", { fullPage: true, maxHeight: 1900 });
    await clickButton(center.page, "Accepter");
    await center.page.getByText("Réponse enregistrée").first().waitFor({ timeout: 20_000 });
    await center.context.close();
    application = q.application(s.email, problemTitle)!;
  }
  if (application.status === "DRAFT" && application.endorsements.SUPERVISOR === "PENDING") {
    const prof = await sessionFor(browser, ACCOUNTS.professorUnilu);
    await goto(prof.page, "/professeur/encadrements");
    await prof.page.getByTestId("endorsement-request").filter({ hasText: s.fullName }).first().click();
    await prof.page.waitForURL(/\/professeur\/encadrements\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    await settle(prof.page);
    await prof.page.fill("#endorsement-comment", "J'accepte d'assurer l'encadrement scientifique de ce travail.");
    await clickButton(prof.page, "Accepter");
    await prof.page.getByText("Réponse enregistrée").first().waitFor({ timeout: 20_000 });
    await prof.context.close();
    application = q.application(s.email, problemTitle)!;
  }
  if (application.status === "DRAFT") {
    const again = await sessionFor(browser, s.email, s.password);
    await goto(again.page, detail);
    const page = again.page;
    await page.getByTestId("endorsement-center").getByText("Accepté").waitFor({ timeout: 20_000 });
    await shootRegion(page, "s8-11-chercheur-accords", page.getByTestId("encadrement-section"), page.getByRole("button", { name: "Soumettre ma candidature" }));
    await clickButton(page, "Soumettre ma candidature");
    await page.waitForTimeout(3000);
    await settle(page);
    await shoot(page, "s8-12-chercheur-candidature-soumise", { fullPage: true, maxHeight: 1700 });
    await again.context.close();
  }
}

// --- Calculateurs TCO : outils communs ----------------------------------------------------------

const DO_TCO = "/tableau-de-bord/donneur-ordre/tco";
const PME_TCO = "/tableau-de-bord/pme/tco";
const ETU_TCO = "/chercheur/viabilite";

const resultsCard = (page: Page) => page.locator('section[aria-labelledby="tco-results-title"]');
const headerCard = (page: Page) => page.locator("div.rounded-2xl").filter({ has: page.getByTestId("tco-status") }).first();

async function newTcoDossier(page: Page, base: string, title: string, tabLabel: string | null, shot: string, application?: RegExp) {
  await goto(page, base);
  await clickButton(page, "Nouveau dossier");
  const dialog = page.getByRole("dialog");
  if (tabLabel) await dialog.getByLabel(tabLabel, { exact: true }).check();
  await dialog.getByLabel("Intitulé du dossier").fill(title);
  if (application) {
    const option = dialog.locator("#tco-new-application option", { hasText: application }).first();
    await dialog.locator("#tco-new-application").selectOption({ value: (await option.getAttribute("value"))! });
  }
  await shoot(page, shot, { element: dialog });
  await dialog.getByRole("button", { name: "Créer le dossier" }).click();
  await page.waitForURL(new RegExp(`${base}/[0-9a-f-]{36}$`), { timeout: 20_000 });
  await settle(page);
}

async function saveTcoVersion(page: Page, expected: number, note: string, shot?: string) {
  await clickButton(page, "Enregistrer une version");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Note de version (facultatif)").fill(note);
  if (shot) await shoot(page, shot, { element: dialog });
  await dialog.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await page.getByTestId("tco-version-number").getByText(`Version ${expected} sur ${expected}`).waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
}

async function submitTco(page: Page, shot?: string) {
  await clickButton(page, "Soumettre au Jury");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox").check();
  if (shot) await shoot(page, shot, { element: dialog });
  await dialog.getByRole("button", { name: "Signer et soumettre" }).click();
  await page.getByTestId("tco-status").getByText("Soumis au Jury Spécial").waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
}

/** Publie un commentaire dans l'onglet « Echanges » ; `field` : option de « Hypothese concernee » dont le libelle correspond. */
async function tcoComment(page: Page, body: string, field?: RegExp, shot?: string) {
  await page.getByRole("tab", { name: "Échanges" }).click();
  await page.getByLabel("Votre commentaire").fill(body);
  if (field) {
    const option = page.locator("#tco-comment-field option", { hasText: field }).first();
    await page.locator("#tco-comment-field").selectOption({ value: (await option.getAttribute("value"))! });
  }
  if (shot) await shoot(page, shot, { element: page.getByRole("tabpanel") });
  await clickButton(page, "Publier le commentaire");
  await page.getByTestId("tco-comments").getByText(body.slice(0, 40)).waitFor({ timeout: 20_000 });
}

// --- Scenario 9 : calculateur TCO du donneur d'ordre et Jury Special ---------------------------

async function scenario9(browser: Browser) {
  header("Scenario 9 : calculateur TCO du donneur d'ordre et Jury Spécial");
  const s = DATA.s9;
  const state = () => q.tco(ACCOUNTS.principal, s.title);
  let d = state();
  const owner = await sessionFor(browser, ACCOUNTS.principal);
  const p = owner.page;
  if (!d) {
    await goto(p, DO_TCO);
    await shoot(p, "s9-01-do-tco-liste");
    await newTcoDossier(p, DO_TCO, s.title, "Équipement", "s9-02-nouveau-dossier");
    await shoot(p, "s9-03-dossier-vierge");
    d = state()!;
  }
  const url = `${DO_TCO}/${d.id}`;
  if (d.versions === 0) {
    await goto(p, url);
    await clickButton(p, "Charger l'exemple");
    await p.getByTestId("tco-verdict").filter({ hasText: /1\s041\s361/ }).first().waitFor({ timeout: 30_000 });
    await shoot(p, "s9-04-exemple-charge");
    await shootTop(p, "s9-05-resultats", resultsCard(p), 1150);
    await saveTcoVersion(p, 1, "Exemple du calculateur : trois offres comparées sur sept ans.", "s9-06-enregistrer-version");
    d = state()!;
  }
  if (d.status === "DRAFT" && d.versions === 1) {
    await goto(p, url);
    await p.getByLabel("Coût d'une heure d'arrêt", { exact: true }).fill("1200");
    await p.getByTestId("tco-dirty").waitFor({ timeout: 20_000 });
    await p.getByTestId("tco-verdict").filter({ hasText: /1\s138\s498/ }).first().waitFor({ timeout: 30_000 });
    await shoot(p, "s9-07-modification", { element: headerCard(p) });
    await saveTcoVersion(p, 2, "Coût d'arrêt réévalué avec la production horaire du circuit de lixiviation.");
    await p.getByRole("tab", { name: "Historique" }).click();
    await p.getByTestId("tco-history").waitFor({ timeout: 20_000 });
    await shoot(p, "s9-08-historique", { element: p.getByRole("tabpanel") });
    d = state()!;
  }
  if (d.status === "DRAFT" && d.versions >= 2) {
    await goto(p, url);
    for (const format of ["CSV", "PDF"] as const) {
      const download = p.waitForEvent("download", { timeout: 60_000 });
      await p.getByRole("link", { name: `Exporter la version ${d.versions} en ${format}` }).first().click();
      const file = join(SCRATCH, `tco-do-v${d.versions}.${format.toLowerCase()}`);
      await (await download).saveAs(file);
      if (format === "PDF") {
        execFileSync("pdftoppm", ["-r", "90", "-png", "-f", "1", "-l", "1", "-singlefile", file, join(OUT_DIR, "s9-09-rapport-pdf")]);
        console.log("  captured: s9-09-rapport-pdf (rendu du PDF telecharge)");
      }
    }
    await submitTco(p, "s9-10-signature");
    await settle(p);
    await shoot(p, "s9-11-dossier-soumis");
    d = state()!;
  }
  await owner.context.close();

  if (d.status === "SUBMITTED" && d.reviews === 0) {
    const jury = await sessionFor(browser, ACCOUNTS.jury);
    const j = jury.page;
    await goto(j, "/jury");
    await shoot(j, "s9-12-jury-vue-ensemble");
    await goto(j, "/jury/dossiers");
    await shoot(j, "s9-13-jury-dossiers");
    await goto(j, `/jury/dossiers/${d.id}`);
    await shoot(j, "s9-14-jury-dossier");
    await tcoComment(
      j,
      "Le coût d'une heure d'arrêt passe de 800 à 1 200 USD entre les versions 1 et 2 : sur quelle base de production ?",
      /Coût d'une heure d'arrêt/,
      "s9-15-jury-commentaire",
    );
    await j.getByLabel("Motif ou observations").fill(
      "Justifiez le coût d'une heure d'arrêt par les données de production du circuit de lixiviation (rapport mensuel), puis soumettez à nouveau.",
    );
    await shoot(j, "s9-16-jury-demande-correction", { element: j.locator('section[aria-labelledby="tco-decision-title"]') });
    await clickButton(j, "Demander une correction");
    await j.getByTestId("tco-status").getByText("Correction demandée").waitFor({ timeout: 20_000 });
    await jury.context.close();
    d = state()!;
  }
  if (d.status === "CHANGES_REQUESTED") {
    const o = await sessionFor(browser, ACCOUNTS.principal);
    await goto(o.page, url);
    await shoot(o.page, "s9-17-correction-demandee");
    await tcoComment(
      o.page,
      "Production horaire du circuit : 1,1 t de cuivre cathodique ; marge perdue par heure d'arrêt, coûts variables déduits : " +
        "900 USD (rapport de production de septembre 2026).",
    );
    await shoot(o.page, "s9-18-echanges", { element: o.page.getByRole("tabpanel") });
    await o.page.getByRole("tab", { name: "Hypothèses et résultats" }).click();
    await o.page.getByLabel("Coût d'une heure d'arrêt", { exact: true }).fill("900");
    await o.page.getByTestId("tco-dirty").waitFor({ timeout: 20_000 });
    await o.page.waitForTimeout(2500);
    await saveTcoVersion(o.page, d.versions + 1, "Coût d'arrêt issu du rapport de production de septembre 2026.");
    await submitTco(o.page);
    await o.context.close();
    d = state()!;
  }
  if (d.status === "SUBMITTED" && d.reviews === 1) {
    const jury = await sessionFor(browser, ACCOUNTS.jury);
    const j = jury.page;
    await goto(j, `/jury/dossiers/${d.id}`);
    await j.getByLabel("Motif ou observations").fill("Coût d'arrêt désormais justifié par le rapport de production : hypothèses acceptées.");
    await clickButton(j, "Accepter le dossier");
    await j.getByTestId("tco-status").getByText("Accepté").waitFor({ timeout: 20_000 });
    await settle(j);
    await shoot(j, "s9-19-jury-accepte");
    await jury.context.close();
    d = state()!;
  }
  const last = await sessionFor(browser, ACCOUNTS.principal);
  await goto(last.page, url);
  await last.page.getByRole("tab", { name: /^Signatures et décisions/ }).click();
  await shoot(last.page, "s9-20-signatures-decisions", { element: last.page.getByRole("tabpanel") });
  await last.context.close();
}

// --- Scenario 10 : argumentaire de la PME importatrice, saisie en CDF ----------------------------

async function scenario10(browser: Browser) {
  header("Scenario 10 : argumentaire TCO de la PME importatrice, saisie en CDF");
  const s = DATA.s10;
  const state = () => q.tco(ACCOUNTS.sme, s.title);
  let d = state();
  const sme = await sessionFor(browser, ACCOUNTS.sme);
  const p = sme.page;
  if (!d) {
    await goto(p, PME_TCO);
    await shoot(p, "s10-01-pme-tco-liste");
    await newTcoDossier(p, PME_TCO, s.title, "PME importatrice", "s10-02-nouveau-dossier");
    d = state()!;
  }
  if (d.versions === 0) {
    await goto(p, `${PME_TCO}/${d.id}`);
    await clickButton(p, "Charger l'exemple");
    await resultsCard(p).getByText(/4\s988/).first().waitFor({ timeout: 30_000 });
    await shootTop(p, "s10-03-resultats-importatrice", resultsCard(p), 1150);
    await p.getByLabel("Devise de saisie des montants").selectOption("CDF");
    await p.getByTestId("tco-rate").waitFor({ timeout: 20_000 });
    await p.waitForTimeout(3000);
    await shootTop(p, "s10-05-resultats-usd", resultsCard(p), 700);
    await saveTcoVersion(p, 1, "Saisie en francs congolais au taux BCC du jour.");
    await p.getByRole("tab", { name: /^Versions/ }).click();
    await shoot(p, "s10-06-version-cdf", { element: p.getByRole("tabpanel") });
  }
  // Devise de saisie et taux (etat de la version enregistree en CDF, editable).
  await goto(p, `${PME_TCO}/${d.id}`);
  await p.getByTestId("tco-rate").waitFor({ timeout: 20_000 });
  await shootRegion(p, "s10-04-saisie-cdf", p.locator("label", { hasText: "Devise de saisie des montants" }).first(), p.getByTestId("tco-rate"), 16);
  await sme.context.close();
}

// --- Scenario 11 : fiche de viabilite d'un chercheur, lue par son encadrement -------------------

async function scenario11(browser: Browser) {
  header("Scenario 11 : fiche de viabilité rattachée à la candidature, lue par l'encadrement");
  const s8 = DATA.s8;
  const s = DATA.s11;
  const state = () => q.tco(s8.email, s.title);
  let d = state();
  const r = await sessionFor(browser, s8.email, s8.password);
  if (!d) {
    await goto(r.page, ETU_TCO);
    await newTcoDossier(r.page, ETU_TCO, s.title, null, "s11-01-nouvelle-fiche", /réactif de flottation/);
    d = state()!;
  }
  const path = (base: string) => `${base}/${d!.id}`;
  if (d.versions === 0) {
    const p = r.page;
    await goto(p, path(ETU_TCO));
    await p.getByRole("button", { name: /^Exemple : bien/ }).click();
    await p.getByLabel("Entreprise demandeuse", { exact: true }).fill("Nzuri Cuivre & Cobalt SA");
    await p.getByLabel("Laboratoire ou centre de recherche d'accueil", { exact: true }).fill("Centre de Recherche en Hydrométallurgie de l'UNILU");
    await p.getByLabel("Porteur(s) du projet", { exact: true }).fill(s8.fullName);
    await p.getByLabel("Encadreur scientifique", { exact: true }).fill("Prof. Béatrice Nsimba");
    await p.waitForTimeout(3000);
    await shoot(p, "s11-02-fiche-saisie");
    await shootTop(p, "s11-03-fiche-resultats", resultsCard(p), 1150);
    await saveTcoVersion(p, 1, "Première estimation ; prix FOB et besoin annuel à confirmer avec l'entreprise.");
    d = state()!;
  }
  await r.context.close();

  const prof = await sessionFor(browser, ACCOUNTS.professorUnilu);
  await goto(prof.page, "/professeur/viabilite");
  await shoot(prof.page, "s11-04-professeur-fiches");
  await goto(prof.page, path("/professeur/viabilite"));
  await shoot(prof.page, "s11-05-professeur-lecture");
  if (d.comments === 0) {
    await tcoComment(
      prof.page,
      "Un taux d'apprentissage de 85 % suppose une montée en cadence rapide : appuyez-le sur les lots pilotes du CRH-UNILU avant la soutenance.",
      /apprentissage/,
      "s11-06-professeur-commentaire",
    );
  }
  await prof.context.close();

  const center = await sessionFor(browser, ACCOUNTS.centerUnilu);
  await goto(center.page, "/centre-recherche/viabilite");
  await shoot(center.page, "s11-07-centre-fiches");
  await center.context.close();

  const again = await sessionFor(browser, s8.email, s8.password);
  await goto(again.page, path(ETU_TCO));
  await again.page.getByRole("tab", { name: "Échanges" }).click();
  await again.page.getByTestId("tco-comments").waitFor({ timeout: 20_000 });
  await shoot(again.page, "s11-08-chercheur-echanges", { element: again.page.getByRole("tabpanel") });
  await again.context.close();
}

// --- Scenario 12 : administration des calculateurs et verification publique --------------------

async function scenario12(browser: Browser) {
  header("Scenario 12 : paramètres de référence, taux BCC et vérification publique");
  const s = DATA.s12;
  const admin = await sessionFor(browser, ADMIN.email, ADMIN.password);
  const p = admin.page;
  await goto(p, "/admin/tco");
  await shoot(p, "s12-01-admin-tco");
  await goto(p, "/admin/tco/parametres");
  if (!q.paramsPublished()) {
    await clickButton(p, "Publier une nouvelle version");
    await p.getByLabel("f7 : note").fill(s.f7Note);
    await p.fill("#tco-param-note", s.paramsNote);
    // Jusqu'au motif seulement : le numero du bouton « Publier la version N » se deduit des versions
    // affichees, dont celles des tests E2E sont masquees sur les captures.
    await shootRegion(p, "s12-02-parametres-nouvelle-version", p.getByLabel("f7 : note"), p.locator("#tco-param-note"), 16);
    await p.getByRole("button", { name: /^Publier la version \d+$/ }).click();
    await p.getByTestId("tco-params-history").getByText(s.paramsNote).first().waitFor({ timeout: 20_000 });
  }
  await shoot(p, "s12-03-parametres-historique", { element: cardByTitle(p, /Historique des versions/) });
  await goto(p, "/admin/tco/taux-change");
  const rate = q.rate();
  if (!rate.recorded) {
    await p.fill("#tco-rate-date", rate.freeDate);
    await p.fill("#tco-rate-value", s.rate);
    await p.fill("#tco-rate-note", s.rateNote);
    await shoot(p, "s12-04-taux-saisie");
    await clickButton(p, "Enregistrer le taux");
    await p.waitForTimeout(2500);
  }
  await goto(p, "/admin/tco/taux-change");
  await shoot(p, "s12-05-taux-historique", { fullPage: true, maxHeight: 1300 });
  await admin.context.close();

  const dossier = q.tco(ACCOUNTS.principal, DATA.s9.title);
  if (!dossier?.fingerprint) throw new Error("Lancer d'abord le scenario 9 (dossier TCO signe).");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, `/tco/verification/${dossier.fingerprint}`);
  await page.getByTestId("tco-verification-result").waitFor({ timeout: 20_000 });
  await shoot(page, "s12-06-verification-authentique");
  const altered = dossier.fingerprint.replace(/.$/, (c) => (c === "0" ? "1" : "0"));
  await goto(page, `/tco/verification/${altered}`, { allowError: true });
  await page.getByTestId("tco-verification-result").waitFor({ timeout: 20_000 });
  await shoot(page, "s12-07-verification-inconnue");
  await context.close();
}

// --- Menus lateraux des captures non rejouables (scenarios 2 et 4) -----------------------------

async function refreshMenus(browser: Browser) {
  header("Menus latéraux des captures « pendant l'action » (scénarios 2 et 4)");
  const pcl = q.evaluation("PCL");
  const decision = q.decision();
  const campaign = q.campaign();
  if (!pcl || !decision || !campaign) throw new Error("Scenario 2 incomplet : rien a actualiser.");
  const bilanga = await principalSession(browser);
  const donneur = "/tableau-de-bord/donneur-ordre";
  for (const [name, path] of [
    ["s2-03-declaration-entite", donneur],
    ["s2-06-pcl-saisie", `${donneur}/evaluations/${pcl.id}`],
    ["s2-08-pcl-scellee", `${donneur}/evaluations/${pcl.id}`],
    ["s2-23-donneur-ordre-notification", donneur],
    ["s2-24-donneur-ordre-decision", `${donneur}/decisions/${decision.id}`],
  ] as const) {
    await refreshSidebar(bilanga.page, name, path);
  }
  await bilanga.context.close();
  const admin = await sessionFor(browser, ADMIN.email, ADMIN.password);
  for (const [name, path] of [
    ["s2-13-admin-nouvelle-campagne", "/admin/arbitrage/campagnes"],
    ["s2-14-admin-campagne-brouillon", `/admin/arbitrage/campagnes/${campaign.id}`],
    ["s2-18-admin-iac-calcule", `/admin/arbitrage/campagnes/${campaign.id}`],
  ] as const) {
    await refreshSidebar(admin.page, name, path);
  }
  await admin.context.close();
  const kitoko = await sessionFor(browser, ACCOUNTS.principalDiscordance);
  for (const name of ["s4-03-concession-doleance-recue", "s4-06-concession-doleance-resolue"]) {
    await refreshSidebar(kitoko.page, name, `${donneur}/doleances`);
  }
  await kitoko.context.close();
}

async function main() {
  const args = process.argv.slice(2);
  const wanted = new Set(args.filter((a) => /^\d+$/.test(a)).map(Number));
  const menus = args.includes("menus");
  const run = (n: number) => (wanted.size === 0 && !menus) || wanted.has(n);
  loadTestIds();
  const browser = await chromium.launch();
  try {
    if (run(1)) await scenario1(browser);
    if (run(7)) await scenario7(browser);
    if (run(8)) await scenario8(browser);
    if (run(2)) await scenario2(browser);
    if (run(4)) await scenario4(browser);
    if (run(5)) await scenario5(browser);
    if (run(9)) await scenario9(browser);
    if (run(10)) await scenario10(browser);
    if (run(11)) await scenario11(browser);
    if (run(12)) await scenario12(browser);
    if (menus) await refreshMenus(browser);
  } finally {
    await browser.close();
  }
  console.log("\nTerminé.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
