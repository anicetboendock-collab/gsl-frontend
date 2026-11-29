import { expect, test } from "@playwright/test";
import { ADMIN_CREDENTIALS, loginViaUi } from "../support/auth";
import { DEMO_PASSWORD, loginInternalOfficer } from "../support/internal";
import { DEMO_STUDENT_EMAIL, V75_ACCOUNTS } from "../support/v75";

/**
 * Dossier v7.5 : rubrique « Écoute et soutien » (cloisonnement total, administration comprise) et rubrique
 * « Signaler » (RUP) routée vers l'organe compétent. Prérequis : `manage.py seed_demo`.
 */

test("un étudiant demande un soutien, seule l'équipe d'écoute le voit", async ({ page, browser }) => {
  const secret = `Demande E2E ${Date.now()}`;
  await loginViaUi(page, DEMO_STUDENT_EMAIL, DEMO_PASSWORD, "/etudiant");
  await page.getByRole("link", { name: "Ouvrir la rubrique « Écoute et soutien »" }).click();
  // Note GCL-SITE-2026-11-SM : numéro dédié de la cellule d'écoute.
  await expect(page.getByRole("link", { name: /Appeler la ligne d'écoute/ })).toHaveAttribute("href", "tel:+243999900057");
  await expect(page.getByText("En cas de danger immédiat, contactez un service d'urgences.")).toBeVisible();
  await expect(page.getByText("À paraître").first()).toBeVisible();
  await page.getByRole("button", { name: "Demander un soutien" }).click();
  await page.locator("#ecoute-contact").fill("+243 810 000 001");
  await page.locator("#ecoute-message").fill(secret);
  await page.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(page.getByText("Demande transmise à l'équipe d'écoute")).toBeVisible();

  const team = await (await browser.newContext()).newPage();
  await loginInternalOfficer(team, V75_ACCOUNTS.ecoute.email, V75_ACCOUNTS.ecoute.secret);
  await expect(team).toHaveURL(/\/espace-ecoute$/);
  await team.getByRole("link", { name: /^ECO-/ }).first().click();
  await expect(team.getByText(secret)).toBeVisible();

  // L'administration n'a aucun accès : redirection hors de l'espace et 403 sur l'API.
  const admin = await (await browser.newContext()).newPage();
  await loginViaUi(admin, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, "/admin");
  await admin.goto("/espace-ecoute");
  await expect(admin).not.toHaveURL(/\/espace-ecoute/);
  const api = await admin.request.get("/api/v1/ecoute/equipe/demandes");
  expect(api.status()).toBe(403);
});

test("un signalement de harcèlement n'est visible que de la Cellule Éthique et Équité", async ({ page, browser }) => {
  const description = `Signalement E2E harcèlement ${Date.now()}`;
  await loginViaUi(page, DEMO_STUDENT_EMAIL, DEMO_PASSWORD, "/etudiant");
  await page.getByRole("button", { name: "Signaler" }).click();
  await page.locator("#rup-category").selectOption("HARASSMENT");
  await page.getByLabel("Anonyme").check();
  await page.locator("#rup-description").fill(description);
  await page.getByRole("button", { name: "Envoyer le signalement" }).click();
  await expect(page.getByText(/Votre signalement a été transmis à : Cellule Éthique et Équité/)).toBeVisible();
  const code = (await page.locator("strong.font-mono").innerText()).trim();

  const ethics = await (await browser.newContext()).newPage();
  await loginInternalOfficer(ethics, V75_ACCOUNTS.ethique.email, V75_ACCOUNTS.ethique.secret);
  await ethics.getByText(code).click();
  await expect(ethics.getByText(description)).toBeVisible();
  await expect(ethics.getByText("Auteur : Anonyme")).toBeVisible();

  const admin = await (await browser.newContext()).newPage();
  await loginViaUi(admin, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, "/admin");
  await admin.goto("/admin/signalements");
  await expect(admin.getByText(code)).toHaveCount(0);
});
