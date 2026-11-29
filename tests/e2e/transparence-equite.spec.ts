import { test, expect } from "@playwright/test";
import { createArbitrageAccounts, sessionFor } from "../support/arbitrage-accounts";
import { newIsolatedSession } from "../support/context";
import { financeSession } from "../support/finance";
import { registerAndLogin } from "../support/auth";

/**
 * Note GCL-SITE-2026-11-TRA (12 novembre 2026) : page « Transparence et équité » sans aucun montant du budget,
 * formulaire « Signaler une sollicitation suspecte » (anonyme possible, transmis à la Coordination Générale), budget et
 * documents chiffrés réservés à l'espace partenaire, rapport annuel sur /resultats, Cash-Flow Direct fermé jusqu'au
 * 31 décembre 2027. Rejouable : chaque passage crée son propre signalement (référence unique) et ses comptes.
 */

const BUDGET_FRAGMENTS = ["22,6", "8,21", "36,3 %", "70 %", "millions", "Budget prévisionnel", "susceptible d'ajustement"];
const RESTRICTED_FILES = [
  "Protocole_Transparence_Financiere_GCL_PTF-2026.pdf",
  "Synthese_Plan_Strategique_GCL_2027-2031_GCL-PS-2026-01-S.pdf",
  "Formulaire_Demande_Prefinancement_CashFlowDirect_PME_CFD-PME-2026.pdf",
];

test.describe("Transparence et équité (GCL-SITE-2026-11-TRA)", () => {
  test("texte de la note, dans l'ordre, sans aucun montant du budget", async ({ page }) => {
    await page.goto("/transparence");
    await expect(page.getByRole("heading", { level: 1, name: "Transparence et équité" })).toBeVisible();
    const headings = await page.locator("main h2").allTextContents();
    const order = [
      "Le Programme ne distribue pas d'argent sur demande",
      "À quoi servent les fonds confiés au Programme",
      "Comment l'argent est contrôlé",
      "Les garanties d'équité",
      "Attention aux escroqueries",
      "Ce que les donateurs et partenaires peuvent consulter",
      "Soutenir le Programme",
      "Contacts",
    ];
    const positions = order.map((title) => headings.findIndex((h) => h.includes(title)));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(positions[0]).toBe(0); // juste après le chapeau

    const main = page.locator("main");
    for (const fragment of BUDGET_FRAGMENTS) await expect(main).not.toContainText(fragment);
    await expect(main).not.toContainText("certification");
    await expect(main).not.toContainText(/\bPME\b/);
    await expect(main).toContainText("Chaque dollar confié au Programme Génération Contenu Local doit pouvoir être suivi.");
    await expect(main).toContainText("Nous remercions nos premiers donateurs, qui ont souhaité rester anonymes.");

    // Boutons de la note.
    await expect(main.getByRole("link", { name: "Voir les appels ouverts" })).toHaveAttribute("href", "/agenda");
    await expect(page.getByTestId("escroqueries")).toBeVisible();
    await expect(main.getByRole("link", { name: "Signaler une sollicitation suspecte" })).toHaveAttribute("href", "/transparence/signaler");
    await expect(main.getByRole("link", { name: "Accéder à l'espace partenaire" })).toHaveAttribute("href", /^\/connexion\?next=/);
    await expect(main.getByRole("link", { name: "Faire un don" })).toBeVisible();
    await expect(main.getByRole("link", { name: "Investir dans une MPME" })).toHaveAttribute("href", "/investisseurs");
    await expect(main.getByRole("link", { name: "Devenir partenaire" })).toBeVisible();
    await expect(main.locator("[data-contact='partenariats']")).toContainText("Monsieur Kevin NGUNZA, partenariats et dons");
    await expect(main.locator('a[href*="/telechargements/"]')).toHaveCount(0);

    // Métadonnées et textes de partage.
    const meta = await page.locator('head meta[name="description"], head meta[property^="og:"], head meta[name^="twitter:"]').evaluateAll(
      (nodes) => nodes.map((n) => n.getAttribute("content") ?? "").join(" "),
    );
    for (const fragment of BUDGET_FRAGMENTS) expect(meta).not.toContain(fragment);
  });

  test("documents chiffrés retirés du public et de /ressources", async ({ page }) => {
    for (const name of RESTRICTED_FILES) {
      expect((await page.request.get(`/telechargements/${name}`)).status(), name).toBe(404);
    }
    for (const code of ["protocole-transparence", "note-technique-modele-economique", "synthese-plan-strategique"]) {
      expect((await page.request.get(`/api/v1/bibliotheque/code/${code}/fichier`)).status(), code).toBe(401);
    }
    expect((await page.request.get("/api/v1/documents-du-programme/budget")).status()).toBe(401);
    // Note technique GCL-NT-2026-01 : publique depuis le 23 novembre 2026 (page /ressources/GCL-NT-2026-01).
    for (const code of ["PTF-GCL-2026", "GCL-PS-2026-01-S"]) {
      expect((await page.request.get(`/ressources/${code}`)).status(), code).toBe(404);
    }
    await page.goto("/ressources");
    const main = page.locator("main");
    for (const name of RESTRICTED_FILES) await expect(main.locator(`a[href$="${name}"]`)).toHaveCount(0);
    for (const fragment of BUDGET_FRAGMENTS) await expect(main).not.toContainText(fragment);
    const sitemap = await (await page.request.get("/sitemap.xml")).text();
    expect(sitemap).not.toContain("telechargements");
  });

  test("/resultats : emplacement du rapport annuel", async ({ page }) => {
    await page.goto("/resultats");
    await expect(page.getByTestId("rapport-annuel")).toContainText("Premier rapport publié après l'audit de l'exercice 2027");
  });

  test("Cash-Flow Direct : mention sur /pme et message exact sur /cash-flow-direct", async ({ page }) => {
    await page.goto("/pme");
    await expect(page.locator("main")).toContainText(
      "pour que vous n'ayez plus à attendre des mois d'être payé. Service disponible à partir du 31 décembre 2027.",
    );
    await page.goto("/cash-flow-direct");
    await expect(page.getByTestId("cfd-ferme-actions")).toHaveText(
      "Le service Cash-Flow Direct ouvrira le 31 décembre 2027. Vous serez informé dès son ouverture.",
    );
  });

  test("signalement anonyme avec capture d'écran, reçu par la Coordination Générale", async ({ page, browser }) => {
    test.setTimeout(180_000);
    const marker = `Numéro E2E ${Date.now()}`;
    await page.goto("/transparence");
    await page.locator("main").getByRole("link", { name: "Signaler une sollicitation suspecte" }).click();
    await expect(page).toHaveURL(/\/transparence\/signaler$/);
    // Le formulaire s'ouvre en modale à 3 étapes : Vous / La sollicitation / Pièce jointe.
    const dialog = page.getByRole("dialog", { name: "Signaler une sollicitation" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Étape 1 sur 3");
    // Signalement anonyme : nom et coordonnées facultatifs, on passe directement.
    await dialog.getByRole("button", { name: "Suivant" }).click();
    await expect(dialog).toContainText("Étape 2 sur 3");
    await dialog.getByLabel("Lieu").fill("Kinshasa, Limete");
    await dialog.getByLabel("Date").fill(new Date(Date.now() - 86_400_000).toISOString().slice(0, 10));
    await dialog.getByLabel("Description de la sollicitation").fill("On m'a demandé 20 dollars pour être sélectionné au bootcamp.");
    await dialog.getByLabel("Nom ou numéro utilisé par la personne").fill(marker);
    await dialog.getByRole("button", { name: "Suivant" }).click();
    await expect(dialog).toContainText("Étape 3 sur 3");
    // Capture d'écran : image PNG minimale (1 x 1 pixel).
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    await dialog.getByLabel("Pièce jointe (capture d'écran, photo)").setInputFiles({ name: "capture.png", mimeType: "image/png", buffer: png });
    // Anonyme : aucune case de consentement n'est demandée.
    await expect(dialog.locator("#consent")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Envoyer le signalement" }).click();
    await expect(dialog.getByTestId("form-success")).toContainText("Coordination Générale", { timeout: 30_000 });
    const reference = (await dialog.getByTestId("form-success").locator(".font-mono").textContent())?.trim();
    expect(reference).toMatch(/^SIG-\d{4}-[0-9A-F]{6}$/);

    const [account] = createArbitrageAccounts(["ADMIN"], "sollicitation");
    const admin = await sessionFor(browser, account!);
    await admin.page.goto("/admin/sollicitations");
    const card = admin.page.getByTestId("sollicitation-card").filter({ hasText: reference! });
    await expect(card).toBeVisible({ timeout: 15_000 });
    await card.getByRole("button").first().click();
    await expect(card).toContainText(marker);
    await expect(card).toContainText("Signalement anonyme");
    await expect(card.getByRole("button", { name: /^Pièce jointe :/ })).toBeVisible();
    await admin.context.close();
  });

  test("budget : réservé aux partenaires validés ; un compte libre ne le voit pas", async ({ browser }) => {
    test.setTimeout(180_000);
    const open = await newIsolatedSession(browser);
    await registerAndLogin(open.page, "INVESTOR", "tra-libre");
    await open.page.goto("/investisseur/documents-programme");
    await expect(open.page.getByTestId("budget-reserve")).toContainText("validé par la Coordination Générale");
    expect((await open.page.request.get("/api/v1/documents-du-programme/budget")).status()).toBe(403);
    await open.context.close();

    // Partenaire de démonstration rattaché à un partenaire financier (adhésion active, backend/core/demo/finance_seed.py).
    const partner = await financeSession(browser, "partnerLevel1");
    await partner.page.goto("/partenaire/documents-programme");
    const budget = partner.page.getByTestId("budget-programme");
    await expect(budget).toContainText("Budget prévisionnel 2027-2028");
    await expect(budget).toContainText("Plus de 70 %");
    await partner.context.close();
  });
});

