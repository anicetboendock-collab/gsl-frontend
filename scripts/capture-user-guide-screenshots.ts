/**
 * Capture les captures d'ecran reelles utilisees dans le guide utilisateur
 * (docs/user-guide/screenshots/), a partir des comptes de demonstration
 * (`backend/manage.py seed_demo`) : aucun compte n'est cree.
 *
 * Prerequis : l'API Django et le front Next.js deja demarres (le front
 * relaie /api/v1 vers Django), donnees de demonstration chargees.
 *
 *   E2E_BASE_URL=http://localhost:3004 npx tsx scripts/capture-user-guide-screenshots.ts
 *
 * Particularites :
 * - La connexion est limitee a 5 essais par minute et par IP : les
 *   connexions sont espacees (13 s) et la session de chaque compte est
 *   conservee dans test-results/guide-auth/ pour les passages suivants.
 * - La base de developpement contient aussi des entites laissees par la suite
 *   E2E (« E2E Mining », « Donneur TCO », comptes @example.cd...). Les
 *   reponses de l'API sont filtrees dans le navigateur pour qu'elles
 *   n'apparaissent pas sur les captures (les compteurs derivables sont
 *   recalcules sur la liste filtree). Rien n'est modifie en base.
 * - Seule ecriture : une doleance citoyenne realiste deposee sur la
 *   concession Nzuri, puis sa prise en charge par le donneur d'ordre (une
 *   seule fois : le script verifie d'abord si elle existe).
 */
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  ACCOUNTS,
  ADMIN,
  BASE_URL,
  OUT_DIR,
  captured,
  cardByTitle,
  djangoShell,
  evaluationHref,
  goto,
  loadTestIds,
  newContext,
  sessionFor,
  shoot,
} from "./guide-capture-lib";

/**
 * Comptes crees pendant les parcours de demonstration (scripts/capture-guide-scenarios.ts et
 * capture-guide-kyu.ts) : absents du jeu de demonstration, inscrits par l'interface.
 */
const SCENARIO_ACCOUNTS: Record<string, string> = {
  "lha.unikin@recherche.demo.cd": "Centre de recherche invité par e-mail (parcours 1), inscrit par le lien d'invitation",
  "sylvie.mujinga@recherche.demo.cd": "Chercheuse (parcours 3), inscrite par le formulaire « Chercheur »",
  "merveille.tshibola@etu-ispl.demo.cd": "Étudiante (parcours 4, KYU), inscrite par le formulaire « Étudiant »",
  "dg@bilanga-cuivre.demo.cd": "Donneur d'ordre (parcours 5), inscrit par le formulaire « Donneur d'ordre »",
};

/** Doleance de demonstration (contenu realiste, deposee une seule fois). */
const GRIEVANCE = {
  concession: "Nzuri Cuivre & Cobalt SA",
  chefferie: "Kasulo",
  category: "INFRASTRUCTURES",
  marker: "forage communautaire de Kasulo",
  description:
    "Depuis le début du mois de septembre, le forage communautaire de Kasulo, construit au titre des ouvrages RSE de la " +
    "concession, ne donne plus qu'un filet d'eau le matin. Les familles du quartier Mupanja parcourent près de 3 km " +
    "jusqu'à la rivière pour s'approvisionner. Nous demandons la réparation de la pompe et un approvisionnement provisoire.",
  response:
    "Nous accusons réception de votre doléance. Une équipe de maintenance interviendra sur la pompe du forage de Kasulo " +
    "le 6 octobre 2026. En attendant, un camion-citerne desservira le quartier Mupanja chaque matin à partir du 2 octobre.",
};

/** Code de suivi de la doleance de demonstration si elle existe deja (lecture seule). */
function existingGrievanceCode(): string | null {
  const out = djangoShell(
    `from doleances.models import Grievance\n` +
      `g = Grievance.objects.filter(entity__name=${JSON.stringify(GRIEVANCE.concession)}, description__contains=${JSON.stringify(GRIEVANCE.marker)}).first()\n` +
      `print("CODE=" + (g.tracking_code if g else ""))`,
  );
  const line = out.split("\n").find((l) => l.startsWith("CODE="));
  return line && line.length > 5 ? line.slice(5).trim() : null;
}


// --- Parcours ---------------------------------------------------------------------------

async function main() {
  loadTestIds();
  const browser = await chromium.launch();

  console.log("== Portail public ==");
  {
    const context = await newContext(browser);
    const page = await context.newPage();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await goto(page, "/");
    await shoot(page, "01-accueil");
    // Menu « Le Programme » deroule (nouveau menu a listes deroulantes du site public).
    await page.getByRole("button", { name: "Le Programme" }).first().click().catch(() => {});
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(OUT_DIR, "01b-menu-programme.png"), clip: { x: 0, y: 0, width: 1280, height: 560 } });
    captured.push("01b-menu-programme");
    await page.keyboard.press("Escape");
    await shoot(page, "01c-pied-de-page", { element: page.locator("footer").first() });
    await goto(page, "/guichets");
    await shoot(page, "02-guichets-liste");
    await goto(page, "/guichets/gcl-mvcs");
    await shoot(page, "03-guichet-detail");
    await goto(page, "/guichets/gcl-dsec");
    await shoot(page, "03b-guichet-dsec");
    await goto(page, "/etudiants-chercheurs");
    await shoot(page, "04-etudiants-chercheurs");
    await goto(page, "/a-propos");
    await shoot(page, "05-a-propos");
    await goto(page, "/gouvernance");
    await shoot(page, "06-gouvernance");
    // Autres fiches du site public (dossier des contenus v1.8, B1 a B18).
    for (const [path, name] of [
      ["/piliers", "77-piliers"],
      ["/guichet-international", "78-guichet-international"],
      ["/bootcamps", "79-bootcamps"],
      ["/commande-ferme", "80-commande-ferme"],
      ["/pme", "81-parcours-pme"],
      ["/entreprises", "82-entreprises"],
      ["/investisseurs", "83-investisseurs"],
      ["/campus-tour", "84-campus-tour"],
      ["/verrous", "86-verrous-publics"],
      ["/confidentialite", "88-confidentialite"],
    ] as const) {
      await goto(page, path);
      await shoot(page, name);
    }
    await goto(page, "/inscription");
    await shoot(page, "07-inscription", { fullPage: true, maxHeight: 1500 });
    await goto(page, "/connexion");
    await shoot(page, "08-connexion");

    console.log("== Citoyens : index, doleance ==");
    await goto(page, "/index-lso");
    await shoot(page, "65-citoyen-index-lso");
    await goto(page, "/doleances");
    // Formulaire rempli : capture reprise a chaque passage ; il n'est envoye qu'une fois.
    const option = page.locator("#g-entity option", { hasText: GRIEVANCE.concession }).first();
    await page.selectOption("#g-entity", { value: (await option.getAttribute("value"))! });
    await page.fill("#g-chefferie", GRIEVANCE.chefferie);
    await page.getByRole("button", { name: "Suivant" }).click();
    await page.selectOption("#g-category", GRIEVANCE.category);
    await page.fill("#g-description", GRIEVANCE.description);
    await shoot(page, "63-citoyen-doleance-formulaire", { fullPage: true, maxHeight: 1200 });
    if (!existingGrievanceCode()) {
      await page.getByRole("button", { name: "Suivant" }).click();
      await page.getByRole("button", { name: "Envoyer le signalement" }).click();
      await page.getByTestId("tracking-code").waitFor({ timeout: 60_000 });
      await shoot(page, "64-citoyen-doleance-code");
    } else {
      console.log("  doleance de demonstration deja deposee : capture 64 (code de suivi) conservee");
    }
    await context.close();
  }
  const grievanceCode = existingGrievanceCode();

  console.log("== Espace etudiant ==");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.student);
    await goto(page, "/etudiant");
    await shoot(page, "09-etudiant-tableau-de-bord");
    await goto(page, "/etudiant/problematiques");
    await shoot(page, "12-etudiant-problematiques", { fullPage: true, maxHeight: 1300 });
    await goto(page, "/etudiant/candidatures/nouvelle");
    await shoot(page, "10-etudiant-choix-guichet");
    await goto(page, "/etudiant/candidatures");
    const first = page.locator('a[href^="/etudiant/candidatures/"]:not([href$="nouvelle"])').first();
    const candidature = await first.getAttribute("href").catch(() => null);
    if (candidature) {
      await goto(page, candidature);
      await shoot(page, "11-etudiant-formulaire-candidature");
    }
    await goto(page, "/etudiant/profil");
    await shoot(page, "13-etudiant-profil");
    await context.close();
  }

  console.log("== Espace chercheur ==");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.researcher);
    await goto(page, "/chercheur");
    await shoot(page, "67-chercheur-tableau-de-bord");
    await goto(page, "/chercheur/profil");
    await shoot(page, "68-chercheur-profil", { fullPage: true, maxHeight: 1700 });
    await goto(page, "/chercheur/viabilite");
    await shoot(page, "69-chercheur-viabilite");
    await context.close();
  }

  console.log("== Encadrement : professeur et centre de recherche ==");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.professor);
    await goto(page, "/professeur");
    await shoot(page, "70-professeur-tableau-de-bord");
    await goto(page, "/professeur/encadrements");
    await page.selectOption("#request-status", "");
    await page.waitForTimeout(1500);
    await shoot(page, "71-professeur-encadrements", { fullPage: true, maxHeight: 1400 });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.centerUnilu);
    await goto(page, "/centre-recherche");
    await shoot(page, "72-centre-tableau-de-bord");
    await goto(page, "/centre-recherche/profil");
    await shoot(page, "73-centre-profil", { fullPage: true, maxHeight: 1500 });
    await context.close();
  }

  console.log("== Jury Spécial ==");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.jury);
    await goto(page, "/jury/examines");
    await shoot(page, "74-jury-examines");
    await context.close();
  }

  console.log("== Espace entreprise ==");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.company);
    await goto(page, "/entreprise");
    await shoot(page, "14-entreprise-tableau-de-bord");
    await goto(page, "/entreprise/problematiques/nouvelle");
    await shoot(page, "15-entreprise-nouvelle-problematique");
    await goto(page, "/entreprise/tco");
    await shoot(page, "75-entreprise-tco");
    await context.close();
  }

  console.log("== Espace investisseur ==");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.investor);
    await goto(page, "/investisseur");
    await shoot(page, "16-investisseur-tableau-de-bord");
    await goto(page, "/investisseur/opportunites");
    await shoot(page, "17-investisseur-opportunites");
    await context.close();
  }

  console.log("== Espace partenaire ==");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.partner);
    await goto(page, "/partenaire");
    await shoot(page, "18-partenaire-tableau-de-bord");
    await context.close();
  }

  console.log("== Espace PME ==");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.sme);
    await goto(page, "/tableau-de-bord/pme");
    await shoot(page, "25-pme-tableau-de-bord", { fullPage: true, maxHeight: 1500 });
    await goto(page, "/tableau-de-bord/pme/evaluations");
    await shoot(page, "26-pme-auto-evaluations");
    const ivpHref = await evaluationHref(page, "IVP");
    if (ivpHref) {
      await goto(page, ivpHref);
      await shoot(page, "28-pme-evaluation-validee");
      const actions = cardByTitle(page, "Actions");
      await page.getByRole("button", { name: "Contester" }).click();
      await page.waitForTimeout(300);
      await shoot(page, "29-pme-revision-contestation", { element: actions });
    }
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.smeBlocked);
    await goto(page, "/tableau-de-bord/pme");
    await shoot(page, "30-pme-bloquee");
    await context.close();
  }

  console.log("== Espace donneur d'ordre ==");
  let certificateHash: string | null = null;
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.principal);
    await goto(page, "/tableau-de-bord/donneur-ordre");
    await shoot(page, "32-do-tableau-de-bord", { fullPage: true, maxHeight: 1300 });
    await goto(page, "/tableau-de-bord/donneur-ordre/profil");
    await shoot(page, "33-do-profil", { fullPage: true, maxHeight: 1900 });
    await goto(page, "/tableau-de-bord/donneur-ordre/evaluations");
    await shoot(page, "34-do-evaluations", { fullPage: true, maxHeight: 1300 });
    await goto(page, "/tableau-de-bord/donneur-ordre/decisions");
    const decision = await page.locator('a[href^="/tableau-de-bord/donneur-ordre/decisions/"]').first().getAttribute("href");
    if (decision) {
      await goto(page, decision);
      await shoot(page, "35-do-decision");
      await shoot(page, "36-do-decision-histogramme", { element: cardByTitle(page, "Engagements déclarés") });
      const verify = await page.locator('a[href^="/lso/verification/"]').first().getAttribute("href");
      certificateHash = verify?.split("/").pop() ?? null;
    }
    await goto(page, "/tableau-de-bord/donneur-ordre/doleances");
    const item = page.locator("li", { hasText: GRIEVANCE.marker }).first();
    const traiter = item.getByRole("button", { name: "Traiter" });
    if ((await item.count()) && (await traiter.count())) {
      const received = (await item.textContent())?.includes("Reçue");
      await traiter.click();
      // Premiere etape imposee par le serveur : « Reçue » → « Prise en compte ».
      await item.locator("select").selectOption("ACKNOWLEDGED");
      await item.locator("textarea").fill(GRIEVANCE.response);
      await shoot(page, "41-do-doleances-traitement", { fullPage: true, maxHeight: 1400 });
      if (received) {
        await item.getByRole("button", { name: "Enregistrer" }).click();
        await page.waitForTimeout(1500);
      }
    }
    await goto(page, "/tableau-de-bord/donneur-ordre/doleances");
    await shoot(page, "41b-do-doleances", { fullPage: true, maxHeight: 1400 });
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

  console.log("== Pages publiques de verification et de suivi ==");
  {
    const context = await newContext(browser);
    const page = await context.newPage();
    if (certificateHash) {
      await goto(page, `/lso/verification/${certificateHash}`);
      await shoot(page, "38-verification-certificat");
    }
    if (grievanceCode) {
      await goto(page, `/doleances/suivi?code=${encodeURIComponent(grievanceCode)}`);
      await page.locator("code", { hasText: grievanceCode }).waitFor({ timeout: 15_000 }).catch(() => {});
      await shoot(page, "66-citoyen-suivi");
    }
    await context.close();
  }

  console.log("== Espace regulateur ==");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.regulator);
    await goto(page, "/tableau-de-bord/regulateur");
    await shoot(page, "42-reg-tableau-de-bord");
    await shoot(page, "43-reg-ecarts", { element: cardByTitle(page, "Analyse des écarts") });
    await goto(page, "/tableau-de-bord/regulateur/entites");
    await shoot(page, "44-reg-entites");
    const mwinda = await page.locator('a[href^="/tableau-de-bord/regulateur/entites/"]', { hasText: "Mwinda" }).first().getAttribute("href");
    if (mwinda) {
      await goto(page, mwinda);
      await shoot(page, "45-reg-entite-detail", { fullPage: true, maxHeight: 1700 });
      const iiacHref = await evaluationHref(page, "IIAC");
      const decisionHref = await page.locator('a[href^="/tableau-de-bord/regulateur/decisions/"]').first().getAttribute("href").catch(() => null);
      if (iiacHref) {
        await goto(page, iiacHref);
        await shoot(page, "47-reg-evaluation-iiac", { fullPage: true, maxHeight: 1500 });
      }
      if (decisionHref) {
        await goto(page, decisionHref);
        await shoot(page, "48-reg-decision-mwinda");
        await shoot(page, "48b-reg-decision-publication", { element: cardByTitle(page, "Traçabilité") });
      }
    }
    await goto(page, "/tableau-de-bord/regulateur/contestations");
    await shoot(page, "46-reg-file");
    // Grille vierge (brouillon existant, jamais enregistre) : montre l'ecran de saisie d'une evaluation.
    const draftId = djangoShell(
      `from arbitrage.models import Evaluation\n` +
        `e = Evaluation.objects.filter(status="DRAFT", grid__code="IVP", scores__isnull=True).order_by("created_at").first()\n` +
        `print("ID=" + (str(e.id) if e else ""))`,
    )
      .split("\n")
      .find((l) => l.startsWith("ID="))
      ?.slice(3)
      .trim();
    let blankId = draftId;
    if (!blankId) {
      // Aucune grille vierge (base neuve) : le regulateur ouvre une IVP 2026 pour Kanyama Equipements
      // Industriels, PME du jeu de demonstration qui n'a pas encore d'IVP (brouillon jamais rempli).
      await goto(page, "/tableau-de-bord/regulateur/entites");
      const kanyama = await page.locator('a[href^="/tableau-de-bord/regulateur/entites/"]', { hasText: "Kanyama" }).first().getAttribute("href").catch(() => null);
      if (kanyama) {
        await goto(page, kanyama);
        await page.selectOption("#start-grid", "IVP");
        await page.getByRole("button", { name: "Nouvelle évaluation" }).click();
        await page.waitForURL(/evaluations\/[0-9a-f-]{36}$/, { timeout: 20_000 }).catch(() => {});
        blankId = page.url().match(/evaluations\/([0-9a-f-]{36})$/)?.[1];
      }
    }
    if (blankId) {
      await goto(page, `/tableau-de-bord/regulateur/evaluations/${blankId}`);
      // Saisie locale seulement (jamais enregistree) pour montrer le total provisoire.
      for (const [ref, value] of [["P1.1", "8"], ["P1.2", "4"], ["P1.3", "3"]] as const) {
        await page.locator(`[id="score-${ref}"]`).fill(value).catch(() => {});
      }
      await shoot(page, "27-pme-grille-saisie", { fullPage: true, maxHeight: 1500 });
    }
    await goto(page, "/tableau-de-bord/regulateur/auditeurs");
    await shoot(page, "49-reg-auditeurs", { fullPage: true, maxHeight: 1500 });
    // Page /tableau-de-bord/regulateur/doleances retiree (decision du 14 novembre 2026) : les signalements du Barometre
    // citoyen sont traites dans l'administration (/admin/barometre, scripts/capture-guide-lot14.ts).
    await context.close();
  }

  console.log("== Espace auditeur ==");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.auditor);
    await goto(page, "/tableau-de-bord/auditeur");
    await shoot(page, "51-aud-missions");
    const entity = await page.locator('a[href^="/tableau-de-bord/auditeur/entites/"]').first().getAttribute("href").catch(() => null);
    if (entity) {
      await goto(page, entity);
      await shoot(page, "52-aud-entite", { fullPage: true, maxHeight: 1500 });
      const evaluation = await evaluationHref(page, "IIAC");
      if (evaluation) {
        await goto(page, evaluation);
        await shoot(page, "53-aud-certification", { element: cardByTitle(page, "Actions") });
      }
    }
    await context.close();
  }

  console.log("== Brigade ==");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.surveyor);
    await goto(page, "/tableau-de-bord/brigade");
    await shoot(page, "54-brigade-campagnes");
    await context.close();
  }

  console.log("== Administration ==");
  {
    const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
    await goto(page, "/admin");
    await shoot(page, "19-admin-tableau-de-bord");
    await goto(page, "/admin/guichets");
    await shoot(page, "20-admin-guichets");
    const guichetEdit = await page.locator('a[href^="/admin/guichets/"]:not([href$="nouveau"])').first().getAttribute("href").catch(() => null);
    if (guichetEdit) {
      await goto(page, guichetEdit);
      await shoot(page, "20b-admin-guichet-ressources", { element: page.getByTestId("guichet-resources-admin") });
    }
    await goto(page, "/admin/candidatures");
    await shoot(page, "21-admin-candidatures");
    await goto(page, "/admin/problematiques");
    await shoot(page, "22-admin-problematiques");
    await goto(page, "/admin/utilisateurs");
    await shoot(page, "23-admin-utilisateurs");
    await goto(page, "/admin/centres-recherche");
    await shoot(page, "76-admin-centres-recherche", { fullPage: true, maxHeight: 1500 });
    await goto(page, "/admin/audit");
    await shoot(page, "24-admin-audit");

    await goto(page, "/admin/arbitrage");
    await shoot(page, "55-admin-arbitrage");
    await goto(page, "/admin/arbitrage/grilles");
    await shoot(page, "56-admin-grilles");
    await goto(page, "/admin/arbitrage/grilles/IVP");
    await shoot(page, "57-admin-grille-detail");
    await goto(page, "/admin/arbitrage/seuils");
    await shoot(page, "58-admin-seuils", { fullPage: true, maxHeight: 1500 });
    await goto(page, "/admin/arbitrage/campagnes");
    await shoot(page, "59-admin-campagnes");
    const campaign = await page.locator('a[href^="/admin/arbitrage/campagnes/"]', { hasText: "Nzuri" }).first().getAttribute("href").catch(() => null);
    await page.getByRole("button", { name: "Nouvelle campagne" }).click();
    await page.waitForTimeout(500);
    await shoot(page, "61-admin-campagne-nouvelle", { fullPage: true, maxHeight: 1700 });
    if (campaign) {
      await goto(page, campaign);
      await shoot(page, "60-admin-campagne-detail", { fullPage: true, maxHeight: 1700 });
    }
    await context.close();
  }

  await browser.close();

  writeFileSync(
    join(OUT_DIR, "manifest.json"),
    JSON.stringify(
      {
        capturedAt: new Date().toISOString(),
        baseUrl: BASE_URL,
        accounts: ACCOUNTS,
        scenarioAccounts: SCENARIO_ACCOUNTS,
        demoGrievanceTrackingCode: grievanceCode,
        captured,
      },
      null,
      2,
    ),
  );
  console.log(`\nTerminé : ${captured.length} captures dans`, OUT_DIR);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
