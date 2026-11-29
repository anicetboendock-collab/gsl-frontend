/**
 * Captures du guide utilisateur pour le module « Foi et Prosperite » (commit 3b252db) : site public
 * et ses trois sous-entrees, inscription d'une fidele, espace du fidele, assistant plan d'affaires,
 * depot du projet avec le code de l'Eglise, verification d'identite (palier 2) et etude par l'equipe
 * GCL, validation de la qualite de membre par le pasteur, envoi a la communaute, PV de comptage signe
 * par le pasteur, le tresorier et le membre exterieur, financement, signature et versement de la
 * premiere tranche, accompagnement, back-office GCL et espace du jury independant.
 *
 *   DATABASE_URL=postgres://gcl@localhost:5433/gcl_guide DEMO_FEATURES_ENABLED=true \
 *   E2E_BASE_URL=http://localhost:3000 npx tsx scripts/capture-guide-dcl.ts [groupes...]
 *
 * Groupes, dans l'ordre de la chaine : public inscription espace plan depot identite membre etude
 * collecte tranches suivi gcl jury. Sans argument : tous.
 *
 * Donnees : seed de demonstration (backend/core/demo/dcl_seed.py). Ecritures, toutes faites par
 * l'interface (ou par l'API meme que la page appelle, pour les reponses de l'assistant non montrees)
 * et verifiees d'abord en base (re-executable : une etape deja faite est sautee, ses captures restent) :
 * - le compte de la fidele fictive Esther Kabongo Ilunga (démonstration), inscrite par le formulaire
 *   public du Dimanche du Contenu Local (code SMS affiche en demonstration) ;
 * - son plan d'affaires (reponses de l'exemple fictif de la section 6 du document de conception,
 *   backend/dcl_assistant/data/exemple_couture.json), finalise, et son projet depose avec le code de
 *   la Paroisse de demonstration ;
 * - la verification de son identite par l'equipe GCL, la validation de sa qualite de membre par le
 *   pasteur, l'avis de GCL (montant cible et tranches) et l'envoi de la fiche a la communaute ;
 * - un don Mobile Money fictif et le PV de comptage de la derniere levee de fonds passee (creee par le
 *   seed : un PV ne se saisit pas avant la date de la levee, specification §6.2), ses trois
 *   signatures, puis la double signature et le versement de la premiere tranche ;
 * - le planning de novembre, le calendrier des themes et un guide du mois du Kit (démonstration) ;
 * - un signalement fictif depuis la page publique du projet.
 * Le formulaire « Inscrire ma communaute » est rempli pour la capture, jamais envoye.
 * Le PDF du plan d'affaires et la fiche-projet sont telecharges puis leur premiere page est
 * convertie en image (pdftoppm).
 */
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BASE_URL, DEMO_PASSWORD, OUT_DIR, captured, djangoShell, goto, loadTestIds, newContext, sessionFor, shoot, shootRegion } from "./guide-capture-lib";

const DCL = "/foi-et-prosperite";
const PASTEUR = "pasteur.dcl@gcl.demo.cd";
const TRESORIER = "tresorier.dcl@gcl.demo.cd";
const COMPTEUR = "compteur.dcl@gcl.demo.cd";
const OFFICER = "equipe.dcl@gcl.demo.cd";
const JURY = "jury.dcl@gcl.demo.cd";
// Secrets TOTP des comptes internes FICTIFS (backend/core/demo/dcl_seed.py, DEMO_TOTP_SECRETS) : l'equipe GCL et
// le jury independant (role interne, double authentification obligatoire).
const OFFICER_TOTP = "GCLDEMOFOIETPROSPERITEAAAAAAAAAA";
const JURY_TOTP = "GCLDEMOJURYFOIPROSPERITEAAAAAAAA";
const TOTP: Record<string, string> = { [OFFICER]: OFFICER_TOTP, [JURY]: JURY_TOTP };
const PAROISSE = "Paroisse de démonstration Saint-Paul (démonstration)";

/** Fidele fictive inscrite pendant le parcours. */
const FIDELE = {
  prenom: "Esther",
  nom: "Kabongo",
  postnom: "Ilunga (démonstration)",
  email: "esther.kabongo@fidele.demo.cd",
  password: "Kabongo!2026#Esther",
  phone: "+243 81 000 0950",
  annee: "1994",
  depuis: "2009",
  commune: "Lemba",
  ville: "Kinshasa",
  profession: "Couturière",
};
const PROJECT_TITLE = "Atelier de confection Mama Esther (démonstration)";

// --- Etat en base (lecture seule) ----------------------------------------------------------------

interface State {
  user: boolean;
  verified: boolean;
  plan: string | null;
  planId: string | null;
  projet: { id: string; statut: string; cible: string | null; ref: string | null } | null;
  demande: string | null;
  pv: { id: string; signatures: number; verrouille: boolean } | null;
  dons: number;
  tranches: { rang: number; statut: string; pasteur: boolean; tresorier: boolean }[];
  eglise: string;
  code: string;
  guide: string | null;
  cycleNov: boolean;
  mensuelNov: boolean;
  signalements: number;
}

function state(): State {
  const out = djangoShell(
    `import json, datetime\n` +
      `from accounts.models import User\n` +
      `from dcl.models import CycleCalendrier, DemandeAdhesion, Dimanche, Don, Eglise, FideleProfil, Projet, PvComptage, RessourceKit, Signalement\n` +
      `from dcl_assistant.models import BusinessPlan\n` +
      `e = Eglise.objects.filter(nom=${JSON.stringify(PAROISSE)}).exclude(statut="RETIREE").first()\n` +
      `s = {"user": False, "verified": False, "plan": None, "planId": None, "projet": None, "demande": None, "pv": None, "dons": 0, "tranches": [], "eglise": str(e.id), "code": e.code_eglise or ""}\n` +
      `g = RessourceKit.objects.filter(code="GM-DIM-11").order_by("-version").first()\n` +
      `s["guide"] = g.statut if g else None\n` +
      `s["cycleNov"] = CycleCalendrier.objects.filter(tradition="CHRETIEN_DIMANCHE", annee=2026, mois=11).exists()\n` +
      `s["mensuelNov"] = Dimanche.objects.filter(tradition="CHRETIEN_DIMANCHE", type="MENSUEL", date__year=2026, date__month=11).exists()\n` +
      `u = User.objects.filter(email=${JSON.stringify(FIDELE.email)}).first()\n` +
      `if u:\n` +
      `    s["user"] = True\n` +
      `    prof = FideleProfil.objects.filter(user=u).first()\n` +
      `    s["verified"] = bool(prof and prof.identite_verifiee_le)\n` +
      `    b = BusinessPlan.objects.filter(owner=u).order_by("-created_at").first()\n` +
      `    s["plan"] = b.status if b else None\n` +
      `    s["planId"] = str(b.id) if b else None\n` +
      `    p = Projet.objects.filter(porteur=u).order_by("-cree_le").first()\n` +
      `    if p:\n` +
      `        s["projet"] = {"id": str(p.id), "statut": p.statut, "cible": str(p.montant_cible_usd) if p.montant_cible_usd else None, "ref": p.reference_collecte}\n` +
      `        d = DemandeAdhesion.objects.filter(projet=p).order_by("-soumise_le").first()\n` +
      `        s["demande"] = d.statut if d else None\n` +
      `        pv = PvComptage.objects.filter(lignes__projet=p).distinct().first()\n` +
      `        if pv:\n` +
      `            s["pv"] = {"id": str(pv.id), "signatures": pv.signatures.count(), "verrouille": bool(pv.verrouille_le)}\n` +
      `        s["dons"] = Don.objects.filter(projet=p).count()\n` +
      `        s["tranches"] = [{"rang": t.rang, "statut": t.statut, "pasteur": bool(t.signe_pasteur_le), "tresorier": bool(t.signe_tresorier_le)} for t in p.tranches.all()]\n` +
      `        s["signalements"] = Signalement.objects.filter(projet=p).count()\n` +
      `s.setdefault("signalements", 0)\n` +
      `print("OUT=" + json.dumps(s))`,
  );
  const line = out.split("\n").find((l) => l.startsWith("OUT="));
  if (!line) throw new Error(`Etat illisible :\n${out}`);
  return JSON.parse(line.slice(4)) as State;
}

// --- Sessions (une connexion par compte, reutilisee) ----------------------------------------------

const sessions = new Map<string, { context: BrowserContext; page: Page }>();

async function as(browser: Browser, email: string): Promise<Page> {
  const open = sessions.get(email);
  if (open) return open.page;
  const s =
    email === FIDELE.email
      ? await sessionFor(browser, email, FIDELE.password)
      : await sessionFor(browser, email, DEMO_PASSWORD, TOTP[email]);
  sessions.set(email, s);
  return s.page;
}

// --- Outils ---------------------------------------------------------------------------------------

const card = (page: Page, title: string | RegExp) =>
  page.locator("div.rounded-2xl").filter({ has: page.locator("h2, h3", { hasText: title }) }).last();

async function top(page: Page, name: string, maxHeight = 1500) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await shoot(page, name, { fullPage: true, maxHeight });
}

/** Attend que les notifications (toasts) aient disparu : elles masqueraient le haut des captures. */
async function quiet(page: Page) {
  await page.waitForTimeout(6000);
}

/** Premiere page d'un PDF de l'API (session du contexte) convertie en image du guide. */
async function pdfFirstPage(context: BrowserContext, apiPath: string, name: string) {
  const res = await context.request.get(`${BASE_URL}/api/v1${apiPath}`);
  if (!res.ok()) throw new Error(`PDF indisponible (${res.status()}) : ${apiPath}`);
  const dir = mkdtempSync(join(tmpdir(), "guide-dcl-"));
  const file = join(dir, "doc.pdf");
  writeFileSync(file, await res.body());
  execFileSync("pdftoppm", ["-r", "110", "-png", "-f", "1", "-l", "1", "-singlefile", file, join(dir, "page")]);
  copyFileSync(join(dir, "page.png"), join(OUT_DIR, `${name}.png`));
  captured.push(name);
  console.log("  captured:", name, "(PDF, page 1)");
}

/** Appel de l'API depuis la page (memes cookies de session que l'application). */
async function api(page: Page, method: string, path: string, body?: unknown): Promise<unknown> {
  const result = await page.evaluate(
    async ({ method, path, body }) => {
      const res = await fetch(`/api/v1${path}`, {
        method,
        credentials: "include",
        headers: body === undefined ? {} : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: res.status, json: await res.json().catch(() => null) };
    },
    { method, path, body },
  );
  if (result.status >= 400) throw new Error(`${method} ${path} : ${result.status} ${JSON.stringify(result.json)}`);
  return result.json;
}

async function button(scope: Page | Locator, name: string | RegExp) {
  await scope.getByRole("button", { name }).first().click();
}

// --- 1. Site public -------------------------------------------------------------------------------

async function publicPages(browser: Browser) {
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, DCL);
  await top(page, "fp-01-accueil", 2200);
  await goto(page, `${DCL}/dimanche-du-contenu-local`);
  await top(page, "fp-02-dimanche", 2200);
  // Suite de la page : ou va l'argent, pour les fideles, Prix du Bon Berger, engagements.
  const section = (title: string) => page.locator("section").filter({ has: page.locator("h2", { hasText: title }) }).first();
  await shootRegion(page, "fp-02b-dimanche-suite", section("Où va l'argent"), section("Nos engagements"), 0);
  await goto(page, `${DCL}/vendredi-du-contenu-local`);
  await top(page, "fp-03-vendredi", 1400);
  await goto(page, `${DCL}/sabbat-du-contenu-local`);
  await top(page, "fp-04-sabbat", 1400);

  // « Je représente une communauté » : formulaire rempli pour la capture, jamais envoye.
  await goto(page, `${DCL}/dimanche-du-contenu-local/inscrire-ma-communaute`);
  await page.fill("#c-nom", "Église de démonstration du Bon Samaritain (démonstration)");
  await page.fill("#c-den", "Église protestante (démonstration)");
  await page.fill("#c-ville", "Kinshasa");
  await page.fill("#c-commune", "Ngaba");
  await page.fill("#c-adr", "Avenue de démonstration 12, Ngaba");
  await page.fill("#c-tel", "+243 81 000 0960");
  await page.fill("#c-mail", "secretariat@bon-samaritain.demo.cd");
  await page.fill("#c-past", "Pasteur Samuel Ngoy (démonstration)");
  await page.fill("#c-ref", "Rachel Mbala, +243 81 000 0961");
  await page.fill("#c-tres", "Joseph Kalala, +243 81 000 0962");
  await page.fill("#c-ext", "Agnès Tshibangu, +243 81 000 0963");
  await page.fill("#c-banque", "Fonds des Bâtisseurs Bon Samaritain, 0000-0000 (démonstration)");
  await page.fill("#c-mm", "DEMO-MM-0960");
  await page.fill("#c-fn", "Pasteur Samuel Ngoy (démonstration)");
  await page.fill("#c-em", "pasteur.ngoy@bon-samaritain.demo.cd");
  await page.locator("#c-em").blur();
  await top(page, "fp-05-inscrire-communaute", 2350);
  await context.close();
}

/** Liste et page de transparence des projets publics (apres l'envoi a la communaute). */
async function publicProjects(browser: Browser, projetId: string, suffix = "") {
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, `${DCL}/projets`);
  await top(page, `fp-07-projets-publics${suffix}`, 1200);
  await goto(page, `${DCL}/projets/${projetId}`);
  await top(page, `fp-08-projet-transparence${suffix}`, 2400);
  await context.close();
}

/** Signalement fictif depuis la page publique du projet. */
async function publicReport(browser: Browser, projetId: string) {
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, `${DCL}/projets/${projetId}`);
  await button(page, "Signaler un abus");
  await page.selectOption("#sig-nature", "FAUX_AGENT");
  await page.fill(
    "#sig-desc",
    "Signalement de démonstration : une personne se présentant comme agent GCL demande des frais d'inscription aux fidèles à la sortie du culte (démonstration).",
  );
  await page.fill("#sig-contact", "+243 81 000 0970");
  const section = page.locator("section[aria-labelledby='t-signaler']");
  await shoot(page, "fp-09-signaler-abus", { element: section });
  await button(section, "Envoyer le signalement");
  await section.getByText(/référence|Référence|enregistré/).first().waitFor({ timeout: 20_000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await shoot(page, "fp-09b-signalement-envoye", { element: section });
  await context.close();
}

// --- 2. Inscription de la fidele ------------------------------------------------------------------

async function inscription(browser: Browser) {
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, `${DCL}/dimanche-du-contenu-local/inscription`);
  await top(page, "fp-10-inscription-vide", 2600);
  if (state().user) {
    console.log("  fidele deja inscrite : formulaire non envoye");
    await context.close();
    return;
  }
  await page.fill("#dcl-search", "Saint-Paul");
  await page.locator("label", { hasText: "Paroisse de démonstration Saint-Paul" }).locator("input").check();
  await page.fill("#dcl-nom", FIDELE.nom);
  await page.fill("#dcl-postnom", FIDELE.postnom);
  await page.fill("#dcl-prenom", FIDELE.prenom);
  await page.selectOption("#dcl-sexe", "F");
  await page.fill("#dcl-an", FIDELE.annee);
  await page.fill("#dcl-depuis", FIDELE.depuis);
  await page.fill("#dcl-commune", FIDELE.commune);
  await page.fill("#dcl-ville", FIDELE.ville);
  await page.fill("#dcl-prof", FIDELE.profession);
  await page.selectOption("#dcl-resp", "SERVITEUR_OUVRIER");
  const dep = page.locator("label", { hasText: /Mamans|femmes/i }).first();
  if (await dep.count()) await dep.locator("input").check();
  await page.fill("#dcl-fidele-tel", FIDELE.phone);
  await button(page, "Recevoir le code");
  const info = page.getByText(/Code envoyé \(démonstration : \d{6}\)/);
  await info.waitFor({ timeout: 20_000 });
  const code = /(\d{6})/.exec(await info.innerText())![1]!;
  await page.fill("#dcl-fidele-code", code);
  await page.fill("#dcl-email", FIDELE.email);
  await page.fill("#dcl-pwd", FIDELE.password);
  await page.locator("label", { hasText: "J'accepte que mes données personnelles" }).locator("input").check();
  await page.check("#acceptTerms");
  await page.check("#acceptPolicies");
  await top(page, "fp-11-inscription-remplie", 2600);
  await button(page, "Je m'inscris");
  await page.getByText("Bienvenue ! Votre compte est actif.").waitFor({ timeout: 30_000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await shoot(page, "fp-12-inscription-confirmee", { element: page.getByRole("status").first() });
  await context.close();
}

// --- 3. Espace du fidele --------------------------------------------------------------------------

async function espace(browser: Browser, suffix = "") {
  const page = await as(browser, FIDELE.email);
  await goto(page, `${DCL}/espace`);
  await top(page, `fp-13-espace-fidele${suffix}`, 2200);
  if (!suffix) {
    await goto(page, `${DCL}/espace/profil`);
    await top(page, "fp-14-profil-communaute", 1200);
  }
}

// --- 4. Assistant plan d'affaires -----------------------------------------------------------------

const PLAN = "/plans-affaires/brouillon";

function exampleAnswers(): Record<string, unknown> {
  const raw = JSON.parse(readFileSync(join(process.cwd(), "backend/dcl_assistant/data/exemple_couture.json"), "utf8")) as {
    answers: Record<string, unknown>;
  };
  const a = { ...raw.answers };
  // Champs saisis par l'interface (captures) : retires du lot envoye par l'API.
  for (const k of ["nom_projet", "metier_actuel", "metier_code", "types_clients"]) delete a[k];
  // Reponses que l'exemple laisse vides, completees pour un plan finalisable (fictif).
  return {
    ...a,
    phrase_projet: "Créer à Lemba un atelier de confection d'uniformes scolaires et de tenues de travail pour les entreprises.",
    activite_existante: true,
    activite_depuis: "2020, à domicile",
    ventes_actuelles_mois: 350,
    apprentissages: "Six ans de couture à domicile : prise de mesures, coupe, finitions et broderie de logos.",
    motivation: "Les écoles de Lemba achètent leurs uniformes hors de la commune ; je veux les produire ici et employer des jeunes couturières.",
    lieu_commune: "Lemba",
    lieu_ville: "Kinshasa",
    clients_par_mois: 8,
    promesses: false,
    apport_detail: "Épargne personnelle et deux machines déjà achetées",
    fournisseurs: "Grossistes en tissus du marché central de Kinshasa (démonstration).",
    date_demarrage: "2027-02-01",
  };
}

async function patchDraft(page: Page, body: Record<string, unknown>) {
  await api(page, "PATCH", PLAN, body);
}

/** Ouvre l'assistant a la question `question` (position de reprise enregistree, puis rechargement). */
async function openAt(page: Page, step: number, question: string) {
  await patchDraft(page, { step, question });
  await goto(page, `${DCL}/espace/plan-affaires`);
  await page.getByTestId("plan-affaires").waitFor();
}

async function waitSaved(page: Page) {
  await page.getByTestId("plan-save-state").filter({ hasText: "Réponse enregistrée" }).waitFor({ timeout: 15_000 });
}

async function plan(browser: Browser) {
  const page = await as(browser, FIDELE.email);
  const s = state();
  if (s.plan === null) {
    await goto(page, `${DCL}/espace/plan-affaires`);
    await top(page, "fp-20-assistant-depart", 1400);
    await page.getByTestId("plan-start").click();
    await page.getByText(/Étape 1 sur 8/).first().waitFor();
    // Question 1 (texte) : nom du projet, enregistre sans clic.
    const assistant = page.getByTestId("plan-affaires");
    await assistant.getByRole("textbox").first().fill(PROJECT_TITLE);
    await waitSaved(page);
    await top(page, "fp-21-assistant-question-texte", 1300);
    await page.getByTestId("plan-next").click();
    await assistant.getByRole("textbox").first().fill("Couturière à domicile depuis six ans");
    await waitSaved(page);
    await page.getByTestId("plan-next").click();
    // Question 3 (liste) : le metier pre-remplit les listes types et affiche le point de vigilance.
    await assistant.locator("select").first().selectOption("ART-01");
    await waitSaved(page);
    await page.waitForTimeout(800);
    await top(page, "fp-22-assistant-metier", 1500);
    // Reponses suivantes : meme API que la sauvegarde automatique de la page (fiction de la section 6).
    await patchDraft(page, { answers: exampleAnswers() });
    // Question a choix multiples, saisie par l'interface.
    await openAt(page, 2, "types_clients");
    for (const label of [/coles/i, /^entreprises$/i]) {
      await assistant.locator("label").filter({ hasText: label }).first().locator("input").check();
    }
    await waitSaved(page);
    await top(page, "fp-23-assistant-choix-multiples", 1500);
  } else console.log("  plan deja commence :", s.plan);

  if (state().plan === "DRAFT") {
    // Calculettes : prix de revient et marge (etape 4), besoin de financement (etape 5), seuil (etape 6).
    await openAt(page, 4, "prix_vente");
    await top(page, "fp-24-assistant-prix-marge", 1600);
    await openAt(page, 5, "apport");
    await top(page, "fp-25-assistant-besoin-financement", 1600);
    await openAt(page, 6, "remuneration_porteur");
    await top(page, "fp-26-assistant-seuil-rentabilite", 1600);
    await openAt(page, 6, "saisonnalite");
    await page.getByText(/trésorerie/i).first().click().catch(() => {});
    await page.waitForTimeout(600);
    await top(page, "fp-27-assistant-tresorerie", 2000);
    await openAt(page, 8, "risques");
    await top(page, "fp-28-assistant-risques", 1800);
    // Relecture : apercu du plan, engagements, finalisation.
    await openAt(page, 9, "relecture");
    const review = page.getByTestId("plan-review");
    await review.waitFor();
    await top(page, "fp-29-assistant-relecture", 2400);
    for (const box of await review.locator("[data-testid^='plan-engagement-']").all()) await box.check();
    await shoot(page, "fp-30-assistant-engagements", { element: review.locator("div.rounded-2xl").last() });
    await page.getByTestId("plan-finalize").click();
    await page.getByTestId("plan-finished").waitFor({ timeout: 30_000 });
    await quiet(page);
  }
  await goto(page, `${DCL}/espace/plan-affaires`);
  await page.getByTestId("plan-finished").waitFor();
  await top(page, "fp-31-assistant-plan-finalise", 1500);
  const planId = state().planId!;
  await pdfFirstPage(sessions.get(FIDELE.email)!.context, `/plans-affaires/${planId}/pdf`, "fp-32-plan-affaires-pdf");
}

// --- 5. Depot du projet ---------------------------------------------------------------------------

async function depot(browser: Browser) {
  const page = await as(browser, FIDELE.email);
  let s = state();
  if (!s.projet) {
    await goto(page, `${DCL}/espace/plan-affaires`);
    await page.getByTestId("plan-deposit").click();
    await page.waitForURL(/\/espace\/projet\/nouveau\?plan=/);
    await page.locator("#pw-titre").waitFor();
    await page.fill("#pw-titre", PROJECT_TITLE);
    await page.fill("#pw-secteur", "Textile");
    await page.fill(
      "#pw-desc",
      "Atelier de confection d'uniformes scolaires et de tenues de travail à Lemba : six machines, une table de coupe, six couturières dont quatre jeunes. Délai garanti de 10 jours, broderie du logo, retouches gratuites.",
    );
    await top(page, "fp-33-projet-etape-idee", 1300);
    await button(page, "Enregistrer et continuer");
    await page.locator("#pw-marche").waitFor();
    await page.fill(
      "#pw-marche",
      "Cinq écoles de Lemba et de Ngaba, une société de gardiennage et une entreprise de nettoyage sous-traitante d'une société minière. Concurrence : ateliers du marché à 14 USD la pièce, tenues importées plus chères. Prix : 13 USD la pièce moyenne.",
    );
    await button(page, "Enregistrer et continuer");
    await page.locator("#pw-besoin").waitFor();
    await page.fill("#pw-besoin", "12000");
    await page.fill("#pw-detail", "Machines et surjeteuses (5 000 USD), mobilier et groupe électrogène (2 300 USD), stock de tissus (2 500 USD), aménagement et formalisation (1 000 USD), fonds de roulement (2 000 USD), moins l'apport personnel (1 400 USD) et le matériel déjà possédé.");
    await top(page, "fp-34-projet-etape-besoin", 1500);
    await button(page, "Enregistrer et continuer");
    await page.locator("#pw-plib").waitFor();
    await button(page, "Enregistrer et passer à l'envoi");
    await page.waitForURL(/\/espace\/projet\/[0-9a-f-]{36}\?depot=1/);
    await quiet(page);
    s = state();
  }
  const id = s.projet!.id;
  if (["BROUILLON", "A_RETRAVAILLER"].includes(s.projet!.statut)) {
    await goto(page, `${DCL}/espace/projet/${id}`);
    const panel = card(page, "Déposer mon projet");
    if (!s.verified) {
      // Depot refuse tant que l'identite n'est pas verifiee par GCL (palier 2).
      await panel.getByRole("button", { name: "Déposer mon projet" }).click();
      await panel.getByRole("alert").waitFor({ timeout: 15_000 });
      await quiet(page);
      await top(page, "fp-35-depot-identite-requise", 1500);
      return;
    }
    await page.fill("#depot-code", s.code);
    await button(panel, "Vérifier");
    await panel.getByText(/Votre projet sera rattaché à/).waitFor({ timeout: 15_000 });
    await shoot(page, "fp-36-depot-code-verifie", { element: panel });
    await panel.getByRole("button", { name: "Déposer mon projet" }).click();
    await page.getByText("En attente de votre communauté").first().waitFor({ timeout: 20_000 });
    await quiet(page);
  }
  await goto(page, `${DCL}/espace/projet/${id}`);
  await top(page, "fp-37-projet-attente-communaute", 1500);
}

// --- 6. Verification d'identite par GCL -----------------------------------------------------------

async function identite(browser: Browser) {
  const page = await as(browser, OFFICER);
  await goto(page, `${DCL}/gcl/fideles`);
  const row = page.locator("tr", { hasText: FIDELE.email });
  if (!state().verified) {
    await row.waitFor();
    await top(page, "fp-50-gcl-fideles-a-verifier", 1100);
    await row.getByRole("button", { name: "Identité vérifiée" }).click();
    await page.waitForTimeout(2000);
  }
  await page.getByLabel("Filtre").selectOption("verifiee");
  await page.locator("tr", { hasText: FIDELE.email }).waitFor();
  await quiet(page);
  await top(page, "fp-51-gcl-fideles-verifiee", 1100);
}

// --- 7. Validation de la qualite de membre par le pasteur ------------------------------------------

async function membre(browser: Browser) {
  const page = await as(browser, PASTEUR);
  const { eglise } = state();
  await goto(page, `${DCL}/communaute`);
  await top(page, "fp-60-communaute-selecteur", 900);
  await goto(page, `${DCL}/communaute/${eglise}`);
  await top(page, "fp-61-communaute-tableau-de-bord", 2400);
  await goto(page, `${DCL}/communaute/${eglise}/membres`);
  const row = page.locator("li", { hasText: PROJECT_TITLE }).first();
  if (state().demande === "EN_ATTENTE") {
    await row.waitFor();
    await top(page, "fp-62-communaute-membre-a-valider", 1500);
    await row.getByRole("button", { name: /J'atteste que cette personne est membre/ }).click();
    await row.getByText("Lettre de recommandation (PDF)").waitFor({ timeout: 20_000 });
    await quiet(page);
  }
  await goto(page, `${DCL}/communaute/${eglise}/membres`);
  await top(page, "fp-63-communaute-membre-valide", 1500);
}

// --- 8. Etude par GCL : avis, envoi a la communaute ------------------------------------------------

async function etude(browser: Browser) {
  const page = await as(browser, OFFICER);
  let s = state();
  const id = s.projet!.id;
  await goto(page, `${DCL}/gcl/projets`);
  await top(page, "fp-52-gcl-file-etude", 1100);
  await goto(page, `${DCL}/gcl/projets/${id}`);
  if (["SOUMIS", "EN_ETUDE", "EN_STRUCTURATION"].includes(s.projet!.statut)) {
    await top(page, "fp-53-gcl-projet-a-etudier", 1500);
    const form = card(page, "Avis écrit de GCL");
    await page.fill("#avis-viabilite", "Marge de 6 USD par pièce, seuil de 250 pièces par mois pour 300 prévues au démarrage : activité viable dès le premier mois.");
    await page.fill("#avis-marche", "Cinq écoles et deux entreprises identifiées ; prix inférieur d'un dollar aux ateliers du marché.");
    await page.fill("#avis-conformiteLoi", "Activité licite ; formalisation (SARL) prévue au jalon M3.");
    await form.locator("label", { hasText: "Absence de prête-nom constatée" }).locator("input").check();
    await page.selectOption("#avis-dec", "VALIDE");
    await page.fill("#avis-cible", "12000");
    await page.fill("#avis-com", "Projet validé (démonstration) : présentation à la levée de fonds du trimestre.");
    const postes = [
      ["Machines, surjeteuses et mobilier", "6400"],
      ["Groupe électrogène", "1500"],
      ["Stock de tissus et formalisation", "2100"],
      ["Fonds de roulement", "2000"],
    ];
    for (let i = 0; i < postes.length; i++) {
      if (i > 0) await button(form, "Ajouter un poste");
      await form.getByLabel("Libellé").nth(i).fill(postes[i]![0]!);
      await form.getByLabel("Montant USD").nth(i).fill(postes[i]![1]!);
    }
    const tranches: [string, string, string][] = [
      ["6000", "", "Fournisseurs des machines (démonstration)"],
      ["4000", "M6", "Porteuse du projet"],
      ["2000", "M12", "Porteuse du projet"],
    ];
    for (let i = 0; i < tranches.length; i++) {
      if (i > 0) await button(form, "Ajouter une tranche");
      const [montant, jalon, beneficiaire] = tranches[i]!;
      await form.getByLabel("Montant", { exact: true }).nth(i).fill(montant);
      if (jalon) await form.getByLabel("Jalon requis").nth(i).selectOption(jalon);
      await form.getByLabel("Bénéficiaire").nth(i).fill(beneficiaire);
    }
    await shoot(page, "fp-54-gcl-avis-validation", { element: form });
    await button(form, "Enregistrer l'avis");
    await page.getByRole("button", { name: "Envoyer à l'Église" }).waitFor({ timeout: 20_000 });
    await quiet(page);
    await top(page, "fp-55-gcl-projet-valide", 1600);
    s = state();
  }
  if (s.projet!.statut === "VALIDE") {
    await button(page, "Envoyer à l'Église");
    await page.getByText("Envoyé à la communauté").first().waitFor({ timeout: 20_000 });
    await quiet(page);
  }
  await goto(page, `${DCL}/gcl/projets/${id}`);
  await top(page, "fp-56-gcl-projet-envoye", 1800);
  await pdfFirstPage(sessions.get(OFFICER)!.context, `/dcl/projets/${id}/fiche-projet.pdf`, "fp-57-fiche-projet-pdf");
}

// --- 9. Levee de fonds : don, PV de comptage et ses trois signatures --------------------------------

async function collecte(browser: Browser) {
  let s = state();
  const { eglise } = s;
  const ref = s.projet!.ref!;
  const tres = await as(browser, TRESORIER);
  await goto(tres, `${DCL}/communaute/${eglise}/collectes`);
  if (s.dons === 0) {
    const donCard = card(tres, "Enregistrer un don Mobile Money ou un virement");
    await donCard.getByLabel("Projet").selectOption({ label: ref });
    await donCard.getByLabel("Canal").selectOption("MOBILE_MONEY");
    await donCard.getByLabel("Devise").selectOption("USD");
    await donCard.getByLabel("Montant").fill("3400");
    await donCard.getByLabel("Référence de l'opérateur").fill("MP-DEMO-2026-0001");
    await donCard.getByLabel("Nom du donateur").fill("Jean Mukendi (démonstration)");
    await donCard.getByLabel("Contact du donateur").fill("+243 81 000 0980");
    await donCard.locator("label", { hasText: "J'accepte que mon nom soit affiché" }).locator("input").check();
    await shoot(tres, "fp-70-collecte-don", { element: donCard });
    await button(donCard, "Enregistrer le don");
    await tres.waitForTimeout(2500);
    await quiet(tres);
  }
  if (!s.pv) {
    const pvCard = card(tres, "Saisir le PV de comptage");
    // Le formulaire ne propose que les levees passees ou du jour, les plus recentes d'abord : la premiere est
    // la derniere levee passee, creee par le seed (backend/core/demo/dcl_seed.py, past_levee).
    const option = pvCard.locator("#pv-dim option:not([value=''])").first();
    await pvCard.locator("#pv-dim").selectOption((await option.getAttribute("value"))!);
    await pvCard.getByLabel(/USD$/).first().fill("8600");
    await shoot(tres, "fp-71-collecte-saisie-pv", { element: pvCard });
    await button(pvCard, "Enregistrer le PV");
    await tres.waitForTimeout(2500);
    await quiet(tres);
    s = state();
  }
  await goto(tres, `${DCL}/communaute/${eglise}/collectes`);
  const pvList = card(tres, /^PV de comptage$/);
  if (s.pv && s.pv.signatures === 0) {
    await button(pvList, "Signer le PV");
    await tres.waitForTimeout(2500);
    await quiet(tres);
  }
  await top(tres, "fp-72-collecte-pv-tresorier", 2600);

  s = state();
  const past = await as(browser, PASTEUR);
  await goto(past, `${DCL}/communaute/${eglise}/collectes`);
  if (s.pv && s.pv.signatures === 1) {
    await button(card(past, /^PV de comptage$/), "Signer le PV");
    await past.waitForTimeout(2500);
    await quiet(past);
  }
  await shoot(past, "fp-73-collecte-pv-pasteur", { element: card(past, /^PV de comptage$/) });

  s = state();
  const ext = await as(browser, COMPTEUR);
  await goto(ext, `${DCL}/communaute/${eglise}`);
  if (s.pv && !s.pv.verrouille) {
    await top(ext, "fp-74-compteur-pv-a-signer", 1000);
    await button(ext, "Signer le PV");
    await ext.waitForTimeout(2500);
    await quiet(ext);
  }
  await goto(tres, `${DCL}/communaute/${eglise}/collectes`);
  await top(tres, "fp-76-collecte-pv-verrouille", 2600);
}

// --- 10. Premiere tranche : double signature et versement -------------------------------------------

async function tranches(browser: Browser) {
  let s = state();
  const { eglise } = s;
  const first = () => state().tranches.find((t) => t.rang === 1)!;
  const past = await as(browser, PASTEUR);
  await goto(past, `${DCL}/communaute/${eglise}`);
  const block = (p: Page) => card(p, /^Tranches$/);
  if (first().statut === "DEBLOCABLE" && !first().pasteur) {
    await shoot(past, "fp-77-tranche-deblocable", { element: block(past) });
    await button(block(past), "Signer");
    await past.waitForTimeout(2500);
    await quiet(past);
  }
  const tres = await as(browser, TRESORIER);
  await goto(tres, `${DCL}/communaute/${eglise}`);
  if (first().statut === "DEBLOCABLE" && !first().tresorier) {
    await button(block(tres), "Signer");
    await tres.waitForTimeout(2500);
    await quiet(tres);
    await goto(tres, `${DCL}/communaute/${eglise}`);
  }
  if (first().statut === "DEBLOCABLE") {
    await shoot(tres, "fp-78-tranche-double-signature", { element: block(tres) });
    await button(block(tres), "Marquer versée");
    await tres.waitForTimeout(2500);
    await quiet(tres);
  }
  await goto(tres, `${DCL}/communaute/${eglise}/projets`);
  await top(tres, "fp-79-communaute-projets", 1300);
  s = state();
  console.log("  projet :", s.projet?.statut, "tranches :", JSON.stringify(s.tranches));
}

// --- 11. Suivi : fidele, communaute, accompagnement GCL -------------------------------------------

async function suivi(browser: Browser) {
  const s = state();
  const id = s.projet!.id;
  const fid = await as(browser, FIDELE.email);
  await goto(fid, `${DCL}/espace/projet/${id}`);
  await top(fid, "fp-38-projet-finance", 1800);
  await espace(browser, "-apres");
  const past = await as(browser, PASTEUR);
  await goto(past, `${DCL}/communaute/${s.eglise}`);
  await top(past, "fp-64-communaute-tableau-de-bord-apres", 2400);
  await goto(past, `${DCL}/communaute/${s.eglise}/compte`);
  await top(past, "fp-65-communaute-compte", 2400);
  await goto(past, `${DCL}/communaute/${s.eglise}/ressources`);
  await top(past, "fp-66-communaute-ressources", 1800);
  const gcl = await as(browser, OFFICER);
  await goto(gcl, `${DCL}/gcl/accompagnement`);
  await top(gcl, "fp-58-gcl-accompagnement", 1000);
  await goto(gcl, `${DCL}/gcl/projets/${id}`);
  await shoot(gcl, "fp-59-gcl-tranches-jalons", { element: card(gcl, "Tranches et jalons") });
}

// --- 12. Back-office GCL : tableau de bord, communautes, calendrier, kit, prix, parametres ----------

async function gcl(browser: Browser) {
  const page = await as(browser, OFFICER);
  await goto(page, `${DCL}/gcl`);
  await top(page, "fp-40-gcl-tableau-de-bord", 2200);
  await goto(page, `${DCL}/gcl/eglises`);
  // Toutes les communautes, puis examen de la Paroisse (coordonnees, compte, roles, activation).
  await page.getByLabel("Statut").selectOption("");
  await page.locator("tr", { hasText: PAROISSE }).getByRole("button", { name: "Examiner" }).click();
  await card(page, PAROISSE).waitFor();
  await page.waitForTimeout(1500);
  await top(page, "fp-41-gcl-communautes", 1800);

  // Planning de novembre et calendrier des themes (mois civil vers mois du cycle).
  await goto(page, `${DCL}/gcl/calendrier`);
  const s = state();
  const planCard = card(page, "Planifier un rendez-vous");
  await planCard.getByLabel("Mois", { exact: true }).selectOption("11");
  await planCard.getByLabel("Type").selectOption("MENSUEL");
  await planCard.getByLabel("Communauté hôte").selectOption({ label: PAROISSE });
  await planCard.getByLabel("Thème").fill("Produire ici ce que nous achetons ailleurs (démonstration)");
  await planCard.getByLabel("Mois du cycle").fill("11");
  if (!s.mensuelNov) {
    await button(planCard, "Planifier");
    await page.waitForTimeout(2000);
  }
  if (!s.cycleNov) {
    for (let m = 1; m <= 12; m++) await page.fill(`#cyc-${m}`, String(m));
    await button(page, "Enregistrer le calendrier des thèmes");
    await page.waitForTimeout(2000);
  }
  await quiet(page);
  await top(page, "fp-42-gcl-calendrier", 2000);

  // Kit : guide du mois de novembre du Dimanche, cree puis valide par l'equipe editoriale.
  await goto(page, `${DCL}/gcl/kit`);
  if (!s.guide) {
    await button(page, "Nouvelle ressource");
    const form = card(page, "Nouvelle ressource");
    await form.getByLabel("Code", { exact: true }).fill("GM-DIM-11");
    await form.getByLabel("Catégorie").selectOption("GUIDE_MENSUEL");
    await form.getByLabel("Tradition").selectOption("CHRETIEN_DIMANCHE");
    await form.getByLabel("Mois du cycle").fill("11");
    await form.getByLabel("Titre", { exact: true }).fill("Le talent confié : produire ici (démonstration)");
    await form.getByLabel("Références").fill("Matthieu 25, 14-30 (parabole des talents)");
    await form.getByLabel("Idée centrale").fill("Chaque talent reçu est appelé à produire : nos savoir-faire peuvent fabriquer ici ce que nous achetons ailleurs.");
    await form.getByLabel("Thème de la Session").fill("Du savoir-faire au projet : préparer son plan d'affaires");
    await form.getByLabel("Contenu Markdown").fill(
      [
        "## Textes",
        "Matthieu 25, 14-30.",
        "## Idée centrale",
        "Le serviteur fidèle fait fructifier ce qui lui est confié.",
        "## Plan",
        "1. Le talent reçu. 2. La peur qui enterre. 3. Le travail qui multiplie.",
        "## Appel à l'action",
        "Inscrivez-vous au parcours et préparez votre plan d'affaires avec l'assistant, gratuitement.",
        "## Session",
        "Après le culte : présentation de l'assistant plan d'affaires et des prochaines dates (démonstration).",
      ].join("\n"),
    );
    await shoot(page, "fp-43-gcl-kit-nouvelle-ressource", { element: form });
    await button(form, "Enregistrer");
    await page.waitForTimeout(2500);
  }
  if (state().guide === "BROUILLON") {
    await page.locator("tr", { hasText: "GM-DIM-11" }).getByRole("button", { name: "À valider" }).click();
    await page.waitForTimeout(2500);
  }
  if (state().guide === "A_VALIDER") {
    await page.locator("tr", { hasText: "GM-DIM-11" }).getByRole("button", { name: "Valider" }).click();
    await page.waitForTimeout(2500);
  }
  await quiet(page);
  await top(page, "fp-44-gcl-kit", 1300);
  await goto(page, `${DCL}/gcl/prix`);
  await top(page, "fp-45-gcl-prix-bon-berger", 1800);
  await goto(page, `${DCL}/gcl/parametres`);
  await top(page, "fp-46-gcl-parametres", 2400);
  await goto(page, `${DCL}/gcl/signalements`);
  await top(page, "fp-47-gcl-signalements", 1200);
}

async function jury(browser: Browser) {
  const page = await as(browser, JURY);
  await goto(page, `${DCL}/jury`);
  await top(page, "fp-80-jury-prix", 1800);
}

// --- Enchainement ---------------------------------------------------------------------------------

async function main() {
  const wanted = new Set(process.argv.slice(2));
  const run = (k: string) => wanted.size === 0 || wanted.has(k);
  loadTestIds();
  const browser = await chromium.launch();
  try {
    if (run("public")) await publicPages(browser);
    if (run("inscription")) await inscription(browser);
    if (run("espace")) await espace(browser);
    if (run("plan")) await plan(browser);
    if (run("depot")) await depot(browser);
    if (run("identite")) await identite(browser);
    if (run("depot") && state().projet?.statut === "BROUILLON") await depot(browser);
    if (run("membre")) await membre(browser);
    if (run("etude")) await etude(browser);
    const s = state();
    if (run("etude") && s.projet) {
      await publicProjects(browser, s.projet.id);
      if (s.signalements === 0) await publicReport(browser, s.projet.id);
    }
    if (run("collecte")) await collecte(browser);
    if (run("tranches")) await tranches(browser);
    if (run("gcl")) await gcl(browser);
    if (run("suivi")) await suivi(browser);
    if (run("jury")) await jury(browser);
  } finally {
    for (const s of sessions.values()) await s.context.close().catch(() => {});
    await browser.close();
  }
  console.log(`\nTerminé : ${captured.length} captures (${BASE_URL})`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
