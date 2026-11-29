import { test, expect } from "@playwright/test";
import { loginViaUi } from "../support/auth";
import { DEMO_PASSWORD, loginInternalOfficer } from "../support/internal";

/**
 * Registre GCL de la propriété réelle des PME (dossier v7.5, Partie F ; règlement GCL-RPR-2026-01), sur les données de
 * démonstration (`seed_demo`, core/demo/ownership_registry_seed.py, OWNERSHIP_REGISTRY_ENABLED=true) :
 * - la MPME en brouillon (Kanyama) reprend son assistant de déclaration en neuf étapes ; le code de signature SMS part
 *   au téléphone du représentant légal (section A) ; « Envoyer les liens manquants » disparaît quand tout est signé ;
 * - le donneur d'ordres sans double authentification voit l'écran d'activation commun de la plateforme ;
 * - la Cellule ouvre un dossier après la confirmation d'absence de lien ; le Responsable voit les décisions à valider ;
 * - un lien de consentement inconnu est refusé ; aucun écran ne présente le Registre comme un registre officiel.
 * Les règles fines (calcul de l'Annexe 4, boucles, consentements, procédure contradictoire, journal) sont couvertes
 * par les tests de l'API (backend/ownership_registry/tests).
 */

const AGENT = { email: "registre.agent@gcl.demo.cd", secret: "GCLDEMOREGISTREAGENTAAAAAAAAAAAA" };
const MANAGER = { email: "registre.responsable@gcl.demo.cd", secret: "GCLDEMOREGISTRERESPONSABLEAAAAAA" };
const FORBIDDEN = /registre (officiel|national)/i;

test.describe("Registre GCL de la propriété réelle", () => {
  test("la MPME reprend sa déclaration en brouillon", async ({ page }) => {
    await loginViaUi(page, "contact@kanyama-equipements.demo.cd", DEMO_PASSWORD);
    await page.goto("/tableau-de-bord/pme");
    await expect(page.getByTestId("ownership-registry-card")).toBeVisible();
    await page.goto("/tableau-de-bord/pme/propriete-reelle");
    await expect(page.getByRole("heading", { name: "Propriété réelle" })).toBeVisible();
    await page.getByRole("link", { name: "Reprendre ma déclaration" }).click();
    await page.waitForURL(/\/propriete-reelle\/declaration\/[0-9a-f-]{36}$/);
    await page.getByRole("button", { name: /2\. Entreprise/ }).click();
    await expect(page.getByLabel("Secteur au sens de l'Art. 22, Loi n° 26/018 (Annexe 5)")).toBeVisible();
    await page.getByRole("button", { name: /9\. Signatures/ }).click();
    await expect(page.getByTestId("registry-disclaimer")).toHaveText(/Calcul du Programme GCL, sans valeur d'appréciation administrative/);
    await expect(page.getByRole("button", { name: "Déposer ma déclaration" })).toBeDisabled();
    expect(await page.locator("body").innerText()).not.toMatch(FORBIDDEN);
    // « Envoyer les liens manquants » n'est proposé que s'il reste un consentement à signer.
    const consents = page.locator("div.rounded-2xl").filter({ has: page.locator("h3", { hasText: "Consentements des bénéficiaires effectifs" }) }).last();
    const rows = consents.locator("li");
    const signed = await rows.filter({ hasText: /Signé le/ }).count();
    const sendMissing = consents.getByRole("button", { name: "Envoyer les liens manquants" });
    if (signed === (await rows.count())) await expect(sendMissing).toHaveCount(0);
    else await expect(sendMissing).toBeVisible();
    // Le code SMS part au téléphone du représentant légal déclaré en section A (numéro fictif du seed, masqué).
    await expect(page.getByTestId("otp-destination-hint")).toHaveText(/SMS au •••000, téléphone du représentant légal déclaré à l'étape 2 \(section A\)/);
  });

  test("le donneur d'ordres sans double authentification est dirigé vers son activation", async ({ page }) => {
    await loginViaUi(page, "dg@mwinda-metals.demo.cd", DEMO_PASSWORD);
    await page.goto("/tableau-de-bord/donneur-ordre/propriete-reelle");
    const gate = page.getByText("Double authentification obligatoire");
    const search = page.locator("#do-search");
    await expect(gate.or(search)).toBeVisible();
    test.skip(await search.isVisible(), "MFA déjà activée pour ce compte (captures du guide déjà jouées)");
    await expect(page.getByText(/réservée aux comptes protégés par la double authentification/)).toBeVisible();
    // Écran commun de la plateforme : QR et clé de saisie manuelle (l'activation n'est pas confirmée ici).
    await page.getByRole("button", { name: "Activer la double authentification" }).click();
    await expect(page.getByAltText("Code QR de double authentification")).toBeVisible();
    await expect(page.getByTestId("mfa-setup-secret")).toHaveText(/^[A-Z2-7]{4}( [A-Z2-7]{1,4})+$/);
    await expect(page.getByLabel("Code à 6 chiffres")).toBeVisible();
  });

  test("l'agent confirme l'absence de lien avant d'ouvrir un dossier", async ({ page }) => {
    await loginInternalOfficer(page, AGENT.email, AGENT.secret);
    await page.goto("/registre");
    await expect(page.getByRole("heading", { name: /tableau de bord/ })).toBeVisible();
    await page.goto("/registre/dossiers");
    await page.getByRole("link", { name: "Transports Kayembe & Fils SARL" }).click();
    const confirm = page.getByRole("button", { name: /Je confirme l'absence de lien/ });
    if (await confirm.isVisible()) await confirm.click();
    await expect(page.getByRole("heading", { name: "Grille des signaux d'alerte (Annexe 3)" })).toBeVisible();
    await expect(page.getByText("Indicateurs de conformité du capital")).toBeVisible();
  });

  test("le Responsable voit la proposition de l'Annexe 4 à valider", async ({ page }) => {
    await loginInternalOfficer(page, MANAGER.email, MANAGER.secret);
    await page.goto("/registre");
    await expect(page.getByRole("heading", { name: "Décisions à valider" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Pêcheries du Lac Tumba (EXEMPLE) SARL" }).first()).toBeVisible();
    await page.goto("/registre/parametres");
    await expect(page.getByText("Forêt, pêche et élevage").first()).toBeVisible();
    await expect(page.getByText("seuil fixé par la législation sectorielle").first()).toBeVisible();
  });

  test("l'administration technique n'a pas accès au Registre", async ({ page }) => {
    await loginViaUi(page, process.env.SEED_ADMIN_EMAIL ?? "admin@gcl.cd", process.env.SEED_ADMIN_PASSWORD ?? "ChangeMoi!2026#Admin");
    await page.goto("/registre");
    await expect(page).not.toHaveURL(/\/registre$/);
  });

  test("un lien de consentement inconnu est refusé", async ({ page }) => {
    await page.goto("/consentement/lien-inconnu");
    // `main` : l'annonceur de navigation de Next.js porte aussi le role « alert ».
    await expect(page.locator("main").getByRole("alert")).toContainText("n'est plus valable");
    expect(await page.locator("body").innerText()).not.toMatch(FORBIDDEN);
  });
});
