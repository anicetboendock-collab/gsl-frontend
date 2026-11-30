/**
 * Captures du guide utilisateur pour le commit dbe462d : fiches d'enregistrement des profils
 * (FE-GCL-ETUDIANT/ENCADREUR/LABORATOIRE/DONNEUR-ORDRES-2026) et leur examen par l'administration,
 * fiches publiques Contributeur santé et Partenaire/Sponsor et leur suivi, binôme Co-Research du
 * Guichet international.
 *
 *   E2E_BASE_URL=http://localhost:3000 npx tsx scripts/capture-guide-fiches.ts [public fiches admin soutiens binome]
 *
 * Donnees : fiches du seed de demonstration (backend/core/demo/registration_seed.py), binome de
 * demonstration (coresearch_seed.py). Ecritures, toutes verifiees d'abord en base (re-executable) :
 * - un champ du brouillon de Sarah Kayembe (enregistrement automatique) ;
 * - le seuil USD des sections 4 et 5 de la fiche Contributeur (1 000 USD, demonstration) ;
 * - une fiche Contributeur santé et une fiche Partenaire/Sponsor fictives, signalees « (démonstration) »,
 *   la decision du Cadre réservé à GCL sur chacune, l'attestation de don et une demande de pieces.
 * Aucune decision n'est prise sur les fiches d'enregistrement du seed : le formulaire du Cadre réservé
 * est rempli pour la capture, jamais envoye.
 */
import { chromium, type Browser, type Locator, type Page } from "@playwright/test";
import { ADMIN, BASE_URL, cardByTitle, captured, djangoShell, goto, loadTestIds, newContext, sessionFor, shoot } from "./guide-capture-lib";

const STUDENT_DRAFT = "sarah.kayembe@etu.unikin.ac.cd";
const GRACE = "grace.kalala@etu.unikin.ac.cd";
const RESEARCHER = "dr.kalombo@recherche.demo.cd";
const PROFESSOR = "albert.mbaya@unikin.ac.cd";
const PROFESSOR_DRAFT = "beatrice.nsimba@unilu.ac.cd";
const LAB_AJOURNE = "ler.unikin@recherche.demo.cd";
const PRINCIPAL = "dg@nzuri-cuivre.demo.cd";
const HOLDER = "detenteur@technologie.demo.cd";
const BINOME_MEMBER = "binome.chercheur@recherche.demo.cd";

const CONTRIBUTOR = { name: "Mireille Kabeya (démonstration)", email: "mireille.kabeya@diaspora.demo.cd" };
const PARTNER = { name: "Fondation Lumière du Kasaï (démonstration)", email: "contact@fondation-lumiere.demo.cd" };

function py(code: string): string {
  const out = djangoShell(`${code}`);
  const line = out.split("\n").find((l) => l.startsWith("OUT="));
  return line ? line.slice(4).trim() : "";
}

function ficheId(email: string, kind: string): string {
  return py(
    `from registration.models import RegistrationFiche as F\n` +
      `f = F.objects.filter(user__email=${JSON.stringify(email)}, kind=${JSON.stringify(kind)}).order_by("-created_at").first()\n` +
      `print("OUT=" + (str(f.id) if f else ""))`,
  );
}

async function topShot(page: Page, name: string) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await shoot(page, name);
}

/** Avance avec « Suivant » jusqu'a ce que `target` soit visible (s'arrete si une etape refuse d'avancer). */
async function reachStep(page: Page, target: Locator) {
  const dialog = page.getByRole("dialog");
  for (let i = 0; i < 20 && !(await target.first().isVisible()); i++) {
    await dialog.getByRole("button", { name: "Suivant" }).click();
    await page.waitForTimeout(500);
  }
}

const card = (page: Page, title: string | RegExp) =>
  page.locator("div.rounded-2xl").filter({ has: page.locator("h2, h3", { hasText: title }) }).first();

// --- Site public -------------------------------------------------------------------------

async function publicPages(browser: Browser) {
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/inscription?profil=chercheur-independant");
  await shoot(page, "fe-01-inscription-chercheur-independant", { fullPage: true, maxHeight: 1100 });
  await goto(page, "/guichet-international");
  // En-tete collant du site : rendu statique le temps de la capture d'element (sinon il se superpose a la section).
  await page.addStyleTag({ content: "header { position: static !important; }" });
  await shoot(page, "cr-01-guichet-international-co-research", { element: page.locator("#co-research") });
  await context.close();
}

// --- Fiches d'enregistrement : cote candidat ------------------------------------------------

async function fiches(browser: Browser) {
  // Etudiante au brouillon commence : message court du tableau de bord, puis la fiche.
  const s = await sessionFor(browser, STUDENT_DRAFT);
  await goto(s.page, "/etudiant");
  await topShot(s.page, "fe-02-etudiant-tableau-de-bord");
  await goto(s.page, "/etudiant/fiche-enregistrement");
  // La fiche s'ouvre d'elle-meme en modale a etapes (« Suivant » / « Precedent ») : captures de la boite de dialogue.
  const dialog = s.page.getByRole("dialog", { name: "Ma fiche d'enregistrement" });
  await dialog.waitFor({ timeout: 15_000 });
  await shoot(s.page, "fe-03-etudiant-fiche-haut", { element: dialog });
  // Enregistrement automatique : un champ du brouillon (etape qui le contient), puis sortie du champ.
  const field = s.page.locator("#fiche-contact_urgence");
  await reachStep(s.page, field);
  if (await field.isVisible()) {
    // Valeur modifiee a chaque passage, pour declencher l'enregistrement automatique.
    await field.fill(`Jeanne Kayembe, mère, +243 998 200 3${String(Date.now() % 100).padStart(2, "0")}`);
    await field.blur();
    await s.page.getByTestId("fiche-autosave").filter({ hasText: "Brouillon enregistré à" }).waitFor({ timeout: 15_000 }).catch(() => {});
    await shoot(s.page, "fe-04-etudiant-section-enregistree", { element: dialog });
  }
  // Progression : carte de la page, modale fermee (Echap) puis rouverte.
  await s.page.keyboard.press("Escape");
  await s.page.evaluate(() => window.scrollTo(0, 0));
  await shoot(s.page, "fe-05-etudiant-progression", { element: s.page.getByTestId("fiche-editor").locator("div.rounded-2xl").first() });
  await s.page.getByTestId("fiche-open").click();
  await reachStep(s.page, s.page.getByText(/Étape \d+ sur \d+ : Pièces/));
  await shoot(s.page, "fe-06-etudiant-documents", { element: dialog });
  // Soumission refusee tant que la fiche est incomplete : liste des rubriques manquantes (« Suivant » refuse la piece manquante).
  await dialog.getByRole("button", { name: "Suivant" }).click();
  await s.page.getByTestId("fiche-missing").waitFor({ timeout: 15_000 }).catch(() => {});
  await shoot(s.page, "fe-08-etudiant-rubriques-manquantes", { element: dialog });
  // Declarations : derniere etape, atteinte seulement si les pieces sont deja fournies.
  await dialog.getByRole("button", { name: "Suivant" }).click().catch(() => {});
  if (await s.page.getByText(/Étape \d+ sur \d+ : Déclarations/).isVisible()) await shoot(s.page, "fe-07-etudiant-declarations", { element: dialog });
  await s.context.close();

  // Fiche soumise (Grace Kalala) : N° de dossier, lecture seule.
  const g = await sessionFor(browser, GRACE);
  await goto(g.page, "/etudiant/fiche-enregistrement");
  await topShot(g.page, "fe-09-etudiant-fiche-soumise");
  await g.context.close();

  // Chercheur independant, fiche recevable : decision et message du Programme.
  const r = await sessionFor(browser, RESEARCHER);
  await goto(r.page, "/chercheur/fiche-enregistrement");
  await topShot(r.page, "fe-10-chercheur-fiche-recevable");
  await r.context.close();

  // Encadreur : fiche recevable ; encadreur au brouillon : encart du profil.
  const p = await sessionFor(browser, PROFESSOR);
  await goto(p.page, "/professeur/fiche-enregistrement");
  await topShot(p.page, "fe-11-encadreur-fiche");
  await p.context.close();
  const b = await sessionFor(browser, PROFESSOR_DRAFT);
  await goto(b.page, "/professeur/profil");
  await topShot(b.page, "fe-12-encadreur-profil-encart");
  await b.context.close();

  // Laboratoire ajourne : motif et resoumission.
  const l = await sessionFor(browser, LAB_AJOURNE);
  await goto(l.page, "/centre-recherche/fiche-enregistrement");
  await topShot(l.page, "fe-13-laboratoire-fiche-ajournee");
  await l.context.close();

  // Donneur d'ordres recevable.
  const d = await sessionFor(browser, PRINCIPAL);
  await goto(d.page, "/tableau-de-bord/donneur-ordre/fiche-enregistrement");
  await topShot(d.page, "fe-14-donneur-ordres-fiche");
  await d.context.close();
}

// --- Fiches d'enregistrement : administration -------------------------------------------------

async function adminFiches(browser: Browser) {
  const a = await sessionFor(browser, ADMIN.email, ADMIN.password);
  await goto(a.page, "/admin/fiches-enregistrement");
  await topShot(a.page, "fe-20-admin-liste");
  await shoot(a.page, "fe-21-admin-valeurs-a-confirmer", { element: card(a.page, "Valeurs à arrêter par la direction") });

  const grace = ficheId(GRACE, "ETUDIANT");
  await goto(a.page, `/admin/fiches-enregistrement/${grace}`);
  await topShot(a.page, "fe-22-admin-fiche-detail");
  // Cadre reserve a GCL rempli pour la capture, jamais envoye (la fiche de demonstration reste en examen).
  const review = a.page.getByTestId("fiche-review");
  await a.page.locator("#decision-RECEVABLE").check();
  await a.page.locator("#review-follow-up").fill("Orientation vers un binôme Ingénierie / Mines (Virunga Énergie).");
  await a.page.locator("#review-message").fill("Bienvenue dans la Voie Recherche : votre dossier est complet.");
  await shoot(a.page, "fe-23-admin-cadre-reserve", { element: review });

  const kalombo = ficheId(RESEARCHER, "ETUDIANT");
  await goto(a.page, `/admin/fiches-enregistrement/${kalombo}`);
  await shoot(a.page, "fe-24-admin-cadre-historique", { element: a.page.getByTestId("fiche-review") });
  await a.context.close();
}

// --- Contributeur sante et Partenaire/Sponsor ---------------------------------------------------

async function next(page: Page) {
  await page.getByRole("dialog").getByRole("button", { name: "Suivant" }).click();
  await page.waitForTimeout(600);
}

async function soutiens(browser: Browser) {
  const a = await sessionFor(browser, ADMIN.email, ADMIN.password);
  // Seuil des sections 4 et 5 : 1 000 USD (demonstration), fixe par l'administration.
  await goto(a.page, "/admin/contributeurs-sante");
  const usd = a.page.getByLabel("USD", { exact: true });
  if ((await usd.inputValue()) !== "1000") {
    await usd.fill("1000");
    await a.page.getByRole("button", { name: "Enregistrer les seuils" }).click();
    await a.page.getByText("Seuils enregistrés").first().waitFor({ timeout: 10_000 }).catch(() => {});
  }
  await shoot(a.page, "cs-10-admin-seuil", { element: a.page.locator("div.rounded-2xl").filter({ hasText: "Seuil des sections 4 et 5" }).first() });

  const exists = (model: string, email: string) =>
    py(`from contact.models import ${model} as M\nprint("OUT=" + str(M.objects.filter(email=${JSON.stringify(email)}).exists()))`) === "True";

  const pub = await newContext(browser);
  const page = await pub.newPage();
  // En-tete collant du site rendu statique : il ne recouvre pas les captures d'element (message de confirmation).
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "header { position: static !important; }";
      document.head.appendChild(style);
    });
  });
  // --- Contributeur santé ---
  await goto(page, "/formulaires/contribution-sante");
  await shoot(page, "cs-01-formulaire-etape1", { fullPage: true, maxHeight: 1500 });
  if (!exists("HealthContribution", CONTRIBUTOR.email)) {
    await page.getByRole("radio", { name: "Membre de la diaspora congolaise" }).check();
    await page.locator("#contrib-fullName").fill(CONTRIBUTOR.name);
    await page.locator("#contrib-country").fill("Belgique");
    await page.locator("#contrib-city").fill("Liège");
    await page.locator("#contrib-email").fill(CONTRIBUTOR.email);
    await next(page);
    await page.locator("#contrib-amount").fill("150");
    await page.locator("#contrib-currency").selectOption("USD");
    await page.getByRole("radio", { name: /Engagement récurrent/ }).check();
    await page.locator("#contrib-periodicity").fill("Mensuelle, pendant un an");
    await shoot(page, "cs-02-montant", { element: page.getByRole("dialog") });
    await next(page);
    await shoot(page, "cs-03-origine-facultative", { element: page.getByRole("dialog") });
    await next(page);
    await page.getByRole("radio", { name: "Lutte antipaludique" }).check();
    await next(page);
    for (const legend of [/rapport périodique/, /attestation de don/, /liste publique/]) {
      await page.getByRole("group", { name: legend }).getByRole("radio", { name: /^Oui/ }).check();
    }
    await next(page);
    for (const box of await page.getByRole("group", { name: "Cochez chacune des déclarations" }).getByRole("checkbox").all()) await box.check();
    await page.locator("#contrib-signatureName").fill(CONTRIBUTOR.name);
    await page.getByRole("checkbox", { name: /J'accepte les Conditions d'utilisation/ }).check();
    await shoot(page, "cs-04-declarations", { element: page.getByRole("dialog") });
    await page.getByRole("dialog").getByRole("button", { name: "Enregistrer ma contribution" }).click();
    await page.getByTestId("form-success").waitFor({ timeout: 90_000 });
    await shoot(page, "cs-05-enregistree", { element: page.getByTestId("form-success") });
  }
  // --- Partenaire / Sponsor ---
  await goto(page, "/formulaires/partenaire-sponsor");
  await shoot(page, "ps-01-formulaire-etape1", { fullPage: true, maxHeight: 1500 });
  if (!exists("PartnerApplication", PARTNER.email)) {
    await page.getByRole("radio", { name: "Candidature spontanée" }).check();
    await page.getByRole("radio", { name: "Fondation ou organisation philanthropique" }).check();
    await page.locator("#partner-fullName").fill(PARTNER.name);
    await page.locator("#partner-email").fill(PARTNER.email);
    await next(page);
    await page.getByRole("radio", { name: /^Soutien financier/ }).check();
    await page.getByRole("radio", { name: /^Sponsor ponctuel/ }).check();
    await page.locator("#partner-engagementDuration").fill("Un an, renouvelable");
    await shoot(page, "ps-02-nature-niveau", { element: page.getByRole("dialog") });
    await next(page);
    await page.locator("#partner-supportAmount").fill("20000");
    await page.locator("#partner-supportCurrency").selectOption("USD");
    await page.getByRole("radio", { name: "Ponctuelle" }).check();
    await page.getByRole("checkbox", { name: /Visibilité institutionnelle/ }).check();
    await next(page);
    await page.getByRole("checkbox", { name: /n'avoir fait l'objet d'aucune condamnation/ }).check();
    for (const legend of [/intérêt financier direct/, /fonction publique/]) {
      await page.getByRole("group", { name: legend }).getByRole("radio", { name: "Non" }).check();
    }
    await next(page);
    await page.getByRole("radio", { name: "Virement bancaire" }).check();
    await page.locator("#partner-accountNumber").fill("CD05 0001 2345 6789 0123");
    await page.locator("#partner-bankNameCountry").fill("Banque de démonstration, République démocratique du Congo");
    await shoot(page, "ps-03-coordonnees-versement", { element: page.getByRole("dialog") });
    await next(page);
    for (const box of await page.getByRole("group", { name: "Cochez chacune des déclarations" }).getByRole("checkbox").all()) await box.check();
    await page.locator("#partner-signatureName").fill(PARTNER.name);
    await page.getByRole("checkbox", { name: /J'accepte les Conditions d'utilisation/ }).check();
    await page.getByRole("dialog").getByRole("button", { name: "Envoyer ma candidature" }).click();
    await page.getByTestId("form-success").waitFor({ timeout: 90_000 });
    await shoot(page, "ps-04-enregistree", { element: page.getByTestId("form-success") });
  }

  // --- Administration : contributeur ---
  const cref = py(`from contact.models import HealthContribution as M\nprint("OUT=" + M.objects.get(email=${JSON.stringify(CONTRIBUTOR.email)}).reference)`);
  await goto(a.page, "/admin/contributeurs-sante");
  await a.page.locator("#f-q").fill(cref);
  await a.page.getByRole("button", { name: new RegExp(cref) }).click();
  await a.page.getByText("Cadre réservé à GCL (usage interne)").waitFor({ timeout: 15_000 });
  const decided = py(`from contact.models import HealthContribution as M\nprint("OUT=" + M.objects.get(reference=${JSON.stringify(cref)}).admissibility)`);
  if (decided !== "RECEVABLE") {
    await a.page.getByLabel("Recevabilité").last().selectOption("RECEVABLE");
    await a.page.getByLabel("Palier appliqué").selectOption("LEGER");
    await a.page.getByLabel("Vérification origine des fonds").selectOption("SANS_OBJET");
    await a.page.getByRole("button", { name: "Enregistrer la décision" }).click();
    await a.page.getByText("Cadre réservé à GCL enregistré").first().waitFor({ timeout: 10_000 });
    await a.page.waitForTimeout(1000);
  }
  const issued = py(`from contact.models import HealthContribution as M\nprint("OUT=" + str(M.objects.get(reference=${JSON.stringify(cref)}).attestation_id is not None))`);
  if (issued !== "True") {
    await a.page.getByRole("button", { name: "Émettre l'attestation de don" }).click();
    await a.page.getByText("Attestation de don émise").first().waitFor({ timeout: 15_000 });
    await a.page.waitForTimeout(1000);
  }
  await topShot(a.page, "cs-11-admin-liste");
  await shoot(a.page, "cs-12-admin-cadre-reserve", { element: a.page.locator("div.rounded-2xl").filter({ hasText: cref }).first(), });

  // --- Administration : partenaire ---
  const pref = py(`from contact.models import PartnerApplication as M\nprint("OUT=" + M.objects.get(email=${JSON.stringify(PARTNER.email)}).reference)`);
  await goto(a.page, "/admin/partenaires-sponsors");
  await a.page.locator("#p-q").fill(pref);
  await a.page.getByRole("button", { name: new RegExp(pref) }).click();
  await a.page.getByText(/compte •••• 0123/).first().waitFor({ timeout: 15_000 });
  const pdec = py(`from contact.models import PartnerApplication as M\nprint("OUT=" + M.objects.get(reference=${JSON.stringify(pref)}).admissibility)`);
  if (pdec !== "RECEVABLE") {
    await a.page.getByLabel("Recevabilité").last().selectOption("RECEVABLE");
    await a.page.getByLabel("Niveau d'engagement confirmé").selectOption("SPONSOR");
    await a.page.getByLabel("Vérification réputationnelle").selectOption("FAVORABLE");
    await a.page.getByLabel("Conflit d'intérêts jugé bloquant").selectOption("false");
    await a.page.getByRole("button", { name: "Enregistrer la décision" }).click();
    await a.page.getByText("Cadre réservé à GCL enregistré").first().waitFor({ timeout: 10_000 });
    await a.page.waitForTimeout(1000);
  }
  // Demande de pieces (lien signe de 14 jours envoye par courriel).
  const requested = py(`from contact.models import PartnerApplication as M\nprint("OUT=" + str(M.objects.get(reference=${JSON.stringify(pref)}).pieces_requested_at is not None))`);
  if (requested !== "True") {
    await a.page.getByRole("button", { name: /Demander les pièces/ }).first().click();
    await a.page.waitForTimeout(2500);
  }
  await topShot(a.page, "ps-10-admin-liste");
  await shoot(a.page, "ps-11-admin-cadre-reserve", { element: a.page.locator("div.rounded-2xl").filter({ hasText: pref }).first() });
  await a.context.close();

  // Lien de pieces recu par le partenaire (equivalent du lien du courriel).
  const link = py(
    `from contact import soutiens_services as s, soutiens_catalog as cat\nfrom contact.models import PartnerApplication as M\n` +
      `d = M.objects.get(reference=${JSON.stringify(pref)})\nprint("OUT=" + s.pieces_link(cat.DossierKind.PARTENAIRE, d))`,
  );
  const url = new URL(link);
  await goto(page, `${url.pathname}${url.search}`);
  await shoot(page, "ps-12-depot-pieces", { fullPage: true, maxHeight: 1300 });
  await pub.close();
}

// --- Binome Co-Research -----------------------------------------------------------------------

async function binome(browser: Browser) {
  const h = await sessionFor(browser, HOLDER);
  await goto(h.page, "/detenteur/binome");
  await topShot(h.page, "cr-02-detenteur-binome");
  await h.context.close();

  const m = await sessionFor(browser, BINOME_MEMBER);
  await goto(m.page, "/chercheur/binome");
  await topShot(m.page, "cr-04-membre-binome");
  await shoot(m.page, "cr-05-membre-capital-plan", { element: card(m.page, "Capital et gouvernance de la PME") });
  await shoot(m.page, "cr-06-membre-welcoming-package", { element: card(m.page, "Welcoming Package") });
  await m.context.close();

  const a = await sessionFor(browser, ADMIN.email, ADMIN.password);
  await goto(a.page, "/admin/technologies/binomes");
  await topShot(a.page, "cr-10-admin-binomes");
  const id = py(`from technologies.models import Binome\nprint("OUT=" + str(Binome.objects.order_by("created_at").first().id))`);
  await goto(a.page, `/admin/technologies/binomes/${id}`);
  await topShot(a.page, "cr-11-admin-binome-etapes");
  // Validation en direct de la regle des 51 / 49 : saisie non conforme, jamais enregistree.
  const capital = card(a.page, "Capital et gouvernance de la future PME");
  await a.page.locator("#cap-candidate").fill("40");
  await a.page.locator("#cap-foreign").fill("50");
  await a.page.getByText("L'actionnariat étranger est limité à 49 %.").first().waitFor({ timeout: 5000 }).catch(() => {});
  await shoot(a.page, "cr-12-admin-capital-51-49", { element: capital });
  await goto(a.page, `/admin/technologies/binomes/${id}`);
  await shoot(a.page, "cr-13-admin-compagnonnage", { element: card(a.page, "Plan de compagnonnage technique") });
  await shoot(a.page, "cr-14-admin-bourse", { element: card(a.page, "Bourse de R&D") });
  await shoot(a.page, "cr-15-admin-welcoming-package", { element: card(a.page, "Welcoming Package") });
  await a.context.close();
}

// --- Inscriptions des parcours 2 et 8 : le formulaire affiche depuis dbe462d le libelle « Chercheur indépendant »
// et l'annonce de la fiche d'enregistrement. Les comptes existent deja : formulaire rempli pour la capture, jamais envoye.

async function inscriptions(browser: Browser) {
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/inscription");
  await page.selectOption("#role", "RESEARCHER");
  await page.fill("#fullName", "Dr. Sylvie Mujinga");
  await page.fill("#email", "sylvie.mujinga@recherche.demo.cd");
  await page.fill("#phone", "+243 991 000 415");
  await page.fill("#password", "Mujinga!2026#Recherche");
  await page.check("#acceptTerms");
  await page.check("#acceptPolicies"); // Dossier v7.5 : politiques anticorruption et tolerance zero.
  await shoot(page, "s8-01-inscription", { fullPage: true, maxHeight: 1100 });
  await goto(page, "/inscription");
  await page.selectOption("#role", "PRINCIPAL");
  await page.fill("#fullName", "Direction Générale - Bilanga Cuivre");
  await page.fill("#email", "dg@bilanga-cuivre.demo.cd");
  await page.fill("#phone", "+243 970 000 412");
  await page.fill("#password", "Bilanga!2026#Concession");
  await page.check("#acceptTerms");
  await page.check("#acceptPolicies"); // Dossier v7.5 : politiques anticorruption et tolerance zero.
  await shoot(page, "s2-01-inscription");
  await context.close();
}

async function main() {
  const wanted = new Set(process.argv.slice(2));
  const run = (k: string) => wanted.size === 0 || wanted.has(k);
  loadTestIds();
  const browser = await chromium.launch();
  try {
    if (run("public")) await publicPages(browser);
    if (run("fiches")) await fiches(browser);
    if (run("admin")) await adminFiches(browser);
    if (run("soutiens")) await soutiens(browser);
    if (run("binome")) await binome(browser);
    if (run("inscriptions")) await inscriptions(browser);
  } finally {
    await browser.close();
  }
  console.log(`\nTerminé : ${captured.length} captures (${BASE_URL})`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
