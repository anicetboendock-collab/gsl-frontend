import { expect, test } from "@playwright/test";
import { loginViaUi } from "../support/auth";
import { DEMO_PASSWORD, INTERNAL_OFFICERS, loginInternalOfficer } from "../support/internal";

/**
 * Module Sujets, lot 2a : routage des sujets vers les tableaux de bord (GCL-SPEC-DASH-2026-01 §4, §6, §7).
 * Prérequis : `manage.py seed_demo` (catalogue des 464 sujets importé) et `SUJETS_ENABLED=true`.
 * Écrit au lot 2a, non exécuté à ce stade (exécution à la recette du lot 4).
 */

const STUDENT = "grace.kalala@etu.unikin.ac.cd";
const PROFESSOR = "albert.mbaya@unikin.ac.cd";

test("l'étudiante voit les sujets de sa formation et de son niveau, et peut élargir au catalogue", async ({ page }) => {
  await loginViaUi(page, STUDENT, DEMO_PASSWORD, "/etudiant");
  await page.getByRole("link", { name: "Sujets de recherche" }).first().click();
  await expect(page).toHaveURL(/\/etudiant\/sujets$/);
  await expect(page.getByRole("heading", { name: "Choisissez votre sujet" })).toBeVisible();
  const total = page.getByText(/^\d+ sujets?$/);
  await expect(total).toBeVisible();
  const routed = Number((await total.textContent())?.split(" ")[0]);
  await page.getByRole("button", { name: "Élargir à tout le catalogue" }).click();
  await expect(page.getByText("464 sujets")).toBeVisible();
  expect(routed).toBeLessThan(464);
  await page.getByRole("button", { name: "Revenir aux sujets proposés" }).click();
  await expect(page.getByText(`${routed} sujet`)).toBeVisible();
});

test("un sujet DSEC est affiché sans action en ligne", async ({ page }) => {
  await loginViaUi(page, STUDENT, DEMO_PASSWORD, "/etudiant");
  await page.goto("/etudiant/sujets");
  await page.getByRole("button", { name: "Élargir à tout le catalogue" }).click();
  await page.getByLabel("Rechercher un sujet").fill("MPE-DEF-01");
  await page.getByRole("button", { name: "Rechercher" }).click();
  const card = page.getByRole("listitem").filter({ hasText: "MPE-DEF-01" });
  await expect(card.getByText(/procédure hors ligne/)).toBeVisible();
  await expect(card.getByRole("button", { name: /Candidater|Suivre/ })).toHaveCount(0);
});

test("le professeur se propose comme encadreur, puis retire sa proposition", async ({ page }) => {
  await loginViaUi(page, PROFESSOR, DEMO_PASSWORD, "/professeur");
  await page.goto("/professeur/sujets");
  await expect(page.getByRole("heading", { name: "Sujets de votre spécialité" })).toBeVisible();
  // La carte est retenue par son code : apres le clic, son bouton change de libelle et ne la designe plus.
  const first = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Se proposer comme encadreur" }) }).first();
  const code = (await first.locator(".font-mono").first().innerText()).trim();
  const card = page.getByRole("listitem").filter({ hasText: code }).first();
  await card.getByRole("button", { name: "Se proposer comme encadreur" }).click();
  await expect(page.getByText("Proposition envoyée au responsable de suivi")).toBeVisible();
  await card.getByRole("button", { name: /Encadrement proposé/ }).click();
  await expect(page.getByText("Proposition retirée")).toBeVisible();
});

test("la page Sujets du suivi des mémoires est fermée et absente du menu", async ({ page }) => {
  const officer = INTERNAL_OFFICERS.memoire;
  await loginInternalOfficer(page, officer.email, officer.secret);
  await page.goto("/suivi-memoire/sujets");
  await expect(page.getByRole("heading", { name: "Sujets du guichet" })).toBeVisible();
  await expect(page.getByText("Fonction fermée")).toBeVisible();
  await expect(page.getByRole("link", { name: "Sujets du guichet" })).toHaveCount(0);
});

for (const width of [375, 768, 1280]) {
  test(`la page des sujets reste lisible à ${width} px`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    await loginViaUi(page, STUDENT, DEMO_PASSWORD, "/etudiant");
    await page.goto("/etudiant/sujets");
    await expect(page.getByRole("heading", { name: "Choisissez votre sujet" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await context.close();
  });
}
