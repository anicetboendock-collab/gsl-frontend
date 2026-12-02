import { expect, test } from "@playwright/test";
import { loginViaUi } from "../support/auth";
import { DEMO_PASSWORD, loginInternalOfficer } from "../support/internal";

/**
 * Foi et Prospérité, note GCL-SITE-2026-11-COR (sections 4 et 5) : choix du volet avant l'inscription (4.1), devise
 * sans mention « à valider » (4.2), rubriques financement, levées 2027, Conférence 2027 et Prix du Bon Berger (4.3),
 * désignation du responsable religieux (TDR du Prix 5.3) et entrées de l'agenda.
 *
 * Rejouable : le fidèle de démonstration (`seed_demo`, confirmé par la Paroisse Saint-Paul) ne désigne qu'une fois ;
 * au second passage, la page affiche la désignation déjà faite.
 */
const FIDELE = "fidele.dcl@gcl.demo.cd";
const PASTEUR = "pasteur.dcl@gcl.demo.cd";
// Compte interne FICTIF (backend/core/demo/dcl_seed.py, DEMO_TOTP_SECRETS) : double authentification obligatoire.
const JURY = { email: "jury.dcl@gcl.demo.cd", secret: "GCLDEMOJURYFOIPROSPERITEAAAAAAAA" };

test("page publique : devise sans mention, rubriques de la note 4.3, appel et affiche", async ({ page }) => {
  await page.goto("/foi-et-prosperite");
  const main = page.locator("main");
  await expect(main.getByText("Pour tous les croyants : la foi au lieu de culte, le travail toute la semaine")).toBeVisible();
  await expect(main).not.toContainText("devise à valider");
  await expect(main).not.toContainText("Point à valider");
  for (const title of ["Comment fonctionne le financement ?", "Les levées de fonds 2027", "La Conférence Foi et Prospérité 2027", "Le Prix du Bon Berger"]) {
    await expect(main.getByRole("heading", { level: 2, name: title })).toBeVisible();
  }
  for (const title of ["Fidèles : désignez votre responsable religieux", "Responsables religieux : pas de campagne"]) {
    await expect(main.getByRole("heading", { level: 3, name: title })).toBeVisible();
  }
  const table = main.locator("#levees-de-fonds-2027 table");
  await expect(table.getByRole("row")).toHaveCount(5);
  await expect(table).toContainText("19 décembre 2027");
  await expect(table).toContainText("17 décembre 2027");
  await expect(table).toContainText("18 décembre 2027");
  await expect(main.getByText("Il ne comporte aucune récompense en argent.")).toBeVisible();

  const appel = main.getByRole("link", { name: "Télécharger l'appel à candidatures (PDF)" });
  await expect(appel).toHaveAttribute("href", "/telechargements/Appel_a_candidatures_Conference_Foi_et_Prosperite_2027.pdf");
  expect((await page.request.get("/telechargements/Appel_a_candidatures_Conference_Foi_et_Prosperite_2027.pdf")).status()).toBe(200);
  const affiche = main.locator('[data-poster="conference-foi-et-prosperite-2027"] img');
  await expect(affiche).toBeVisible();
  expect((await page.request.get((await affiche.getAttribute("src"))!)).status()).toBe(200);
  // Le TDR du Prix n'est jamais publié.
  expect((await page.request.get("/telechargements/TDR_Prix_du_Bon_Berger_du_Contenu_Local.pdf")).status()).toBe(404);
});

test("4.1 : choix du volet avant l'inscription, pour le fidèle et pour la communauté", async ({ page }) => {
  const cases = [
    { button: "Je suis fidèle, je m'inscris", suffix: "inscription", select: "#dcl-tradition" },
    { button: "Je représente une communauté", suffix: "inscrire-ma-communaute", select: "#c-trad" },
  ];
  for (const { button, suffix, select } of cases) {
    await page.goto("/foi-et-prosperite");
    await page.locator("main").getByRole("link", { name: button }).click();
    await expect(page).toHaveURL(new RegExp(`/foi-et-prosperite/${suffix}$`));
    const choices = page.locator("main [data-volet]");
    await expect(choices).toHaveCount(3);
    await expect(choices.nth(0)).toContainText("(Églises qui célèbrent le dimanche)");
    await expect(choices.nth(1)).toContainText("(mosquées)");
    await expect(choices.nth(2)).toContainText("(communautés adventistes)");
    await choices.filter({ hasText: "Vendredi du Contenu Local" }).click();
    await expect(page).toHaveURL(new RegExp(`/foi-et-prosperite/vendredi-du-contenu-local/${suffix}$`));
    // Le formulaire s'ouvre en modale sur le volet choisi : il est enregistré avec l'inscription.
    await expect(page.getByRole("dialog", { name: /^Inscription/ })).toBeVisible();
    await expect(page.locator(select)).toHaveValue("MUSULMAN_VENDREDI");
  }
});

test("bouton « Désigner mon responsable religieux » : connexion requise", async ({ page }) => {
  await page.goto("/foi-et-prosperite");
  await page.locator("main").getByRole("link", { name: "Désigner mon responsable religieux" }).click();
  await expect(page).toHaveURL(/\/connexion\?next=%2Ffoi-et-prosperite%2Fespace%2Fdesignation/);
});

test("désignation par le fidèle confirmé, une seule fois ; le responsable ne voit rien avant la clôture", async ({ page }) => {
  await loginViaUi(page, FIDELE, DEMO_PASSWORD, "/foi-et-prosperite/espace");
  await page.goto("/foi-et-prosperite/espace/designation");
  await expect(page.getByRole("heading", { name: "Désigner mon responsable religieux" })).toBeVisible();
  const dialog = page.getByRole("dialog", { name: "Ma désignation" });
  await expect(dialog.or(page.getByTestId("designation-faite"))).toBeVisible();
  if (await dialog.isVisible()) {
    const form = dialog.getByRole("form", { name: "Désignation du responsable religieux" });
    await expect(page.getByLabel(/Votre responsable religieux vous a-t-il encouragé/)).toBeVisible();
    const fields = form.getByRole("textbox");
    await expect(fields).toHaveCount(3);
    await fields.nth(0).fill("Il m'a encouragé à m'inscrire après le culte.");
    await fields.nth(1).fill("Oui, il a relayé le rendez-vous mensuel.");
    // Les trois réponses sont obligatoires : « Suivant » reste sur l'étape.
    await dialog.getByRole("button", { name: "Suivant" }).click();
    await expect(form.getByRole("alert")).toBeVisible();
    await fields.nth(2).fill("J'ai ouvert mon atelier.");
    await dialog.getByRole("button", { name: "Suivant" }).click();
    await dialog.getByRole("button", { name: "Envoyer ma désignation" }).click();
  }
  await expect(page.getByTestId("designation-faite")).toBeVisible();
  // Une seconde désignation est refusée par le serveur.
  const again = await page.request.post("/api/v1/dcl/moi/designation-bon-berger", {
    data: { responsableId: "00000000-0000-0000-0000-000000000000", reponses: ["a", "b", "c"] },
  });
  expect([403, 409]).toContain(again.status());

  await page.context().clearCookies();
  await loginViaUi(page, PASTEUR, DEMO_PASSWORD, "/foi-et-prosperite/communaute");
  await page.locator("main").getByRole("link", { name: /Saint-Paul/ }).first().click();
  await expect(page.getByTestId("designations-bon-berger")).toContainText("sera visible après la clôture");
  expect((await page.request.get("/api/v1/dcl/prix-bon-berger/2027/temoignages")).status()).toBe(403);
});

test("Comité du Prix : témoignages sans leurs auteurs", async ({ page }) => {
  await loginInternalOfficer(page, JURY.email, JURY.secret);
  await page.goto("/foi-et-prosperite/jury/temoignages");
  await expect(page.getByRole("heading", { name: "Témoignages des fidèles" })).toBeVisible();
  await expect(page.locator("main")).not.toContainText(FIDELE);
});

test("agenda : entrées Foi et Prospérité, sans date de lancement officiel", async ({ page }) => {
  await page.goto("/agenda");
  const main = page.locator("main");
  await expect(main.getByText("Conférence Foi et Prospérité 2027").first()).toBeVisible();
  await expect(main.getByText("Du 22 au 25 novembre 2027").first()).toBeVisible();
  await expect(main.getByText("Clôture des candidatures pour la Conférence, toutes catégories")).toBeVisible();
  await expect(main.getByText(/Clôture des désignations des responsables religieux par les fidèles/)).toBeVisible();
  await expect(main.getByText("Levées de fonds Foi et Prospérité 2027")).toBeVisible();
  // Ni date du lancement officiel du Programme, ni lancement sectoriel du 19 décembre 2026 (en attente).
  await expect(main).not.toContainText(/Lancement officiel de Génération Contenu Local|lancement sectoriel/i);
});
