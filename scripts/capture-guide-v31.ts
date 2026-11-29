/**
 * Captures du guide utilisateur pour le dossier developpeur v3.1 (commits f429bcb, 203074f, a368006) :
 * site public v3.1 (Transparence et equite, Universites et laboratoires, Ressources, infographies,
 * contacts des partenariats), comptes « Institutions » invites par l'administration, tableaux de bord
 * internes a double authentification (suivi du Memoire-projet, Parcours PME, jurys et espace des
 * membres de jury), nouveau circuit des tranches de bourse (validation du directeur de memoire et du
 * tuteur, controle de conformite par le responsable du suivi, demande de paiement dans le circuit de la
 * depense) et transparence financiere (Partie E, lot 1).
 *
 *   E2E_BASE_URL=http://localhost:3000 npx tsx scripts/capture-guide-v31.ts
 *
 * Comptes a double authentification : codes TOTP calcules a partir des secrets de demonstration
 * (backend/core/demo/internal_accounts.py, finance_seed.py), comme tests/support/internal.ts.
 *
 * Re-executable sans doublon : chaque ecriture verifie d'abord l'etat en base (invitation et compte de
 * l'institution, rapport a mi-parcours de Grace Kalala et sa demande de paiement, paiement). Une
 * ecriture deja faite n'est pas rejouee ; sa capture « pendant la saisie » est conservee.
 * Donnees creees : fictives, signalees « (démonstration) ».
 */
import { chromium, type Browser, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { join } from "node:path";
import {
  ADMIN,
  BASE_URL,
  DEMO_PASSWORD,
  OUT_DIR,
  captured,
  djangoShell,
  freshTotp,
  goto,
  loadTestIds,
  newContext,
  sessionFor,
  settle,
  shoot,
} from "./guide-capture-lib";

const MFA = {
  memoire: { email: "suivi.memoire@gcl.demo.cd", secret: "GCLDEMOSUIVIMEMOIREPROJETAAAAAAA" },
  pme: { email: "suivi.pme@gcl.demo.cd", secret: "GCLDEMOSUIVIPARCOURSPMEAAAAAAAAA" },
  jurys: { email: "suivi.jurys@gcl.demo.cd", secret: "GCLDEMOSUIVIJURYSAAAAAAAAAAAAAAA" },
  finances: { email: "finances@gcl.demo.cd", secret: "GCLDEMOFINANCESGESTIONAAAAAAAAAA" },
  paiements: { email: "paiements@gcl.demo.cd", secret: "GCLDEMOFINANCESPAIEMENTSAAAAAAAA" },
  chef: { email: "chef.projet1@gcl.demo.cd", secret: "GCLDEMOCHEFPROJETUNAAAAAAAAAAAAA" },
  validation: { email: "validation@gcl.demo.cd", secret: "GCLDEMOVALIDATIONDEPENSESAAAAAAA" },
  coordination: { email: "coordination@gcl.demo.cd", secret: "GCLDEMOCOORDINATIONAAAAAAAAAAAAA" },
  audit: { email: "audit.financier@gcl.demo.cd", secret: "GCLDEMOAUDITFINANCIERAAAAAAAAAAA" },
  kivu: { email: "partenaire.kivu@gcl.demo.cd", secret: "GCLDEMOPARTENAIREKIVUAAAAAAAAAAA" },
  katanga: { email: "partenaire.katanga@gcl.demo.cd", secret: "GCLDEMOPARTENAIREKATANGAAAAAAAAA" },
} as const;
type MfaAccount = keyof typeof MFA;

const INSTITUTION_DEMO = "institution@ministere.demo.cd";
const INVITED = {
  organization: "Ministère de l'Industrie (démonstration)",
  fullName: "Jean-Pierre Mbala",
  title: "Directeur de cabinet",
  email: "cabinet@industrie.demo.cd",
  phone: "+243 815 000 214",
  password: "Industrie!2026#Cabinet",
};
const GRACE = "grace.kalala@etu.unikin.ac.cd";
const PROFESSOR = "albert.mbaya@unikin.ac.cd";
const VIRUNGA = "contact@virunga-energie.cd";
const PARTNER_SPACE = "contact@anapi.cd";
const JURY_MEMBER = "jury@gcl.demo.cd";

const only = (process.env.GUIDE_ONLY ?? "").split(",").filter(Boolean);
const run = (section: string) => only.length === 0 || only.includes(section);

function py<T>(code: string): T {
  const out = djangoShell(`import json\n${code}\nprint("JSON=" + json.dumps(result, default=str))`);
  const line = out.split("\n").find((l) => l.startsWith("JSON="));
  if (!line) throw new Error(`Sortie inattendue :\n${out}`);
  return JSON.parse(line.slice(5)) as T;
}

async function pdf(title: string, lines: string[]): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const ascii = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\x20-\x7e]/g, "-");
  page.drawText(ascii(title), { x: 60, y: 760, size: 16, font });
  lines.forEach((l, i) => page.drawText(ascii(l), { x: 60, y: 720 - i * 22, size: 11, font }));
  return Buffer.from(await doc.save());
}

const wait = (page: Page, ms: number) => page.waitForTimeout(ms);

async function mfaSession(browser: Browser, account: MfaAccount) {
  return sessionFor(browser, MFA[account].email, DEMO_PASSWORD, MFA[account].secret);
}

/** Lance une section ; une erreur est signalee sans interrompre les suivantes. */
async function section(name: string, fn: () => Promise<void>) {
  if (!run(name)) return;
  console.log(`== ${name} ==`);
  try {
    await fn();
  } catch (error) {
    console.error(`  /!\\ section ${name} interrompue :`, (error as Error).message.split("\n")[0]);
  }
}

// --- Etat en base --------------------------------------------------------------------------------------

interface GraceState {
  followUp: string;
  d2: { id: string; status: string; versions: number; opinions: string[]; decisions: number; tranche: string };
  expense: { id: string; status: string; documents: number; signatures: number; payments: number } | null;
}

function graceState(): GraceState {
  return py<GraceState>(`
from followup.models import FollowUp
from finance.models import Expense
f = FollowUp.objects.get(scholar__email=${JSON.stringify(GRACE)})
d = f.deliverables.get(order=2)
e = Expense.objects.filter(origin="FOLLOWUP_TRANCHE", origin_id=d.id).first()
result = {"followUp": str(f.id),
  "d2": {"id": str(d.id), "status": d.status, "versions": d.versions.count(),
         "opinions": [f"{o.role}:{o.recommendation}" for v in d.versions.all() for o in v.opinions.all()],
         "decisions": sum(v.decisions.count() for v in d.versions.all()), "tranche": str(getattr(d, "tranche_status", ""))},
  "expense": ({"id": str(e.id), "status": e.status, "documents": e.documents.count(), "signatures": e.signatures.count(), "payments": e.payments.count()} if e else None)}
`);
}

// --- Captures ------------------------------------------------------------------------------------------

async function publicSite(browser: Browser) {
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/transparence");
  await shoot(page, "150-transparence", { fullPage: true, maxHeight: 2200 });
  await goto(page, "/universites-laboratoires");
  await shoot(page, "151-universites-laboratoires", { fullPage: true, maxHeight: 2000 });
  await goto(page, "/ressources");
  await shoot(page, "152-ressources", { fullPage: true, maxHeight: 2200 });
  await goto(page, "/a-propos");
  const infographic = page.locator("figure, section").filter({ has: page.locator("picture") }).first();
  if (await infographic.count()) await shoot(page, "153b-infographie", { element: infographic });
  await goto(page, "/contact");
  const partners = page.locator("section, div").filter({ hasText: "partenariats@generationcontenulocal.cd" }).filter({ hasText: "sponsoring@" }).last();
  if (await partners.count()) await shoot(page, "154-contact-partenariats", { element: partners });
  await goto(page, "/guichets/gcl-mvcs");
  await shoot(page, "03c-guichet-tdr", { fullPage: true, maxHeight: 1500 });
  await goto(page, "/inscription?profil=institution");
  await shoot(page, "155-inscription-institution-avis", { element: page.getByTestId("institution-notice") });
  await context.close();

  // Infographie en version mobile (moins de 768 px de large).
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", reducedMotion: "reduce", deviceScaleFactor: 2 });
  const { presetCookieConsent } = await import("../tests/support/cookie-consent");
  await presetCookieConsent(mobile, BASE_URL);
  const m = await mobile.newPage();
  await goto(m, "/pme");
  const pic = m.locator("picture").first();
  // Bandeau de navigation fixe masque : il se superposerait a l'infographie sur la capture.
  await m.addStyleTag({ content: "header{display:none !important}" });
  await pic.scrollIntoViewIfNeeded();
  await wait(m, 1500);
  const box = await pic.boundingBox();
  if (box) {
    const scrollY = await m.evaluate(() => window.scrollY);
    await m.screenshot({ path: join(OUT_DIR, "153-infographie-mobile.png"), fullPage: true, clip: { x: 0, y: box.y + scrollY - 10, width: 390, height: Math.min(box.height + 20, 1500) } });
    captured.push("153-infographie-mobile");
    console.log("  captured: 153-infographie-mobile");
  }
  await goto(m, "/");
  await m.screenshot({ path: join(OUT_DIR, "153c-accueil-mobile.png") });
  captured.push("153c-accueil-mobile");
  await mobile.close();
}

async function mfaLoginScreen(browser: Browser) {
  // Ecran du code a 6 chiffres demande apres le mot de passe (compte du suivi du Memoire-projet).
  const context = await newContext(browser);
  const page = await context.newPage();
  await wait(page, 13_000);
  await page.goto(`${BASE_URL}/connexion`, { waitUntil: "load" });
  await page.fill("#email", MFA.jurys.email);
  await page.fill("#password", DEMO_PASSWORD);
  await page.click('button[type="submit"]');
  await page.locator("#mfaCode").waitFor({ state: "visible", timeout: 15_000 });
  await settle(page);
  await shoot(page, "156-connexion-code");
  await page.fill("#mfaCode", await freshTotp(page, MFA.jurys.secret));
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/connexion"), { timeout: 15_000 });
  await context.close();
}

async function institutions(browser: Browser) {
  const invited = py<{ invitation: boolean; account: boolean }>(`
from research.models import PlatformInvitation
from accounts.models import User
result = {"invitation": PlatformInvitation.objects.filter(email=${JSON.stringify(INVITED.email)}).exists(),
  "account": User.objects.filter(email=${JSON.stringify(INVITED.email)}).exists()}
`);
  {
    const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
    await goto(page, "/admin/institutions");
    if (!invited.invitation) {
      await page.locator("#institution-name").fill(INVITED.organization);
      await page.locator("#institution-contact-name").fill(INVITED.fullName);
      await page.locator("#institution-contact-title").fill(INVITED.title);
      await page.locator("#institution-contact-email").fill(INVITED.email);
      await shoot(page, "160-admin-institutions-invitation", { element: page.getByTestId("institution-invite-form").locator("xpath=ancestor::*[contains(@class,'rounded')][1]") });
      await page.getByRole("button", { name: "Envoyer l'invitation" }).click();
      await page.getByText("Invitation envoyée").first().waitFor({ timeout: 15_000 });
      await wait(page, 1500);
    }
    await goto(page, "/admin/institutions");
    await shoot(page, "161-admin-institutions", { fullPage: true, maxHeight: 1800 });
    await goto(page, "/admin/acces-financiers");
    await shoot(page, "162-admin-acces-financiers", { fullPage: true, maxHeight: 1800 });
    await context.close();
  }
  if (!invited.account) {
    const token = djangoShell(
      `from research.models import PlatformInvitation\nfrom research.services import reissue_invitation_token\n` +
        `i = PlatformInvitation.objects.filter(email=${JSON.stringify(INVITED.email)}, accepted_at__isnull=True, revoked_at__isnull=True).latest("created_at")\n` +
        `print("TOKEN=" + reissue_invitation_token(i))`,
    )
      .split("\n")
      .find((l) => l.startsWith("TOKEN="))!
      .slice(6)
      .trim();
    const context = await newContext(browser);
    const page = await context.newPage();
    await goto(page, `/inscription?invitation=${token}`);
    await page.locator("#email").fill(INVITED.email);
    await page.locator("#phone").fill(INVITED.phone).catch(() => {});
    await page.locator("#password").fill(INVITED.password);
    await page.locator("#acceptTerms").check();
    await page.locator("#acceptPolicies").check(); // Dossier v7.5 : politiques anticorruption et tolerance zero.
    await shoot(page, "163-institution-inscription", { fullPage: true, maxHeight: 1700 });
    await wait(page, 13_000);
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    await page.getByText("Votre compte est prêt").first().waitFor({ timeout: 20_000 });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, INVITED.email, INVITED.password);
    await goto(page, "/institution");
    // Le premier affichage (message complet) a pu etre consomme par la redirection de connexion :
    // « À propos de mon espace » rouvre le meme message de presentation.
    if (!(await page.getByTestId("welcome-first").count())) {
      const about = page.getByTestId("welcome-about-link");
      if (await about.count()) {
        await about.click();
        await wait(page, 800);
      }
    }
    const panel = page.locator("[data-testid='welcome-first'], [data-testid='welcome-about']").first();
    if (await panel.count()) await shoot(page, "164-institution-bienvenue", { element: panel });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, INSTITUTION_DEMO);
    await goto(page, "/institution");
    await shoot(page, "165-institution-vue-ensemble", { fullPage: true, maxHeight: 1700 });
    await goto(page, "/institution/verrous");
    await shoot(page, "166-institution-verrous");
    const link = page.locator("main a[href*='/institution/verrous/']").filter({ hasNotText: /Déposer/ }).first();
    const href = (await link.count()) ? await link.getAttribute("href") : null;
    if (href && !href.endsWith("/nouvelle")) {
      await goto(page, href);
      await shoot(page, "166b-institution-verrou", { fullPage: true, maxHeight: 1700 });
    }
    await goto(page, "/institution/verrous/nouvelle");
    await shoot(page, "166c-institution-nouveau-verrou", { fullPage: true, maxHeight: 1700 });
    await goto(page, "/institution/indicateurs");
    await shoot(page, "167-institution-indicateurs", { fullPage: true, maxHeight: 2200 });
    await goto(page, "/institution/documents");
    await shoot(page, "168-institution-documents", { fullPage: true, maxHeight: 1700 });
    await context.close();
  }
  {
    // Message de presentation d'un espace (dossier v3.1) : espace partenaire, « À propos de mon espace ».
    const { context, page } = await sessionFor(browser, PARTNER_SPACE);
    await goto(page, "/partenaire");
    const about = page.getByTestId("welcome-about-link");
    if (await about.count()) {
      await about.click();
      await wait(page, 800);
    }
    const panel = page.locator("[data-testid='welcome-about'], [data-testid='welcome-first']").first();
    if (await panel.count()) await shoot(page, "169-presentation-espace", { element: panel });
    await shoot(page, "18-partenaire-tableau-de-bord", { fullPage: true, maxHeight: 1500 });
    await context.close();
  }
}

async function memoire(browser: Browser) {
  const chantal = py<{ id: string }>(
    `from followup.models import FollowUp\nresult = {"id": str(FollowUp.objects.get(scholar__email="chantal.ilunga@etu.unikin.ac.cd", convention_reference="DEMO-CONV-2026-001").id)}`,
  );
  const { context, page } = await mfaSession(browser, "memoire");
  await goto(page, "/suivi-memoire");
  await shoot(page, "170-suivi-memoire-vue", { fullPage: true, maxHeight: 2000 });
  await goto(page, `/suivi-memoire/projets/${chantal.id}`);
  await shoot(page, "171-suivi-memoire-projet", { fullPage: true, maxHeight: 2400 });
  const thread = page.getByTestId("project-thread");
  if (await thread.count()) await shoot(page, "174-suivi-memoire-echanges", { element: thread.locator("xpath=ancestor::*[contains(@class,'rounded-2xl')][1]") });
  // Controle de conformite du rapport a mi-parcours de Chantal : rempli pour la capture, jamais envoye.
  const decision = page.getByTestId("decision-form-2");
  if (await decision.count()) {
    await decision.locator("select").first().selectOption("A_CORRIGER");
    await decision.locator("textarea").nth(0).fill("Rapport incomplet : la seconde coopérative pilote n'est pas documentée.");
    await decision.locator("textarea").nth(1).fill("Ajouter les résultats de la seconde coopérative et les relevés de pluviométrie utilisés.");
    await wait(page, 400);
    await shoot(page, "125-admin-suivi-decision", { element: page.getByTestId("deliverable-2") });
  }
  await goto(page, "/suivi-memoire/indicateurs");
  await shoot(page, "172-suivi-memoire-indicateurs", { fullPage: true, maxHeight: 2000 });
  await goto(page, "/suivi-memoire/annuaire");
  await shoot(page, "173-suivi-memoire-annuaire", { fullPage: true, maxHeight: 1700 });
  await context.close();
}

/**
 * Demande de paiement d'une tranche dans le circuit de la depense : piece justificative (gestion
 * financiere), validation (comite de validation), paiement (responsable des paiements). `captures` :
 * captures 185 a 190 (tranche 2 de Grace Kalala) ; la tranche 1 suit le meme circuit sans capture.
 */
async function processExpense(browser: Browser, expenseId: string, tranche: string, captures: boolean) {
  const exp = () => expenseState(expenseId);
  {
    const { context, page } = await mfaSession(browser, "finances");
    await goto(page, "/finances/depenses");
    if (captures) await shoot(page, "185-finances-depenses", { fullPage: true, maxHeight: 1800 });
    await goto(page, `/finances/depenses/${expenseId}`);
    if (exp().documents === 0) {
      await page.locator("#piece-kind").selectOption("ETAT_PAIEMENT");
      await page.locator("#piece-file").setInputFiles({
        name: "etat-de-paiement-bourse-grace-kalala.pdf",
        mimeType: "application/pdf",
        buffer: await pdf("Etat de paiement - bourse (demonstration)", [tranche, "Beneficiaire : Grace Kalala."]),
      });
      if (captures) await shoot(page, "186-finances-depense-piece", { fullPage: true, maxHeight: 2000 });
      await page.getByRole("button", { name: "Rattacher" }).click();
      await page.getByText("Pièce rattachée").first().waitFor({ timeout: 30_000 });
      await wait(page, 1500);
    }
    await context.close();
  }
  {
    const { context, page } = await mfaSession(browser, "validation");
    await goto(page, "/validation-depenses");
    if (captures) await shoot(page, "187-validation-accueil", { fullPage: true, maxHeight: 1700 });
    await goto(page, `/validation-depenses/depenses/${expenseId}`);
    if (exp().signatures === 0) {
      await page.getByText("Je déclare n'avoir aucun intérêt").click();
      await page.locator("#validation-comment").fill("Tranche conforme au plan de livrables ; pièce justificative jointe.");
      if (captures) await shoot(page, "188-validation-depense", { fullPage: true, maxHeight: 2000 });
      await page.getByRole("button", { name: "Valider", exact: true }).click();
      await page.getByText("Dépense validée").first().waitFor({ timeout: 30_000 });
      await wait(page, 1500);
    }
    await context.close();
  }
  {
    const { context, page } = await mfaSession(browser, "paiements");
    await goto(page, `/finances/depenses/${expenseId}`);
    if (exp().payments === 0) {
      await page.locator("#pay-means").selectOption("VIREMENT");
      const options = await page.locator("#pay-account option").allTextContents();
      const bank = options.findIndex((o, i) => i > 0 && /USD/.test(o) && !/caisse|mobile/i.test(o));
      await page.locator("#pay-account").selectOption({ index: bank > 0 ? bank : 1 });
      await page.locator("#pay-ref").fill(captures ? "DEMO-MM-2026-0907" : "DEMO-VIR-2026-0412");
      if (captures) await shoot(page, "189-paiement-depense", { fullPage: true, maxHeight: 2000 });
      await page.getByRole("button", { name: /^Payer/ }).click();
      await page.getByText("Paiement enregistré").first().waitFor({ timeout: 30_000 });
      await wait(page, 2000);
    }
    if (captures) {
      await goto(page, `/finances/depenses/${expenseId}`);
      await shoot(page, "190-depense-payee", { fullPage: true, maxHeight: 2000 });
    }
    await context.close();
  }
}

function expenseState(id: string): { documents: number; signatures: number; payments: number } {
  return py(`
from finance.models import Expense
e = Expense.objects.get(id=${JSON.stringify(id)})
result = {"documents": e.documents.count(), "signatures": e.signatures.count(), "payments": e.payments.count()}
`);
}

/** Demande de paiement de la tranche `order` de Grace Kalala (creee par la decision de validation). */
function graceExpense(order: number): string | null {
  return py<string | null>(`
from followup.models import FollowUp
from finance.models import Expense
f = FollowUp.objects.get(scholar__email=${JSON.stringify(GRACE)})
d = f.deliverables.get(order=${order})
e = Expense.objects.filter(origin="FOLLOWUP_TRANCHE", origin_id=d.id).first()
result = str(e.id) if e else None
`);
}

async function trancheCircuit(browser: Browser) {
  // Tranche 1 (plan de recherche, validee par scripts/capture-guide-suivi.ts) : payee par le meme circuit.
  const first = graceExpense(1);
  if (first && expenseState(first).payments === 0) await processExpense(browser, first, "Tranche 1 : plan de recherche (fictif).", false);
  let s = graceState();
  const d2 = () => s.d2;
  if (d2().versions === 0) {
    const { context, page } = await sessionFor(browser, GRACE);
    await goto(page, "/etudiant/suivi");
    const deliverable = page.getByTestId("deliverable-2");
    const deposit = page.getByTestId("deposit-form-2");
    // Le formulaire du prochain livrable attendu est deja ouvert ; sinon, on l'ouvre.
    if (!(await deposit.count())) await deliverable.getByRole("button", { name: "Déposer ce livrable" }).click();
    await deposit.locator("input[type='file']").setInputFiles({
      name: "rapport-mi-parcours-grace-kalala.pdf",
      mimeType: "application/pdf",
      buffer: await pdf("Rapport a mi-parcours (demonstration)", ["Modele de prevision des crues a 48 heures : premiers resultats.", "Releves de debit de la prise d'eau, saison des pluies 2026."]),
    });
    await deposit.locator("textarea").first().fill("Premiers résultats du modèle de prévision, calés sur les relevés de débit fournis par Virunga Énergie.");
    await shoot(page, "180-etudiant-depot-mi-parcours", { element: deliverable });
    await deposit.getByRole("button", { name: "Déposer" }).click();
    await page.getByText("Livrable déposé").first().waitFor({ timeout: 30_000 });
    await context.close();
    s = graceState();
  }
  async function opinion(email: string, base: string, role: string, comment: string, values: string[], shotName: string) {
    if (d2().opinions.some((o) => o.startsWith(`${role}:`))) return;
    const { context, page } = await sessionFor(browser, email);
    await goto(page, `${base}/${s.followUp}`);
    const form = page.getByTestId("opinion-form-2");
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
    s = graceState();
  }
  await opinion(PROFESSOR, "/professeur/suivi", "ENCADREUR", "Résultats solides : la méthode est conforme au plan de recherche ; je valide ce livrable.", ["4", "4", "4", "5"], "181-professeur-avis-valider");
  await opinion(VIRUNGA, "/entreprise/suivi", "TUTEUR", "Les prévisions concordent avec nos relevés de la saison ; validé côté entreprise.", ["4", "4", "5", "4"], "182-tuteur-avis-valider");

  {
    const { context, page } = await mfaSession(browser, "memoire");
    const url = `/suivi-memoire/projets/${s.followUp}`;
    await goto(page, url);
    if (d2().decisions === 0) {
      const decision = page.getByTestId("decision-form-2");
      await decision.locator("select").first().selectOption("VALIDE");
      await decision.locator("textarea").first().fill("Rapport conforme au plan, validé par le directeur de mémoire et le tuteur industriel.");
      await wait(page, 400);
      await shoot(page, "183-suivi-controle-conformite", { element: page.getByTestId("deliverable-2") });
      await decision.getByRole("button", { name: "Enregistrer la décision" }).click();
      await page.getByText("Tranche validée").first().waitFor({ timeout: 30_000 });
      await wait(page, 1500);
      s = graceState();
      await goto(page, url);
    }
    await shoot(page, "184-suivi-demande-paiement", { element: page.getByTestId("deliverable-2") });
    await context.close();
  }
  if (!s.expense) throw new Error("Demande de paiement de la tranche de Grace introuvable");
  const expenseId = s.expense.id;

  await processExpense(browser, expenseId, "Tranche 2 : rapport a mi-parcours, 900 USD (fictif).", true);
  s = graceState();
  {
    const { context, page } = await mfaSession(browser, "memoire");
    await goto(page, `/suivi-memoire/projets/${s.followUp}`);
    await shoot(page, "191-suivi-tranche-payee", { element: page.getByTestId("deliverable-2") });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, GRACE);
    await goto(page, "/etudiant/suivi");
    await shoot(page, "192-etudiant-tranches-payees", { element: page.getByTestId("tranche-summary") });
    await context.close();
  }
}

/** Ecrans d'etat du suivi des boursiers repris avec la charte et les libelles actuels. */
async function suiviStates(browser: Browser) {
  const demo = py<{ followUp: string; application: string }>(
    `from followup.models import FollowUp\nf = FollowUp.objects.get(scholar__email="chantal.ilunga@etu.unikin.ac.cd", convention_reference="DEMO-CONV-2026-001")\nresult = {"followUp": str(f.id), "application": str(f.application_id)}`,
  );
  {
    const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
    await goto(page, "/admin");
    await shoot(page, "19-admin-tableau-de-bord");
    await shoot(page, "120-admin-accueil-suivi", { element: page.getByTestId("admin-home-suivi") });
    await goto(page, "/admin/suivi");
    await shoot(page, "122-admin-suivi", { fullPage: true, maxHeight: 1900 });
    await goto(page, "/admin/suivi/grilles");
    await shoot(page, "123-admin-suivi-grilles", { fullPage: true, maxHeight: 1700 });
    await goto(page, `/admin/suivi/${demo.followUp}`);
    await shoot(page, "124-admin-suivi-dossier", { fullPage: true, maxHeight: 2200 });
    await shoot(page, "127-admin-suivi-historique", { element: page.getByTestId("event-history") });
    await goto(page, `/admin/candidatures/${demo.application}`);
    await shoot(page, "128-admin-candidature-suivi", { element: page.getByTestId("follow-up-card") });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, "chantal.ilunga@etu.unikin.ac.cd");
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
  {
    const { context, page } = await sessionFor(browser, PROFESSOR);
    await goto(page, "/professeur/suivi");
    await shoot(page, "143-professeur-suivi-liste");
    await goto(page, `/professeur/suivi/${demo.followUp}`);
    await shoot(page, "144-professeur-suivi-dossier", { fullPage: true, maxHeight: 2200 });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, "ler.unikin@recherche.demo.cd");
    await goto(page, "/centre-recherche/suivi");
    await shoot(page, "145-centre-suivi-liste");
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, "contact@agrocongo-transformation.cd");
    await goto(page, "/entreprise/suivi");
    await shoot(page, "146-entreprise-suivi-liste");
    await goto(page, `/entreprise/suivi/${demo.followUp}`);
    await shoot(page, "147-entreprise-suivi-dossier", { fullPage: true, maxHeight: 2200 });
    await context.close();
  }
}

async function pme(browser: Browser) {
  const tshikala = py<{ id: string | null }>(
    `from pme_followup.models import PmeJourney\nj = PmeJourney.objects.filter(entity_name__icontains="Tshikala").first()\nresult = {"id": str(j.id) if j else None}`,
  );
  const { context, page } = await mfaSession(browser, "pme");
  await goto(page, "/suivi-pme");
  await shoot(page, "200-suivi-pme-vue", { fullPage: true, maxHeight: 2000 });
  await goto(page, "/suivi-pme/pme");
  await shoot(page, "201-suivi-pme-liste", { fullPage: true, maxHeight: 1500 });
  if (tshikala.id) {
    await goto(page, `/suivi-pme/pme/${tshikala.id}`);
    await shoot(page, "202-suivi-pme-fiche", { fullPage: true, maxHeight: 2400 });
  }
  await goto(page, "/suivi-pme/attestations");
  await shoot(page, "203-suivi-pme-attestations", { fullPage: true, maxHeight: 1500 });
  await context.close();
}

async function juries(browser: Browser) {
  const ids = py<{ sc: string | null; js: string | null }>(
    `from juries.models import JurySession\nsc = JurySession.objects.filter(reference="SC-2026-001").first()\njs = JurySession.objects.filter(reference="JS-2026-001").first()\nresult = {"sc": str(sc.id) if sc else None, "js": str(js.id) if js else None}`,
  );
  {
    const { context, page } = await mfaSession(browser, "jurys");
    await goto(page, "/suivi-jurys");
    await shoot(page, "210-suivi-jurys-vue", { fullPage: true, maxHeight: 2000 });
    await goto(page, "/suivi-jurys/sessions");
    await shoot(page, "211-suivi-jurys-sessions", { fullPage: true, maxHeight: 1800 });
    if (ids.js) {
      await goto(page, `/suivi-jurys/sessions/${ids.js}`);
      await shoot(page, "212-suivi-jurys-composition", { fullPage: true, maxHeight: 2400 });
    }
    if (ids.sc) {
      await goto(page, `/suivi-jurys/sessions/${ids.sc}`);
      await shoot(page, "213-suivi-jurys-pv-signe", { fullPage: true, maxHeight: 2600 });
    }
    await goto(page, "/suivi-jurys/suivi-evaluation");
    await shoot(page, "214-suivi-jurys-suivi-evaluation", { fullPage: true, maxHeight: 2200 });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, JURY_MEMBER);
    await goto(page, "/espace-jury");
    await shoot(page, "215-espace-jury", { fullPage: true, maxHeight: 1500 });
    if (ids.sc) {
      await goto(page, `/espace-jury/sessions/${ids.sc}`);
      await shoot(page, "216-espace-jury-session", { fullPage: true, maxHeight: 2400 });
      const dossier = page.locator("main a[href*='/espace-jury/dossiers/']").first();
      const href = (await dossier.count()) ? await dossier.getAttribute("href") : null;
      if (href) {
        await goto(page, href);
        await shoot(page, "217-espace-jury-dossier", { fullPage: true, maxHeight: 2200 });
      }
    }
    await context.close();
  }
}

async function finance(browser: Browser) {
  const ex = py<{ contresigner: string | null; rejected: string | null; pmExpense: string | null }>(`
from finance.models import Expense
c = Expense.objects.filter(status="A_CONTRESIGNER").first()
r = Expense.objects.filter(status="REJETEE").first()
p = Expense.objects.filter(committed_by__email="chef.projet1@gcl.demo.cd").order_by("-committed_at").first()
result = {"contresigner": str(c.id) if c else None, "rejected": str(r.id) if r else None, "pmExpense": str(p.id) if p else None}
`);
  {
    const { context, page } = await mfaSession(browser, "finances");
    await goto(page, "/finances");
    await shoot(page, "220-finances-vue", { fullPage: true, maxHeight: 2200 });
    await goto(page, "/finances/conventions");
    await shoot(page, "221-finances-conventions", { fullPage: true, maxHeight: 2000 });
    await goto(page, "/finances/recettes");
    await shoot(page, "222-finances-recettes", { fullPage: true, maxHeight: 1800 });
    await goto(page, "/finances/synchronisation");
    await shoot(page, "223-finances-synchronisation", { fullPage: true, maxHeight: 2000 });
    await context.close();
  }
  {
    const { context, page } = await mfaSession(browser, "chef");
    await goto(page, "/chef-projet");
    await shoot(page, "224-chef-projet-vue", { fullPage: true, maxHeight: 2000 });
    await goto(page, "/chef-projet/depenses");
    await shoot(page, "225-chef-projet-depenses", { fullPage: true, maxHeight: 2200 });
    if (ex.pmExpense) {
      await goto(page, `/chef-projet/depenses/${ex.pmExpense}`);
      await shoot(page, "225b-chef-projet-depense", { fullPage: true, maxHeight: 1800 });
    }
    await context.close();
  }
  {
    const { context, page } = await mfaSession(browser, "validation");
    await goto(page, "/validation-depenses/tableau-de-bord");
    await shoot(page, "226-validation-tableau-de-bord", { fullPage: true, maxHeight: 2000 });
    if (ex.contresigner) {
      await goto(page, `/validation-depenses/depenses/${ex.contresigner}`);
      await shoot(page, "227-validation-double-signature", { fullPage: true, maxHeight: 2000 });
    }
    await context.close();
  }
  {
    const { context, page } = await mfaSession(browser, "coordination");
    await goto(page, "/coordination");
    await shoot(page, "228-coordination-vue", { fullPage: true, maxHeight: 2200 });
    await goto(page, "/coordination/a-valider");
    await shoot(page, "229-coordination-a-valider", { fullPage: true, maxHeight: 1600 });
    if (ex.contresigner) {
      await goto(page, `/coordination/depenses/${ex.contresigner}`);
      await shoot(page, "229b-coordination-contresigner", { fullPage: true, maxHeight: 2000 });
    }
    await goto(page, "/coordination/conventions");
    await shoot(page, "230-coordination-conventions", { fullPage: true, maxHeight: 2200 });
    await goto(page, "/coordination/acces");
    await shoot(page, "233-coordination-acces", { fullPage: true, maxHeight: 2000 });
    await context.close();
  }
  {
    const { context, page } = await mfaSession(browser, "audit");
    await goto(page, "/audit-financier");
    await shoot(page, "234-audit-financier-vue", { fullPage: true, maxHeight: 2000 });
    await goto(page, "/audit-financier/journal");
    const verify = page.getByRole("button", { name: /Vérifier l.intégrité/ });
    if (await verify.count()) {
      await verify.click();
      await wait(page, 3000);
    }
    await shoot(page, "235-audit-journal-verifie", { fullPage: true, maxHeight: 2000 });
    if (ex.rejected) {
      await goto(page, `/audit-financier/depenses/${ex.rejected}`);
      await shoot(page, "236-audit-depense-rejetee", { fullPage: true, maxHeight: 1800 });
    }
    await context.close();
  }
  for (const [account, name] of [
    ["kivu", "237-partenaire-niveau-1"],
    ["katanga", "238-partenaire-niveau-2"],
  ] as const) {
    const { context, page } = await mfaSession(browser, account);
    await goto(page, "/partenaire/transparence");
    await shoot(page, name, { fullPage: true, maxHeight: 2600 });
    await context.close();
  }
}

async function main() {
  loadTestIds();
  const browser = await chromium.launch();
  await section("public", () => publicSite(browser));
  await section("mfa", () => mfaLoginScreen(browser));
  await section("institutions", () => institutions(browser));
  await section("memoire", () => memoire(browser));
  await section("tranches", () => trancheCircuit(browser));
  await section("suivi", () => suiviStates(browser));
  await section("pme", () => pme(browser));
  await section("jurys", () => juries(browser));
  await section("finance", () => finance(browser));
  await browser.close();
  console.log(`\nTerminé : ${captured.length} captures (${BASE_URL})`, captured.join(", "));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
