import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { registerAndLogin } from "../support/auth";
import { newIsolatedSession } from "../support/context";

/**
 * Intégration du 6 novembre 2026 : téléchargements directs de la page À propos, page « Signer le Manifeste »,
 * vérification des documents de référence par numéro (QR code et code-barres) et protection des classeurs du
 * modèle économique. Prérequis : `python manage.py load_reference_documents` (ou `seed_demo`).
 */
const NOTE = "GCL_Note_technique_modele_economique_v2_nov2026.pdf";
const MANIFESTE = "GCL_Manifeste_Transformateurs_Pionniers_v2.pdf";
const sha256 = (name: string) => createHash("sha256").update(readFileSync(path.join("public", "telechargements", name))).digest("hex");

test.describe("À propos : téléchargements directs", () => {
  // Note COR, section 6 : le Manifeste ; la Note technique est publique depuis le 23 novembre 2026.
  test("le Manifeste et la Note technique se téléchargent sans inscription ; le lien « modèle économique » ouvre la Note", async ({ page }) => {
    await page.goto("/a-propos");
    const block = page.getByTestId("a-propos-telechargements");
    await expect(block.getByText("GCL-MAN-2026-01")).toBeVisible();
    await expect(block.getByText("GCL-NT-2026-01")).toBeVisible();
    await expect(block.getByText(/novembre 2026/).first()).toBeVisible();
    await expect(page.getByTestId("lien-modele-economique")).toHaveAttribute("href", `/telechargements/${NOTE}`);
    const note = await page.request.get(`/telechargements/${NOTE}`);
    expect(note.status()).toBe(200);
    expect(createHash("sha256").update(await note.body()).digest("hex")).toBe(sha256(NOTE));

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      block.getByRole("link", { name: "Le Manifeste des Transformateurs et Pionniers Industriels du Congo" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe(MANIFESTE);
    await expect(block.getByRole("link", { name: "Signer le Manifeste" })).toHaveAttribute("href", "/manifeste#signer");
  });
});

test.describe("Signer le Manifeste", () => {
  test("texte intégral, quatre serments, première signature permanente et compteur", async ({ page }) => {
    await page.goto("/manifeste");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Le Manifeste des Transformateurs et Pionniers Industriels du Congo");
    for (const oath of ["Le Serment de Propriété", "Le Serment Anti-Prête-Nom", "Le Serment de Compétence", "Le Serment de Solidarité"]) {
      await expect(page.getByTestId("manifeste-serments").getByRole("heading", { name: oath })).toBeVisible();
    }
    await expect(page.getByTestId("manifeste-premiere-signature")).toContainText("Henrys ZAWADI ZAGABE");
    await expect(page.getByTestId("manifeste-premiere-signature")).toContainText("Président du Conseil d'Administration");
    await expect(page.getByTestId("manifeste-compteur")).toContainText(/\d+ signatures? validées?/);
  });

  test("le menu principal mène à la page et le bouton ouvre un formulaire aux champs étiquetés", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Participer" }).click();
    await page.getByRole("link", { name: "Signer le Manifeste" }).click();
    await expect(page).toHaveURL(/\/manifeste$/);

    await page.locator("#signer").getByRole("button", { name: "Signer le Manifeste" }).click();
    for (const label of ["Nom et prénom", "Qualité ou fonction", "Catégorie", "Organisation", "Province", "Courriel", "Téléphone"]) {
      await expect(page.getByLabel(label, { exact: false }).first()).toBeVisible();
    }
    await expect(page.getByRole("link", { name: "Politique de confidentialité" })).toHaveAttribute("href", "/confidentialite");

    // Cases obligatoires : l'envoi sans elles affiche les erreurs.
    await page.getByRole("button", { name: "Envoyer ma signature" }).click();
    // `main` : l'annonceur de navigation de Next.js porte aussi le role « alert ».
    await expect(page.locator("main").getByRole("alert")).toBeVisible();
  });

  test("après envoi, l'absence de courriel de confirmation est annoncée et rien n'est publié", async ({ page }) => {
    const name = `Signataire E2E ${Date.now()}`;
    await page.goto("/manifeste#signer");
    await page.getByLabel("Nom et prénom").fill(name);
    await page.getByLabel("Qualité ou fonction").fill("Ingénieur");
    await page.getByLabel("Catégorie").selectOption("CITOYEN");
    await page.getByLabel("Province").selectOption("Kinshasa");
    await page.getByLabel("Courriel").fill(`e2e-${Date.now()}@example.cd`);
    await page.getByLabel("Téléphone").fill("+243 810 000 000");
    await page.getByLabel("J'accepte de tenir les quatre serments du Manifeste").check();
    await page.getByLabel("J'accepte que mon nom et ma qualité soient publiés").check();
    await page.getByLabel(/J'accepte la/).check();
    await page.getByRole("button", { name: "Envoyer ma signature" }).click();
    await expect(page.getByTestId("form-success")).toContainText("le courriel de confirmation ne vous parviendra pas");

    const res = await page.request.get("/api/v1/manifeste/signataires");
    const body = await res.text();
    expect(body).not.toContain(name);
    expect(body).not.toContain("example.cd");
  });
});

test.describe("Vérification des documents de référence", () => {
  test("QR code GCL-MAN-2026-01 : document en vigueur et empreinte du fichier authentique", async ({ page }) => {
    await page.goto("/verification?ref=GCL-MAN-2026-01");
    await expect(page.getByTestId("reference-result")).toBeVisible();
    await expect(page.getByTestId("reference-status")).toHaveText("En vigueur");
    await expect(page.getByTestId("reference-sha256")).toHaveText(sha256(MANIFESTE));
    await expect(page.getByRole("link", { name: MANIFESTE })).toHaveAttribute("href", `/telechargements/${MANIFESTE}`);
  });

  // Note technique publique depuis le 23 novembre 2026 ; la copie de la bibliotheque des partenaires reste protegee.
  test("QR code GCL-NT-2026-01 : en vigueur, empreinte affichée, fichier public", async ({ page }) => {
    await page.goto("/verification?ref=GCL-NT-2026-01");
    await expect(page.getByTestId("reference-status")).toHaveText("En vigueur");
    await expect(page.getByTestId("reference-sha256")).toHaveText(sha256(NOTE));
    await expect(page.getByTestId("reference-restricted")).toHaveCount(0);
    await expect(page.getByRole("link", { name: NOTE })).toHaveAttribute("href", `/telechargements/${NOTE}`);
    expect((await page.request.get("/api/v1/bibliotheque/code/note-technique-modele-economique/fichier")).status()).toBe(401);
  });

  test("saisie manuelle insensible à la casse et aux espaces ; numéro inconnu", async ({ page }) => {
    await page.goto("/verification");
    await page.getByLabel("Numéro du document").fill("  gcl-man-2026-01  ");
    await page.getByRole("button", { name: "Vérifier" }).click();
    await expect(page.getByTestId("reference-result")).toBeVisible();

    await page.goto("/verification?ref=GCL-XX-2026-99");
    await expect(page.getByTestId("reference-unknown")).toContainText("Document inconnu");
  });

  test("/verifier/<numéro> et le formulaire des attestations reconnaissent aussi les numéros", async ({ page }) => {
    await page.goto("/verifier/GCL-NT-2026-01");
    await expect(page.getByTestId("reference-result")).toBeVisible();
    await page.goto("/verifier");
    await page.getByLabel("Code de vérification").fill("gcl-nt-2026-01");
    await page.getByRole("button", { name: "Vérifier" }).click();
    await expect(page).toHaveURL(/\/verification\?ref=GCL-NT-2026-01$/);
  });
});

test.describe("Modèle économique : classeurs protégés", () => {
  test("aucun classeur sous /telechargements ; téléchargement refusé sans session", async ({ page }) => {
    for (const name of ["GCL_Modele_economique_simulation_interne_v2.xlsx", "GCL_Modele_economique_simulation_annexe_bailleurs_v2.xlsx"]) {
      expect((await page.request.get(`/telechargements/${name}`)).status()).toBe(404);
    }
    expect((await page.request.get("/api/v1/bibliotheque/code/modele-economique-interne/fichier")).status()).toBe(401);
    expect((await page.request.get("/api/v1/bibliotheque/code/modele-economique-bailleurs/fichier")).status()).toBe(401);
  });

  test("un investisseur (bailleur) voit « Documents du Programme » mais jamais la version interne", async ({ browser }) => {
    test.setTimeout(180_000);
    const investor = await newIsolatedSession(browser);
    await registerAndLogin(investor.page, "INVESTOR", "manifeste-bailleur");
    await investor.page.goto("/investisseur/documents-programme");
    await expect(investor.page.getByRole("heading", { level: 1, name: "Documents du Programme" })).toBeVisible();
    // Note GCL-SITE-2026-11-TRA : l'annexe chiffrée est réservée aux partenaires validés ; un investisseur
    // inscrit librement ne la télécharge pas.
    expect((await investor.page.request.get("/api/v1/bibliotheque/code/modele-economique-bailleurs/fichier")).status()).toBe(403);
    expect((await investor.page.request.get("/api/v1/bibliotheque/code/modele-economique-interne/fichier")).status()).toBe(403);
    await investor.page.goto("/economiste-en-chef");
    await expect(investor.page).toHaveURL(/\/investisseur$/);
    await investor.context.close();
  });
});
