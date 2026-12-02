import { test, expect } from "@playwright/test";
import { createArbitrageAccounts, sessionFor } from "../support/arbitrage-accounts";
import { INTERNAL_OFFICERS, loginInternalOfficer } from "../support/internal";
import { makeValidPdf } from "../support/pdf";

/**
 * Candidature en ligne Elle Fournit 2027 : formulaire en huit étapes (note GCL-SITE-2026-11-EF, chapitre 2).
 *
 * Prérequis : serveur de développement avec ELLE_FOURNIT_FORCE_OPEN vrai (valeur par défaut quand DJANGO_DEBUG est vrai),
 * puisque la période réelle s'ouvre le 20 novembre 2026 à 00 h 00, heure de Kinshasa. Chaque passage crée de nouveaux
 * comptes MPME et des téléphones, courriels et numéros uniques : la spec est rejouable (contrôle des doublons).
 */

const FORM = "/candidatures/elle-fournit-2027";
const API = "/api/v1/elle-fournit/2027";

function answers(stamp: string) {
  const digits = stamp.slice(-9);
  return {
    nom: "Kabedi Ngalula",
    prenom: `Esther ${stamp}`,
    date_naissance: "1998-04-12",
    sexe: "FEMININ",
    nationalite: "CONGOLAISE",
    telephone: `+243 ${digits}`,
    email: `ef-${stamp}@exemple.cd`,
    province_residence: "Kinshasa",
    ville_residence: "Kinshasa",
    nom_entreprise: `Couture Ngalula ${stamp}`,
    forme_juridique: "PROJET",
    secteur: "TEXTILE_EPI",
    produits_services: "Uniformes de travail sur mesure.",
    zone_rurale: true,
    participation_complete: "OUI",
    decl_travail_enfants: true,
    decl_exactitude: true,
    decl_donnees: true,
    decl_verification: true,
    decl_gratuite: true,
    fait_a: "Kinshasa",
    signature: `Esther Kabedi Ngalula ${stamp}`,
  };
}

test.describe("Candidature Elle Fournit 2027", () => {
  test("un visiteur non connecté est conduit à la connexion, avec retour au formulaire", async ({ page }) => {
    await page.goto(FORM);
    await page.waitForURL((url) => url.pathname === "/connexion");
    expect(new URL(page.url()).searchParams.get("next")).toBe(FORM);
    const signup = page.getByRole("link", { name: "Rejoindre le programme" });
    await expect(signup).toHaveAttribute("href", `/inscription?next=${encodeURIComponent(FORM)}`);
  });

  test("les routes de la candidate exigent une session", async ({ request }) => {
    expect((await request.get(API)).status()).toBe(401);
    expect((await request.post(`${API}/candidature/valider`)).status()).toBe(401);
  });

  test("huit étapes, document, soumission EF27, modification après soumission, puis consultation par l'équipe", async ({ browser }) => {
    const stamp = `${Date.now()}`;
    const candidate = createArbitrageAccounts(["SME"], "elle-fournit")[0]!;
    const { context, page } = await sessionFor(browser, candidate);

    await page.goto(FORM);
    await expect(page.getByRole("heading", { level: 1, name: "Candidature au Bootcamp Elle Fournit 2027" })).toBeVisible();
    await expect(page.getByTestId("elle-fournit-form")).toBeVisible();
    await expect(page.getByTestId("elle-fournit-steps").getByRole("button")).toHaveCount(8);
    await expect(page.getByRole("link", { name: "politique de confidentialité" })).toHaveAttribute("href", "/confidentialite");

    // Le formulaire s'ouvre en modale. Étape 1 : catégorie B, puis « Suivant » enregistre et mène à l'étape 2.
    await page.getByRole("radio", { name: /Catégorie B/ }).check();
    await page.getByRole("button", { name: "Suivant" }).click();
    await expect(page.getByText("Étape 2 sur 8")).toBeVisible();
    await expect(page.getByText(/de 18 à 35 ans au 8 mars 2027/)).toBeVisible();

    // Étape 7 : « les deux » reste proposé, avec le message transport et hébergement.
    await page.getByTestId("elle-fournit-steps").getByRole("button", { name: /Bootcamp/ }).click();
    await page.getByRole("radio", { name: "Les deux" }).check();
    await expect(page.getByText(/transport et d’hébergement des candidates venant d’autres provinces/)).toBeVisible();
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();

    // Étape 8 : soumission refusée tant que le dossier est incomplet.
    await page.getByTestId("elle-fournit-steps").getByRole("button", { name: /Engagements/ }).click();
    await page.getByRole("button", { name: "Soumettre ma candidature" }).click();
    await page.getByRole("button", { name: "Confirmer la soumission" }).click();
    await expect(page.getByTestId("elle-fournit-issues")).toContainText("Document manquant");

    // Réponses des étapes 2 à 8 par l'API (même contrat que le formulaire), puis rechargement.
    const saved = await page.request.patch(`${API}/candidature`, { data: { category: "B", edition: "LES_DEUX", answers: answers(stamp) } });
    expect(saved.status()).toBe(200);
    await page.reload();
    await page.getByTestId("elle-fournit-steps").getByRole("button", { name: /Entreprise/ }).click();
    await expect(page.locator("#nom_entreprise")).toHaveValue(`Couture Ngalula ${stamp}`);

    // Étape 5 : pièce d'identité en PDF par l'interface.
    await page.getByTestId("elle-fournit-steps").getByRole("button", { name: /Documents/ }).click();
    const pdf = await makeValidPdf("Pièce Elle Fournit");
    await page.locator('input[type=file][data-slot="IDENTITE"]').setInputFiles({ name: "IDENTITE.pdf", mimeType: "application/pdf", buffer: pdf });
    await expect(page.getByText("IDENTITE.pdf")).toBeVisible();

    await page.getByTestId("elle-fournit-steps").getByRole("button", { name: /Engagements/ }).click();
    await page.getByRole("button", { name: "Soumettre ma candidature" }).click();
    await page.getByRole("button", { name: "Confirmer la soumission" }).click();
    await expect(page.getByTestId("elle-fournit-submitted")).toBeVisible();
    const reference = (await page.getByTestId("elle-fournit-reference").innerText()).trim();
    expect(reference).toMatch(/^EF27-\d{6}$/);

    // Modification possible jusqu'à la clôture ; un second dépôt est refusé.
    const again = await page.request.patch(`${API}/candidature`, { data: { answers: { amenagement: "Accès de plain-pied" } } });
    expect(again.status()).toBe(200);
    expect((await page.request.post(`${API}/candidature/valider`)).status()).toBe(409);
    // La candidate n'a pas accès à la vue de l'équipe.
    expect((await page.request.get("/api/v1/comite/elle-fournit/2027/candidatures")).status()).toBe(403);
    await context.close();

    // Équipe de sélection (responsable des jurys, double authentification) : liste filtrée, dossier, statut.
    const officerContext = await browser.newContext();
    const officerPage = await officerContext.newPage();
    const officer = INTERNAL_OFFICERS.jurys;
    await loginInternalOfficer(officerPage, officer.email, officer.secret);
    await officerPage.goto("/suivi-jurys/elle-fournit");
    await expect(officerPage.getByRole("heading", { level: 1, name: "Bootcamp Elle Fournit 2027 : candidatures" })).toBeVisible();
    await expect(officerPage.getByTestId("elle-fournit-site-counter")).toBeVisible();
    await officerPage.getByLabel("Catégorie").selectOption("B");
    await officerPage.getByLabel("Recherche").fill(reference);
    const row = officerPage.getByTestId("elle-fournit-committee-table").getByRole("row").filter({ hasText: reference });
    await expect(row).toBeVisible();
    await row.click();
    const detail = officerPage.getByTestId("elle-fournit-committee-detail");
    await expect(detail).toContainText(`Couture Ngalula ${stamp}`);
    await expect(detail).toContainText("Pièce d’identité de la candidate");
    await expect(detail).toContainText("Accès de plain-pied");
    // Le changement de statut se fait en modale.
    await officerPage.getByRole("button", { name: "Changer le statut" }).click();
    await officerPage.getByLabel("Nouveau statut").selectOption("ELIGIBLE");
    await officerPage.getByLabel("Motif (obligatoire)").fill("Contrôle des pièces effectué");
    await officerPage.getByRole("button", { name: "Enregistrer le statut" }).click();
    await expect(officerPage.getByTestId("elle-fournit-history")).toContainText("Éligible");
    await officerContext.close();
  });
});
