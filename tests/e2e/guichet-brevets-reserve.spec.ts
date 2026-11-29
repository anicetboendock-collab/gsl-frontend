import { test, expect, type Page } from "@playwright/test";

/**
 * Note GCL-SITE-2026-11-RIT (partie publique) : page du Guichet Brevets Clé en Main (/guichet-brevets et
 * /en/guichet-brevets), onglets des documents par langue, bloc « Comprendre », page de la Réserve des ingénieurs
 * (/reserve-ingenieurs, annexe A), téléchargements (statut 200 et nom d'origine), paramètre ?canal= (adresse conservée,
 * visite comptée par POST /canaux/visite), sous-rubrique « Appels à candidatures » et liens de navigation.
 */

const GUICHET_FILES = {
  fr: ["Pack_Bienvenue_Detenteurs_Technologies_Brevets_GCL.pdf", "Pack_Bienvenue_Brevets_GCL_Version_Courte.pdf"],
  en: ["Welcome_Pack_Technology_Patent_Holders_GCL.pdf", "Welcome_Pack_Patents_GCL_Short_Version.pdf"],
  ar: ["Pack_Bienvenue_Synthese_Arabe_GCL.pdf"],
  zh: ["Pack_Bienvenue_Synthese_Chinois_GCL.pdf"],
};

async function expectDownload(page: Page, href: string | null, file: string, contentType: RegExp) {
  expect(href).toBe(`/telechargements/${file}`);
  const response = await page.request.get(href!);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(contentType);
  expect((await response.body()).byteLength).toBeGreaterThan(1000);
}

test("guichet brevets: page, buttons, tabs by language, downloads, understand block, contact", async ({ page }) => {
  const response = await page.goto("/guichet-brevets");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Guichet Brevets Clé en Main" })).toBeVisible();
  await expect(page.getByText("Produire au Congo ce que le Congo achète ailleurs.").first()).toBeVisible();
  await expect(page.getByText("Objectif : 100 brevets transférés")).toBeVisible();
  await expect(page.getByRole("link", { name: "Je dépose ma technologie" })).toHaveAttribute("href", "/inscription?profil=detenteur");
  await expect(page.getByRole("link", { name: "Rejoindre la Réserve des ingénieurs" })).toHaveAttribute("href", "/reserve-ingenieurs");

  // Onglets accessibles : quatre onglets, un seul panneau visible, flèches du clavier.
  const block = page.getByTestId("guichet-documents");
  const tabs = block.getByRole("tab");
  await expect(tabs).toHaveText(["Français", "English", "العربية", "中文"]);
  await expect(block.getByRole("tab", { name: "Français" })).toHaveAttribute("aria-selected", "true");
  await expect(block.getByRole("tabpanel")).toHaveCount(1);
  await block.getByRole("tab", { name: "Français" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(block.getByRole("tab", { name: "English" })).toHaveAttribute("aria-selected", "true");
  await expect(block.getByRole("tab", { name: "English" })).toBeFocused();

  const labels = { fr: "Français", en: "English", ar: "العربية", zh: "中文" } as const;
  for (const [tab, files] of Object.entries(GUICHET_FILES) as [keyof typeof labels, string[]][]) {
    await block.getByRole("tab", { name: labels[tab] }).click();
    const panel = block.getByRole("tabpanel");
    const links = panel.locator("a[download]");
    await expect(links).toHaveCount(files.length);
    for (const [index, file] of files.entries()) {
      const link = links.nth(index);
      await expect(link).toHaveAttribute("download", file);
      await expectDownload(page, await link.getAttribute("href"), file, /application\/pdf/);
    }
    await expect(panel).toContainText("Mise à jour : novembre 2026");
  }
  await expect(block.getByRole("tabpanel").locator("[lang='zh-Hans']")).toContainText("欢迎手册");

  // Bloc « Comprendre » : note GCL-GBC-2026-04.
  const understand = page.getByTestId("guichet-comprendre");
  await expect(understand).toContainText("Investisseur ou détenteur de technologie ?");
  const note = understand.locator("a[download]");
  await expect(note).toHaveAttribute("download", "Note_Transfert_Technologie_Investisseur_Detenteur_GCL.pdf");
  await expectDownload(page, await note.getAttribute("href"), "Note_Transfert_Technologie_Investisseur_Detenteur_GCL.pdf", /application\/pdf/);

  await expect(page.getByRole("link", { name: "brevets@generationcontenulocal.cd" })).toHaveAttribute(
    "href",
    "mailto:brevets@generationcontenulocal.cd",
  );
});

test("guichet brevets: english version and language switch", async ({ page }) => {
  const response = await page.goto("/en/guichet-brevets");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Turnkey Patent Desk" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Submit my technology" })).toHaveAttribute("href", "/inscription?profil=detenteur");
  // Onglet par défaut : English.
  await expect(page.getByTestId("guichet-documents").getByRole("tab", { name: "English" })).toHaveAttribute("aria-selected", "true");
  const switcher = page.getByTestId("guichet-lang-switch");
  await expect(switcher.getByRole("link", { name: "English" })).toHaveAttribute("aria-current", "page");
  await switcher.getByRole("link", { name: "Français" }).click();
  await expect(page).toHaveURL(/\/guichet-brevets$/);
  await expect(page.getByRole("heading", { level: 1, name: "Guichet Brevets Clé en Main" })).toBeVisible();
});

test("guichet brevets: ?canal= keeps the address, is counted once and follows the holder to registration", async ({ page }) => {
  const visits: unknown[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/api/v1/canaux/visite")) visits.push(request.postDataJSON());
  });
  for (const canal of ["PB-FR", "PBC-FR", "PB-EN", "PBC-EN", "SY-AR", "SY-ZH", "TT-FR"]) {
    const response = await page.goto(`/guichet-brevets?canal=${canal}`);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(new RegExp(`/guichet-brevets\\?canal=${canal}$`));
    await expect(page.getByRole("link", { name: "Je dépose ma technologie" })).toHaveAttribute(
      "href",
      `/inscription?profil=detenteur&canal=${canal}`,
    );
  }
  await expect.poll(() => visits.length).toBe(7);
  expect(visits[0]).toEqual({ canal: "PB-FR", page: "GUICHET_BREVETS" });
  // Même canal et même page dans la même session : pas de deuxième visite.
  await page.goto("/guichet-brevets?canal=PB-FR");
  await page.waitForLoadState("networkidle");
  expect(visits).toHaveLength(7);
  // Version anglaise : page distincte dans les statistiques.
  await page.goto("/en/guichet-brevets?canal=PB-EN");
  await expect.poll(() => visits.at(-1)).toEqual({ canal: "PB-EN", page: "GUICHET_BREVETS_EN" });
  // Paramètre invalide : page servie, rien n'est compté.
  const count = visits.length;
  expect((await page.goto("/guichet-brevets?canal=pas%20un%20code!"))?.status()).toBe(200);
  await page.waitForLoadState("networkidle");
  expect(visits).toHaveLength(count);
});

test("reserve des ingenieurs: annex A text in order, buttons, downloads, footer mention, breadcrumb", async ({ page }) => {
  const response = await page.goto("/reserve-ingenieurs");
  expect(response?.status()).toBe(200);
  const breadcrumb = page.getByRole("navigation", { name: "Fil d'Ariane" });
  await expect(breadcrumb.getByRole("link", { name: "Guichet Brevets Clé en Main" })).toHaveAttribute("href", "/guichet-brevets");
  await expect(page.getByRole("heading", { level: 1, name: "Réserve des ingénieurs du transfert technologique" })).toBeVisible();

  const main = page.getByTestId("reserve-ingenieurs");
  const text = (await main.innerText()).replace(/\s+/g, " ");
  const ordered = [
    "Ingénieurs, techniciens et spécialistes congolais : préparez-vous à maîtriser les technologies qui arrivent au Congo.",
    "Mais une technologie ne se transfère pas à un pays : elle se transfère à des ingénieurs.",
    "Les conditions",
    "Être de nationalité congolaise, au pays ou dans la diaspora.",
    "Être diplômé dans une discipline technique ou scientifique.",
    "Être recommandé par une PME congolaise (modèle de lettre à télécharger).",
    "Aucun score n'est demandé à l'inscription : préparez-vous dès maintenant.",
    "24 mois de service au Congo après la formation, cinq techniciens à former à son tour.",
    "Dates",
    "Ouverture : 30 novembre 2026. Première vague : dossiers complets reçus avant le 31 janvier 2027. Appel ouvert en continu. Candidature gratuite, uniquement en ligne.",
    "Je candidate",
    "Télécharger l'appel à candidatures",
    "Télécharger le modèle de lettre de la PME",
    "Lire la note de cadrage",
    "Personne n'est autorisé à demander de l'argent au nom du Programme. Une recommandation fausse ou achetée entraîne le rejet de la candidature et l'exclusion de la PME.",
  ];
  let cursor = 0;
  for (const fragment of ordered) {
    const at = text.indexOf(fragment, cursor);
    expect(at, `« ${fragment} » absent ou hors de l'ordre de l'annexe A`).toBeGreaterThanOrEqual(0);
    cursor = at + fragment.length;
  }

  await expect(page.getByRole("link", { name: "Je candidate" })).toHaveAttribute("href", "/reserve-ingenieurs/candidature");
  const downloads: [string, string, RegExp][] = [
    ["reserve-appel", "Appel_Candidatures_Reserve_Ingenieurs_GCL-RIT-2026-02.pdf", /application\/pdf/],
    ["reserve-lettre", "Modele_Lettre_Recommandation_PME_Reserve_Ingenieurs_GCL-RIT-2026-03.docx", /officedocument\.wordprocessingml|octet-stream/],
    ["reserve-note-cadrage", "Reserve_Ingenieurs_Transfert_Technologique_GCL.pdf", /application\/pdf/],
  ];
  for (const [testId, file, type] of downloads) {
    const link = page.getByTestId(testId);
    await expect(link).toHaveAttribute("download", file);
    await expectDownload(page, await link.getAttribute("href"), file, type);
  }
});

test("reserve des ingenieurs: ?canal= of the QR codes, counted and passed to the application form", async ({ page }) => {
  const visits: unknown[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/api/v1/canaux/visite")) visits.push(request.postDataJSON());
  });
  for (const canal of ["NC-RIT", "AP-RIT", "LT-RIT", "DEV-RIT"]) {
    const response = await page.goto(`/reserve-ingenieurs?canal=${canal}`);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(new RegExp(`/reserve-ingenieurs\\?canal=${canal}$`));
    await expect(page.getByRole("link", { name: "Je candidate" })).toHaveAttribute("href", `/reserve-ingenieurs/candidature?canal=${canal}`);
  }
  await expect.poll(() => visits.length).toBe(4);
  expect(visits).toContainEqual({ canal: "DEV-RIT", page: "RESERVE_INGENIEURS" });
});

test("ressources, appels a candidatures and navigation list the new pages and documents", async ({ page }) => {
  await page.goto("/ressources");
  for (const file of [
    "Appel_Candidatures_Reserve_Ingenieurs_GCL-RIT-2026-02.pdf",
    "Reserve_Ingenieurs_Transfert_Technologique_GCL.pdf",
    "Modele_Lettre_Recommandation_PME_Reserve_Ingenieurs_GCL-RIT-2026-03.pdf",
    "Modele_Lettre_Recommandation_PME_Reserve_Ingenieurs_GCL-RIT-2026-03.docx",
    "Note_Transfert_Technologie_Investisseur_Detenteur_GCL.pdf",
    ...Object.values(GUICHET_FILES).flat(),
  ]) {
    await expect(page.locator(`a[download='${file}']`).first()).toHaveAttribute("href", `/telechargements/${file}`);
  }
  // Fiche par code (adresse /ressources/<référence>).
  expect((await page.goto("/ressources/GCL-RIT-2026-03"))?.status()).toBe(200);
  expect((await page.goto("/ressources/GCL-GBC-2026-01-EN"))?.status()).toBe(200);

  await page.goto("/appels-d-offres");
  await expect(page.getByRole("navigation", { name: "Sous-rubriques de la page" }).getByRole("link", { name: "Appels à candidatures" })).toHaveAttribute(
    "href",
    "#appels-a-candidatures",
  );
  const appels = page.getByTestId("appels-a-candidatures");
  const reserve = appels.locator("[data-appel='reserve-ingenieurs']");
  await expect(reserve).toContainText("Réserve des ingénieurs du transfert technologique");
  await expect(reserve).toContainText("30 novembre 2026");
  await expect(reserve).toContainText("31 janvier 2027");
  await expect(reserve.getByRole("link")).toHaveAttribute("href", "/reserve-ingenieurs");
  await expect(appels.locator("[data-appel='elle-fournit-2027']").getByRole("link")).toHaveAttribute("href", "/elle-fournit");

  await page.goto("/guichet-international");
  await expect(page.getByTestId("lien-guichet-brevets").getByRole("link")).toHaveAttribute("href", "/guichet-brevets");
  const menu = page.getByRole("navigation", { name: "Menu principal" });
  await menu.getByRole("button", { name: "Le Programme" }).click();
  await expect(menu.getByRole("link", { name: "Guichet Brevets Clé en Main" })).toHaveAttribute("href", "/guichet-brevets");

  const sitemap = await (await page.request.get("/sitemap.xml")).text();
  for (const path of ["/guichet-brevets", "/en/guichet-brevets", "/reserve-ingenieurs"]) expect(sitemap).toContain(`${path}</loc>`);
});

test("home banner follows the Kinshasa calendar (30 November 2026 to 31 January 2027)", async ({ page }) => {
  await page.goto("/");
  const now = Date.now();
  const visible = now >= Date.parse("2026-11-30T00:00:00+01:00") && now < Date.parse("2027-02-01T00:00:00+01:00");
  const banner = page.getByTestId("reserve-home-banner");
  if (visible) {
    await expect(banner).toContainText("Nouveau : Réserve des ingénieurs, candidatez");
    await expect(banner.getByRole("link", { name: /candidatez/ })).toHaveAttribute("href", "/reserve-ingenieurs");
  } else {
    await expect(banner).toHaveCount(0);
  }
});
