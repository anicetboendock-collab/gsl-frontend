/**
 * Captures du guide utilisateur pour l'envoi du 23 novembre 2026 (commit 234faf2 : Guichet Brevets Cle en Main, Reserve
 * des ingenieurs du transfert technologique, sous-rubrique « Appels a candidatures », lettres d'accompagnement du Pack
 * Bienvenue, module Documents, Note technique de nouveau publique) : fichiers l23-NN-*.png, decrits par
 * scripts/guide-content-lot23.ts, et recapture du menu « Le Programme » (01b), qui porte desormais le Guichet Brevets.
 *
 *   E2E_BASE_URL=http://localhost:3000 npx tsx scripts/capture-guide-lot23.ts [public menus ingenieur espaces documents]
 *
 * Groupes (sans argument : tous) :
 * - public : /guichet-brevets (ouverte avec ?canal=PB-FR, ce qui compte une visite de demonstration du canal), onglet
 *   arabe du bloc « Documents », /en/guichet-brevets, /reserve-ingenieurs, /reserve-ingenieurs/candidature (visiteur sans
 *   compte), sous-rubrique « Appels a candidatures » de /appels-d-offres, telechargements de /a-propos ;
 * - menus : menu « Le Programme » deroule (01b, meme fichier que capture-guide-lot13.ts et lot19 menus) ;
 * - ingenieur : tableau de bord et « Mes donnees » de l'ingenieur inscrit (ingenieur@gcl.demo.cd, RIT-000001 du jeu de
 *   demonstration), premiere etape de la fiche du compte sans dossier (ingenieur.brouillon@gcl.demo.cd ; rien n'est
 *   enregistre : la page est seulement ouverte) ;
 * - espaces : /admin/reserve-ingenieurs (liste, dossier, PME et exclusions), statistiques des canaux de /admin/elle-fournit,
 *   lettres d'accompagnement des donneurs d'ordre (Nzuri) et des institutions ;
 * - documents : registre et fiche (Secretariat General), espace des administrateurs et fiche d'un projet (administrateur
 *   du Conseil), journal (audit interne), page publique de verification d'un PDF par son QR code.
 *
 * Aucune ecriture en base, sauf le compteur agrege du canal PB-FR et les lignes du journal d'audit que produisent les
 * consultations. Le bandeau d'accueil de la Reserve (du 30 novembre 2026 au 31 janvier 2027) n'est pas capture : la date
 * est controlee par le serveur.
 */
import { chromium, type Browser, type Page } from "@playwright/test";
import { join } from "node:path";
import { ACCOUNTS, ADMIN, OUT_DIR, captured, djangoShell, goto, loadTestIds, newContext, sessionFor, shoot } from "./guide-capture-lib";

// Comptes du module Documents et de la Reserve (backend/core/demo/internal_accounts.py, reserve_ingenieurs_seed.py).
// Comptes internes : double authentification (secrets TOTP des comptes de demonstration, jamais dans les guides).
const SECRETARIAT = { email: "secretariat.general@gcl.demo.cd", secret: "GCLDEMOSECRETARIATGENERALAAAAAAA" };
const BOARD = { email: "administrateur.conseil@gcl.demo.cd", secret: "GCLDEMOADMINISTRATEURCONSEILAAAA" };
const AUDIT = { email: "audit.interne@gcl.demo.cd", secret: "GCLDEMOAUDITINTERNEAAAAAAAAAAAAA" };
const ENGINEER = "ingenieur@gcl.demo.cd";
const ENGINEER_DRAFT = "ingenieur.brouillon@gcl.demo.cd";
const INSTITUTION = "institution@ministere.demo.cd";
const PDS = "GCL-PDS-2026-01";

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
  console.log("\n== Site public : Guichet Brevets, Réserve des ingénieurs, Appels à candidatures, À propos ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/guichet-brevets?canal=PB-FR");
  await top(page, "l23-01-guichet-brevets", 2400);
  await staticHeader(page);
  const docs = page.getByTestId("guichet-documents");
  await docs.getByRole("tab", { name: "العربية" }).click().catch(() => {});
  await page.waitForTimeout(600);
  await shoot(page, "l23-01b-guichet-documents-ar", { element: docs });
  await goto(page, "/en/guichet-brevets");
  await top(page, "l23-02-guichet-brevets-en", 1000);
  await goto(page, "/reserve-ingenieurs");
  await top(page, "l23-03-reserve-ingenieurs", 1900);
  await goto(page, "/reserve-ingenieurs/candidature");
  await top(page, "l23-04-reserve-candidature", 1100);
  await goto(page, "/appels-d-offres");
  await staticHeader(page);
  await shoot(page, "l23-05-appels-a-candidatures", { element: page.locator("#appels-a-candidatures") });
  await goto(page, "/a-propos");
  await staticHeader(page);
  await shoot(page, "l23-06-a-propos-telechargements", { element: page.getByTestId("a-propos-telechargements") });
  await context.close();
}

/** Menu « Le Programme » deroule : l'entree « Guichet Brevets Clé en Main » sous « Guichet international ». */
async function menus(browser: Browser) {
  console.log("\n== Menu « Le Programme » ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/");
  await page.getByRole("button", { name: "Le Programme" }).first().click().catch(() => {});
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(OUT_DIR, "01b-menu-programme.png"), clip: { x: 0, y: 0, width: 1280, height: 640 } });
  captured.push("01b-menu-programme");
  console.log("  captured: 01b-menu-programme");
  await context.close();
}

// --- Espace de l'ingenieur ---------------------------------------------------------------------------------------------

async function ingenieur(browser: Browser) {
  console.log("\n== Réserve des ingénieurs : espace de l'ingénieur ==");
  {
    const { context, page } = await sessionFor(browser, ENGINEER);
    await goto(page, "/ingenieur");
    await shoot(page, "l23-10-ingenieur-tableau-de-bord", { fullPage: true, maxHeight: 2000 });
    await goto(page, "/ingenieur/mes-donnees");
    await shoot(page, "l23-12-ingenieur-mes-donnees", { fullPage: true, maxHeight: 1400 });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, ENGINEER_DRAFT);
    await goto(page, "/ingenieur/candidature");
    await shoot(page, "l23-11-ingenieur-fiche-etape1", { fullPage: true, maxHeight: 1700 });
    await context.close();
  }
}

// --- Administration, donneurs d'ordre, institutions --------------------------------------------------------------------

async function espaces(browser: Browser) {
  console.log("\n== Administration : Réserve des ingénieurs, canaux ; lettres d'accompagnement ==");
  {
    const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
    await goto(page, "/admin/reserve-ingenieurs");
    await shoot(page, "l23-20-admin-reserve", { fullPage: true, maxHeight: 1100 });
    await page.getByText("RIT-000001").first().click().catch(() => {});
    await page.waitForTimeout(1500);
    await shoot(page, "l23-20b-admin-reserve-dossier", { fullPage: true, maxHeight: 2400 });
    await goto(page, "/admin/reserve-ingenieurs");
    await page.getByRole("tab", { name: "PME et exclusions" }).click().catch(() => {});
    await page.waitForTimeout(1200);
    await shoot(page, "l23-20c-admin-reserve-pme", { fullPage: true, maxHeight: 1200 });
    await goto(page, "/admin/elle-fournit");
    await page.getByRole("tab", { name: "Canaux d'accès" }).first().click().catch(() => {});
    await page.getByRole("button", { name: "Canaux d'accès" }).first().click().catch(() => {});
    await page.waitForTimeout(1500);
    await staticHeader(page);
    await shoot(page, "l23-21-admin-canaux", { element: page.getByTestId("admin-canaux-pages") });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.principal);
    await goto(page, "/tableau-de-bord/donneur-ordre/guichet-brevets");
    await shoot(page, "l23-22-do-lettres", { fullPage: true, maxHeight: 1100 });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, INSTITUTION);
    await goto(page, "/institution/guichet-brevets");
    await shoot(page, "l23-23-institution-lettres", { fullPage: true, maxHeight: 1100 });
    await context.close();
  }
}

// --- Module Documents ----------------------------------------------------------------------------------------------------

async function documents(browser: Browser) {
  console.log("\n== Module Documents ==");
  const ficheId = py(`from gestion_documentaire.models import FicheDocument as F\nprint("OUT=" + str(F.objects.get(reference="${PDS}").id))`);
  const code = py(
    `from gestion_documentaire.models import FicheDocument as F\nv = F.objects.get(reference="${PDS}").versions.order_by("-ordre").first()\n` +
      `print("OUT=" + (v.numero + "|" + v.code_verification if v else ""))`,
  );
  {
    const { context, page } = await sessionFor(browser, SECRETARIAT.email, undefined, SECRETARIAT.secret);
    await goto(page, "/documentaire");
    await shoot(page, "l23-30-documentaire-registre", { fullPage: true, maxHeight: 2200 });
    if (ficheId) {
      await goto(page, `/documentaire/fiches/${ficheId}`);
      await shoot(page, "l23-30b-documentaire-fiche", { fullPage: true, maxHeight: 2400 });
    }
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, BOARD.email, undefined, BOARD.secret);
    await goto(page, "/espace-administrateurs");
    await shoot(page, "l23-31-espace-administrateurs", { fullPage: true, maxHeight: 1600 });
    await goto(page, `/espace-administrateurs/documents/${PDS}`);
    await shoot(page, "l23-31b-administrateurs-fiche", { fullPage: true, maxHeight: 1600 });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, AUDIT.email, undefined, AUDIT.secret);
    await goto(page, "/documentaire/journal");
    await shoot(page, "l23-32-documentaire-journal", { fullPage: true, maxHeight: 1600 });
    await context.close();
  }
  if (code) {
    const [numero, empreinte] = code.split("|");
    const context = await newContext(browser);
    const page = await context.newPage();
    await goto(page, `/verifier/${encodeURIComponent(PDS)}/${numero}/${empreinte}`);
    await top(page, "l23-33-verifier-document", 900);
    await goto(page, `/verifier/${encodeURIComponent(PDS)}/${numero}/0000000000`);
    await top(page, "l23-33b-verifier-non-reconnu", 900);
    await context.close();
  }
}

const GROUPS: Record<string, (browser: Browser) => Promise<void>> = {
  public: publicPages,
  menus,
  ingenieur,
  espaces,
  documents,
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
      try {
        await run(browser);
      } catch (error) {
        console.error(`  groupe ${name} interrompu :`, error);
      }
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
