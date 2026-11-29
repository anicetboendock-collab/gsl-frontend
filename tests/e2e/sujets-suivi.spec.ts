import { expect, test, type Page } from "@playwright/test";
import { createArbitrageAccounts, djangoShell, sessionFor } from "../support/arbitrage-accounts";

/**
 * Module Sujets, lot 3b : tableau de suivi (export au format du fichier 7), indicateurs, campagnes d'invitation
 * (GCL-SPEC-VAL-2026-01 §7.2, §7.6, §9.4 ; GCL-SPEC-DASH-2026-01 §4.9 ; décision Q14 du 8 novembre 2026).
 * Prérequis : `manage.py seed_demo` (catalogue des 464 sujets importé) et `SUJETS_ENABLED=true`.
 * Écrit au lot 3b, non exécuté à ce stade (exécution à la recette du lot 4).
 */

const SUIVI = "/admin/sujets/suivi";
const CSV = [
  "email;organisation;nom;fonction;type;province",
  `achats-e2e-${Date.now()}@mines-exemple.cd;Société minière E2E;Jean Achats;Directeur des achats;ENTREPRISE;Lualaba`,
  "adresse-invalide;Organisation sans adresse;;;;",
].join("\n");

/** Jetons des liens reçus par courriel (signature déterministe : recalculés côté serveur pour le test). */
function liens(campagneNom: string): { jeton: string; desinscription: string } {
  const output = djangoShell(
    `
import json, os
from sujets import campagnes
from sujets.models import InvitationCampagne
inv = InvitationCampagne.objects.filter(campagne__nom=os.environ["NOM"]).order_by("cree_le").first()
print("E2E_LIENS=" + json.dumps({"jeton": campagnes.jeton(inv), "desinscription": campagnes.jeton_desinscription(inv.email_empreinte)}))
`,
    { NOM: campagneNom },
  );
  const line = output.split("\n").find((l) => l.startsWith("E2E_LIENS="));
  if (!line) throw new Error(`Jetons introuvables :\n${output}`);
  return JSON.parse(line.slice("E2E_LIENS=".length));
}

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test("tableau de suivi : filtres, synthèse du fichier 7, portefeuilles, indicateurs et exports", async ({ browser }) => {
  test.setTimeout(120_000);
  const [admin] = createArbitrageAccounts(["ADMIN"], "sujets-suivi");
  const { page } = await sessionFor(browser, admin!);

  await page.goto("/admin");
  await page.getByRole("link", { name: "Sujets : tableau de suivi" }).first().click();
  await expect(page).toHaveURL(new RegExp(`${SUIVI}$`));
  await expect(page.getByTestId("suivi-total")).toContainText("464 sujet(s)");

  // Filtres : guichet, statut (colonne M).
  await page.getByLabel("Guichet").selectOption("TRANSVERSAL");
  await expect(page.getByTestId("suivi-total")).toContainText("40 sujet(s)");
  await page.getByLabel("Statut de validation").selectOption("A_VALIDER");
  await expect(page.getByTestId("suivi-total")).toContainText("40 sujet(s)");

  // Détail d'une ligne : colonnes A à T, observations enregistrées.
  const ligne = page.getByTestId("suivi-lignes").locator("li").first();
  await ligne.getByRole("button").click();
  await expect(ligne).toContainText("Acheteurs à consulter");
  await ligne.getByLabel("Observations").fill("Relancer la fédération des transitaires.");
  await ligne.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Observations enregistrées")).toBeVisible();

  // Export au format du fichier 7 (Excel) et CSV.
  const [xlsx] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exporter en Excel" }).click()]);
  expect(xlsx.suggestedFilename()).toMatch(/^Tableau_Suivi_Validation_Cahiers_des_Charges_GCL_.*\.xlsx$/);
  const [csv] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exporter en CSV" }).click()]);
  expect(csv.suggestedFilename()).toMatch(/\.csv$/);

  // Synthèse (feuille « Synthèse »), portefeuilles par responsable, indicateurs.
  await page.getByLabel("Guichet").selectOption("");
  await page.getByLabel("Statut de validation").selectOption("");
  await page.getByRole("tab", { name: "Synthèse" }).click();
  await expect(page.getByTestId("synthese-guichets")).toContainText("MVCS");
  await expect(page.getByTestId("synthese-statuts")).toContainText("Validé par le Programme");
  await page.getByRole("tab", { name: "Par responsable" }).click();
  await expect(page.getByTestId("suivi-portefeuilles")).toBeVisible();
  await page.getByRole("tab", { name: "Indicateurs" }).click();
  await expect(page.getByTestId("suivi-indicateurs")).toContainText("Taux de réponse des invitations");

  // Aucun tiret long dans les textes affichés.
  expect(await page.locator("main").innerText()).not.toContain("—");

  // Responsive : 375, 768 et 1280 px sans défilement horizontal de la page.
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.getByRole("tab", { name: "Tableau de suivi" }).click();
    await expect(page.getByTestId("suivi-lignes")).toBeVisible();
    await noHorizontalOverflow(page);
  }
});

/**
 * Sujet cible d'une campagne : publie, « à valider », sans validation (campagnes : sujets a valider seulement).
 * Pris en fin de liste pour ne pas croiser sujets-validation.spec.ts, qui prend le premier libre.
 */
function sujetCampagne(): string {
  const output = djangoShell(
    [
      "from sujets.models import Sujet",
      'qs = Sujet.objects.filter(publie=True, hors_ligne=False, statut="A_VALIDER", code__startswith="MPE-MIN", validations__isnull=True)',
      'print("E2E_CODE=" + str(qs.order_by("-code").values_list("code", flat=True).first()))',
    ].join("\n"),
  );
  const line = output.split("\n").find((l) => l.startsWith("E2E_CODE="));
  if (!line || line.endsWith("None")) throw new Error(`Aucun sujet a valider :\n${output}`);
  return line.slice("E2E_CODE=".length).trim();
}

test("campagne : import avec base légale, envoi, lien personnel à usage unique, désinscription", async ({ browser }) => {
  const code = sujetCampagne();
  test.setTimeout(180_000);
  const [admin, company] = createArbitrageAccounts(["ADMIN", "COMPANY"], "sujets-campagne");
  const { page } = await sessionFor(browser, admin!);
  const nom = `Campagne E2E ${Date.now()}`;

  await page.goto(`${SUIVI}/campagnes`);
  const form = page.getByTestId("campagne-form");
  await form.getByLabel("Nom de la campagne").fill(nom);
  await form.getByLabel("Fichier des contacts (CSV)").setInputFiles({ name: "contacts.csv", mimeType: "text/csv", buffer: Buffer.from(CSV) });
  // Base légale obligatoire : refus tant qu'elle n'est pas déclarée.
  await form.getByLabel("Origine du fichier").fill("Annuaire professionnel E2E");
  await form.getByLabel("Justification (Loi n° 20/017)").fill("Contacts achats publiés par les entreprises dans l'annuaire de la FEC.");
  await form.getByLabel("Sujets ciblés (codes)").fill(code);
  // Champ obligatoire : le navigateur refuse l'envoi tant que la base legale n'est pas choisie (le serveur la refuse aussi).
  await form.getByRole("button", { name: "Importer et préparer" }).click();
  expect(await form.getByLabel("Base légale du traitement").evaluate((el) => (el as HTMLSelectElement).validity.valueMissing)).toBe(true);
  await form.getByLabel("Base légale du traitement").selectOption("INTERET_LEGITIME");
  await form.getByRole("button", { name: "Importer et préparer" }).click();

  await expect(page.getByTestId("campagne-detail")).toContainText(nom);
  await expect(page.getByTestId("campagne-detail")).toContainText("1 ligne(s) écartée(s)");
  await expect(page.getByTestId("campagne-destinataires")).toContainText("a***@mines-exemple.cd");
  await expect(page.getByTestId("campagne-destinataires")).not.toContainText("Jean Achats");
  await page.getByRole("button", { name: "Lancer l'envoi" }).click();
  await expect(page.getByText("Envoi lancé")).toBeVisible();

  const { jeton, desinscription } = liens(nom);

  // Lien personnel ouvert sans session : sujets proposés, connexion ou création de compte.
  const anonymous = await browser.newContext();
  const visitor = await anonymous.newPage();
  await visitor.goto(`/campagnes-sujets/${jeton}`);
  await expect(visitor.getByTestId("campagne-invitation")).toContainText(code);
  await expect(visitor.getByRole("link", { name: "Créer un compte donneur d'ordre" })).toBeVisible();

  // Compte entreprise : le lien est rattaché une seule fois, puis la rubrique « Sujets à valider ».
  const { page: companyPage } = await sessionFor(browser, company!);
  await companyPage.goto(`/campagnes-sujets/${jeton}`);
  await companyPage.getByRole("button", { name: "Valider en ligne" }).click();
  await expect(companyPage).toHaveURL(/\/entreprise\/sujets/);
  await companyPage.goto(`/campagnes-sujets/${jeton}`);
  await expect(companyPage.getByText("Lien inactif")).toBeVisible();

  // Désinscription en un clic, définitive.
  await visitor.goto(`/campagnes-sujets/desinscription/${desinscription}`);
  await expect(visitor.getByTestId("desinscription-confirmee")).toContainText("Vous êtes désinscrit");
  await anonymous.close();
});

test("tableau de suivi refusé hors personnel interne (contrôle serveur)", async ({ browser }) => {
  const [jury] = createArbitrageAccounts(["JURY"], "sujets-suivi-refus");
  const { page } = await sessionFor(browser, jury!);
  const response = await page.request.get("/api/v1/admin/sujets-suivi");
  expect(response.status()).toBe(403);
  const exportResponse = await page.request.get("/api/v1/admin/sujets-suivi/export/xlsx");
  expect(exportResponse.status()).toBe(403);
});
