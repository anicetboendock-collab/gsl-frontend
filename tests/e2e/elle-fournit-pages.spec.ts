import { test, expect } from "@playwright/test";
import { createArbitrageAccounts, sessionFor } from "../support/arbitrage-accounts";
import { uniqueEmail } from "../support/pdf";

/**
 * Pages publiques Elle Fournit (note GCL-SITE-2026-11-EF, phase 1) : /elle-fournit (annexe A), QR code de l'affiche
 * (?canal=AFF), compte à rebours, trois langues (FR / EN / 中文), /elle-fournit/partenaires (annexe B et formulaire
 * « Je deviens partenaire »), /elle-fournit/acheteurs (Engagements et demande acheteur), /elle-fournit/indice,
 * redirection /elle-fournit/candidature, lien depuis /agenda/elle-fournit-2027, puis suivi par l'administration
 * (statut, statistiques du canal AFF). La preuve de travail ALTCHA est résolue par le navigateur, comme en production.
 */

test("elle fournit: page, poster QR code, countdown, languages, no forbidden content", async ({ page }) => {
  const response = await page.goto("/elle-fournit?canal=AFF");
  expect(response?.status()).toBe(200);
  // Le paramètre du QR code n'est pas perdu (ni redirection ni réécriture).
  await expect(page).toHaveURL(/\/elle-fournit\?canal=AFF$/);
  await expect(page.getByRole("heading", { level: 1, name: "Elle Fournit" })).toBeVisible();
  await expect(page.getByText("Un projet de Génération Contenu Local")).toBeVisible();
  await expect(page.getByRole("link", { name: "Je dépose ma candidature" }).first()).toHaveAttribute("href", "/elle-fournit/candidature?canal=AFF");
  await expect(page.getByRole("link", { name: "Je suis acheteur", exact: true })).toHaveAttribute("href", "/elle-fournit/acheteurs");
  await expect(page.getByTestId("ef-countdown")).toBeVisible();
  await expect(page.getByRole("timer")).toContainText(/Clôture des candidatures dans \d+ jours?/);
  for (const heading of [
    "Votre parcours en huit étapes",
    "Qui peut participer ?",
    "Bootcamp Elle Fournit 2027",
    "Vous êtes acheteur ? Signez les Engagements Elle Fournit",
    "L'Indice Genre du Contenu Local",
    "Nos engagements",
    "Questions fréquentes",
    "Nous contacter",
  ]) {
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
  }
  // Contacts : téléphone et WhatsApp cliquables, réseaux sociaux, cellule d'écoute sans paramètre de suivi.
  const contacts = page.getByTestId("ef-contacts");
  await expect(contacts).toContainText("+243 829 990 005");
  await expect(contacts).toContainText("@generationcontenulocal");
  await expect(contacts.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute("href", "https://wa.me/243829990005");
  await expect(page.getByTestId("ef-ecoute").getByRole("link", { name: "0999 900 057" })).toHaveAttribute("href", "https://wa.me/243999900057");
  const body = await page.locator("main").innerText();
  expect(body).not.toMatch(/ellefournit@/i);
  expect(body).not.toContain("ARMP");
  expect(body).not.toMatch(/\bUSD\b|\$\s?\d/);
  // Aucune erreur d'hydratation (compte à rebours rendu côté serveur).
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.reload();
  await expect(page.getByTestId("ef-countdown")).toBeVisible();
  expect(errors.filter((e) => /hydrat|#418|#423|#425/i.test(e))).toEqual([]);

  // Sélecteur FR / EN / 中文, hreflang.
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", /\/en\/elle-fournit$/);
  await expect(page.locator('link[rel="alternate"][hreflang="zh-Hans"]')).toHaveAttribute("href", /\/zh\/elle-fournit$/);
  await page.getByTestId("ef-lang-switch").getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en\/elle-fournit$/);
  await expect(page.locator('[data-ef-lang="en"]')).toHaveAttribute("lang", "en");
  await expect(page.getByRole("link", { name: "I am applying" }).first()).toBeVisible();
  await page.getByTestId("ef-lang-switch").getByRole("link", { name: "中文" }).click();
  await expect(page).toHaveURL(/\/zh\/elle-fournit$/);
  await expect(page.locator('[data-ef-lang="zh"]')).toHaveAttribute("lang", "zh-Hans");
  await expect(page.getByRole("link", { name: "我要报名" }).first()).toBeVisible();

  // Indice : composantes et classes du classeur GCL-EF-CL-2026-01.
  await page.goto("/elle-fournit/indice");
  await expect(page.getByRole("heading", { level: 1, name: "L'Indice Genre du Contenu Local" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("1. Achats auprès d'entreprises de femmes");
  await expect(page.getByRole("main")).toContainText("75 et plus");
  await expect(page.getByRole("main")).toContainText("Première édition publique : le 30 juin 2028");

  // Candidature : redirection vers le formulaire connecté (connexion sans session).
  await page.goto("/elle-fournit/candidature");
  await expect(page).toHaveURL(/\/connexion\?next=%2Fcandidatures%2Felle-fournit-2027/);

  // L'adresse de l'agenda, déjà communiquée, reste en ligne et renvoie vers /elle-fournit.
  await page.goto("/agenda/elle-fournit-2027");
  await expect(page.getByTestId("lien-elle-fournit").getByRole("link")).toHaveAttribute("href", "/elle-fournit");

  // Menu principal et pied de page.
  await page.goto("/");
  await expect(page.locator("footer").getByRole("link", { name: "Elle Fournit", exact: true })).toHaveAttribute("href", "/elle-fournit");
});

test("elle fournit: partner and buyer requests, admin follow-up and AFF statistics", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const stamp = Date.now();
  const organization = `Banque E2E ${stamp}`;

  // Arrivée par le QR code de l'affiche, puis onglet « Devenir partenaire ».
  await page.goto("/elle-fournit?canal=AFF");
  await page.getByRole("navigation", { name: "Rubrique Elle Fournit" }).getByRole("link", { name: "Devenir partenaire" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Devenir partenaire d'Elle Fournit 2027" })).toBeVisible();
  // Formulaire en modale à trois étapes (Organisation, Contact, Demande).
  await page.getByTestId("ef-open-partner-form").click();
  const partnerDialog = page.getByRole("dialog", { name: "Je deviens partenaire" });
  const form = partnerDialog.getByTestId("ef-partner-form");
  const next = partnerDialog.getByRole("button", { name: "Suivant" });
  await next.click();
  await expect(form.getByRole("alert")).toContainText("à corriger");
  await expect(page.locator("#ef-organization")).toBeFocused();
  await page.locator("#ef-organization").fill(organization);
  await page.locator("#ef-sector").fill("Banque");
  await page.locator("#ef-organizationType").selectOption("PRIVEE");
  await next.click();
  await page.locator("#ef-contactName").fill("Kalala Mireille");
  await page.locator("#ef-contactFunction").fill("Directrice RSE");
  await page.locator("#ef-phone").fill("+243 812 000 000");
  await page.locator("#ef-email").fill(uniqueEmail("ef-partenaire"));
  await next.click();
  await page.getByLabel("Partenaire d'une activité (à préciser)").check();
  await page.locator("#ef-activity").selectOption("ACADEMIE");
  await page.getByRole("checkbox", { name: /J'accepte la Politique de confidentialité/ }).check();
  await partnerDialog.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(page.getByTestId("ef-form-success")).toContainText("Notre équipe vous contacte sous sept jours", { timeout: 30_000 });

  // Page acheteurs : Engagements et demande acheteur (inscription complète en phase 2).
  await page.goto("/elle-fournit/acheteurs");
  await expect(page.getByRole("heading", { level: 3, name: "Participer à l'Indice Genre du Contenu Local" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Les acheteurs participent au Bootcamp sur invitation.");
  await page.getByTestId("ef-open-buyer-form").click();
  const buyer = page.getByRole("dialog", { name: "Je suis acheteur, je veux participer" });
  const buyerNext = buyer.getByRole("button", { name: "Suivant" });
  await page.locator("#ef-organization").fill(`Minière E2E ${stamp}`);
  await page.locator("#ef-sector").fill("Mines");
  await expect(page.locator("#ef-organizationType option")).toHaveCount(3);
  await page.locator("#ef-organizationType").selectOption("PUBLIQUE");
  await buyerNext.click();
  await page.locator("#ef-contactName").fill("Ilunga Patrick");
  await page.locator("#ef-contactFunction").fill("Directeur des achats");
  await page.locator("#ef-phone").fill("+243 815 000 000");
  await page.locator("#ef-email").fill(uniqueEmail("ef-acheteur"));
  await buyerNext.click();
  await page.getByRole("checkbox", { name: /J'accepte la Politique de confidentialité/ }).check();
  await buyer.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(page.getByTestId("ef-form-success")).toContainText("Les acheteurs participent au Bootcamp sur invitation.", { timeout: 30_000 });

  // Administration : liste, filtre, statut ; statistiques du canal AFF.
  const [account] = createArbitrageAccounts(["ADMIN"], "ef");
  const admin = await sessionFor(browser, account!);
  await admin.page.goto("/admin/elle-fournit");
  await admin.page.locator("#ef-kind").selectOption("PARTENAIRE");
  const card = admin.page.getByRole("button", { name: new RegExp(organization) });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card).toContainText("Canal AFF");
  await card.click();
  // Le suivi se modifie dans une modale à deux étapes (Statut et convention, puis Publication et notes).
  await admin.page.getByRole("button", { name: "Modifier le suivi" }).click();
  const dialog = admin.page.getByRole("dialog", { name: "Suivi de la demande" });
  await dialog.getByRole("combobox", { name: "Statut", exact: true }).selectOption("CONTACTEE");
  await dialog.getByRole("button", { name: "Suivant" }).click();
  await dialog.getByRole("button", { name: "Enregistrer le suivi" }).click();
  await expect(admin.page.getByText("Suivi enregistré")).toBeVisible({ timeout: 10_000 });
  await admin.page.locator("#ef-status").selectOption("CONTACTEE");
  await expect(admin.page.getByRole("button", { name: new RegExp(organization) })).toContainText("Contactée");
  await admin.page.getByRole("tab", { name: "Canaux d'accès" }).click();
  await expect(admin.page.getByRole("rowheader", { name: /AFF · Affiche \(QR code\)/ })).toBeVisible();
  await admin.context.close();
});
