/**
 * Captures du guide utilisateur pour le Registre GCL de la propriete reelle des PME (commit 3b252db ;
 * docs/technical-guide/19-registre-propriete-reelle.md). Fichiers rpr-NN-*.png.
 *
 *   DATABASE_URL=postgres://gcl@localhost:5433/gcl_guide DEMO_FEATURES_ENABLED=true E2E_BASE_URL=http://localhost:3000 \
 *     npx tsx scripts/capture-guide-registre.ts [mpme affectation agent decision comite donneur tshikala public]
 *
 * Parcours executes reellement par l'interface, avec le compte de chaque acteur (seed de demonstration
 * backend/core/demo/ownership_registry_seed.py, donnees fictives « EXEMPLE ») :
 * - mpme : Kanyama Equipements (« Brouillon ») reprend sa declaration ; chaque etape de l'assistant est
 *   capturee ; deux controles automatiques sont montres en saisissant un RCCM mal forme puis un total de
 *   90 %, aussitot corriges (valeurs du seed restaurees) ; les pieces de l'Annexe 2 sont televersees (PDF
 *   fictifs « (EXEMPLE) » generes par le script) ; le lien de consentement est envoye par le bouton de
 *   l'assistant (lien de demonstration affiche par l'interface quand SMS_DEMO_ECHO=true : aucun jeton
 *   n'est cree ou lu en base) et ouvert sans compte ; consentement et declaration sur l'honneur sont
 *   signes avec le code SMS a usage unique affiche en demonstration (SMS_DEMO_ECHO=true). Le code de la
 *   declaration part au telephone du representant legal declare en section A (numero fictif du seed,
 *   affiche masque avant l'envoi), puis la declaration est deposee (Kanyama passe a « Depose ») ;
 * - kasai : l'Imprimerie du Kasai (EXEMPLE), « Incomplet », joint un extrait RCCM recent, signe la
 *   declaration sur l'honneur a nouveau (code SMS de demonstration) et redepose ;
 * - affectation : le Responsable (registre.responsable@) affecte Lisanga (« Depose ») a registre.agent@ ;
 * - agent : tableau de bord, liste, Kayembe (en instruction : grille et demande preparees, non envoyees),
 *   Mbuyu (en attente) ; instruction du dossier Kasai redepose : absence de lien, recevabilite, controle des
 *   pieces, grille des signaux, comptes rendus, proposition de decision ;
 * - decision : le Responsable valide la proposition de l'Annexe 4 (Lac Tumba, proposee par
 *   registre.agent2@ : separation des fonctions respectee) et celle du dossier Kasai ; habilitations,
 *   journal, statistiques, parametres, entreprises (pages lues, rien n'est enregistre) ;
 * - comite : recours d'Agro-Mayombe (absence de lien confirmee ; decision du Comite preparee, JAMAIS
 *   envoyee : le dossier reste « En recours » pour la demonstration) ;
 * - donneur : dg@mwinda-metals.demo.cd consulte Tshikala (« Verifiee ») apres l'engagement de
 *   confidentialite. La consultation exige la double authentification : la page de consultation affiche
 *   l'ecran d'activation commun de la plateforme ; le script clique « Activer la double authentification »,
 *   lit la cle de saisie manuelle affichee sous le QR, calcule le code TOTP et confirme a l'ecran (secret
 *   conserve dans test-results/guide-auth/ pour les reconnexions) ;
 * - tshikala : vue de la MPME verifiee (journal des consultations) ; public : /verifier/<code> de
 *   l'Attestation GCL de Tshikala (code lu en base, lecture seule).
 *
 * Re-executable : chaque ecriture verifie d'abord l'etat en base (statut des dossiers, consultation
 * existante, MFA deja active). Une etape deja faite n'est pas rejouee ; ses captures sont conservees.
 * Aucun etat n'est ecrit directement en base.
 */
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AUTH_DIR, BASE_URL, ROOT, captured, djangoShell, freshTotp, goto, loadTestIds, newContext, sessionFor, settle, shoot } from "./guide-capture-lib";

const KANYAMA = "contact@kanyama-equipements.demo.cd";
const TSHIKALA = "contact@tshikala-mecanique.demo.cd";
const KASAI = "kasai-imprimerie@registre.demo.cd";
const PRINCIPAL = "dg@mwinda-metals.demo.cd";
const AGENT = { email: "registre.agent@gcl.demo.cd", secret: "GCLDEMOREGISTREAGENTAAAAAAAAAAAA" };
const MANAGER = { email: "registre.responsable@gcl.demo.cd", secret: "GCLDEMOREGISTRERESPONSABLEAAAAAA" };
const COMMITTEE = { email: "registre.comite@gcl.demo.cd", secret: "GCLDEMOREGISTRECOMITEAAAAAAAAAAA" };
const MPME = "/tableau-de-bord/pme/propriete-reelle";
const PIECES_DIR = join(ROOT, "test-results", "guide-registre");
const PRINCIPAL_SECRET_FILE = join(AUTH_DIR, "dg_mwinda_metals_demo_cd.totp");

const groups = process.argv.slice(2);
const run = (name: string) => groups.length === 0 || groups.includes(name);

async function section(name: string, fn: () => Promise<void>) {
  if (!run(name)) return;
  console.log(`== ${name} ==`);
  try {
    await fn();
  } catch (error) {
    console.error(`  /!\\ section ${name} interrompue :`, (error as Error).message.split("\n")[0]);
    await failureShots(name);
  }
}

/** Diagnostic d'une section interrompue : URL, messages visibles et capture de chaque page ouverte (hors guide). */
async function failureShots(name: string) {
  mkdirSync(PIECES_DIR, { recursive: true });
  for (const [email, { page }] of sessions) {
    if (page.isClosed()) continue;
    const path = join(PIECES_DIR, `echec-${name}-${email.replace(/[^a-z0-9]+/gi, "_")}.png`);
    const alerts = await page
      .locator('[role="alert"], [role="status"]')
      .allInnerTexts()
      .catch(() => [] as string[]);
    console.error(`     ${email} : ${page.url()}${alerts.length ? " ; messages : " + alerts.join(" | ").replace(/\s+/g, " ").slice(0, 300) : ""}`);
    await page.screenshot({ path, fullPage: true }).catch(() => {});
  }
}

// --- Etat en base (lecture seule) -------------------------------------------------------------------

interface DeclState {
  id: string;
  status: string;
  outcome: string;
  assigned: string;
}
interface State {
  kanyama: DeclState;
  lac: DeclState;
  agro: DeclState;
  kayembe: DeclState;
  kasai: DeclState;
  lisanga: DeclState;
  mbuyu: DeclState;
  tshikala: DeclState;
  tshikalaCompany: string;
  attestationCode: string;
  principalMfa: boolean;
  principalConsultations: number;
}

function state(): State {
  const out = djangoShell(
    `import json\n` +
      `from accounts.models import User\n` +
      `from documents.models import OfficialDocument\n` +
      `from ownership_registry.models import Consultation, Declaration, RegistryCompany\n` +
      `def d(email):\n` +
      `    x = Declaration.objects.filter(company__owner__email=email).order_by("-version").first()\n` +
      `    return {"id": str(x.id), "status": x.status, "outcome": x.outcome or "", "assigned": x.assigned_agent.email if x.assigned_agent_id else ""}\n` +
      `t = RegistryCompany.objects.get(owner__email=${JSON.stringify(TSHIKALA)})\n` +
      `doc = OfficialDocument.objects.filter(kind="ATTESTATION_GCL", holder__email=${JSON.stringify(TSHIKALA)}).order_by("-issued_at").first()\n` +
      `p = User.objects.get(email=${JSON.stringify(PRINCIPAL)})\n` +
      `print("OUT=" + json.dumps({"kanyama": d(${JSON.stringify(KANYAMA)}), "lac": d("lac-tumba@registre.demo.cd"), "agro": d("agro-mayombe@registre.demo.cd"),` +
      ` "kayembe": d("contact@kayembe-transports.demo.cd"), "kasai": d(${JSON.stringify(KASAI)}), "lisanga": d("lisanga@registre.demo.cd"), "mbuyu": d("contact@mbuyu-gardiennage.demo.cd"), "tshikala": d(${JSON.stringify(TSHIKALA)}),` +
      ` "tshikalaCompany": str(t.id), "attestationCode": doc.verification_code if doc else "", "principalMfa": p.mfa_enabled,` +
      ` "principalConsultations": Consultation.objects.filter(company=t, user=p).count()}))`,
  );
  const line = out.split("\n").find((l) => l.startsWith("OUT="));
  if (!line) throw new Error("Etat du Registre illisible :\n" + out);
  return JSON.parse(line.slice(4)) as State;
}

// --- Outils -----------------------------------------------------------------------------------------

const sessions = new Map<string, { context: BrowserContext; page: Page }>();
async function session(browser: Browser, email: string, secret?: string) {
  const known = sessions.get(email);
  if (known) return known;
  const s = await sessionFor(browser, email, undefined, secret);
  sessions.set(email, s);
  return s;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Bouton d'une etape de l'assistant (le libelle peut etre suivi du nombre de points a corriger). */
const stepButton = (page: Page, label: string) =>
  page.getByRole("navigation", { name: "Étapes de la déclaration" }).getByRole("button", { name: new RegExp(`^${escape(label)}`) });

/** Attend la sauvegarde automatique (PATCH 1,5 s apres la saisie) puis le recalcul des controles. */
async function autosaved(page: Page) {
  const patch = page.waitForResponse((r) => r.request().method() === "PATCH" && r.url().includes("/propriete-reelle/declarations/"), { timeout: 15_000 });
  const ctrl = page.waitForResponse((r) => r.request().method() === "GET" && r.url().includes("/controles"), { timeout: 20_000 });
  await patch.catch(() => {});
  await ctrl.catch(() => {});
  await page.waitForTimeout(800);
}

async function openStep(page: Page, label: string) {
  await stepButton(page, label).click();
  await page.waitForTimeout(1200);
  await settle(page);
}

/** Capture pleine page limitee, en haut de page. */
async function full(page: Page, name: string, maxHeight = 1500) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await shoot(page, name, { fullPage: true, maxHeight });
}

const card = (scope: Page | Locator, title: string | RegExp) =>
  scope.locator("div.rounded-2xl").filter({ has: scope.locator("h3", { hasText: title }) }).last();

async function waitToast(page: Page, text: string | RegExp) {
  await page.getByText(text).first().waitFor({ timeout: 15_000 }).catch(() => console.warn(`  (message « ${text} » non vu)`));
}

/** PDF fictif d'une piece, marque « (EXEMPLE) ». */
async function examplePdf(kind: string): Promise<string> {
  mkdirSync(PIECES_DIR, { recursive: true });
  const path = join(PIECES_DIR, `${kind.toLowerCase()}-exemple.pdf`);
  if (existsSync(path)) return path;
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const p = pdf.addPage([595, 842]);
  p.drawText(`Piece fictive ${kind} (EXEMPLE)`, { x: 50, y: 780, size: 16, font });
  p.drawText("Document de demonstration (EXEMPLE), sans valeur.", { x: 50, y: 750, size: 10, font });
  p.drawText("Registre GCL de la propriete reelle - guide utilisateur.", { x: 50, y: 732, size: 10, font });
  writeFileSync(path, await pdf.save());
  return path;
}

// --- 1. MPME : la declaration de Kanyama ---------------------------------------------------------------

async function mpme(browser: Browser) {
  const st = state();
  const { page } = await session(browser, KANYAMA);
  await goto(page, "/tableau-de-bord/pme");
  const regCard = page.getByTestId("ownership-registry-card");
  if (st.kanyama.status === "BROUILLON") await shoot(page, "rpr-01-pme-carte-tableau-de-bord", { element: regCard });
  await goto(page, MPME);
  if (st.kanyama.status !== "BROUILLON") {
    console.log(`  declaration Kanyama deja deposee (${st.kanyama.status}) : assistant non rejoue`);
    await full(page, "rpr-23-pme-dossier-apres-depot", 1400);
    return;
  }
  await full(page, "rpr-02-pme-propriete-reelle", 1100);
  await page.getByRole("link", { name: "Reprendre ma déclaration" }).click();
  await page.waitForURL(/\/propriete-reelle\/declaration\/[0-9a-f-]{36}$/);
  await settle(page);
  await full(page, "rpr-03-assistant-etape1-nature", 1100);

  // Etape 2 : identification ; controle automatique du format RCCM (valeur du seed restauree).
  await openStep(page, "2. Entreprise");
  await full(page, "rpr-04-assistant-etape2-entreprise", 1900);
  const rccm = page.locator("#company-rccm");
  const original = await rccm.inputValue();
  await rccm.fill("KIN/RCCM/21-7001");
  await autosaved(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shoot(page, "rpr-05-controle-rccm");
  await rccm.fill(original);
  await autosaved(page);

  // Etape 3 : associes directs ; controle des totaux (100 % restaure).
  await openStep(page, "3. Associés directs");
  await full(page, "rpr-06-assistant-etape3-associes", 1100);
  const capital = page.getByLabel("Pourcentage du capital").first();
  await capital.fill("90");
  await autosaved(page);
  await full(page, "rpr-07-controle-total-capital", 1100);
  await capital.fill("100");
  await page.getByLabel("Pourcentage des droits de vote").first().fill("100");
  await autosaved(page);

  await openStep(page, "4. Chaîne de détention");
  await full(page, "rpr-08-assistant-etape4-chaine", 900);
  await openStep(page, "5. Bénéficiaires effectifs");
  const details = page.locator("details").first();
  if (!(await details.getAttribute("open"))) await details.locator("summary").click();
  await page.waitForTimeout(500);
  await full(page, "rpr-09-assistant-etape5-beneficiaires", 1900);
  await openStep(page, "6. Contrôle par d'autres moyens");
  await full(page, "rpr-10-assistant-etape6-controle", 900);
  await openStep(page, "7. Flux financiers");
  await full(page, "rpr-11-assistant-etape7-flux", 1000);
  await openStep(page, "7 bis. Travailleurs actionnaires");
  await full(page, "rpr-12-assistant-etape7bis-travailleurs", 900);
  await openStep(page, "7 ter. Dividendes");
  await full(page, "rpr-13-assistant-etape7ter-dividendes", 1200);

  // Etape 8 : pieces de l'Annexe 2, liste adaptee aux reponses.
  await openStep(page, "8. Pièces");
  const pieces = card(page, "H. Pièces jointes (Annexe 2)");
  const anyMissing = (await pieces.locator('[aria-label="Manquante"]').count()) > 0;
  if (anyMissing) await full(page, "rpr-14-assistant-etape8-pieces-manquantes", 1500);
  for (let guard = 0; guard < 20; guard++) {
    const missing = pieces.locator("li").filter({ has: page.locator('[aria-label="Manquante"]') }).first();
    if (!(await missing.count())) break;
    const input = missing.locator('input[type="file"]');
    const id = (await input.getAttribute("id")) ?? "upload-PIECE";
    const kind = id.replace(/^upload-/, "").split("-")[0] || "PIECE";
    const done = page.waitForResponse((r) => r.request().method() === "GET" && r.url().includes("/controles"), { timeout: 30_000 });
    await input.setInputFiles(await examplePdf(kind + (guard ? `-${guard}` : "")));
    await done.catch(() => {});
    await page.waitForTimeout(2500);
  }
  if (anyMissing) {
    await page.waitForTimeout(6000); // notifications « Pièce téléversée » refermees
    await full(page, "rpr-15-assistant-etape8-pieces-fournies", 1500);
  }

  // Etape 9 : indicateurs, consentement du beneficiaire effectif, signature, depot.
  await openStep(page, "9. Signatures");
  await full(page, "rpr-16-assistant-etape9-indicateurs", 2000);
  await shoot(page, "rpr-17-indicateurs-calcules", { element: page.locator('section[aria-labelledby="indicateurs-titre"]') });
  const consents = card(page, "Consentements des bénéficiaires effectifs");
  if (!(await consents.getByText(/Signé le/).count())) await consentJourney(browser, page, consents);

  // Declaration sur l'honneur : code SMS envoye au telephone du representant legal declare en section A
  // (numero fictif du seed, affiche masque avant l'envoi), signature puis depot.
  await page.reload();
  await settle(page);
  await openStep(page, "9. Signatures");
  const sign = card(page, "Déclaration sur l'honneur du représentant légal");
  const depot = card(page, "Dépôt");
  if (!(await depot.getByRole("button", { name: "Déposer ma déclaration" }).isEnabled())) {
    await sign.locator('input[type="checkbox"]').check();
    await sign.getByTestId("otp-destination-hint").waitFor({ timeout: 10_000 });
    await shoot(page, "rpr-22-kanyama-pret-a-signer", { element: sign });
    await sign.getByRole("button", { name: "Recevoir le code" }).click();
    const demo = sign.getByText(/Démonstration : \d{6}/);
    await demo.waitFor({ timeout: 20_000 });
    await sign.getByLabel("Code à 6 chiffres").fill((await demo.innerText()).match(/\d{6}/)![0]);
    await shoot(page, "rpr-22b-kanyama-code-sms", { element: sign });
    const signed = page.waitForResponse((r) => r.request().method() === "GET" && r.url().includes("/controles"), { timeout: 20_000 });
    await sign.getByRole("button", { name: "Signer" }).click();
    await signed.catch(() => {});
    await page.waitForTimeout(6000);
  }
  await page.locator("main").getByText("Déclaration sur l'honneur signée pour la version actuelle.").waitFor({ timeout: 15_000 }).catch(() => {});
  await full(page, "rpr-22c-kanyama-pret-au-depot", 2200);
  await depot.getByRole("button", { name: "Déposer ma déclaration" }).click();
  await waitToast(page, "Déclaration déposée");
  await page.waitForTimeout(2000);
  await goto(page, MPME);
  await full(page, "rpr-23-pme-dossier-apres-depot", 1400);
}

// --- 1 bis. MPME : correction d'un dossier incomplet, signature et nouveau depot (Kasai) ---------------

async function kasai(browser: Browser) {
  const st = state();
  const { page } = await session(browser, KASAI);
  await goto(page, MPME);
  if (st.kasai.status !== "INCOMPLETE") {
    console.log(`  Kasai : ${st.kasai.status} : correction non rejouee`);
    await full(page, "rpr-28-kasai-dossier-apres-depot", 1300);
    return;
  }
  await full(page, "rpr-23-kasai-dossier-incomplet", 1100);
  await page.getByRole("link", { name: "Reprendre ma déclaration" }).click();
  await page.waitForURL(/\/propriete-reelle\/declaration\/[0-9a-f-]{36}$/);
  await settle(page);
  await full(page, "rpr-24-kasai-manques-signales", 1000);
  // Extrait RCCM recent televerse a la place de l'ancien.
  await openStep(page, "8. Pièces");
  const pieces = card(page, "H. Pièces jointes (Annexe 2)");
  const row = pieces.locator("li", { hasText: "Extrait RCCM" }).first();
  const done = page.waitForResponse((r) => r.request().method() === "GET" && r.url().includes("/controles"), { timeout: 30_000 });
  await row.locator('input[type="file"]').setInputFiles(await examplePdf("EXTRAIT_RCCM-KASAI"));
  await done.catch(() => {});
  await page.waitForTimeout(3000);
  await openStep(page, "9. Signatures");
  await page.waitForTimeout(2000);
  const sign = card(page, "Déclaration sur l'honneur du représentant légal");
  const depot = card(page, "Dépôt");
  if (!(await depot.getByRole("button", { name: "Déposer ma déclaration" }).isEnabled())) {
    await sign.locator('input[type="checkbox"]').check();
    await sign.getByRole("button", { name: "Recevoir le code" }).click();
    const demo = sign.getByText(/Démonstration : \d{6}/);
    await demo.waitFor({ timeout: 20_000 });
    await sign.getByLabel("Code à 6 chiffres").fill((await demo.innerText()).match(/\d{6}/)![0]);
    await shoot(page, "rpr-25-signature-declaration-code", { element: sign });
    const signed = page.waitForResponse((r) => r.request().method() === "GET" && r.url().includes("/controles"), { timeout: 20_000 });
    await sign.getByRole("button", { name: "Signer" }).click();
    await signed.catch(() => {});
    await page.waitForTimeout(6000);
  }
  await page.locator("main").getByText("Déclaration sur l'honneur signée pour la version actuelle.").waitFor({ timeout: 15_000 }).catch(() => {});
  await full(page, "rpr-26-pret-au-depot", 2200);
  await depot.getByRole("button", { name: "Déposer ma déclaration" }).click();
  await waitToast(page, "Déclaration déposée");
  await page.waitForTimeout(2000);
  await page.reload();
  await settle(page);
  await full(page, "rpr-27-declaration-deposee", 1900);
  await goto(page, MPME);
  await full(page, "rpr-28-kasai-dossier-apres-depot", 1300);
}

/** Envoi du lien de consentement et signature par le beneficiaire effectif, sans compte. */
async function consentJourney(browser: Browser, page: Page, consents: Locator) {
  await consents.getByRole("button", { name: "Envoyer les liens manquants" }).click();
  const demoLink = consents.getByRole("link", { name: "ouvrir" }).first();
  await demoLink.waitFor({ timeout: 20_000 });
  await page.waitForTimeout(5000);
  await shoot(page, "rpr-18-lien-consentement-envoye", { element: consents });
  const href = await demoLink.getAttribute("href");
  if (!href) throw new Error("Lien de consentement de demonstration absent");

  // Le beneficiaire effectif ouvre son lien, sans compte.
  const anon = await newContext(browser);
  const cp = await anon.newPage();
  await goto(cp, href);
  await full(cp, "rpr-19-consentement-page", 1700);
  const otp = card(cp, "Mon consentement");
  await otp.locator('input[type="checkbox"]').check();
  await otp.getByRole("button", { name: "Recevoir le code" }).click();
  const demo = otp.getByText(/Démonstration : \d{6}/);
  await demo.waitFor({ timeout: 20_000 });
  const code = (await demo.innerText()).match(/\d{6}/)![0];
  await otp.getByLabel("Code à 6 chiffres").fill(code);
  await shoot(cp, "rpr-20-consentement-code", { element: otp });
  await otp.getByRole("button", { name: "Signer" }).click();
  await cp.getByText("Votre consentement est enregistré").waitFor({ timeout: 20_000 });
  await full(cp, "rpr-21-consentement-signe", 700);
  await anon.close();
}

/**
 * La page d'un dossier interne est remplacee par un message d'erreur si une relecture echoue (limite de
 * 50 requetes par minute et par compte, RATE_LIMIT_USER_PER_MINUTE : chaque action relit tout le dossier).
 * Attend alors la fin de la fenetre et rouvre le dossier.
 */
async function dossierReady(page: Page, id: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const ok = await page
      .getByRole("heading", { level: 1 })
      .first()
      .waitFor({ timeout: 10_000 })
      .then(() => true)
      .catch(() => false);
    if (ok) return;
    const note = await page.locator("main").innerText().catch(() => "");
    console.warn(`  dossier ${id} non affiche (${note.replace(/\s+/g, " ").slice(0, 160)}) : nouvel essai dans 65 s`);
    await page.waitForTimeout(65_000);
    await openDossier(page, id);
  }
  throw new Error(`Dossier ${id} toujours indisponible`);
}

// --- 2. Responsable : affectation du dossier depose -----------------------------------------------------

/** Ouvre un dossier interne, apres la confirmation d'absence de lien si elle est demandee. */
async function openDossier(page: Page, id: string, shotName?: string) {
  await goto(page, `/registre/dossiers/${id}`);
  const confirm = page.getByRole("button", { name: /Je confirme l'absence de lien/ });
  if (await confirm.isVisible().catch(() => false)) {
    if (shotName) await full(page, shotName, 700);
    await confirm.click();
    await page.getByRole("heading", { level: 1 }).waitFor({ timeout: 15_000 });
    await settle(page);
  }
}

async function affectation(browser: Browser) {
  const st = state();
  const { page } = await session(browser, MANAGER.email, MANAGER.secret);
  await goto(page, "/registre");
  await full(page, "rpr-30-responsable-tableau-de-bord", 2200);
  if (st.lisanga.status !== "DEPOSEE" || st.lisanga.assigned) {
    console.log(`  Lisanga : ${st.lisanga.status}, agent « ${st.lisanga.assigned} » : affectation non rejouee`);
    return;
  }
  await openDossier(page, st.lisanga.id);
  const select = page.locator("#assign-agent");
  const option = select.locator("option", { hasText: "sans lien avec les investissements" }).first();
  await select.selectOption({ value: (await option.getAttribute("value"))! });
  await shoot(page, "rpr-31-responsable-affectation", { element: card(page, "Responsable du Registre") });
  await page.getByRole("button", { name: "Affecter", exact: true }).click();
  await waitToast(page, "Dossier affecté");
}

// --- 3. Cellule de verification ---------------------------------------------------------------------------

async function agent(browser: Browser) {
  let st = state();
  const { page } = await session(browser, AGENT.email, AGENT.secret);
  await goto(page, "/registre");
  await full(page, "rpr-40-agent-tableau-de-bord", 2000);
  await goto(page, "/registre/dossiers");
  await full(page, "rpr-41-agent-dossiers", 1100);

  // Lisanga, affecte par le Responsable : confirmation d'absence de lien a la premiere ouverture
  // (capturee si elle n'est pas encore faite ; le dossier reste « Depose »).
  if (st.lisanga.assigned === AGENT.email) await openDossier(page, st.lisanga.id, "rpr-42-agent-absence-de-lien");

  // Kayembe, en instruction : grille des signaux (double nationalite) et demande preparee, non envoyee.
  await openDossier(page, st.kayembe.id);
  await full(page, "rpr-43-agent-dossier-en-instruction", 1500);
  const requests = card(page, "Demandes à l'entreprise");
  await requests.getByLabel("Message").fill("Transmettez la copie du passeport belge de Mme Ruth Kayembe (EXEMPLE).");
  await shoot(page, "rpr-44-agent-demande-preparee", { element: requests });
  await shoot(page, "rpr-45-agent-grille-signaux", { element: card(page, "Grille des signaux d'alerte (Annexe 3)") });
  await shoot(page, "rpr-46-agent-indicateurs", { element: page.locator('section[aria-labelledby="indicateurs-titre"]').first() });

  // Mbuyu, en attente : demande de pieces envoyee par le seed, delai suspendu.
  await openDossier(page, st.mbuyu.id);
  await full(page, "rpr-47-agent-dossier-en-attente", 1300);

  // Kasai : instruction du dossier depose pendant le parcours.
  st = state();
  if (st.kasai.assigned !== AGENT.email || !["DEPOSEE", "EN_INSTRUCTION"].includes(st.kasai.status)) {
    console.log(`  Kasai : ${st.kasai.status}, agent « ${st.kasai.assigned} » : instruction non rejouee`);
    return;
  }
  await openDossier(page, st.kasai.id);
  if (st.kasai.status === "DEPOSEE") {
    await shoot(page, "rpr-48-agent-recevabilite", { element: card(page, "Contrôle de recevabilité") });
    await page.getByRole("button", { name: "Recevable", exact: true }).click();
    await waitToast(page, "Dossier recevable");
    await page.waitForTimeout(3000);
    await settle(page);
    await dossierReady(page, st.kasai.id);
  }
  // Controle documentaire : chaque piece declaree conforme (requetes espacees : limite de debit par compte).
  const piecesCard = card(page, "Contrôle documentaire des pièces");
  await piecesCard.getByRole("button", { name: "Conforme", exact: true }).first().waitFor({ timeout: 20_000 });
  const rows = piecesCard.locator("li");
  const n = await rows.count();
  for (let i = 0; i < n; i++) {
    const btn = rows.nth(i).getByRole("button", { name: "Conforme", exact: true });
    if (!(await btn.count())) continue;
    if ((await btn.getAttribute("class"))?.includes("bg-primary ")) continue;
    await btn.click();
    await page.waitForTimeout(7000);
    await dossierReady(page, st.kasai.id);
  }
  await page.waitForTimeout(65_000); // fenetre de la limite de debit videe avant la suite de l'instruction
  await dossierReady(page, st.kasai.id);
  await shoot(page, "rpr-49-agent-pieces-controlees", { element: piecesCard });
  // Signaux coches (calcules) : explication et appreciation, puis enregistrement de la grille.
  const grid = card(page, "Grille des signaux d'alerte (Annexe 3)");
  const explanations = grid.locator('textarea[aria-label^="Explication de l\'entreprise"]');
  for (let i = 0; i < (await explanations.count()); i++) {
    await explanations.nth(i).fill("Entreprise familiale : aucun salarié actionnaire à ce jour ; ouverture du capital à l'étude (EXEMPLE).");
  }
  const appreciations = grid.locator('textarea[aria-label^="Appréciation"]');
  for (let i = 0; i < (await appreciations.count()); i++) {
    await appreciations.nth(i).fill("Explication vérifiée sur le registre du personnel ; sans incidence sur la PCR (EXEMPLE).");
  }
  await grid.getByRole("button", { name: "Enregistrer la grille" }).click();
  await waitToast(page, "Grille enregistrée");
  await page.waitForTimeout(4000);
  await dossierReady(page, st.kasai.id);
  await shoot(page, "rpr-50-agent-grille-appreciee", { element: grid });
  const reports = card(page, "Comptes rendus");
  await reports.locator("#instr-documentaryReview").fill("Statuts, extrait RCCM et registre des titres concordants : associé unique M. Paul Kasai (EXEMPLE).");
  await reports.locator("#instr-interviewReport").fill("Entretien avec M. Paul Kasai : gérant et associé unique, rôle réel confirmé (EXEMPLE).");
  await reports.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await waitToast(page, "Comptes rendus enregistrés");
  await page.waitForTimeout(4000);
  await dossierReady(page, st.kasai.id);
  // Proposition de decision transmise au Responsable.
  const proposal = card(page, "Proposition de décision");
  const outcome = await proposal.getByLabel("Issue proposée").inputValue();
  await proposal.getByLabel("Motivation").fill("Déclaration complète, pièces conformes, signal des travailleurs expliqué (EXEMPLE).");
  if (outcome === "VERIFIEE_RESERVES") {
    await proposal.getByLabel("Point à régulariser").fill("Ouvrir une part du capital aux salariés congolais (EXEMPLE).");
    await proposal.getByLabel("Délai de régularisation").fill("2027-10-31");
  }
  await shoot(page, "rpr-51-agent-proposition", { element: proposal });
  await proposal.getByRole("button", { name: "Proposer" }).click();
  await waitToast(page, "Proposition transmise au Responsable");
}

// --- 4. Responsable : decisions et pages de pilotage -------------------------------------------------------

async function decision(browser: Browser) {
  const st = state();
  const { page } = await session(browser, MANAGER.email, MANAGER.secret);
  // Lac Tumba : structure de l'Annexe 4, proposition « Verifiee avec reserves » de registre.agent2@.
  await openDossier(page, st.lac.id, "rpr-60-responsable-absence-de-lien");
  if (st.lac.status === "PROPOSITION") {
    await full(page, "rpr-61-responsable-dossier-annexe4", 2400);
    const box = card(page, "Responsable du Registre");
    await box.locator("#validation-motivation").fill("Proposition conforme à l'instruction ; réserve et délai confirmés (EXEMPLE).");
    await shoot(page, "rpr-62-responsable-validation", { element: box });
    await box.getByRole("button", { name: "Valider et notifier" }).click();
    await waitToast(page, "Décision validée et notifiée");
    await page.waitForTimeout(3000);
    await page.reload();
    await settle(page);
    await full(page, "rpr-63-responsable-decision-notifiee", 1300);
  } else console.log(`  Lac Tumba deja decide (${st.lac.status})`);

  // Kasai : proposition de la Cellule.
  if (st.kasai.status === "PROPOSITION") {
    await openDossier(page, st.kasai.id);
    const box = card(page, "Responsable du Registre");
    await box.locator("#validation-motivation").fill("Instruction complète, quatre yeux respectés (EXEMPLE).");
    await box.getByRole("button", { name: "Valider et notifier" }).click();
    await waitToast(page, "Décision validée et notifiée");
    await page.waitForTimeout(3000);
  } else console.log(`  Kasai : ${st.kasai.status}, pas de proposition a valider`);

  for (const [path, name, h] of [
    ["/registre/entreprises", "rpr-64-responsable-entreprises", 1400],
    ["/registre/habilitations", "rpr-65-responsable-habilitations", 1100],
    ["/registre/journal", "rpr-66-responsable-journal", 1300],
    ["/registre/statistiques", "rpr-67-responsable-statistiques", 1500],
    ["/registre/parametres", "rpr-68-responsable-parametres", 2400],
  ] as const) {
    await goto(page, path);
    await full(page, name, h);
  }
}

// --- 5. Comite de recours -------------------------------------------------------------------------------

async function comite(browser: Browser) {
  const st = state();
  const { page } = await session(browser, COMMITTEE.email, COMMITTEE.secret);
  await goto(page, "/registre/recours");
  await full(page, "rpr-70-comite-recours", 700);
  await openDossier(page, st.agro.id);
  const box = card(page, "Comité de recours : décision motivée");
  if (await box.count()) {
    // Formulaire rempli pour la capture, jamais envoye : le dossier reste « En recours ».
    await box.getByLabel("Décision").selectOption("REFORMEE");
    await box.getByLabel("Issue retenue").selectOption("VERIFIEE_RESERVES").catch(() => {});
    await box.getByLabel("Motivation").fill("Les procès-verbaux produits établissent la participation de l'associée aux décisions (EXEMPLE).");
    await full(page, "rpr-71-comite-dossier", 1500);
    await shoot(page, "rpr-72-comite-decision-preparee", { element: box });
  } else console.log("  recours deja decide");
}

// --- 6. Donneur d'ordres --------------------------------------------------------------------------------

/**
 * Activation de la double authentification par l'ecran commun de la plateforme, affiche par la page de
 * consultation tant que l'API repond MFA_REQUIRED : QR et cle de saisie manuelle, code TOTP calcule a partir
 * de la cle affichee, confirmation a l'ecran.
 */
async function activatePrincipalMfa(page: Page): Promise<string> {
  const gate = page.getByText("Double authentification obligatoire");
  await gate.waitFor({ timeout: 20_000 });
  await page.getByRole("button", { name: "Activer la double authentification" }).click();
  const key = page.getByTestId("mfa-setup-secret");
  await key.waitFor({ timeout: 20_000 });
  await page.getByAltText("Code QR de double authentification").waitFor();
  await full(page, "rpr-79-donneur-activation-mfa", 1100);
  const secret = (await key.innerText()).replace(/\s+/g, "");
  if (!/^[A-Z2-7]+$/.test(secret)) throw new Error(`Cle MFA illisible : ${secret}`);
  // Confirmation a l'ecran ; un refus (« Code invalide ») est journalise avec son motif et rejoue avec le code
  // de la periode TOTP suivante. Le secret n'est conserve qu'une fois l'activation confirmee.
  let activated = false;
  for (let attempt = 0; attempt < 3 && !activated; attempt++) {
    await page.getByLabel("Code à 6 chiffres").fill(await freshTotp(page, secret));
    const verify = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/auth/mfa/verify"), { timeout: 20_000 });
    await page.getByRole("button", { name: "Confirmer et accéder à mon espace" }).click();
    const res = await verify.catch(() => null);
    activated = res?.status() === 200;
    if (!activated) console.warn(`  confirmation MFA refusee (${res?.status() ?? "sans reponse"}) : ${res ? (await res.text().catch(() => "")).slice(0, 200) : ""}`);
    if (res?.status() === 429) await page.waitForTimeout(65_000);
  }
  if (!activated) throw new Error("Activation MFA du donneur d'ordres non confirmee");
  writeFileSync(PRINCIPAL_SECRET_FILE, secret);
  console.log("  double authentification activee a l'ecran pour", PRINCIPAL);
  const search = page.locator("#do-search");
  if (!(await search.waitFor({ timeout: 20_000 }).then(() => true).catch(() => false))) {
    // La liste relue apres l'activation n'a pas ouvert la recherche : relecture complete de la page.
    console.warn("  recherche non affichee apres l'activation : page rechargee");
    await page.waitForTimeout(5000);
    await goto(page, "/tableau-de-bord/donneur-ordre/propriete-reelle");
    await search.waitFor({ timeout: 30_000 });
  }
  await settle(page);
  return secret;
}

async function donneur(browser: Browser) {
  const st = state();
  const known = existsSync(PRINCIPAL_SECRET_FILE) ? readFileSync(PRINCIPAL_SECRET_FILE, "utf8").trim() : null;
  if (st.principalMfa && !known) throw new Error("MFA du donneur d'ordres deja active sans secret connu : consultation non capturee");
  const s = await session(browser, PRINCIPAL, st.principalMfa ? known! : undefined);
  const page = s.page;
  const base = "/tableau-de-bord/donneur-ordre/propriete-reelle";
  await goto(page, base);
  if (!st.principalMfa) await activatePrincipalMfa(page);
  if (state().principalConsultations === 0) {
    await page.locator("#do-search").fill("Tshikala");
    await page.getByRole("button", { name: "Rechercher" }).click();
    await page.getByRole("button", { name: "Choisir" }).first().click();
    await page.locator("#do-market").fill("MW-AO-2026-031 (démonstration)");
    await page.locator("#do-motive").fill("Référencement fournisseur : maintenance d'engins miniers, lot 2 (démonstration).");
    await full(page, "rpr-80-donneur-demande", 1300);
    await page.getByRole("button", { name: "Demander la consultation" }).click();
    await page.waitForURL(/propriete-reelle\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    await settle(page);
  } else {
    await full(page, "rpr-80b-donneur-mes-consultations", 1000);
    await page.getByRole("link", { name: "Ouvrir" }).first().click();
    await page.waitForURL(/propriete-reelle\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    await settle(page);
  }
  const accept = page.getByRole("button", { name: "Accepter et consulter" });
  if (await accept.isVisible().catch(() => false)) {
    await page.locator('input[type="checkbox"]').first().check();
    await full(page, "rpr-81-donneur-engagement", 1300);
    await accept.click();
    await page.getByText("Lecture seule").first().waitFor({ timeout: 20_000 });
    await settle(page);
  }
  await full(page, "rpr-82-donneur-consultation", 2400);
}

// --- 7. MPME verifiee et fiche publique -------------------------------------------------------------------

async function tshikala(browser: Browser) {
  const { page } = await session(browser, TSHIKALA);
  await goto(page, MPME);
  await full(page, "rpr-90-pme-verifiee", 2200);
}

async function publicFiche(browser: Browser) {
  const st = state();
  if (!st.attestationCode) throw new Error("Attestation GCL de Tshikala introuvable");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, `/verifier/${st.attestationCode}`);
  await page.getByTestId("registry-public-fiche").waitFor({ timeout: 15_000 });
  await full(page, "rpr-95-fiche-publique", 1300);
  await shoot(page, "rpr-96-fiche-publique-detail", { element: page.getByTestId("registry-public-fiche") });
  await context.close();
}

async function main() {
  loadTestIds();
  const browser = await chromium.launch();
  await section("mpme", () => mpme(browser));
  await section("kasai", () => kasai(browser));
  await section("affectation", () => affectation(browser));
  await section("agent", () => agent(browser));
  await section("decision", () => decision(browser));
  await section("comite", () => comite(browser));
  await section("donneur", () => donneur(browser));
  await section("tshikala", () => tshikala(browser));
  await section("public", () => publicFiche(browser));
  await browser.close();
  console.log(`\nTerminé : ${captured.length} captures (${BASE_URL})`, captured.join(", "));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
