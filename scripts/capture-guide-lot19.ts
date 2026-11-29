/**
 * Captures du guide utilisateur pour les envois des 18 et 19 novembre 2026 (commits e1f1b88 et c8b3cf3 : parcours Elle
 * Fournit 2027, page Carrieres et engagement, Gouvernance, page /ecoute, bandeau de la cellule d'ecoute, « A la une »,
 * navigation) : fichiers l19-NN-*.png, decrits par scripts/guide-content-lot19.ts et guide-content-lot13.ts, et recapture
 * des ecrans existants dont le contenu affiche a change (accueil, menus, pied de page).
 *
 *   E2E_BASE_URL=http://localhost:3000 npx tsx scripts/capture-guide-lot19.ts [public menus candidature comite espaces]
 *
 * Groupes (sans argument : tous) :
 * - public : haut de l'accueil (bandeau d'ecoute, bandeau Elle Fournit, « A la une »), pages Elle Fournit (FR, EN, ZH,
 *   partenaires, acheteurs, indice ; la page francaise est ouverte avec ?canal=AFF, ce qui compte une visite de
 *   demonstration du canal), page /carrieres et son formulaire (vide), Gouvernance (Conseil et equipe), page /ecoute,
 *   un article publie s'il en existe un ;
 * - menus : menu « Le Programme » deroule et pied de page (01b, 01c, memes fichiers que capture-guide-lot13.ts menus) et
 *   liste « Participer » (l14-11, meme fichier que capture-guide-lot14.ts menus) ;
 * - candidature : une candidate de demonstration (compte MPME cree par le script,
 *   `ellefournit.mukendi@mpme.demo.cd`, categorie B, projet) remplit le formulaire en huit etapes (reponses par l'API,
 *   piece d'identite PDF fictive), puis le soumet : numero EF27. Possible en local seulement parce
 *   qu'ELLE_FOURNIT_FORCE_OPEN est vrai (DEBUG) ;
 * - comite : vue du comite (/suivi-jurys/elle-fournit, compte JURY_OFFICER) et dossier de la candidate ;
 * - espaces : /admin/elle-fournit (une demande partenaire de demonstration est creee en base si elle n'existe pas),
 *   /admin/carrieres (une candidature de demonstration est deposee par le formulaire public si elle n'existe pas),
 *   /admin/equipe, rubrique Elle Fournit du donneur d'ordre (Nzuri, compte ACCOUNTS.principal).
 *
 * Re-executable : chaque ecriture verifie d'abord l'etat en base ; une ecriture deja faite n'est pas rejouee.
 */
import { chromium, type Browser, type Page } from "@playwright/test";
import { join } from "node:path";
import { makeValidPdf } from "../tests/support/pdf";
import {
  ACCOUNTS,
  ADMIN,
  BASE_URL,
  OUT_DIR,
  captured,
  djangoShell,
  goto,
  loadTestIds,
  newContext,
  sessionFor,
  settle,
  shoot,
} from "./guide-capture-lib";

const JURY_OFFICER = { email: "suivi.jurys@gcl.demo.cd", secret: "GCLDEMOSUIVIJURYSAAAAAAAAAAAAAAA" };
const CANDIDATE = { email: "ellefournit.mukendi@mpme.demo.cd", name: "Tshala Mukendi (démonstration)" };
const COMPANY = "Atelier Tshala, uniformes (démonstration)";

const PARTNER = {
  organization: "Fondation de démonstration pour l'entrepreneuriat féminin",
  contact: "Responsable partenariats (démonstration)",
};

const CAREER = {
  nom: "Kabongo",
  prenom: "Esther (démonstration)",
  email: "esther.kabongo@candidat.demo.cd",
};

function py(code: string): string {
  const out = djangoShell(code);
  const line = out.split("\n").find((l) => l.startsWith("OUT="));
  return line ? line.slice(4).trim() : "";
}

async function top(page: Page, name: string, maxHeight = 1500) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await shoot(page, name, { fullPage: true, maxHeight });
}

/** Barre de navigation fixe : statique pendant les captures d'elements, pour ne pas masquer le haut des blocs. */
async function staticHeader(page: Page) {
  await page.addStyleTag({ content: "header { position: static !important; }" });
}

// --- Site public -----------------------------------------------------------------------------------------------------

async function publicPages(browser: Browser) {
  console.log("\n== Site public : accueil, Elle Fournit, Carrières, Gouvernance, écoute ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/");
  await top(page, "l19-01-accueil", 1500);
  await shoot(page, "01-accueil");
  await goto(page, "/elle-fournit?canal=AFF");
  await top(page, "l19-02-elle-fournit", 1500);
  await goto(page, "/en/elle-fournit");
  await top(page, "l19-02b-elle-fournit-en", 900);
  await goto(page, "/zh/elle-fournit");
  await top(page, "l19-02c-elle-fournit-zh", 900);
  await goto(page, "/elle-fournit/partenaires");
  await top(page, "l19-03-elle-fournit-partenaires", 1900);
  await goto(page, "/elle-fournit/acheteurs");
  await top(page, "l19-04-elle-fournit-acheteurs", 1700);
  await goto(page, "/elle-fournit/indice");
  await top(page, "l19-05-elle-fournit-indice", 1700);
  await goto(page, "/carrieres");
  await top(page, "l19-07-carrieres", 1600);
  await staticHeader(page);
  await shoot(page, "l19-07b-carrieres-formulaire", { element: page.getByTestId("candidature-form") });
  await goto(page, "/gouvernance");
  await top(page, "l19-08-gouvernance", 1900);
  await goto(page, "/ecoute");
  await top(page, "l19-09-ecoute", 1500);
  const slug = py(
    `from articles.models import Article\na = Article.objects.filter(status="PUBLISHED").order_by("-published_at").first()\n` +
      `print("OUT=" + (a.slug if a else ""))`,
  );
  if (slug) {
    await goto(page, `/actualites/${encodeURIComponent(slug)}`);
    await top(page, "l19-10-article", 1200);
  } else {
    console.log("  aucun article publié : capture l19-10 non faite");
  }
  await context.close();
}

/** Menu « Le Programme », pied de page et liste « Participer ». */
async function menus(browser: Browser) {
  console.log("\n== Menus et pied de page ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/");
  await page.getByRole("button", { name: "Le Programme" }).first().click().catch(() => {});
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(OUT_DIR, "01b-menu-programme.png"), clip: { x: 0, y: 0, width: 1280, height: 600 } });
  captured.push("01b-menu-programme");
  console.log("  captured: 01b-menu-programme");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Participer" }).first().click().catch(() => {});
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(OUT_DIR, "l14-11-menu-participer.png"), clip: { x: 0, y: 0, width: 1280, height: 720 } });
  captured.push("l14-11-menu-participer");
  console.log("  captured: l14-11-menu-participer");
  await page.keyboard.press("Escape");
  await shoot(page, "01c-pied-de-page", { element: page.locator("footer").first() });
  await context.close();
}

// --- Candidature Elle Fournit en huit etapes ---------------------------------------------------------------------------

function candidateState(): string {
  return py(
    `from accounts.models import User\nfrom elle_fournit.models import ElleFournitApplication as A\n` +
      `u = User.objects.filter(email=${JSON.stringify(CANDIDATE.email)}).first()\n` +
      `a = A.objects.filter(user=u).first() if u else None\n` +
      `print("OUT=" + ("none" if not u else (a.status if a else "noapp")))`,
  );
}

const ANSWERS = {
  nom: "Mukendi",
  prenom: "Tshala (démonstration)",
  date_naissance: "1998-06-15",
  sexe: "FEMININ",
  nationalite: "CONGOLAISE",
  fonction: "Porteuse du projet",
  telephone: "+243 810 000 419",
  email: CANDIDATE.email,
  province_residence: "Lualaba",
  ville_residence: "Kolwezi",
  nom_entreprise: COMPANY,
  forme_juridique: "PROJET",
  secteur: "TEXTILE_EPI",
  produits_services: "Uniformes et tenues de travail cousus sur mesure pour les sites miniers (démonstration).",
  chiffre_affaires: "AUCUN",
  zone_rurale: true,
  participation_complete: "OUI",
  prise_en_charge: "OUI",
  fait_a: "Kolwezi",
  signature: CANDIDATE.name,
  decl_travail_enfants: true,
  decl_exactitude: true,
  decl_donnees: true,
  decl_verification: true,
  decl_gratuite: true,
};

async function candidature(browser: Browser) {
  console.log("\n== Elle Fournit 2027 : candidature en huit étapes ==");
  if (candidateState() === "none") {
    djangoShell(
      `from core.demo.runtime import demo_password, ensure_user\n` +
        `ensure_user(${JSON.stringify(CANDIDATE.email)}, ${JSON.stringify(CANDIDATE.name)}, "SME", demo_password())`,
    );
  }
  const { context, page } = await sessionFor(browser, CANDIDATE.email);
  await goto(page, "/candidatures/elle-fournit-2027");
  const state = candidateState();
  if (state === "none" || state === "noapp" || state === "DRAFT") {
    // Etape 1 a l'ecran, categorie choisie : capture du debut du formulaire.
    await page.getByRole("radio", { name: /Catégorie B/ }).check().catch(() => {});
    await shoot(page, "l19-06-candidature-etape1", { fullPage: true, maxHeight: 1300 });
    const saved = await page.request.patch(`${BASE_URL}/api/v1/elle-fournit/2027/candidature`, {
      data: { category: "B", edition: "KOLWEZI", answers: ANSWERS },
    });
    if (saved.status() !== 200) throw new Error(`Brouillon refusé : ${saved.status()} ${await saved.text()}`);
    await page.reload();
    await settle(page);
    // Etape 5 : documents (piece d'identite fictive).
    const step5 = page.getByRole("button", { name: /^5\b|Documents/ }).first();
    if (await step5.count()) await step5.click().catch(() => {});
    await page.waitForTimeout(800);
    const pdf = await makeValidPdf("Pièce d'identité de démonstration Elle Fournit");
    const input = page.locator(`input[type=file][data-slot="IDENTITE"]`);
    if (await input.count()) {
      await input.setInputFiles({ name: "identite-demonstration.pdf", mimeType: "application/pdf", buffer: pdf });
      await page.getByText("identite-demonstration.pdf").first().waitFor({ state: "visible", timeout: 30_000 });
    }
    await shoot(page, "l19-06b-candidature-documents", { fullPage: true, maxHeight: 2000 });
    const overview = await page.request.get(`${BASE_URL}/api/v1/elle-fournit/2027`);
    const body = (await overview.json()) as { data?: { issues?: { message: string }[] } };
    const issues = body.data?.issues ?? [];
    if (issues.length) console.log("  reste à compléter :", issues.map((i) => i.message).join(" | "));
    const submitted = await page.request.post(`${BASE_URL}/api/v1/elle-fournit/2027/candidature/valider`);
    if (submitted.status() !== 200) throw new Error(`Soumission refusée : ${submitted.status()} ${await submitted.text()}`);
  } else {
    console.log(`  candidature déjà soumise (${state}) : captures l19-06 et l19-06b conservées`);
  }
  await goto(page, "/candidatures/elle-fournit-2027");
  await page.getByTestId("elle-fournit-submitted").waitFor({ state: "visible", timeout: 30_000 }).catch(() => {});
  await shoot(page, "l19-06c-candidature-soumise", { fullPage: true, maxHeight: 1000 });
  await context.close();
}

async function comite(browser: Browser) {
  console.log("\n== Elle Fournit 2027 : comité de sélection ==");
  const { context, page } = await sessionFor(browser, JURY_OFFICER.email, undefined, JURY_OFFICER.secret);
  await goto(page, "/suivi-jurys/elle-fournit");
  await shoot(page, "l19-21-comite-elle-fournit", { fullPage: true, maxHeight: 1700 });
  const row = page.getByTestId("elle-fournit-committee-table").getByRole("row").filter({ hasText: COMPANY }).first();
  if (await row.count()) {
    await row.click();
    await page.getByTestId("elle-fournit-committee-detail").waitFor({ state: "visible", timeout: 20_000 }).catch(() => {});
    await shoot(page, "l19-21b-comite-dossier", { fullPage: true, maxHeight: 2200 });
  } else {
    console.log("  dossier de démonstration introuvable dans la liste : capture l19-21b non faite");
  }
  await context.close();
}

// --- Administration et espace donneur d'ordre --------------------------------------------------------------------------

function ensurePartnerRequest() {
  const exists = py(
    `from elle_fournit.partenariats import ElleFournitPartnerRequest as R\n` +
      `print("OUT=" + ("1" if R.objects.filter(organization=${JSON.stringify(PARTNER.organization)}).exists() else ""))`,
  );
  if (exists) return;
  djangoShell(
    `from django.utils import timezone\nfrom elle_fournit.partenariats import ElleFournitPartnerRequest as R\n` +
      `R.objects.create(reference="EFP-2026-DEMO01", kind="PARTENAIRE", status="CONTACTEE", ` +
      `organization=${JSON.stringify(PARTNER.organization)}, sector="Fondation", organization_type="FONDATION", ` +
      `contact_name=${JSON.stringify(PARTNER.contact)}, contact_function="Chargée de programmes", phone="+243 990 000 777", ` +
      `email="partenariats@fondation.demo.cd", formula="ACTIVITE", activity="CLINIQUE", ` +
      `message="Nous souhaitons soutenir la clinique de conformité (démonstration).", lang="fr", canal="AFF", ` +
      `consent_at=timezone.now(), admin_notes="Premier appel passé ; dossier de partenariat à envoyer (démonstration).")`,
  );
  console.log("  demande partenaire de démonstration créée");
}

async function ensureCareerApplication(browser: Browser) {
  const exists = py(
    `from carrieres.models import Candidature as C\n` +
      `print("OUT=" + ("1" if C.objects.filter(email=${JSON.stringify(CAREER.email)}).exists() else ""))`,
  );
  if (exists) return;
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/carrieres#formulaire-de-candidature");
  const form = page.getByTestId("candidature-form");
  await form.getByLabel(/candidature spontanée/).first().check();
  await form.getByLabel("Nom", { exact: true }).fill(CAREER.nom);
  await form.getByLabel("Prénom").fill(CAREER.prenom);
  await form.getByLabel("Téléphone", { exact: true }).fill("+243 81 000 4321");
  await form.getByLabel("Adresse électronique").fill(CAREER.email);
  await form.getByLabel("Ville").fill("Lubumbashi");
  await form.getByLabel("Province").selectOption("Haut-Katanga");
  await form.getByLabel("Zone", { exact: true }).selectOption({ label: "Espace Katanga" });
  await form.getByLabel("Domaine de compétence principal").selectOption({ label: "Métallurgie" });
  await form.getByLabel("Disponibilité").selectOption({ label: "Plein temps" });
  await form.getByLabel("CV à jour").setInputFiles({ name: "cv-demonstration.pdf", mimeType: "application/pdf", buffer: await makeValidPdf("CV de démonstration") });
  await form.getByLabel("Lettre de motivation").setInputFiles({ name: "lettre-demonstration.pdf", mimeType: "application/pdf", buffer: await makeValidPdf("Lettre de démonstration") });
  await form.locator("#consent").check();
  await form.getByRole("button", { name: "Envoyer ma candidature" }).click();
  await page.waitForTimeout(8000);
  await context.close();
  console.log("  candidature Carrières de démonstration déposée");
}

/** Candidatures des tests E2E (« Pionnier<horodatage> ») retirees de la page capturee ; rien n'est modifie en base. */
async function hideE2eCareers(page: Page) {
  await page.evaluate(() => {
    const re = /Pionnier\d{8,}/;
    let removed = 0;
    document.querySelectorAll<HTMLElement>("main li, main article, main [class*='rounded-xl'], main [class*='rounded-lg']").forEach((el) => {
      if (re.test(el.innerText) && !el.querySelector("select") && el.innerText.length < 600) {
        el.remove();
        removed += 1;
      }
    });
    document.querySelectorAll<HTMLElement>("main p, main span").forEach((el) => {
      if (/^\d+ candidature\(s\)$/.test(el.innerText.trim())) el.innerText = "1 candidature(s)";
    });
    return removed;
  });
}

async function espaces(browser: Browser) {
  console.log("\n== Administration : Elle Fournit, Carrières, Gouvernance ; donneur d'ordre ==");
  ensurePartnerRequest();
  await ensureCareerApplication(browser);
  {
    const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
    await goto(page, "/admin/elle-fournit");
    await shoot(page, "l19-20-admin-elle-fournit", { fullPage: true, maxHeight: 900 });
    await page.getByText(PARTNER.organization).first().click().catch(() => {});
    await page.waitForTimeout(1000);
    await shoot(page, "l19-20b-admin-elle-fournit-demande", { fullPage: true, maxHeight: 1700 });
    await page.getByRole("button", { name: "Canaux d'accès" }).first().click().catch(() => {});
    await page.getByRole("tab", { name: "Canaux d'accès" }).first().click().catch(() => {});
    await page.waitForTimeout(1200);
    await shoot(page, "l19-20c-admin-elle-fournit-canaux", { fullPage: true, maxHeight: 900 });
    await goto(page, "/admin/carrieres");
    await hideE2eCareers(page);
    await shoot(page, "l19-22-admin-carrieres", { fullPage: true, maxHeight: 900 });
    await page.getByText(`${CAREER.nom} ${CAREER.prenom}`).first().click().catch(() => {});
    await page.waitForTimeout(1500);
    const card = page
      .locator("div")
      .filter({ has: page.getByRole("button", { name: /Nouvel accord/ }) })
      .filter({ hasText: CAREER.email })
      .last();
    await shoot(page, "l19-22b-admin-carrieres-dossier", { element: card });
    await goto(page, "/admin/equipe");
    await shoot(page, "l19-23-admin-equipe", { fullPage: true, maxHeight: 1900 });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.principal);
    await goto(page, "/tableau-de-bord/donneur-ordre/elle-fournit");
    await shoot(page, "l19-24-do-elle-fournit", { fullPage: true, maxHeight: 1200 });
    await context.close();
  }
}

async function carrieresDossier(browser: Browser) {
  const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
  await goto(page, "/admin/carrieres");
  await page.getByText(`${CAREER.nom} ${CAREER.prenom}`).first().click();
  await page.waitForTimeout(1500);
  const card = page
    .locator("div")
    .filter({ has: page.getByRole("button", { name: /Nouvel accord/ }) })
    .filter({ hasText: CAREER.email })
    .last();
  await shoot(page, "l19-22b-admin-carrieres-dossier", { element: card });
  await context.close();
}

const GROUPS: Record<string, (browser: Browser) => Promise<void>> = {
  public: publicPages,
  "carrieres-dossier": carrieresDossier,
  menus,
  candidature,
  comite,
  espaces,
};

async function main() {
  const wanted = process.argv.slice(2);
  const names = wanted.length ? wanted : Object.keys(GROUPS);
  loadTestIds();
  const browser = await chromium.launch();
  try {
    for (const name of names) {
      const run = GROUPS[name];
      if (!run) throw new Error(`Groupe inconnu : ${name}`);
      await run(browser);
    }
  } finally {
    await browser.close();
  }
  console.log(`\nTerminé : ${captured.length} captures dans`, OUT_DIR);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
