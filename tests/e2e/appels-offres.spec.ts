import { expect, test } from "@playwright/test";
import { ADMIN_CREDENTIALS, loginViaUi } from "../support/auth";

/**
 * Page « Appels d'offres » (note GCL-SITE-2026-11-AO) : remplace « Actualités » (menu, pied de page, redirections 301),
 * deux sous-rubriques par ancres, adresses cliquables, blocs « Offres en cours » et « Appels en cours », offre du Corps
 * des Pionniers GCL (chargée par `manage.py load_appels_offres`, lancée par infra/vps-mono/release.sh), administration.
 *
 * Rejouable : l'appel créé par l'administration porte une référence unique ; il est retiré du site puis reste hors ligne
 * (une publication déjà en ligne ne se supprime pas), et n'apparaît donc plus dans les blocs publics.
 */

const PIONNIERS = "GCL-AC-PIONNIERS-2026";

test("menu et pied de page : « Appels d'offres » à la place d'« Actualités »", async ({ page }) => {
  await page.goto("/");
  const header = page.locator("header").first();
  await expect(header.getByRole("link", { name: "Appels d'offres", exact: true }).first()).toHaveAttribute("href", "/appels-d-offres");
  await expect(header.getByRole("link", { name: "Actualités", exact: true })).toHaveCount(0);
  const footer = page.locator("footer");
  await expect(footer.getByRole("link", { name: "Appels d'offres", exact: true })).toHaveAttribute("href", "/appels-d-offres");
  await expect(footer.getByRole("link", { name: "Actualités", exact: true })).toHaveCount(0);
  await expect(footer.getByRole("link", { name: "Toutes les actualités", exact: true })).toHaveAttribute("href", "/actualites/toutes");
});

test("ancienne liste /actualites redirigée en 301 (les articles restent lisibles à /actualites/<slug>)", async ({ request }) => {
  for (const path of ["/actualites", "/actualites?category=actualites-programme"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(301);
    expect(new URL(response.headers().location ?? "", "http://x").pathname, path).toBe("/appels-d-offres");
  }
});

test("page publique : sous-rubriques, textes, adresses, encadrés, offre des Pionniers", async ({ page, request }) => {
  await page.goto("/appels-d-offres");
  const main = page.locator("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Appels d'offres");
  await expect(main.locator("a[href='#jobs-carrieres-stages']")).toHaveText("Jobs, carrières et stages");
  await expect(main.locator("a[href='#appels-d-offres']")).toHaveText("Appels d'offres");
  await expect(page.locator("#jobs-carrieres-stages")).toContainText("Rejoindre les bâtisseurs du contenu local");
  await expect(page.locator("#appels-d-offres")).toContainText("Travailler avec le Programme Génération Contenu Local");

  for (const address of [
    "carriere@generationcontenulocal.cd",
    "appels.offres@generationcontenulocal.cd",
    "protection.donnees@generationcontenulocal.cd",
  ]) {
    await expect(main.locator(`a[href='mailto:${address}']`).first()).toBeVisible();
  }
  await expect(main).toContainText("Candidatures spontanées ouvertes");
  await expect(main).toContainText("« Candidature spontanée — Emploi », « — Stage », « — Volontaire expert » ou « — Bénévole »");
  await expect(main).toContainText("Le recrutement est gratuit.");
  await expect(main).toContainText("Les dossiers et la participation sont gratuits.");
  await expect(main.locator("a[href='tel:+243829990005']").first()).toBeVisible();
  // Encadrés internes non publiés ; aucun « certificat » dans les textes de la page.
  await expect(main).not.toContainText(/instructions pour le développeur|note pour l'intégration|ne pas publier/i);
  await expect(main).not.toContainText(/certificat/i);

  // Bloc B vide : message prévu.
  await expect(page.locator("[data-testid='publications-achats']")).toContainText(
    "Aucun appel d'offres en cours pour le moment. Inscrivez votre entreprise sur la plateforme pour être informée des prochains appels de votre secteur.",
  );

  // Bloc A : offre du Corps des Pionniers GCL, clôture en heure de Kinshasa, PDF téléchargeable sans compte.
  const offre = page.locator(`[data-testid='publications-carrieres'] [data-reference='${PIONNIERS}']`);
  await expect(offre).toContainText(
    "Corps des Pionniers GCL — appel à candidatures pour 120 volontaires experts et bénévoles (80 en RDC, 40 dans la diaspora), répartis en six pôles",
  );
  await expect(offre).toContainText("Vendredi 18 décembre 2026, 23 h 59 (heure de Kinshasa)");
  const download = offre.getByRole("link", { name: /Appel à candidatures à télécharger \(PDF\)/ });
  const href = await download.getAttribute("href");
  expect(href).toMatch(/^\/api\/v1\/appels-d-offres\/[0-9a-f-]+\/dossier$/);
  const pdf = await request.get(href!);
  expect(pdf.status()).toBe(200);
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");

  // Document aussi servi par son code.
  await page.goto(`/ressources/${PIONNIERS}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Corps des Pionniers GCL");
});

test("filtres : statut « Clôturé » sans résultat, puis retour aux offres en cours", async ({ page }) => {
  await page.goto("/appels-d-offres?a_statut=CLOTURE#jobs-carrieres-stages");
  await expect(page.locator("[data-testid='publications-carrieres'] [data-testid='publications-vide']")).toHaveText(
    "Aucune publication ne correspond à ces critères.",
  );
  await page.locator("#filtre-a-statut").selectOption("EN_COURS");
  await page.locator("[data-testid='publications-carrieres']").getByRole("button", { name: "Filtrer" }).click();
  await expect(page.locator(`[data-testid='publications-carrieres'] [data-reference='${PIONNIERS}']`)).toBeVisible();
});

test("administration : créer, joindre, publier puis retirer un appel de la rubrique B", async ({ page }) => {
  const reference = `GCL-AO-E2E-${Date.now()}`;
  await loginViaUi(page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, "/admin");
  await page.goto("/admin/appels-d-offres");
  // Formulaire en modale à deux étapes : publication, puis calendrier.
  await page.getByRole("button", { name: "Nouvelle publication" }).click();
  await page.locator("#ao-rubrique").selectOption("ACHATS");
  await page.locator("#ao-type").selectOption("DEMANDE_COTATION");
  await page.locator("#ao-reference").fill(reference);
  await page.locator("#ao-objet").fill("Impression de supports pour un essai automatisé");
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.locator("#ao-questions").fill("2099-01-10T12:00");
  await page.locator("#ao-depot").fill("2099-01-20T15:00");
  await page.getByRole("button", { name: "Créer" }).click();
  const card = page.locator(`[data-reference='${reference}']`);
  await expect(card).toContainText("Hors ligne");

  // Brouillon invisible sur le site.
  const publicPage = await page.context().newPage();
  await publicPage.goto("/appels-d-offres?b_statut=TOUS#appels-d-offres");
  await expect(publicPage.locator(`[data-reference='${reference}']`)).toHaveCount(0);

  await card.getByRole("button", { name: "Mettre en ligne" }).click();
  await page.getByRole("button", { name: "Confirmer la mise en ligne" }).click();
  await expect(card).toContainText("En ligne");
  await publicPage.goto("/appels-d-offres#appels-d-offres");
  const fiche = publicPage.locator(`[data-testid='publications-achats'] [data-reference='${reference}']`);
  await expect(fiche).toContainText("Demande de cotation");
  await expect(fiche).toContainText("20 janvier 2099, 15 h 00 (heure de Kinshasa)");

  // Retrait : la publication quitte le site (rejouable).
  await card.getByRole("button", { name: "Retirer du site" }).click();
  await page.getByRole("button", { name: "Confirmer le retrait" }).click();
  await expect(card).toContainText("Hors ligne");
  await publicPage.goto("/appels-d-offres?b_statut=TOUS#appels-d-offres");
  await expect(publicPage.locator(`[data-reference='${reference}']`)).toHaveCount(0);
});
