import { test, expect } from "@playwright/test";
import { createArbitrageAccounts, sessionFor } from "../support/arbitrage-accounts";

/**
 * Analyse et recommandations du 9 novembre 2026 : fiche d'un guichet présentée comme une chaîne du besoin à la
 * capacité (§3), gouvernance renforcée du guichet DSEC (§4), page « Méthode du contenu local » (§5), entrées par
 * public et recherche filtrée (§6), « Signaler une fiche obsolète ou erronée » routé vers le responsable du guichet
 * et visible de l'administration (§7), « Résultats du Programme » sans chiffre inventé ni montant (§8), dates de mise
 * à jour des 12 guichets (§9). La page d'accueil n'est pas modifiée (décision du client).
 */

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1280, height: 900 },
];

test("fiche d'un guichet : besoins sourcés, confirmés ou pistes, exigences, écart, actions, opportunités", async ({ page }) => {
  await page.goto("/guichets/gcl-mvcs");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  for (const title of ["Besoins des acheteurs", "Exigences", "Écart à combler", "Actions de développement", "Opportunités accessibles"]) {
    await expect(page.getByRole("heading", { level: 2, name: title })).toBeVisible();
  }
  const bar = page.getByTestId("fiche-gouvernance").first();
  await expect(bar).toContainText("Mis à jour le");
  await expect(bar).toContainText("Responsable de la fiche");
  // Le responsable est présenté par sa fonction et un formulaire, jamais par un courriel ou un téléphone personnels.
  await expect(bar.locator("a[href^='mailto:'], a[href^='tel:']")).toHaveCount(0);
  await expect(bar.getByRole("link", { name: "Écrire au responsable du guichet" })).toHaveAttribute("href", /\/signaler-une-fiche\?page=%2Fguichets%2Fgcl-mvcs|\/signaler-une-fiche\?page=\/guichets\/gcl-mvcs/);
  await expect(page.getByRole("heading", { level: 3, name: /Besoins confirmés par un acheteur/ })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: /Pistes à confirmer/ })).toBeVisible();
  // Chaque besoin affiché porte son statut de confirmation.
  const cards = page.locator("[data-besoin]");
  for (let i = 0; i < (await cards.count()); i += 1) {
    await expect(cards.nth(i)).toContainText(/Besoin confirmé par un acheteur|Piste à confirmer/);
    await expect(cards.nth(i)).toContainText("Mis à jour le");
  }
  await expect(page.getByText("Information à compléter par le responsable du guichet.").first()).toBeVisible();
});

test("sans module Sujets, la fiche n'envoie vers aucun catalogue fermé", async ({ page, request }) => {
  const sujets = await request.get("/api/v1/sujets/referentiels");
  await page.goto("/guichets/gcl-mvcs");
  if (sujets.status() === 404) {
    await expect(page.locator("a[href^='/sujets']")).toHaveCount(0);
  } else {
    await expect(page.getByRole("link", { name: "Trouver un besoin dans le catalogue" })).toHaveAttribute("href", "/sujets?guichet=MVCS");
  }
});

test("guichet DSEC : gouvernance renforcée, informations générales seulement", async ({ page }) => {
  await page.goto("/guichets/gcl-dsec");
  await expect(page.getByRole("heading", { level: 2, name: "Gouvernance renforcée" })).toBeVisible();
  await expect(page.getByText(/non létaux/).first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Besoins des acheteurs" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2, name: "Offre locale" })).toHaveCount(0);
  await expect(page.locator("[data-besoin]")).toHaveCount(0);
});

test("les 12 guichets affichent leur date de mise à jour et un appel à l'action", async ({ page }) => {
  await page.goto("/guichets");
  await expect(page.getByText(/^Mis à jour le /)).toHaveCount(12);
  await expect(page.getByRole("link", { name: "Besoins, exigences et opportunités du guichet" })).toHaveCount(12);
});

test("pages par public : appel à l'action principal et recherche filtrée", async ({ page }) => {
  const audiences: { path: string; cta: RegExp }[] = [
    { path: "/pme", cta: /Commencer le Parcours MPME/ },
    { path: "/entreprises", cta: /Déposer un verrou/ },
    { path: "/etudiants-chercheurs", cta: /^Candidater/ },
    { path: "/universites-laboratoires", cta: /Devenir encadreur/ },
    { path: "/investisseurs", cta: /Prendre rendez-vous/ },
  ];
  for (const { path, cta } of audiences) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 2, name: "Votre parcours", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: cta }).first()).toBeVisible();
    await expect(page.getByRole("form", { name: "Trouver un besoin d'acheteur" })).toBeVisible();
  }
});

test("page d'accueil inchangée : aucune entrée ajoutée", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Produire ici ce que nous achetons ailleurs." })).toBeVisible();
  await expect(page.getByRole("form", { name: "Trouver un besoin d'acheteur" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2, name: "Votre parcours", exact: true })).toHaveCount(0);
});

test("méthode du contenu local : cinq dimensions, sources, documents, menu et plan du site", async ({ page, request }) => {
  await page.goto("/methode-contenu-local");
  await expect(page.getByRole("heading", { level: 1, name: "Méthode du contenu local" })).toBeVisible();
  for (const d of ["valeur ajoutée", "emplois", "achats", "transfert de technologie", "conformité"]) {
    await expect(page.getByRole("heading", { level: 3, name: new RegExp(d, "i") })).toBeVisible();
  }
  await expect(page.getByText("IVP = (S + F + R + E) / CF ≥ 0,65", { exact: false })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "La part congolaise réelle" })).toBeVisible();
  await expect(page.locator("a[href*='GCL-GCE-2026-03']")).toHaveCount(1);
  await expect(page.locator("a[href*='GCL-ISF-2026-01']")).toHaveCount(1);
  await expect(page.locator("a[href*='GCL-IIAC-2026-01']")).toHaveCount(1);
  await expect(page.locator("body")).not.toContainText("—");
  const menu = page.getByRole("navigation", { name: "Menu principal" });
  await expect(menu.getByRole("link", { name: "Méthode du contenu local", includeHidden: true })).toHaveAttribute("href", "/methode-contenu-local");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/methode-contenu-local");
  expect(sitemap).toContain("/resultats");
});

test("résultats du Programme : période, méthode et limites, aucun montant ni zéro inventé", async ({ page, request }) => {
  await page.goto("/resultats");
  await expect(page.getByRole("heading", { level: 1, name: "Résultats du Programme" })).toBeVisible();
  const api = (await (await request.get("/api/v1/fiches/resultats")).json()).data;
  const cards = page.locator("[data-indicateur]");
  await expect(cards).toHaveCount(api.indicateurs.length);
  for (const indicator of api.indicateurs) {
    const card = page.locator(`[data-indicateur='${indicator.cle}']`);
    await expect(card).toContainText("Méthode :");
    await expect(card).toContainText("Limites :");
    expect(indicator.valeur).not.toBe(0);
    if (indicator.valeur === null) await expect(card).toContainText(/Données en cours de constitution|Publication à venir/);
  }
  await expect(page.locator("main")).not.toContainText(/\bUSD\b|\$|\bCDF\b/);
});

test("signaler une fiche : formulaire court, routage, liste de l'administration", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await page.goto("/guichets/gcl-mvcs");
  await page.getByTestId("fiche-gouvernance").getByRole("link", { name: "Signaler une fiche obsolète ou erronée" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Signaler une fiche obsolète ou erronée" })).toBeVisible();
  await expect(page.locator("#fiche-page")).toHaveValue("/guichets/gcl-mvcs");
  await page.getByRole("button", { name: "Envoyer le signalement" }).click();
  await expect(page.getByTestId("fiche-report-form").getByRole("alert")).toContainText("à corriger");
  await page.locator("#fiche-reason").selectOption("OBSOLETE");
  const text = `Période de l'appel à mettre à jour (E2E ${Date.now()}).`;
  await page.locator("#fiche-description").fill(text);
  await page.getByRole("button", { name: "Envoyer le signalement" }).click();
  const success = page.getByTestId("form-success");
  await expect(success).toBeVisible({ timeout: 60_000 });
  await expect(success).toContainText(/Responsable de suivi et validation du guichet GCL-MVCS|Incubateur Génération Contenu Local/);
  const reference = (await success.locator(".font-mono").textContent())?.trim() ?? "";
  expect(reference).toMatch(/^FCH-\d{4}-[0-9A-F]{6}$/);

  const admin = createArbitrageAccounts(["ADMIN"], "fiches")[0]!;
  const { context, page: adminPage } = await sessionFor(browser, admin);
  await adminPage.goto("/admin/signalements-fiches");
  await adminPage.getByLabel("Recherche").fill(reference);
  const item = adminPage.getByTestId("fiche-reports-list").getByRole("button", { name: new RegExp(reference) });
  await expect(item).toBeVisible();
  await item.click();
  await expect(adminPage.getByTestId("fiche-report-detail")).toContainText(text);
  await adminPage.getByRole("button", { name: "Fiche corrigée" }).click();
  await expect(adminPage.getByTestId("fiche-report-detail")).toContainText("Fiche corrigée");
  await context.close();
});

test("les nouvelles pages restent lisibles à 375, 768 et 1280 px", async ({ page }) => {
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    for (const path of ["/guichets/gcl-mvcs", "/methode-contenu-local", "/resultats", "/signaler-une-fiche?page=/guichets/gcl-mvcs"]) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} à ${viewport.width} px`).toBeLessThanOrEqual(1);
    }
  }
});
