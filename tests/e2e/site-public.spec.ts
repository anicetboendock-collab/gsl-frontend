import { test, expect } from "@playwright/test";

/**
 * Site public (dossier des contenus v3.1, puis dossier développeur v7.5) : pages de l'arborescence, pied de page commun,
 * absence de toute ancienne reference et de tout crochet, metadonnees dans <head>.
 */
const PAGES: { path: string; h1: string }[] = [
  { path: "/", h1: "Produire ici ce que nous achetons ailleurs." },
  { path: "/a-propos", h1: "À propos de Génération Contenu Local" },
  { path: "/guichets", h1: "Les 12 guichets sectoriels" },
  { path: "/guichet-international", h1: "Guichet international : Transfert de technologie" },
  { path: "/en/international-desk", h1: "International Desk: Technology Transfer" },
  { path: "/bootcamps", h1: "Les Bootcamps Génération Contenu Local" },
  { path: "/piliers", h1: "Nos piliers" },
  { path: "/commande-ferme", h1: "La commande ferme" },
  { path: "/cash-flow-direct", h1: "Cash-Flow Direct" },
  { path: "/is-sante", h1: "IS-Santé GCL : Initiative Souveraineté Santé" },
  { path: "/gouvernance", h1: "Gouvernance et éthique" },
  { path: "/etudiants-chercheurs", h1: "Étudiants et chercheurs" },
  { path: "/pme", h1: "Parcours MPME" },
  { path: "/entreprises", h1: "Entreprises donneuses d'ordre" },
  { path: "/investisseurs", h1: "Investir avec Génération Contenu Local" },
  { path: "/campus-tour", h1: "Campus Tour Génération Contenu Local" },
  { path: "/agenda", h1: "Agenda des événements" },
  // Note GCL-SITE-2026-11-AO : « Appels d'offres » remplace « Actualités » (/actualites redirigée).
  { path: "/appels-d-offres", h1: "Appels d'offres" },
  { path: "/mentions-legales", h1: "Mentions légales" },
  { path: "/confidentialite", h1: "Politique de confidentialité et de protection des données" },
  { path: "/conditions-utilisation", h1: "Conditions d'utilisation de la plateforme" },
  { path: "/charte-confidentialite", h1: "Charte de confidentialité des verrous et des technologies" },
  // Dossier des contenus v3.1
  { path: "/transparence", h1: "Transparence et équité" },
  { path: "/universites-laboratoires", h1: "Universités, encadreurs et laboratoires" },
  { path: "/ressources", h1: "Ressources à télécharger" },
  { path: "/contact", h1: "Contact" },
];

const FORBIDDEN = [
  "PNUD",
  "YouthConnekt",
  "CNJ-GCL",
  "programme national",
  "Programme national",
  "sPME",
  "Documentation API",
  "Index public LSO",
  "lorem",
  "[à confirmer]",
  "[ville]",
];

for (const { path, h1 } of PAGES) {
  test(`page publique ${path} : un seul H1, pied de page conforme, aucune ancienne référence`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);

    const footer = page.locator("footer");
    await expect(footer).toContainText("Génération Contenu Local est une initiative portée par l'Incubateur Génération Contenu Local");
    await expect(footer).toContainText("© 2026 Génération Contenu Local. Tous droits réservés");
    await expect(footer).toContainText("contact@generationcontenulocal.cd");
    await expect(footer).toContainText("+243 82 999 0005");
    // Fiche B12 (v7.5) et note GCL-SITE-2026-11-SM : rappel de la cellule d'écoute (numéro dédié) sur toutes les pages.
    await expect(footer).toContainText("Cellule d'écoute, WhatsApp 24 h/24 : 0999 900 057");
    await expect(footer.getByRole("link", { name: /Cellule d'écoute, WhatsApp/ })).toHaveAttribute("href", "https://wa.me/243999900057");
    await expect(footer).toContainText("Boulevard Sendwe n° 5058, Kalamu, Kinshasa");
    for (const label of ["Mentions légales", "Confidentialité", "Conditions d'utilisation", "Charte de confidentialité"]) {
      await expect(footer.getByRole("link", { name: label, exact: true })).toBeVisible();
    }
    for (const label of ["À propos", "Investisseurs", "Parcours MPME", "Contact"]) {
      await expect(footer.getByRole("link", { name: label, exact: true })).toBeVisible();
    }

    const text = await page.locator("body").innerText();
    // Fiche B2 (v7.5) : la section « Notre histoire » de la page À propos est le seul endroit du site
    // où YouthConnekt RDC et le PNUD sont cités.
    const allowed = path === "/a-propos" ? ["PNUD", "YouthConnekt"] : [];
    for (const forbidden of FORBIDDEN) if (!allowed.includes(forbidden)) expect(text).not.toContain(forbidden);
    // Aucun libelle entre crochets publie.
    expect(text).not.toMatch(/\[[^\]\n]{1,60}\]/);
    // Les balises meta restent dans l'en-tete.
    expect(await page.locator("body meta[name='description']").count()).toBe(0);
    expect(await page.locator("head meta[name='description']").count()).toBe(1);
  });
}

test("accueil : bandeau, ambitions avec mention « projections », aucune actualité fictive", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Initiative privée d'intérêt public · RDC")).toHaveCount(0);
  await expect(page.getByText("Projections du Programme selon trois scénarios, et non résultats acquis.")).toBeVisible();
  await expect(page.getByText("Les premières actualités du Programme seront publiées ici.")).toBeVisible();
  for (const fictitious of ["300 candidatures", "AgroCongo", "88/100"]) {
    await expect(page.getByText(fictitious)).toHaveCount(0);
  }
  await expect(page.getByRole("link", { name: /Recevoir les actualités par courriel/ })).toHaveAttribute(
    "href",
    "/formulaires/newsletter?liste=actualites",
  );
});

test("menu principal : menus déroulants accessibles au clavier", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Le Programme" });
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("link", { name: "IS-Santé GCL" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toBeFocused();
});

test("menu mobile : ouverture, sous-menus et aucun défilement horizontal à 375 px", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Ouvrir le menu" });
  await toggle.click();
  await expect(page.getByRole("button", { name: "Fermer le menu" })).toHaveAttribute("aria-expanded", "true");
  const participer = page.getByRole("button", { name: "Participer" });
  await participer.click();
  await expect(participer).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("link", { name: "Détenteurs de technologies" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("anciennes adresses redirigées (301)", async ({ page }) => {
  for (const [from, to] of [
    ["/parcours", "/etudiants-chercheurs"],
    ["/guichets/gcl-ihge", "/guichets/gcl-gic"],
    ["/guichets/gcl-wash", "/guichets/gcl-hcrc"],
    ["/guichets/gcl-trevt", "/guichets/gcl-hgtt"],
  ]) {
    const response = await page.request.get(from!, { maxRedirects: 0 });
    expect(response.status()).toBe(301);
    expect(response.headers()["location"]).toContain(to!);
  }
});

test("version anglaise du Guichet international : lang=en et sélecteur FR / EN", async ({ page }) => {
  await page.goto("/en/international-desk");
  await expect(page.locator("[lang='en']").first()).toBeVisible();
  await page.getByRole("link", { name: "Français" }).click();
  await expect(page).toHaveURL(/\/guichet-international$/);
});

test("agenda : sans date confirmée, aucune date publiée", async ({ page }) => {
  await page.goto("/agenda");
  // Jamais de date « a confirmer » publiee. Les grands rendez-vous programmes (note GCL-SITE-2026-11-TRA, section 6)
  // affichent « a preciser » pour la salle ou les jours ; le texte d'attente n'apparait plus tant qu'ils sont a venir
  // (voir tests/e2e/agenda-evenements.spec.ts).
  await expect(page.getByText(/à confirmer/i)).toHaveCount(0);
  await expect(page.locator("#a-venir [data-agenda-event]").first()).toBeVisible();
  await expect(page.getByLabel("Public", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Ville", { exact: true })).toBeVisible();
});

test("sitemap.xml et robots.txt listent les pages publiques", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const path of ["/guichet-international", "/agenda", "/charte-confidentialite", "/guichets/gcl-dsec"]) {
    expect(sitemap).toContain(path);
  }
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Sitemap:");
});

// --- Dossier des contenus v3.1 ------------------------------------------------------------------

test("pied de page et menu v3.1 : Transparence et équité, Ressources, Universités et logo officiel", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer");
  await expect(footer.getByRole("link", { name: "Transparence et équité", exact: true })).toBeVisible();
  await expect(footer.getByRole("link", { name: "Ressources", exact: true })).toBeVisible();
  await expect(footer.getByRole("img", { name: "Génération Contenu Local" })).toBeVisible();
  const header = page.locator("header").first();
  await expect(header.getByRole("img", { name: "Génération Contenu Local" }).first()).toBeVisible();
  const menu = page.getByRole("navigation", { name: "Menu principal" });
  await expect(menu.getByRole("link", { name: "Ressources", exact: true })).toHaveAttribute("href", "/ressources");
  await menu.getByRole("button", { name: "Le Programme" }).click();
  await expect(menu.getByRole("link", { name: "Transparence et équité" })).toHaveAttribute("href", "/transparence");
  await menu.getByRole("button", { name: "Participer" }).click();
  await expect(menu.getByRole("link", { name: "Universités, encadreurs et laboratoires" })).toHaveAttribute(
    "href",
    "/universites-laboratoires",
  );
});

test("guichets : 12 guichets, trois boutons chacun et un TDR PDF téléchargeable", async ({ page, request }) => {
  await page.goto("/guichets");
  const articles = page.locator("article");
  await expect(articles).toHaveCount(12);
  for (const code of ["IHGE", "WASH"]) await expect(page.locator("body")).not.toContainText(`GCL-${code}`);
  for (let i = 0; i < 12; i++) {
    const article = articles.nth(i);
    const tdr = article.getByRole("link", { name: /^Télécharger le TDR [A-Z]+ \(PDF\)$/ });
    await expect(tdr).toHaveCount(1);
    await expect(article.getByRole("link", { name: "Appel à candidatures" })).toHaveCount(1);
    await expect(article.getByRole("link", { name: "Appel à problématiques" })).toHaveCount(1);
    const href = await tdr.getAttribute("href");
    const pdf = await request.get(href!);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toContain("application/pdf");
    expect(pdf.headers()["content-disposition"]).toMatch(/TDR-GCL-[A-Z]+-2026\.pdf/);
  }
});

test("contacts nominatifs : partenariats sur Contact, sponsoring sur Contact et Agenda", async ({ page }) => {
  await page.goto("/contact");
  const body = page.locator("main");
  await expect(body).toContainText("Partenariats et dons : M. Kevin NGUNZA");
  await expect(body.getByRole("link", { name: "partenariats@generationcontenulocal.cd" }).first()).toBeVisible();
  await expect(body).toContainText("+243 82 36 74 598");
  await expect(body).toContainText("Sponsoring des événements : M. Joël TSHILUMBA, responsable des événements");
  await expect(body.getByRole("link", { name: "sponsoring@generationcontenulocal.cd" }).first()).toBeVisible();
  await expect(body).toContainText("+243 82 039 1379");

  await page.goto("/agenda");
  const sponsoring = page.locator("#sponsoring");
  await expect(sponsoring.getByRole("heading", { level: 2 })).toHaveText("Sponsoriser nos événements");
  await expect(sponsoring).toContainText("Monsieur Joël TSHILUMBA, responsable des événements");
  await sponsoring.getByRole("link", { name: "Demander le Pack Sponsoring 2027" }).click();
  await expect(page).toHaveURL(/\/contact\?objet=sponsoring/);
  await expect(page.getByLabel("Objet", { exact: true })).toHaveValue("SPONSORING");

  for (const path of ["/entreprises", "/investisseurs", "/is-sante", "/transparence"]) {
    await page.goto(path);
    await expect(page.locator("[data-contact='partenariats']")).toContainText("Monsieur Kevin NGUNZA, partenariats et dons");
  }
});

test("infographies B22 : <picture> avec version mobile sous 768 px, langue de la page", async ({ page, request }) => {
  const placements: [string, string][] = [
    ["/a-propos", "offre-fr"],
    ["/piliers", "offre-fr"],
    ["/investisseurs", "offre-fr"],
    ["/etudiants-chercheurs", "etudiant-fr"],
    ["/campus-tour", "etudiant-fr"],
    ["/pme", "pme-fr"],
    ["/entreprises", "pme-fr"],
    ["/cash-flow-direct", "pme-fr"],
    ["/en/international-desk", "offre-en"],
  ];
  for (const [path, key] of placements) {
    await page.goto(path);
    const figure = page.locator(`[data-infographic='${key}']`);
    await expect(figure).toHaveCount(1);
    const mobile = figure.locator("source[media='(max-width: 767px)']");
    expect(await mobile.count()).toBeGreaterThan(0);
    expect(await mobile.first().getAttribute("srcset")).toMatch(/_Mobile\./);
    const alt = await figure.locator("img").getAttribute("alt");
    expect(alt).toMatch(key.endsWith("-en") ? /^Infographic: / : /^Infographie : /);
    const src = await figure.locator("img").getAttribute("src");
    expect((await request.get(src!)).status()).toBe(200);
  }
  // Sous 768 px, le navigateur affiche la version mobile.
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/pme");
  const current = await page.locator("[data-infographic='pme-fr'] img").evaluate((img: HTMLImageElement) => img.currentSrc);
  expect(current).toContain("_Mobile");
});

test("ressources : les fichiers publiés se téléchargent (200)", async ({ page, request }) => {
  await page.goto("/ressources");
  const links = page.locator("main a[download]");
  expect(await links.count()).toBeGreaterThanOrEqual(12 + 2 + 12 + 36);
  const hrefs = await links.evaluateAll((els) => els.map((el) => el.getAttribute("href")!));
  for (const href of new Set(hrefs)) {
    const response = await request.get(href);
    expect(response.status(), href).toBe(200);
  }
  await expect(page.locator("[data-pending]").first()).toContainText("À paraître");
  // Fiche B21 v7.5 : huit rubriques, dont « 4. MPME et start-up ».
  await expect(page.locator("main section[aria-labelledby$='-titre']")).toHaveCount(8);
  await expect(page.getByRole("heading", { level: 2, name: "4. MPME et start-up" })).toBeVisible();
  await expect(page.locator('[data-resource^="Guide de conformité"] a[download]')).toHaveCount(1);
  await expect(page.locator("[data-pending][data-resource^=\"Livre blanc\"]")).toContainText("À paraître");
  // La recherche porte aussi sur la référence et le résumé : une référence ne désigne qu'une fiche.
  await page.getByLabel("Rechercher un document").fill("GCL-GCE-2026-03");
  await expect(page.locator("[data-resource]")).toHaveCount(1);
});

test("ressources : résumés, recherche et filtres par rubrique (ancre de l'adresse)", async ({ page }) => {
  await page.goto("/ressources");
  const main = page.locator("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveCount(1);
  // Chaque document publié porte un résumé et un bouton de téléchargement au nom d'origine du fichier.
  const guide = page.locator('[data-resource-id="guide-conformite"]');
  await expect(guide.getByRole("heading", { level: 3 })).toHaveText("Guide de conformité de l'entreprise");
  await expect(guide).toContainText("GCL-GCE-2026-03");
  await expect(guide).toContainText("obligations légales");
  await expect(guide).toContainText("Pour qui :");
  await expect(guide.locator("a[download]")).toHaveAttribute("download", "GCL_Guide_Conformite_Entreprise_2026_v3.1_GCL-GCE-2026-03.pdf");

  // Filtre par rubrique : bouton pressé, une seule rubrique affichée, ancre mise à jour.
  const filters = page.getByRole("group", { name: "Filtrer par rubrique" });
  await expect(filters.getByRole("button")).toHaveCount(9);
  const mpme = filters.getByRole("button", { name: /MPME et start-up/ });
  await mpme.click();
  await expect(mpme).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/\/ressources#mpme$/);
  await expect(main.locator("section[aria-labelledby$='-titre']")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 2, name: "4. MPME et start-up" })).toBeVisible();

  // Recherche dans la rubrique choisie (titre, référence ou résumé), sans accent ni majuscule.
  await page.getByLabel("Rechercher un document").fill("prefinancement");
  await expect(page.locator("[data-resource]")).toHaveCount(1);
  await expect(page.locator('[data-resource-id="cfd-pme"]')).toBeVisible();
  await page.getByLabel("Rechercher un document").fill("aucun-document-xyz");
  await expect(main.getByRole("status")).toHaveText("Aucun document ne correspond à votre recherche.");
  await page.getByRole("button", { name: "Tout afficher" }).click();
  await expect(filters.getByRole("button", { name: /Toutes les rubriques/ })).toHaveAttribute("aria-pressed", "true");
  await expect(main.locator("section[aria-labelledby$='-titre']")).toHaveCount(8);

  // Les liens du site vers une rubrique (/ressources#etudiants-chercheurs) ouvrent la rubrique filtrée.
  await page.goto("/ressources#etudiants-chercheurs");
  await expect(filters.getByRole("button", { name: /Étudiants et chercheurs/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#etudiants-chercheurs")).toBeVisible();
  await expect(main.locator("section[aria-labelledby$='-titre']")).toHaveCount(1);
});

test("boutons TCO des pages publiques : ouverture de l'outil dans le tableau de bord", async ({ page }) => {
  await page.goto("/pme");
  await expect(page.getByRole("link", { name: /Calculer mon argumentaire TCO/ })).toHaveAttribute("href", "/tableau-de-bord/pme/tco");
  await page.goto("/commande-ferme");
  await expect(page.getByRole("link", { name: /Calculer le coût complet \(TCO\)/ })).toHaveAttribute(
    "href",
    "/tableau-de-bord/donneur-ordre/tco",
  );
});

test("Cash-Flow Direct (B17 v7.5) : bandeau d'ouverture, dépôt désactivé, convention et section investisseurs", async ({ page }) => {
  await page.goto("/cash-flow-direct");
  const main = page.locator("main");
  await expect(main).toContainText("Ouverture du service le 31 décembre 2027");
  await expect(main).toContainText("Les créances exclues");
  const submit = main.getByText("Soumettre une facture (à partir du 31 décembre 2027)");
  await expect(submit).toHaveAttribute("aria-disabled", "true");
  await expect(main.getByRole("link", { name: /Soumettre une facture/ })).toHaveCount(0);
  // Note GCL-SITE-2026-11-TRA, section 5 : aucune demande de préfinancement publiée avant l'ouverture ; message exact.
  await expect(main.getByRole("link", { name: "CFD-PME-2026 (PDF)" })).toHaveCount(0);
  await expect(main.getByTestId("cfd-ferme-actions")).toHaveText(
    "Le service Cash-Flow Direct ouvrira le 31 décembre 2027. Vous serez informé dès son ouverture.",
  );
  await expect(main.getByRole("link", { name: "CFD-DO-2026 (PDF)" })).toHaveAttribute("href", /CFD-DO-2026\.pdf$/);
  await main.getByRole("link", { name: "Donneurs d'ordre : adhérer à la convention" }).click();
  await expect(page).toHaveURL(/\/contact\?objet=convention-cash-flow-direct/);
  await expect(page.getByLabel("Objet", { exact: true })).toHaveValue("CFD_CONVENTION");

  await page.goto("/cash-flow-direct");
  await page.locator("main").getByRole("link", { name: "Investir dans Cash-Flow Direct" }).click();
  await expect(page).toHaveURL(/\/investisseurs#cash-flow-direct$/);
  const section = page.locator("#cash-flow-direct");
  await expect(section.getByRole("heading", { level: 2 })).toHaveText("Faire fructifier son argent dans Cash-Flow Direct");
  await expect(section).toContainText("Aucun rendement n'est garanti.");
  await section.getByRole("link", { name: "Être informé de l'ouverture aux investisseurs de Cash-Flow Direct" }).click();
  await expect(page).toHaveURL(/\/formulaires\/cash-flow-direct-investisseurs$/);
  await expect(page.getByTestId("form-cash-flow-direct-investisseurs")).toBeVisible();
  await expect(page.getByLabel(/Montant envisagé/)).not.toHaveAttribute("required", "");
});

test("contact (B12 v7.5, note GCL-SITE-2026-11-SM) : ligne de la cellule d'écoute, « Besoin de parler ? » et aucun objet « écoute »", async ({ page }) => {
  await page.goto("/contact");
  const main = page.locator("main");
  // Ligne distincte, séparée des contacts généraux (le numéro général reste celui de « Toute demande »).
  await expect(main.locator("#cellule-ecoute")).toContainText("Cellule d'écoute (santé mentale et bien-être) : 0999 900 057");
  await expect(main.locator("#cellule-ecoute").getByRole("link", { name: "0999 900 057" })).toHaveAttribute("href", "tel:+243999900057");
  await expect(main.locator("table")).not.toContainText("ecoute@");
  await expect(main.locator("table").getByRole("link", { name: "+243 82 999 0005" })).toHaveAttribute("href", "tel:+243829990005");
  const section = page.locator("#besoin-de-parler");
  await expect(section.getByRole("heading", { level: 2 })).toHaveText("Besoin de parler ?");
  await expect(section.getByRole("link", { name: "Écrire sur WhatsApp" })).toHaveAttribute("href", "https://wa.me/243999900057");
  await expect(section.getByRole("link", { name: "Appeler la cellule d'écoute" })).toHaveAttribute("href", "tel:+243999900057");
  await expect(section.getByRole("link", { name: "Écrire à la cellule d'écoute" })).toHaveAttribute(
    "href",
    "mailto:ecoute@generationcontenulocal.cd",
  );
  const options = await page.getByLabel("Objet", { exact: true }).locator("option").allInnerTexts();
  for (const option of options) expect(option.toLowerCase()).not.toContain("écoute");
});

test("à propos (B2 v7.5) : sections de la fiche, boutons « Rejoignez-nous » et aucun graphique non reçu", async ({ page }) => {
  await page.goto("/a-propos");
  for (const heading of [
    "Notre histoire",
    "Foi et Prospérité : la foi au service de l'entrepreneuriat",
    "Notre cadre légal et stratégique",
    "Notre contribution aux Objectifs de développement durable",
    "Notre vision : Congo 2052 ; notre feuille de route : Agenda Congo 2035",
    "Rejoignez-nous",
  ]) {
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
  }
  const main = page.locator("main");
  await expect(main.getByRole("link", { name: "Je suis une MPME" })).toHaveAttribute("href", "/pme");
  await expect(main.getByRole("link", { name: "Devenir partenaire" })).toHaveAttribute("href", "/formulaires/partenaire-sponsor");
  await expect(main.getByRole("link", { name: "Foi et Prospérité", exact: true })).toBeVisible();
  await expect(main.locator("img[src*='Graphiques']")).toHaveCount(0);
});

test("Étudiants et chercheurs (B5 v7.5) : parcours de 24 mois, trois guides, « Vous n'êtes pas seul », Candidater", async ({ page }) => {
  await page.goto("/etudiants-chercheurs");
  const main = page.locator("main");
  await expect(main).toContainText("Le parcours dure 24 mois");
  await expect(main).toContainText("GCL-TRL-2026-01");
  await expect(main.getByRole("link", { name: /Les obstacles qui vous attendent/ })).toHaveAttribute("href", /Les_Obstacles_qui_vous_attendent/);
  await expect(main.getByRole("heading", { level: 2, name: "Vous n'êtes pas seul" })).toBeVisible();
  // Note GCL-SITE-2026-11-SM : numéro dédié de la cellule d'écoute (WhatsApp 24 h/24), plus le numéro général.
  const pasSeul = main.getByTestId("vous-n-etes-pas-seul");
  await expect(pasSeul).toContainText("Le Programme accompagne la personne entière.");
  await expect(pasSeul.getByRole("link", { name: "0999 900 057" })).toHaveAttribute("href", "https://wa.me/243999900057");
  await expect(pasSeul.getByRole("link", { name: "+243 999 900 057" })).toHaveAttribute("href", "tel:+243999900057");
  await expect(pasSeul.getByRole("link", { name: "ecoute@generationcontenulocal.cd" })).toBeVisible();
  await expect(pasSeul.locator('a[href="tel:+243829990005"]')).toHaveCount(0);
  // Deux « Candidater » (entree du public en haut, rappel en bas) : tous ouvrent l'inscription au profil etudiant.
  const candidater = main.getByRole("link", { name: /Candidater/ });
  await expect(candidater.first()).toBeVisible();
  for (const href of await candidater.evaluateAll((links) => links.map((a) => a.getAttribute("href")))) expect(href).toBe("/inscription?profil=etudiant");
  await expect(main).not.toContainText("Note pour l'intégration web");
});

test("Commande ferme (B16 v7.5) et Universités (B20) : formule IVP verbatim, TRL, documents des encadreurs", async ({ page }) => {
  await page.goto("/commande-ferme");
  const main = page.locator("main");
  await expect(main).toContainText("IVP = (S + F + R + E) / CF ≥ 0,65");
  await expect(main).toContainText("portée jusqu'au lot pilote");
  await page.goto("/universites-laboratoires");
  await expect(page.locator("main").getByRole("link", { name: /Manuel du référent scientifique/ })).toHaveAttribute(
    "href",
    /GCL-MRS-2026-02\.pdf$/,
  );
});
