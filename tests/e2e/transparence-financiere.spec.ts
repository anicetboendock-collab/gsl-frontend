import { test, expect } from "@playwright/test";
import { BASE_URL } from "../support/context";
import { financeSession } from "../support/finance";

/**
 * Transparence financiere (dossier v3.1, Partie E, recette §8) sur les donnees de demonstration
 * EXEMPLE (`seed_demo`, backend/core/demo/finance_seed.py) :
 * - un partenaire de niveau 1 ne voit que la synthese, un partenaire de niveau 2 le detail par
 *   ligne et la liste des operations ; aucun ne voit les fonds d'un autre partenaire ;
 * - le systeme refuse a un meme utilisateur deux etapes de la meme depense ;
 * - le chef de projet ne voit que son projet.
 */

test.describe("Transparence financière", () => {
  test("les routes financières exigent une session", async ({ request }) => {
    expect((await request.get("/api/v1/finances/tableau-de-bord")).status()).toBe(401);
    expect((await request.get("/api/v1/partenaire/transparence")).status()).toBe(401);
  });

  test("partenaire niveau 1 (synthèse) et niveau 2 (détail) : chacun ne voit que ses fonds", async ({ browser }) => {
    const level1 = await financeSession(browser, "partnerLevel1");
    await level1.page.goto("/partenaire/transparence");
    await expect(level1.page.getByRole("heading", { level: 1, name: "Réseau de transparence" })).toBeVisible();
    await expect(level1.page.getByText("Dernière mise à jour")).toBeVisible();
    await expect(level1.page.getByText("Budget prévu et réalisé par rubrique")).toBeVisible();
    await expect(level1.page.getByText("Liste des opérations")).toHaveCount(0);
    await expect(level1.page.getByText("Détail par ligne budgétaire")).toHaveCount(0);
    const api1 = (await (await level1.page.request.get(`${BASE_URL}/api/v1/partenaire/transparence`)).json()).data;
    expect(api1.level).toBe(1);
    expect(api1.operations).toBeUndefined();

    const level2 = await financeSession(browser, "partnerLevel2");
    await level2.page.goto("/partenaire/transparence");
    await expect(level2.page.getByText("Liste des opérations")).toBeVisible();
    await expect(level2.page.getByText("Détail par ligne budgétaire")).toBeVisible();
    await expect(level2.page.getByText(/opération\(s\) agrégée\(s\)/).first()).toBeVisible();
    const api2 = (await (await level2.page.request.get(`${BASE_URL}/api/v1/partenaire/transparence`)).json()).data;
    expect(api2.level).toBe(2);
    expect(api2.convention.reference).not.toBe(api1.convention.reference);
    // Le partenaire 2 ne peut pas lire la convention du partenaire 1.
    const foreign = await level2.page.request.get(`${BASE_URL}/api/v1/partenaire/transparence?convention=${api1.convention.id}`);
    expect(foreign.status()).toBe(404);
    const xlsx = await level2.page.request.get(`${BASE_URL}/api/v1/partenaire/transparence/export?fichier=xlsx`);
    expect(xlsx.status()).toBe(200);
    await Promise.all([level1.context.close(), level2.context.close()]);
  });

  test("séparation des tâches : l'engageur ne peut pas valider sa propre dépense", async ({ browser }) => {
    test.setTimeout(240_000); // trois connexions avec double authentification, limitees en debit
    const pm = await financeSession(browser, "pm1");
    const refs = (await (await pm.page.request.get(`${BASE_URL}/api/v1/finances/referentiels`)).json()).data;
    const line = refs.lines[0];
    const created = await pm.page.request.post(`${BASE_URL}/api/v1/finances/depenses`, {
      data: { budgetLineId: line.id, label: "Essai E2E (EXEMPLE)", amount: "10", currency: line.currency },
    });
    expect(created.status()).toBe(201);
    const expense = (await created.json()).data;
    const refused = await pm.page.request.post(`${BASE_URL}/api/v1/finances/depenses/${expense.id}/validation`, {
      data: { decision: "APPROVE", conflictOfInterest: { noConflict: true } },
    });
    expect(refused.status()).toBe(403);

    const validator = await financeSession(browser, "validator");
    const noDeclaration = await validator.page.request.post(`${BASE_URL}/api/v1/finances/depenses/${expense.id}/validation`, { data: { decision: "APPROVE" } });
    expect((await noDeclaration.json()).error.code).toBe("CONFLICT_DECLARATION_REQUIRED");
    const approved = await validator.page.request.post(`${BASE_URL}/api/v1/finances/depenses/${expense.id}/validation`, {
      data: { decision: "APPROVE", conflictOfInterest: { noConflict: true } },
    });
    expect(approved.status()).toBe(200);
    // Le validateur ne paie pas non plus (et le paiement sans pièce est refusé quel que soit l'utilisateur).
    const payment = await validator.page.request.post(`${BASE_URL}/api/v1/finances/depenses/${expense.id}/paiement`, {
      data: { paidOn: "2026-10-01", means: "VIREMENT", accountId: "00000000-0000-0000-0000-000000000000" },
    });
    expect(payment.status()).toBe(403);
    const payer = await financeSession(browser, "payer");
    const accounts = (await (await payer.page.request.get(`${BASE_URL}/api/v1/finances/referentiels`)).json()).data.accounts;
    const noPiece = await payer.page.request.post(`${BASE_URL}/api/v1/finances/depenses/${expense.id}/paiement`, {
      data: { paidOn: "2026-10-01", means: "VIREMENT", accountId: accounts[0].id },
    });
    expect((await noPiece.json()).error.code).toBe("SUPPORTING_DOCUMENT_REQUIRED");
    await payer.page.goto(`/finances/depenses/${expense.id}`);
    await expect(payer.page.getByText("Pièces justificatives")).toBeVisible();
    await Promise.all([pm.context.close(), validator.context.close(), payer.context.close()]);
  });

  test("le chef de projet ne voit que son projet", async ({ browser }) => {
    test.setTimeout(180_000);
    const pm1 = await financeSession(browser, "pm1");
    const pm2 = await financeSession(browser, "pm2");
    const board1 = (await (await pm1.page.request.get(`${BASE_URL}/api/v1/finances/tableau-de-bord`)).json()).data;
    const board2 = (await (await pm2.page.request.get(`${BASE_URL}/api/v1/finances/tableau-de-bord`)).json()).data;
    const projects = (board: { lines: { project: { code: string } | null }[] }) => new Set(board.lines.map((l) => l.project?.code));
    expect([...projects(board1)]).toEqual(["EX-PRJ-01"]);
    expect([...projects(board2)]).toEqual(["EX-PRJ-02"]);
    const foreign = board2.myExpenses[0];
    if (foreign) {
      expect((await pm1.page.request.get(`${BASE_URL}/api/v1/finances/depenses/${foreign.id}`)).status()).toBe(404);
    }
    await pm1.page.goto("/chef-projet");
    await expect(pm1.page.getByRole("heading", { level: 1, name: "Tableau de bord de mon projet" })).toBeVisible();
    await expect(pm1.page.getByText("Dernière synchronisation")).toBeVisible();
    await Promise.all([pm1.context.close(), pm2.context.close()]);
  });
});
