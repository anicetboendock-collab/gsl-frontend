/**
 * Captures du guide utilisateur pour les lots du 12 et du 13 novembre 2026 (commits bf9de3d et 5e60d65) : fichiers
 * l13-NN-*.png, decrits par scripts/guide-content-lot13.ts, et recapture des ecrans existants dont le contenu affiche a
 * change (Transparence et equite, Gouvernance, A propos, Cash-Flow Direct, Agenda, Index LSO, Foi et Prosperite,
 * Documents du Programme).
 *
 *   DEMO_FEATURES_ENABLED=true E2E_BASE_URL=http://localhost:3000 \
 *     npx tsx scripts/capture-guide-lot13.ts [public recaptures espaces sollicitations ellefournit foi]
 *
 * Groupes (sans argument : tous) :
 * - public : Transparence et equite, « Signaler une sollicitation suspecte » (formulaire vide), Agenda et pages des
 *   grands rendez-vous, /ressources/<code> (document publie et document en attente), /index-lso (page d'attente),
 *   /lso/verifier (formulaire desactive), Cash-Flow Direct (ferme jusqu'au 31 decembre 2027), Gouvernance, choix du
 *   volet et rubriques de Foi et Prosperite ;
 * - arbitrage : decisions LSO du donneur d'ordre et du regulateur (vue refondue par le lot du 12 novembre) ;
 * - verification : fiche de la Note technique GCL-NT-2026-01 (fichier reserve a l'espace partenaire) ;
 * - menus : menu « Le Programme » deroule et pied de page ;
 * - ecoute : accueil et rubrique « Écoute et soutien » de l'etudiante de demonstration ;
 * - parcours2 : decision LSO de Bilanga Cuivre (parcours 2 de capture-guide-scenarios.ts), cote regulateur et entreprise ;
 * - sante : page « Santé mentale et bien-être », publiee dans le build local mais masquee en production ;
 * - recaptures : memes noms de fichiers que les scripts d'origine (capture-user-guide-screenshots.ts, capture-guide-v18.ts,
 *   capture-guide-v31.ts, capture-guide-v75.ts, capture-guide-integration.ts, capture-guide-dcl.ts) ;
 * - espaces : « Parler a quelqu'un » (etudiante de demonstration), budget reserve de l'espace partenaire (compte NON
 *   valide : seul le message de reserve s'affiche, aucun montant), index LSO et classeurs dans l'administration
 *   (lecture seule : aucune repetition ni activation n'est lancee) ;
 * - sollicitations : un signalement de demonstration depose par le formulaire public (texte marque « (démonstration) »),
 *   puis la liste /admin/sollicitations ;
 * - ellefournit : une candidate de demonstration (compte MPME cree par le script, `ellefournit.ngalula@mpme.demo.cd`)
 *   depose sa candidature (reponses par l'API, comme tests/e2e/elle-fournit-2027.spec.ts ; pieces PDF fictives), puis
 *   le comite de selection (responsable des jurys de demonstration) consulte la liste et le dossier. Le depot n'est
 *   possible en local que parce qu'ELLE_FOURNIT_FORCE_OPEN est vrai (DEBUG) : la periode reelle s'ouvre le
 *   20 novembre 2026 ;
 * - foi : le fidele de demonstration (fidele.dcl@gcl.demo.cd) designe son responsable religieux (Prix du Bon Berger),
 *   puis le jury du Prix de demonstration lit les temoignages.
 *
 * Re-executable : chaque ecriture verifie d'abord l'etat en base ; une ecriture deja faite n'est pas rejouee.
 */
import { chromium, type Browser, type Locator, type Page } from "@playwright/test";
import { join } from "node:path";
import { makeValidPdf } from "../tests/support/pdf";
import {
  ACCOUNTS,
  BASE_URL,
  cardByTitle,
  evaluationHref,
  ADMIN,
  OUT_DIR,
  captured,
  djangoShell,
  goto,
  loadTestIds,
  newContext,
  sessionFor,
  settle,
  shoot,
  shootRegion,
} from "./guide-capture-lib";

const JURY_OFFICER = { email: "suivi.jurys@gcl.demo.cd", secret: "GCLDEMOSUIVIJURYSAAAAAAAAAAAAAAA" };
const DCL_JURY = { email: "jury.dcl@gcl.demo.cd", secret: "GCLDEMOJURYFOIPROSPERITEAAAAAAAA" };
const FIDELE = "fidele.dcl@gcl.demo.cd";
const CANDIDATE = { email: "ellefournit.ngalula@mpme.demo.cd", name: "Kabedi Ngalula (démonstration)" };

const SOLICITATION = {
  place: "Kolwezi, marché Mutoshi (démonstration)",
  description:
    "Un homme qui se présentait comme agent du Programme m'a demandé 50 dollars par transfert mobile pour garantir ma place au Bootcamp Elle Fournit (démonstration).",
  impersonator: "« Agent GCL Kolwezi », numéro +243 970 000 000 (démonstration)",
};

const DESIGNATION = [
  "Notre pasteur a ouvert chaque mois une permanence pour aider les fidèles à monter leur projet (démonstration).",
  "Il m'a mise en relation avec un tailleur de la paroisse qui m'a formée pendant trois mois (démonstration).",
  "Il encourage les jeunes à travailler et à épargner, sans jamais demander d'argent pour lui (démonstration).",
];

function py(code: string): string {
  const out = djangoShell(code);
  const line = out.split("\n").find((l) => l.startsWith("OUT="));
  return line ? line.slice(4).trim() : "";
}

function section(page: Page, title: string | RegExp): Locator {
  return page.locator("section").filter({ has: page.locator("h2", { hasText: title }) }).first();
}

async function top(page: Page, name: string, maxHeight = 1500) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await shoot(page, name, { fullPage: true, maxHeight });
}

// --- Site public -----------------------------------------------------------------------------------------------------

async function publicPages(browser: Browser) {
  console.log("\n== Site public : lots du 12 et du 13 novembre ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/transparence");
  await top(page, "l13-01-transparence", 1500);
  await goto(page, "/transparence/signaler");
  await shoot(page, "l13-02-transparence-signaler", { element: page.getByRole("dialog") });
  await goto(page, "/agenda");
  await top(page, "l13-03-agenda", 1700);
  await goto(page, "/agenda/elle-fournit-2027");
  await top(page, "l13-04-agenda-elle-fournit", 1700);
  await goto(page, "/agenda/cap-contenu-local-2027");
  await top(page, "l13-05-agenda-cap-contenu-local", 1500);
  await goto(page, "/agenda/local-content-share-award-2028");
  await top(page, "l13-06-agenda-lcsa-2028", 1500);
  await goto(page, "/ressources/GCL-EF-2027-FC");
  await top(page, "l13-07-ressources-code", 1100);
  await goto(page, "/ressources/GCL-TRL-2026-01");
  await top(page, "l13-07b-ressources-code-attente", 1000);
  await goto(page, "/index-lso");
  await top(page, "l13-08-index-lso-attente", 1300);
  await goto(page, "/cash-flow-direct");
  await page.addStyleTag({ content: "header { position: static !important; }" });
  await shootRegion(page, "l13-09-cash-flow-direct", page.getByTestId("cfd-ferme").locator("xpath=ancestor::section[1]"), page.getByTestId("cfd-ferme"), 0);
  await goto(page, "/gouvernance");
  await page.addStyleTag({ content: "header { position: static !important; }" });
  await shoot(page, "l13-10-gouvernance-organisation", { element: section(page, "Notre organisation") });
  await shoot(page, "l13-10-gouvernance", { element: page.locator("#jury-special") });
  await goto(page, "/foi-et-prosperite/inscription");
  await top(page, "l13-11-foi-choix-volet", 1000);
  await goto(page, "/foi-et-prosperite");
  await page.addStyleTag({ content: "header { position: static !important; }" });
  await shootRegion(page, "l13-12-foi-rubriques", page.locator("#financement"), page.locator("#prix-du-bon-berger"), 0);
  await goto(page, "/lso/verifier");
  await top(page, "l13-22-lso-verifier", 1100);
  await context.close();
}

// --- Recaptures (memes noms que les scripts d'origine) ----------------------------------------------------------------

async function recaptures(browser: Browser) {
  console.log("\n== Recaptures des pages modifiées ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/a-propos");
  const downloads = page.getByTestId("a-propos-telechargements");
  await shoot(page, "in-01-a-propos-telechargements", { element: downloads.locator("xpath=ancestor::section[1]") });
  await shoot(page, "05-a-propos");
  await shoot(page, "v75-01-a-propos", { fullPage: true, maxHeight: 2200 });
  await goto(page, "/etudiants-chercheurs");
  await shoot(page, "04-etudiants-chercheurs");
  await goto(page, "/gouvernance");
  await shoot(page, "06-gouvernance");
  await goto(page, "/pme");
  await shoot(page, "81-parcours-pme");
  await shoot(page, "v75-02-mpme", { fullPage: true, maxHeight: 1500 });
  await goto(page, "/transparence");
  await shoot(page, "150-transparence", { fullPage: true, maxHeight: 2200 });
  await goto(page, "/cash-flow-direct");
  await shoot(page, "v75-04-cash-flow-direct", { fullPage: true, maxHeight: 1600 });
  const actions = page.getByText("Soumettre une facture (à partir du 31 décembre 2027)").first();
  await shoot(page, "v75-05-cash-flow-direct-acces", { element: actions.locator("xpath=ancestor::section[1]") });
  await goto(page, "/investisseurs");
  await shoot(page, "v75-06-investisseurs-cash-flow-direct", { element: page.locator("#cash-flow-direct") });
  await goto(page, "/contact");
  await shoot(page, "v75-08-contact-besoin-de-parler", { element: page.locator("#besoin-de-parler") });
  await shoot(page, "v75-09-pied-de-page-ecoute", { element: page.locator("footer").first() });
  await goto(page, "/agenda");
  await shoot(page, "85-agenda", { fullPage: true, maxHeight: 1600 });
  const launchId = py(
    `from projects.models import Event\ne = Event.objects.filter(name="Campus Tour : étape de Lubumbashi").first()\nprint("OUT=" + (str(e.id) if e else ""))`,
  );
  if (launchId) {
    await goto(page, `/agenda/${launchId}`);
    await shoot(page, "85b-agenda-evenement", { fullPage: true, maxHeight: 1400 });
  }
  await goto(page, "/index-lso");
  await shoot(page, "65-citoyen-index-lso");
  await goto(page, "/foi-et-prosperite");
  await top(page, "fp-01-accueil", 2200);
  await context.close();
}

// --- Espaces connectes -----------------------------------------------------------------------------------------------

async function espaces(browser: Browser) {
  console.log("\n== Espaces : Parler à quelqu'un, budget réservé, administration ==");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.student);
    await goto(page, "/etudiant");
    await page.getByRole("button", { name: "Parler à quelqu'un" }).first().click();
    await page.locator("#parler-a-quelqu-un").waitFor({ state: "visible" });
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(OUT_DIR, "l13-18-parler-a-quelqu-un.png"), clip: { x: 0, y: 0, width: 1280, height: 520 } });
    captured.push("l13-18-parler-a-quelqu-un");
    console.log("  captured: l13-18-parler-a-quelqu-un");
    await context.close();
  }
  {
    // Compte partenaire de demonstration NON rattache a un partenaire financier : message de reserve, aucun montant.
    const { context, page } = await sessionFor(browser, ACCOUNTS.partner);
    await goto(page, "/partenaire/documents-programme");
    await shoot(page, "l13-16-partenaire-budget", { fullPage: true, maxHeight: 1500 });
    await shoot(page, "in-20-partenaire-documents-programme");
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.investor);
    await goto(page, "/investisseur/documents-programme");
    await shoot(page, "in-21-investisseur-documents-programme");
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
    await goto(page, "/admin/arbitrage/index-lso");
    await shoot(page, "l13-17-admin-index-lso", { fullPage: true, maxHeight: 1800 });
    await goto(page, "/admin/classeurs");
    await shoot(page, "l13-21-admin-classeurs", { fullPage: true, maxHeight: 1800 });
    await context.close();
  }
}

// --- Signalement d'une sollicitation suspecte ------------------------------------------------------------------------

function solicitationExists(): boolean {
  return py(`from contact.models import SolicitationReport\nprint("OUT=" + ("1" if SolicitationReport.objects.filter(place=${JSON.stringify(SOLICITATION.place)}).exists() else ""))`) === "1";
}

async function sollicitations(browser: Browser) {
  console.log("\n== Signaler une sollicitation suspecte ==");
  if (!solicitationExists()) {
    const context = await newContext(browser);
    const page = await context.newPage();
    await goto(page, "/transparence/signaler");
    // Modale à 3 étapes : Vous (facultatif, anonyme) / La sollicitation / Pièce jointe.
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Suivant" }).click();
    await page.fill("#sig-place", SOLICITATION.place);
    await page.fill("#sig-incidentDate", "2026-11-10");
    await page.fill("#sig-description", SOLICITATION.description);
    await page.fill("#sig-impersonator", SOLICITATION.impersonator);
    await shoot(page, "l13-02b-signaler-rempli", { element: dialog });
    await dialog.getByRole("button", { name: "Suivant" }).click();
    await dialog.getByRole("button", { name: "Envoyer le signalement" }).click();
    await page.getByTestId("form-success").waitFor({ state: "visible", timeout: 60_000 });
    await shoot(page, "l13-02c-signaler-envoye", { element: page.getByTestId("form-success") });
    await context.close();
  }
  const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
  await goto(page, "/admin/sollicitations");
  await shoot(page, "l13-15-admin-sollicitations", { fullPage: true, maxHeight: 1600 });
  await context.close();
}

// --- Elle Fournit 2027 : candidature et comite de selection ----------------------------------------------------------

function candidateState(): string {
  return py(
    `from accounts.models import User\nfrom elle_fournit.models import ElleFournitApplication as A\n` +
      `u = User.objects.filter(email=${JSON.stringify(CANDIDATE.email)}).first()\n` +
      `a = A.objects.filter(user=u).first() if u else None\n` +
      `print("OUT=" + ("none" if not u else (a.status if a else "nouser-app")))`,
  );
}

const ANSWERS = {
  nom_complet: CANDIDATE.name,
  date_naissance: "1996-04-12",
  nationalite: "CONGOLAISE",
  fonction: "Fondatrice et gérante",
  telephone: "+243 812 000 222",
  province_residence: "Lualaba",
  ville_residence: "Kolwezi",
  nom_entreprise: "Couture Ngalula (démonstration)",
  forme_juridique: "NON_DECLAREE",
  date_creation: "2025-10-01",
  adresse: "Avenue de la Mine 12, Kolwezi (démonstration)",
  provinces_livraison: ["Lualaba", "Haut-Katanga"],
  employes_total: 3,
  employes_femmes: 3,
  part_capital_femmes: 100,
  part_votes_femmes: 100,
  decisions_quotidiennes: "La fondatrice",
  signataire_contrats: "La fondatrice",
  dependance: "NON",
  secteur: "EPI_TEXTILES",
  produits_services: "Uniformes et vêtements de travail sur mesure (démonstration).",
  capacite: "200 pièces par mois, livraison sous trois semaines (démonstration).",
  types_acheteurs: ["ENTREPRISES_PUBLIQUES"],
  motivation: "Rencontrer les acheteurs des entreprises minières du Lualaba (démonstration).",
  obstacle: "Connaître les exigences de qualité des acheteurs (démonstration).",
  vision: "Devenir fournisseur régulier de deux entreprises minières (démonstration).",
  participation_complete: "OUI",
  fait_a: "Kolwezi",
  signature: CANDIDATE.name,
  decl_exactitude: true,
  decl_verification: true,
  decl_donnees: true,
  decl_gratuite: true,
};

async function ellefournit(browser: Browser) {
  console.log("\n== Elle Fournit 2027 : candidature et comité ==");
  if (candidateState() === "none") {
    djangoShell(
      `from core.demo.runtime import demo_password, ensure_user\n` +
        `ensure_user(${JSON.stringify(CANDIDATE.email)}, ${JSON.stringify(CANDIDATE.name)}, "SME", demo_password())`,
    );
  }
  {
    const { context, page } = await sessionFor(browser, CANDIDATE.email);
    await goto(page, "/candidatures/elle-fournit-2027");
    if (candidateState() !== "SUBMITTED") {
      await page.getByRole("radio", { name: /Catégorie B/ }).check();
      await page.getByRole("radio", { name: "Kolwezi (8 au 12 mars 2027)" }).check();
      await shoot(page, "l13-13-elle-fournit-formulaire", { fullPage: true, maxHeight: 1900 });
      const saved = await page.request.patch(`${BASE_URL}/api/v1/elle-fournit/2027/candidature`, {
        data: { category: "B", edition: "KOLWEZI", answers: ANSWERS },
      });
      if (saved.status() !== 200) throw new Error(`Brouillon refusé : ${saved.status()} ${await saved.text()}`);
      await page.reload();
      await settle(page);
      const pdf = await makeValidPdf("Pièce de démonstration Elle Fournit");
      for (const slot of ["IDENTITE", "PRODUITS"]) {
        const input = page.locator(`input[type=file][data-slot="${slot}"]`);
        if (await input.count()) {
          await input.setInputFiles({ name: `${slot.toLowerCase()}-demonstration.pdf`, mimeType: "application/pdf", buffer: pdf });
          await page.getByText(`${slot.toLowerCase()}-demonstration.pdf`).first().waitFor({ state: "visible", timeout: 30_000 });
        }
      }
      await shoot(page, "l13-13b-elle-fournit-pieces", { element: page.locator("input[type=file][data-slot='IDENTITE']").locator("xpath=ancestor::*[contains(@class,'rounded')][last()]") });
      await page.getByRole("button", { name: "Valider ma candidature" }).click();
      await page.getByTestId("elle-fournit-submitted").waitFor({ state: "visible", timeout: 60_000 });
    }
    await goto(page, "/candidatures/elle-fournit-2027");
    await shoot(page, "l13-13c-elle-fournit-validee", { fullPage: true, maxHeight: 1100 });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, JURY_OFFICER.email, undefined, JURY_OFFICER.secret);
    await goto(page, "/suivi-jurys/elle-fournit");
    await shoot(page, "l13-14-comite-elle-fournit", { fullPage: true, maxHeight: 1500 });
    const row = page.getByTestId("elle-fournit-committee-table").getByRole("row").filter({ hasText: "Couture Ngalula (démonstration)" }).first();
    if (await row.count()) {
      await row.click();
      await page.getByTestId("elle-fournit-committee-detail").waitFor({ state: "visible", timeout: 20_000 });
      await shoot(page, "l13-14b-comite-elle-fournit-dossier", { fullPage: true, maxHeight: 2000 });
    }
    await context.close();
  }
}

// --- Foi et Prosperite : designation du responsable religieux et temoignages -----------------------------------------

function designated(): boolean {
  return (
    py(
      `from accounts.models import User\nfrom dcl.models import DesignationBonBerger as D\n` +
        `u = User.objects.get(email=${JSON.stringify(FIDELE)})\n` +
        `q = D.objects.filter(fidele=u)\n` +
        `print("OUT=" + ("1" if q.exists() else ""))`,
    ) === "1"
  );
}

async function foi(browser: Browser) {
  console.log("\n== Foi et Prospérité : désignation et témoignages ==");
  {
    const { context, page } = await sessionFor(browser, FIDELE);
    await goto(page, "/foi-et-prosperite/espace/designation");
    if (!designated()) {
      const select = page.locator("main select").first();
      if (await select.count()) {
        const options = await select.locator("option").evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value).filter(Boolean));
        if (options[0]) await select.selectOption(options[0]);
        const areas = page.locator("main textarea");
        for (let i = 0; i < Math.min(await areas.count(), DESIGNATION.length); i++) await areas.nth(i).fill(DESIGNATION[i]!);
        await shoot(page, "l13-19-fidele-designation", { fullPage: true, maxHeight: 1900 });
        await page.locator("main").getByRole("button").filter({ hasText: /Désigner|Envoyer|Valider|Enregistrer/ }).first().click();
        await page.waitForTimeout(4000);
        await shoot(page, "l13-19-fidele-designation", { fullPage: true, maxHeight: 1200 });
      } else {
        await shoot(page, "l13-19-fidele-designation", { fullPage: true, maxHeight: 1900 });
      }
    } else {
      await shoot(page, "l13-19-fidele-designation", { fullPage: true, maxHeight: 1200 });
    }
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, DCL_JURY.email, undefined, DCL_JURY.secret);
    await goto(page, "/foi-et-prosperite/jury/temoignages");
    await shoot(page, "l13-20-jury-temoignages", { fullPage: true, maxHeight: 1800 });
    await context.close();
  }
}

/** Page Sante mentale : publiee dans le build local, masquee en production (NEXT_PUBLIC_ECOUTE_PAGE_ENABLED=false). */
async function sante(browser: Browser) {
  console.log("\n== Santé mentale et bien-être ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/sante-mentale");
  await top(page, "l13-23-sante-mentale", 1900);
  await context.close();
}

/** Decisions LSO cote entreprise et cote Programme : vue refondue (projet notifie, contradiction, decision du Comite). */
async function arbitrage(browser: Browser) {
  console.log("\n== Décisions LSO (donneur d'ordre, régulateur) ==");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.principal);
    await goto(page, "/tableau-de-bord/donneur-ordre");
    await shoot(page, "32-do-tableau-de-bord", { fullPage: true, maxHeight: 1300 });
    await goto(page, "/tableau-de-bord/donneur-ordre/decisions");
    const decision = await page.locator('a[href^="/tableau-de-bord/donneur-ordre/decisions/"]').first().getAttribute("href");
    if (decision) {
      await goto(page, decision);
      await shoot(page, "35-do-decision");
      await shoot(page, "l13-24-do-dossier-lso", { fullPage: true, maxHeight: 2400 });
    }
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.principalDiscordance);
    await goto(page, "/tableau-de-bord/donneur-ordre/decisions");
    const decision = await page.locator('a[href^="/tableau-de-bord/donneur-ordre/decisions/"]').first().getAttribute("href");
    if (decision) {
      await goto(page, decision);
      await page.locator("h3", { hasText: "Verrous" }).scrollIntoViewIfNeeded();
      await shoot(page, "37-do-decision-verrous", { fullPage: true, maxHeight: 1500 });
    }
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.regulator);
    await goto(page, "/tableau-de-bord/regulateur/entites");
    const mwinda = await page.locator('a[href^="/tableau-de-bord/regulateur/entites/"]', { hasText: "Mwinda" }).first().getAttribute("href");
    if (mwinda) {
      await goto(page, mwinda);
      const decisionHref = await page.locator('a[href^="/tableau-de-bord/regulateur/decisions/"]').first().getAttribute("href").catch(() => null);
      if (decisionHref) {
        await goto(page, decisionHref);
        await shoot(page, "48-reg-decision-mwinda");
        await shoot(page, "l13-25-reg-decision-mwinda-suite", { fullPage: true, maxHeight: 2400 });
      }
    }
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.auditor);
    await goto(page, "/tableau-de-bord/auditeur");
    await shoot(page, "51-aud-missions");
    const entity = await page.locator('a[href^="/tableau-de-bord/auditeur/entites/"]').first().getAttribute("href").catch(() => null);
    if (entity) {
      await goto(page, entity);
      const evaluation = await evaluationHref(page, "IIAC");
      if (evaluation) {
        await goto(page, evaluation);
        await shoot(page, "53-aud-certification", { element: cardByTitle(page, "Actions") });
      }
    }
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
    await goto(page, "/admin/arbitrage");
    await shoot(page, "55-admin-arbitrage");
    await context.close();
  }
}

/** Verification de la Note technique : fichier desormais reserve a l'espace partenaire (aucun lien public). */
async function verification(browser: Browser) {
  console.log("\n== Vérification de la Note technique ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/verification?ref=GCL-NT-2026-01");
  await shoot(page, "in-15-verification-note", { fullPage: true, maxHeight: 1500 });
  await context.close();
}

/** Menu « Le Programme » et pied de page : lien « Index public des LSO », intitules « Agenda » et « Ressources ». */
async function menus(browser: Browser) {
  console.log("\n== Menu et pied de page ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/");
  await page.getByRole("button", { name: "Le Programme" }).first().click().catch(() => {});
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(OUT_DIR, "01b-menu-programme.png"), clip: { x: 0, y: 0, width: 1280, height: 560 } });
  captured.push("01b-menu-programme");
  console.log("  captured: 01b-menu-programme");
  await page.keyboard.press("Escape");
  await shoot(page, "01c-pied-de-page", { element: page.locator("footer").first() });
  await context.close();
}

/** Ecoute et soutien de l'etudiante : numero de la cellule d'ecoute (0999 900 057) depuis le 12 novembre 2026. */
async function ecoute(browser: Browser) {
  console.log("\n== Écoute et soutien (espace étudiant) ==");
  const { context, page } = await sessionFor(browser, ACCOUNTS.student);
  await goto(page, "/etudiant");
  await shoot(page, "v75-20-etudiant-accueil-ecoute", { fullPage: true, maxHeight: 1700 });
  await goto(page, "/etudiant/ecoute");
  await shoot(page, "v75-21-ecoute-rubrique", { fullPage: true, maxHeight: 2000 });
  await context.close();
}

/** Parcours 2 (Bilanga Cuivre, comptes de capture-guide-scenarios.ts) : decision vue par le regulateur et l'entreprise. */
async function parcours2(browser: Browser) {
  console.log("\n== Parcours 2 : décision LSO de Bilanga Cuivre ==");
  const decisionId = py(
    `from arbitrage.models import Decision\nd = Decision.objects.filter(entity__name="Bilanga Cuivre SARL").order_by("-decided_at").first()\nprint("OUT=" + (str(d.id) if d else ""))`,
  );
  if (!decisionId) {
    console.warn("  décision de Bilanga Cuivre introuvable : rien n'est capturé");
    return;
  }
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.regulator);
    await goto(page, `/tableau-de-bord/regulateur/decisions/${decisionId}`);
    await shoot(page, "s2-21-decision-lso", { fullPage: true, maxHeight: 1400 });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, "dg@bilanga-cuivre.demo.cd", "Bilanga!2026#Concession");
    await goto(page, `/tableau-de-bord/donneur-ordre/decisions/${decisionId}`);
    await shoot(page, "s2-24-donneur-ordre-decision");
    await context.close();
  }
}

const GROUPS: Record<string, (browser: Browser) => Promise<void>> = {
  public: publicPages,
  parcours2,
  ecoute,
  menus,
  verification,
  arbitrage,
  sante,
  recaptures,
  espaces,
  sollicitations,
  ellefournit,
  foi,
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
