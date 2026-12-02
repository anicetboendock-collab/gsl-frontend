import { test, expect } from "@playwright/test";
import { loginViaUi } from "../support/auth";
import { DEMO_PASSWORD, INTERNAL_OFFICERS, loginInternalOfficer } from "../support/internal";

/**
 * Responsable du suivi-évaluation et de l'organisation des jurys (dossier v3.1, Partie C, section 3),
 * sur les données de démonstration (`seed_demo`, core/demo/juries_seed.py) :
 * - connexion du responsable avec double authentification (TOTP du compte de démonstration) ;
 * - vue d'ensemble (calendrier, alertes), planification d'une session et composition du jury
 *   (vérification de la composition, ajout d'un membre par recherche) ;
 * - suivi-évaluation consolidé (cadre de résultats, coût par résultat, rapports) ;
 * - espace d'un membre de jury (Me Henriette Mukeba) : session passée au PV signé.
 * Les règles fines (conflits d'intérêts, retraits, PV en ajout seul, signature) sont couvertes par
 * les tests de l'API (backend/juries/tests).
 */

const OFFICER = INTERNAL_OFFICERS.jurys;
const MEMBER_EMAIL = "jury@gcl.demo.cd";

test.describe("Suivi-évaluation et organisation des jurys", () => {
  test("le responsable planifie une session et compose le jury", async ({ page }) => {
    await loginInternalOfficer(page, OFFICER.email, OFFICER.secret);
    await page.goto(OFFICER.home);
    await expect(page.getByRole("heading", { name: "Organisation des jurys" })).toBeVisible();
    await expect(page.getByTestId("sessions-calendar")).toBeVisible();
    await expect(page.getByText("(démonstration)").first()).toBeVisible();

    await page.goto("/suivi-jurys/sessions");
    const title = `Jury Spécial E2E ${Date.now()}`;
    // Le formulaire s'ouvre en modale à deux étapes (type et intitulé, puis date et lieu).
    await page.getByRole("button", { name: "Planifier une session" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Intitulé").fill(title);
    await dialog.getByRole("button", { name: "Suivant" }).click();
    await dialog.getByLabel("Date et heure").fill("2027-03-15T09:00");
    await dialog.getByLabel("Lieu").fill("Kinshasa, salle E2E");
    await dialog.getByRole("button", { name: "Planifier", exact: true }).click();
    await page.waitForURL(/\/suivi-jurys\/sessions\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.getByText(/Composition incomplète/).first()).toBeVisible();

    // Ajout d'un membre : modale à deux étapes (personne, puis collège).
    await page.getByRole("button", { name: "Ajouter un membre" }).click();
    const member = page.getByRole("dialog");
    await member.getByLabel("Rechercher une personne (nom ou e-mail)").fill("Mukeba");
    await member.getByRole("button", { name: /Henriette Mukeba/ }).click();
    await member.getByRole("button", { name: "Suivant" }).click();
    await member.getByLabel("Collège").selectOption("PROGRAMME");
    await member.getByRole("button", { name: "Ajouter au jury" }).click();
    await expect(page.getByTestId("member-row")).toHaveCount(1);
    await expect(page.getByTestId("member-row").first()).toContainText("Représentant du Programme");
    await expect(page.getByRole("button", { name: "Envoyer les convocations" })).toBeDisabled();
  });

  test("le suivi-évaluation consolidé affiche le cadre de résultats", async ({ page }) => {
    await loginInternalOfficer(page, OFFICER.email, OFFICER.secret);
    await page.goto("/suivi-jurys/suivi-evaluation");
    await expect(page.getByRole("heading", { name: "Suivi-évaluation consolidé" })).toBeVisible();
    await expect(page.getByText(/Cadre de résultats \d{4}/)).toBeVisible();
    await expect(page.getByText("Entreprises créées")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Coût par résultat" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Rapports d'activité" })).toBeVisible();
  });

  test("un membre retrouve sa session et le procès-verbal signé", async ({ page }) => {
    await loginViaUi(page, MEMBER_EMAIL, DEMO_PASSWORD);
    await page.goto("/espace-jury");
    await expect(page.getByRole("heading", { name: "Mes sessions de jury" })).toBeVisible();
    const past = page.getByRole("link", { name: /(sélection des candidatures|Bootcamp industriel NMVF).*\(démonstration\)/ });
    await past.first().click();
    await expect(page.getByText(/Vous siégez au titre du collège/)).toBeVisible();
    await expect(page.getByRole("heading", { name: /Procès-verbal PV-/ })).toBeVisible();
    await expect(page.getByText(/Vous avez signé le/)).toBeVisible();
  });

  test("l'espace des jurys est refusé sans double authentification côté API", async ({ request }) => {
    const response = await request.get("/api/v1/suivi-jurys/apercu");
    expect(response.status()).toBe(401);
  });
});
