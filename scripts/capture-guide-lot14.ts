/**
 * Captures du guide utilisateur pour le lot du 14 novembre 2026 (commit f0092f3 : Baromètre citoyen de l'acceptabilite,
 * page Appels d'offres) : fichiers l14-NN-*.png, decrits par scripts/guide-content-lot14.ts, et recapture des ecrans
 * existants dont le contenu affiche a change (formulaire et suivi des anciennes doleances, tableaux de bord des
 * signalements, parcours 6, menu et pied de page).
 *
 *   DEMO_FEATURES_ENABLED=true E2E_BASE_URL=http://localhost:3000 \
 *     npx tsx scripts/capture-guide-lot14.ts [public citoyen espaces parcours6 admin]
 *
 * Groupes (sans argument : tous) :
 * - public : /barometre, formulaire « Faire entendre votre voix » (liste des dix categories depliee), « Donner votre
 *   avis » et « Les resultats » (messages d'attente), /appels-d-offres (haut de page, offres en cours, appels en cours) ;
 * - citoyen : un signalement de demonstration visant une « Autre entreprise ou site » (texte marque « (démonstration) »,
 *   photo PNG fictive generee par le script), code de suivi puis suivi du dossier ; recapture du formulaire rempli de la
 *   doleance de demonstration de Kasulo (63, non renvoye) et de son suivi (66), memes noms que
 *   capture-user-guide-screenshots.ts ;
 * - espaces : signalements cote donneur d'ordre (Nzuri, compte ACCOUNTS.principal : liste et panneau « Traiter » ouvert,
 *   rien n'est enregistre) et cote Programme : /admin/barometre avec le compte ADMIN (tous les signalements, photo
 *   telechargeable ; decision du 14 novembre 2026 : le profil « Regulateur (ARSP / Mines) » ne lit plus les signalements) ;
 * - parcours6 : parcours 6 du guide (scenario 4 de capture-guide-scenarios.ts) rejoue avec le nouveau formulaire : un
 *   nouveau signalement de demonstration sur Kitoko Mining Resources, accuse de reception, cloture motivee, suivi par le
 *   citoyen et vue du Programme (s4-08-programme-signalements, /admin/barometre) ; fichiers s4-01 a s4-08 ;
 * - menus : menu « Participer » deroule (rubrique du Barometre citoyen) ;
 * - admin : /admin/appels-d-offres (liste, fiche de la publication GCL-AC-PIONNIERS-2026 ouverte en modification, rien
 *   n'est enregistre).
 *
 * Re-executable : chaque ecriture verifie d'abord l'etat en base ; une ecriture deja faite n'est pas rejouee.
 * Menu et pied de page : `npx tsx scripts/capture-guide-lot13.ts menus` (memes fichiers 01b et 01c).
 */
import { chromium, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  ACCOUNTS,
  ADMIN,
  OUT_DIR,
  ROOT,
  TEST_DATA,
  captured,
  djangoShell,
  goto,
  loadTestIds,
  newContext,
  sessionFor,
  shoot,
} from "./guide-capture-lib";

const SCRATCH = join(ROOT, "test-results", "guide-lot14");
mkdirSync(SCRATCH, { recursive: true });

const OTHER_SITE = {
  entity: "Grand magasin de démonstration, avenue Lumumba, Lubumbashi",
  place: "Haut-Katanga, Lubumbashi, commune de Kampemba (démonstration)",
  marker: "caissiers du grand magasin de démonstration",
  description:
    "Depuis trois mois, les caissiers du grand magasin de démonstration sont payés avec plus de trois semaines de retard " +
    "et sans fiche de paie ; les heures du dimanche ne sont pas payées (démonstration).",
};

const KASULO = {
  concession: "Nzuri Cuivre & Cobalt SA",
  chefferie: "Kasulo",
  category: "ENGAGEMENTS",
  marker: "forage communautaire de Kasulo",
  description:
    "Depuis le début du mois de septembre, le forage communautaire de Kasulo, construit au titre des ouvrages RSE de la " +
    "concession, ne donne plus qu'un filet d'eau le matin. Les familles du quartier Mupanja parcourent près de 3 km " +
    "jusqu'à la rivière pour s'approvisionner. Nous demandons la réparation de la pompe et un approvisionnement provisoire.",
};

const PARCOURS6 = {
  concession: "Kitoko Mining Resources SARL",
  place: "Lualaba, territoire de Mutshatsha, village de Kanina",
  marker: "recrutement des manœuvres du chantier de Kanina",
  description:
    "Pour le recrutement des manœuvres du chantier de Kanina, en octobre, les postes ont été confiés à des travailleurs " +
    "venus d'une autre province alors que des jeunes du village, déjà formés à la conduite d'engins, s'étaient présentés. " +
    "Nous demandons que les prochaines embauches soient annoncées au village et que les candidats locaux soient reçus.",
  contact: "+243 990 000 456",
  ack:
    "Nous accusons réception de votre signalement. Notre responsable des ressources humaines rencontrera le chef de village " +
    "de Kanina le 2 décembre 2026 pour examiner la liste des candidats locaux.",
  close:
    "Réunion tenue le 2 décembre avec le chef de village. Les prochaines offres du chantier seront affichées au village dix " +
    "jours avant la sélection, et huit jeunes de Kanina ont été retenus pour la formation d'aide-conducteur de janvier 2027.",
};

function py(code: string): string {
  const out = djangoShell(code);
  const line = out.split("\n").find((l) => l.startsWith("OUT="));
  return line ? line.slice(4).trim() : "";
}

function grievance(where: string): { code: string; status: string } | null {
  const out = py(
    `from doleances.models import Grievance\ng = Grievance.objects.filter(${where}).order_by("-created_at").first()\n` +
      `print("OUT=" + (g.tracking_code + "|" + g.status if g else ""))`,
  );
  if (!out) return null;
  const [code, status] = out.split("|");
  return { code: code!, status: status! };
}

async function top(page: Page, name: string, maxHeight = 1500) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await shoot(page, name, { fullPage: true, maxHeight });
}

/** Barre de navigation fixe : statique pendant les captures d'elements, pour ne pas masquer le haut des blocs. */
async function staticHeader(page: Page) {
  await page.addStyleTag({
    content: "header { position: static !important; }",
  });
}

/**
 * La liste « Entreprise ou site concerné » contient aussi les concessions des tests E2E : leurs options sont retirées de la
 * page (rien n'est modifié en base), sinon le filtre de la bibliothèque retire tout le formulaire de la capture.
 */
async function cleanEntityOptions(page: Page) {
  await page.evaluate((source) => {
    const re = new RegExp(source, "i");
    document.querySelectorAll<HTMLOptionElement>("#g-entity option").forEach((o) => {
      if (re.test(o.text)) o.remove();
    });
  }, TEST_DATA.source);
}

async function demoPhoto(): Promise<string> {
  const path = join(SCRATCH, "photo-demonstration.png");
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="#e5e7eb"/>` +
    `<text x="400" y="240" font-family="Helvetica" font-size="36" text-anchor="middle" fill="#374151">Photo de démonstration</text>` +
    `<text x="400" y="290" font-family="Helvetica" font-size="22" text-anchor="middle" fill="#6b7280">image fictive produite pour le guide</text></svg>`;
  writeFileSync(path, await sharp(Buffer.from(svg)).png().toBuffer());
  return path;
}

// --- Site public -----------------------------------------------------------------------------------------------------

async function publicPages(browser: Browser) {
  console.log("\n== Site public : Baromètre citoyen et Appels d'offres ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/barometre");
  await top(page, "l14-01-barometre", 2000);
  await goto(page, "/barometre/faire-entendre-votre-voix");
  await cleanEntityOptions(page);
  await page.selectOption("#g-entity", "__autre__");
  await page.waitForTimeout(300);
  // Formulaire en modale a etapes : on passe a l'etape « Les faits » pour montrer les categories.
  await page.getByRole("button", { name: "Suivant" }).click();
  // Liste deroulante affichee ouverte (attribut size) : les dix categories et « Autre » sont visibles sur la capture.
  await page.evaluate(() => {
    const select = document.querySelector<HTMLSelectElement>("#g-category");
    if (!select) return;
    select.options[0]?.remove();
    select.size = select.options.length;
    select.style.height = "auto";
  });
  await top(page, "l14-02-barometre-faire-entendre", 1450);
  await goto(page, "/barometre/donner-votre-avis");
  await top(page, "l14-05-barometre-donner-avis", 1500);
  await goto(page, "/barometre/resultats");
  await top(page, "l14-06-barometre-resultats", 1400);
  await goto(page, "/appels-d-offres");
  await top(page, "l14-07-appels-d-offres", 1500);
  await staticHeader(page);
  await shoot(page, "l14-07b-offres-en-cours", {
    element: page.locator("#offres-en-cours"),
  });
  await shoot(page, "l14-07c-appels-en-cours", {
    element: page.locator("#appels-en-cours"),
  });
  await context.close();
}

// --- Signalement de demonstration, recaptures du citoyen ----------------------------------------------------------------

async function citoyen(browser: Browser) {
  console.log("\n== Citoyen : signalement de démonstration et suivi ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  const where = `other_entity=${JSON.stringify(OTHER_SITE.entity)}`;
  if (!grievance(where)) {
    await goto(page, "/barometre/faire-entendre-votre-voix");
    await cleanEntityOptions(page);
    await page.selectOption("#g-entity", "__autre__");
    await page.fill("#g-other-entity", OTHER_SITE.entity);
    await page.fill("#g-chefferie", OTHER_SITE.place);
    await page.getByRole("button", { name: "Suivant" }).click();
    await page.selectOption("#g-category", "SALAIRES");
    await page.fill("#g-description", OTHER_SITE.description);
    await page.getByRole("button", { name: "Suivant" }).click();
    await page.setInputFiles("#g-photo", await demoPhoto());
    await staticHeader(page);
    await shoot(page, "l14-02b-barometre-rempli", {
      element: page.getByRole("dialog"),
    });
    await page.getByRole("button", { name: "Envoyer le signalement" }).click();
    await page.getByTestId("tracking-code").waitFor({ timeout: 90_000 });
    await shoot(page, "l14-03-barometre-envoye");
  } else {
    console.log("  signalement de démonstration déjà déposé : captures l14-02b et l14-03 conservées");
  }
  const demo = grievance(where);
  if (demo) {
    await goto(page, `/barometre/suivi?code=${encodeURIComponent(demo.code)}`);
    await page
      .getByTestId("suivi-etapes")
      .waitFor({ timeout: 15_000 })
      .catch(() => {});
    await top(page, "l14-04-barometre-suivi", 1300);
  }
  // Doleance de demonstration de Kasulo (capture-user-guide-screenshots.ts) : formulaire rempli, jamais renvoye.
  await goto(page, "/barometre/faire-entendre-votre-voix");
  await cleanEntityOptions(page);
  const option = page.locator("#g-entity option", { hasText: KASULO.concession }).first();
  await page.selectOption("#g-entity", {
    value: (await option.getAttribute("value"))!,
  });
  await page.fill("#g-chefferie", KASULO.chefferie);
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.selectOption("#g-category", KASULO.category);
  await page.fill("#g-description", KASULO.description);
  await shoot(page, "63-citoyen-doleance-formulaire", {
    fullPage: true,
    maxHeight: 1500,
  });
  const kasulo = grievance(`description__contains=${JSON.stringify(KASULO.marker)}`);
  if (kasulo) {
    await goto(page, `/barometre/suivi?code=${encodeURIComponent(kasulo.code)}`);
    await page
      .getByTestId("suivi-etapes")
      .waitFor({ timeout: 15_000 })
      .catch(() => {});
    await shoot(page, "66-citoyen-suivi");
  }
  await context.close();
}

// --- Tableaux de bord des signalements -----------------------------------------------------------------------------------

async function espaces(browser: Browser) {
  console.log("\n== Signalements : donneur d'ordre et Programme ==");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.principal);
    await goto(page, "/tableau-de-bord/donneur-ordre/doleances");
    await shoot(page, "l14-09-do-signalements", {
      fullPage: true,
      maxHeight: 1500,
    });
    const item = page.locator("li", { hasText: KASULO.marker }).first();
    const traiter = item.getByRole("button", { name: "Traiter" });
    if ((await item.count()) && (await traiter.count())) {
      await traiter.click();
      await page.waitForTimeout(400);
      // Liste des statuts depliee pour la capture ; rien n'est enregistre.
      await item.locator("select").evaluate((el) => {
        (el as HTMLSelectElement).size = (el as HTMLSelectElement).options.length;
        (el as HTMLSelectElement).style.height = "auto";
      });
      await shoot(page, "41-do-doleances-traitement", {
        fullPage: true,
        maxHeight: 1500,
      });
    }
    await context.close();
  }
  {
    // Decision du 14 novembre 2026 : le Programme (ADMIN) est seul a lire tous les signalements et leurs photos.
    const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
    await goto(page, "/admin/barometre");
    await shoot(page, "l14-10-programme-signalements", {
      fullPage: true,
      maxHeight: 1700,
    });
    const item = page.locator("li", { hasText: OTHER_SITE.marker }).first();
    if (await item.count()) await shoot(page, "l14-10b-signalement-autre-site", { element: item });
    await context.close();
  }
}

// --- Parcours 6 rejoue avec le nouveau formulaire ---------------------------------------------------------------------

async function parcours6(browser: Browser) {
  console.log("\n== Parcours 6 : un signalement du Baromètre citoyen ==");
  const where = `description__contains=${JSON.stringify(PARCOURS6.marker)}`;
  let g = grievance(where);
  if (!g) {
    const context = await newContext(browser);
    const page = await context.newPage();
    await goto(page, "/barometre/faire-entendre-votre-voix");
    await cleanEntityOptions(page);
    const option = page.locator("#g-entity option", { hasText: PARCOURS6.concession }).first();
    await page.selectOption("#g-entity", {
      value: (await option.getAttribute("value"))!,
    });
    await page.fill("#g-chefferie", PARCOURS6.place);
    await page.getByRole("button", { name: "Suivant" }).click();
    await page.selectOption("#g-category", "EMPLOI");
    await page.fill("#g-description", PARCOURS6.description);
    await page.getByRole("button", { name: "Suivant" }).click();
    await page.fill("#g-contact", PARCOURS6.contact);
    await shoot(page, "s4-01-depot-doleance", {
      fullPage: true,
      maxHeight: 1500,
    });
    await page.getByRole("button", { name: "Envoyer le signalement" }).click();
    await page.getByTestId("tracking-code").waitFor({ timeout: 90_000 });
    await shoot(page, "s4-02-code-de-suivi");
    await context.close();
    g = grievance(where);
  }
  if (!g) throw new Error("Signalement du parcours 6 non déposé.");
  console.log(`  code de suivi du parcours 6 : ${g.code}`);

  const kitoko = await sessionFor(browser, ACCOUNTS.principalDiscordance);
  const item = () => kitoko.page.locator("li", { hasText: PARCOURS6.marker }).first();
  if (g.status === "RECEIVED") {
    await goto(kitoko.page, "/tableau-de-bord/donneur-ordre/doleances");
    await shoot(kitoko.page, "s4-03-concession-doleance-recue", {
      fullPage: true,
      maxHeight: 1400,
    });
    await item().getByRole("button", { name: "Traiter" }).click();
    await item().locator("select").selectOption("ACKNOWLEDGED");
    await item().locator("textarea").fill(PARCOURS6.ack);
    await shoot(kitoko.page, "s4-04-prise-en-compte", { element: item() });
    await item().getByRole("button", { name: "Enregistrer" }).click();
    await kitoko.page.waitForTimeout(2500);
    g = grievance(where)!;
  }
  if (g.status === "ACKNOWLEDGED") {
    await goto(kitoko.page, "/tableau-de-bord/donneur-ordre/doleances");
    await item().getByRole("button", { name: "Traiter" }).click();
    await item().locator("select").selectOption("RESOLVED");
    await item().locator("textarea").fill(PARCOURS6.close);
    await shoot(kitoko.page, "s4-05-resolution", { element: item() });
    await item().getByRole("button", { name: "Enregistrer" }).click();
    await kitoko.page.waitForTimeout(2500);
    g = grievance(where)!;
  }
  await goto(kitoko.page, "/tableau-de-bord/donneur-ordre/doleances");
  await shoot(kitoko.page, "s4-06-concession-doleance-resolue", {
    fullPage: true,
    maxHeight: 1400,
  });
  await kitoko.context.close();
  {
    const context = await newContext(browser);
    const page = await context.newPage();
    await goto(page, `/barometre/suivi?code=${encodeURIComponent(g.code)}`);
    await page
      .getByTestId("suivi-etapes")
      .waitFor({ timeout: 15_000 })
      .catch(() => {});
    await top(page, "s4-07-suivi-citoyen", 1300);
    await context.close();
  }
  const programme = await sessionFor(browser, ADMIN.email, ADMIN.password);
  await goto(programme.page, "/admin/barometre");
  await shoot(programme.page, "s4-08-programme-signalements", {
    fullPage: true,
    maxHeight: 1400,
  });
  await programme.context.close();
}

// --- Administration des publications -------------------------------------------------------------------------------------

async function admin(browser: Browser) {
  console.log("\n== Administration : appels d'offres ==");
  const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
  await goto(page, "/admin/appels-d-offres");
  await shoot(page, "l14-08-admin-appels-d-offres", {
    fullPage: true,
    maxHeight: 1900,
  });
  const edit = page.getByRole("button", { name: "Modifier" }).first();
  if (await edit.count()) {
    await edit.click();
    await page.waitForTimeout(600);
    await shoot(page, "l14-08b-admin-publication-modifier", {
      fullPage: true,
      maxHeight: 1900,
    });
  }
  await context.close();
}

/** Menu « Participer » : la rubrique du Baromètre citoyen et ses trois entrées. */
async function menus(browser: Browser) {
  console.log("\n== Menu « Participer » ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/");
  await page.getByRole("button", { name: "Participer" }).first().click().catch(() => {});
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(OUT_DIR, "l14-11-menu-participer.png"), clip: { x: 0, y: 0, width: 1280, height: 640 } });
  captured.push("l14-11-menu-participer");
  console.log("  captured: l14-11-menu-participer");
  await context.close();
}

const GROUPS: Record<string, (browser: Browser) => Promise<void>> = {
  public: publicPages,
  menus,
  citoyen,
  espaces,
  parcours6,
  admin,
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
