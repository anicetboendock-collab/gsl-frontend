import { expect, test } from "@playwright/test";
import { ADMIN_CREDENTIALS, loginViaUi } from "../support/auth";

/**
 * Demandes du client du 19 novembre 2026.
 *
 * A. Page Gouvernance : « Le Conseil d'Administration » en haut, puis la Coordination et « Rencontrer notre équipe »,
 *    puis les autres volets. Fiches gérées par l'administration (backend/equipe) ; tant que les noms ne sont pas
 *    transmis, seuls les intitulés des fonctions (données initiales : migration equipe 0002). Nom et photo publiés
 *    seulement avec l'accord écrit (case cochée et date) ; seul contact : contact@generationcontenulocal.cd.
 * B. Navigation : « Événements » mène à /agenda, « Actualités » une seule fois, « Index public des Licences Sociales
 *    d'Opérer » en toutes lettres, liste des 12 guichets une seule fois sur l'accueil.
 * C. Articles d'actualité lisibles à /actualites/<slug> (la liste /actualites reste redirigée vers /appels-d-offres).
 * D. Page publique « Santé mentale et bien-être » à /ecoute, lien depuis le guichet GCL-HCRC ; espace de l'équipe
 *    d'écoute à /espace-ecoute.
 *
 * Rejouable : la fiche et l'article créés par les tests sont supprimée ou archivé à la fin.
 */

const CONTACT = "contact@generationcontenulocal.cd";

test.describe("A. Gouvernance", () => {
  test("ordre des sections, intitulés seuls sans fiche vide, contact unique", async ({ page }) => {
    await page.goto("/gouvernance");
    const titles = await page.locator("main h2").allInnerTexts();
    const index = (t: string) => titles.findIndex((x) => x.trim() === t);
    expect(index("Le Conseil d'Administration")).toBe(0);
    expect(index("La Coordination")).toBe(1);
    expect(index("Rencontrer notre équipe")).toBe(2);
    expect(index("Qui porte le Programme")).toBeGreaterThan(2);

    const conseil = page.getByTestId("equipe-conseil");
    await expect(conseil).toContainText("Président du Conseil d'Administration");
    await expect(conseil).toContainText("Membre du Conseil d'Administration");

    const equipe = page.getByTestId("equipe-equipe");
    for (const sousTitre of [
      "La Coordination Générale",
      "Les Vice-Coordinations",
      "Le Secrétariat Général et la Trésorerie Générale",
      "Les fonctions d'expertise",
      "Les pôles",
      "Les antennes provinciales",
    ]) {
      await expect(equipe.getByRole("heading", { level: 3, name: sousTitre })).toBeVisible();
    }
    for (const fonction of [
      "Coordonnateur Général",
      "Vice-Coordonnateur — Recherche et R&D appliquée",
      "Vice-Coordonnateur — Foi et Prospérité",
      "Secrétaire Général adjoint",
      "Économiste en chef",
      "Responsable Elle Fournit 2027",
      "Chef d'antenne du Kongo Central (à partir de juillet 2027)",
    ]) {
      await expect(equipe.getByText(fonction, { exact: true })).toBeVisible();
    }
    // Aucune silhouette ni « nom à venir », aucun courriel ou numéro autre que le contact du Programme.
    const main = page.locator("main");
    await expect(main).not.toContainText(/nom à venir|à venir prochainement/i);
    const mails = await main.locator("a[href^='mailto:']").evaluateAll((links) => links.map((l) => l.getAttribute("href")));
    expect(new Set(mails)).toEqual(new Set([`mailto:${CONTACT}`]));
    await expect(page.getByTestId("equipe-contact").first()).toContainText(CONTACT);
  });

  test("administration : une fiche n'affiche nom et présentation qu'avec l'accord écrit daté", async ({ page }) => {
    // Pas de longue suite de chiffres : la fiche refuse tout ce qui ressemble à un numéro de téléphone.
    const nom = `Personne E2E ${Date.now().toString(36)}`;
    await loginViaUi(page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, "/admin");
    await page.goto("/admin/equipe");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Gouvernance : Conseil et équipe");

    // Formulaire en modale à deux étapes : fiche, puis accord écrit.
    await page.getByRole("button", { name: "Nouvelle fiche" }).click();
    await page.locator("#eq-section").selectOption("CONSEIL");
    await page.locator("#eq-fonction").fill("Membre du Conseil d'Administration");
    await page.locator("#eq-nom").fill(nom);
    await page.locator("#eq-presentation").fill("Présentation de test, sans coordonnées.");
    await page.getByRole("button", { name: "Suivant" }).click();
    await page.getByRole("button", { name: "Ajouter la fiche" }).click();
    const fiche = page.getByTestId("admin-equipe-fiche").filter({ hasText: nom });
    await expect(fiche).toContainText("Sans accord écrit : intitulé seul publié");

    const publicPage = await page.context().newPage();
    await publicPage.goto("/gouvernance");
    await expect(publicPage.locator("main")).not.toContainText(nom);

    // Numéro de téléphone refusé.
    await fiche.getByRole("button", { name: "Modifier" }).click();
    await page.locator("#eq-presentation").fill("Joignable au +243 82 999 0005");
    await page.getByRole("button", { name: "Suivant" }).click();
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText(/Aucun numéro de téléphone ni aucune adresse électronique|Fiche non enregistrée/).first()).toBeVisible();
    await page.getByRole("button", { name: "Précédent" }).click();
    await page.locator("#eq-presentation").fill("Présentation de test, sans coordonnées.");
    await page.getByRole("button", { name: "Suivant" }).click();
    await page.locator("#eq-accord").check();
    await page.locator("#eq-accord-date").fill("2026-11-25");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(fiche).toContainText("Accord écrit du 25 novembre 2026");

    await publicPage.goto("/gouvernance");
    const carte = publicPage.getByTestId("equipe-conseil").getByTestId("equipe-fiche").filter({ hasText: nom });
    await expect(carte).toContainText("Membre du Conseil d'Administration");
    await expect(carte).toContainText("Présentation de test, sans coordonnées.");

    // Masquer, puis supprimer (rejouable).
    await fiche.getByRole("button", { name: "Masquer" }).click();
    await expect(fiche).toContainText("Masquée");
    await publicPage.goto("/gouvernance");
    await expect(publicPage.locator("main")).not.toContainText(nom);
    await fiche.getByRole("button", { name: "Supprimer" }).click();
    await page.getByRole("button", { name: "Supprimer la fiche" }).click();
    await expect(fiche).toHaveCount(0);
  });
});

test.describe("B. Navigation", () => {
  test("« Événements » mène à /agenda et garde son sous-menu", async ({ page }) => {
    await page.goto("/");
    const menu = page.getByRole("navigation", { name: "Menu principal" });
    await expect(menu.getByRole("link", { name: "Événements", exact: true })).toHaveAttribute("href", "/agenda");
    await menu.getByRole("button", { name: "Sous-menu Événements" }).click();
    await expect(menu.getByRole("link", { name: "Campus Tour", exact: true })).toBeVisible();
    await menu.getByRole("link", { name: "Événements", exact: true }).click();
    await expect(page).toHaveURL(/\/agenda$/);
  });

  test("« Actualités » une seule fois, Index des Licences Sociales d'Opérer en toutes lettres", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("header").getByRole("link", { name: "Actualités", exact: true })).toHaveCount(0);
    await expect(page.locator("footer").getByRole("link", { name: "Actualités", exact: true })).toHaveCount(0);
    await expect(page.locator("main").getByRole("heading", { level: 2, name: "Actualités", exact: true })).toHaveCount(1);

    const menu = page.getByRole("navigation", { name: "Menu principal" });
    await menu.getByRole("button", { name: "Le Programme" }).click();
    const label = "Index public des Licences Sociales d'Opérer";
    await expect(menu.getByRole("link", { name: label })).toHaveAttribute("href", "/index-lso");
    await expect(page.locator("footer").getByRole("link", { name: label })).toHaveAttribute("href", "/index-lso");
    await expect(page.locator("body")).not.toContainText("Index public des LSO");
  });

  test("la liste des 12 guichets n'apparaît qu'une fois sur l'accueil", async ({ page }) => {
    await page.goto("/");
    const lists = page.locator("ul[aria-label='Les 12 guichets sectoriels']");
    await expect(lists).toHaveCount(1);
    const codes = await lists.locator("li a").evaluateAll((links) => links.map((l) => l.getAttribute("href")));
    expect(codes.length).toBe(12);
    expect(new Set(codes).size).toBe(12);
  });
});

test.describe("C. Articles d'actualité", () => {
  test("liste redirigée, article inconnu en 404 (plus de redirection)", async ({ request }) => {
    const list = await request.get("/actualites", { maxRedirects: 0 });
    expect(list.status()).toBe(301);
    const unknown = await request.get("/actualites/article-qui-n-existe-pas", { maxRedirects: 0 });
    expect(unknown.status()).toBe(404);
  });

  test("administration : brouillon invisible, publié lisible à /actualites/<slug>, archivé retiré", async ({ page, request }) => {
    const title = `Article de test E2E ${Date.now()}`;
    await loginViaUi(page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, "/admin");
    await page.goto("/admin/actualites");
    await page.getByRole("button", { name: "Créer un article" }).click();
    await page.locator("#title").fill(title);
    await page.locator("#excerpt").fill("Chapô de l'article de test.");
    await page.locator("#content").fill("Premier paragraphe de l'article de test.\n\nSecond paragraphe de l'article de test.");
    await page.getByRole("button", { name: "Suivant" }).click();
    await page.getByRole("button", { name: "Créer l'article" }).click();
    const row = page.locator("tr").filter({ hasText: title });
    await expect(row).toContainText("Brouillon");

    const articles = (await (await page.request.get("/api/v1/actualites?admin=true")).json()).data as { title: string; slug: string }[];
    const slug = articles.find((a) => a.title === title)!.slug;
    expect((await request.get(`/actualites/${slug}`, { maxRedirects: 0 })).status()).toBe(404);

    await row.getByRole("button", { name: "Publier" }).click();
    await page.getByRole("button", { name: "Publier l'article" }).click();
    await expect(row).toContainText("Publié");
    await page.goto(`/actualites/${slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByTestId("article-actualite")).toContainText("Second paragraphe de l'article de test.");
    await page.goto("/");
    await expect(page.locator(`a[href='/actualites/${slug}']`)).toHaveCount(1);

    await page.goto("/admin/actualites");
    await page.locator("tr").filter({ hasText: title }).getByRole("button", { name: "Archiver" }).click();
    await page.getByRole("button", { name: "Archiver l'article" }).click();
    await expect(page.locator("tr").filter({ hasText: title })).toContainText("Archivé");
    expect((await request.get(`/actualites/${slug}`, { maxRedirects: 0 })).status()).toBe(404);
  });
});

test.describe("D. Santé mentale à /ecoute", () => {
  test("page publique à /ecoute, ancienne adresse en 301, lien du pied de page et du guichet GCL-HCRC", async ({ page, request }) => {
    const old = await request.get("/sante-mentale", { maxRedirects: 0 });
    expect(old.status()).toBe(301);
    expect(new URL(old.headers().location ?? "", "http://x").pathname).toBe("/ecoute");

    await page.goto("/ecoute");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Santé mentale et bien-être");
    await expect(page.locator("main")).not.toContainText(/point à valider/i);
    await expect(page.locator("footer").getByRole("link", { name: "Cellule d'écoute", exact: true })).toHaveAttribute("href", "/ecoute");

    await page.goto("/guichets/gcl-hcrc");
    await expect(page.getByTestId("guichet-lien-ecoute").getByRole("link")).toHaveAttribute("href", "/ecoute");
    await page.goto("/guichets");
    await expect(page.getByTestId("guichets-lien-ecoute").getByRole("link")).toHaveAttribute("href", "/ecoute");

    // Le PDF du Guide du bien-être reste non publié (page d'attente).
    await page.goto("/ressources/GCL-GUIDE-BE-2026-01");
    await expect(page.locator("main a[href$='.pdf']")).toHaveCount(0);
  });

  test("l'espace connecté de l'équipe d'écoute est à /espace-ecoute (connexion exigée)", async ({ page }) => {
    await page.goto("/espace-ecoute");
    await expect(page).toHaveURL(/\/connexion/);
  });
});
