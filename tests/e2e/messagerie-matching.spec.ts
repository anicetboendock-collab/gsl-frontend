import { expect, test, type Page } from "@playwright/test";
import { ADMIN_CREDENTIALS, loginViaUi } from "../support/auth";
import { DEMO_PASSWORD, INTERNAL_OFFICERS, loginInternalOfficer } from "../support/internal";

/**
 * Plan d'intégration du 6 novembre 2026 : messagerie entre l'étudiant ou le chercheur et son professeur référent,
 * et matching explicable (professeur référent, problématique, guichet, domaines de compétence).
 * Prérequis : `manage.py seed_demo` (conversation de démonstration Grace Kalala / Prof. Albert Mbaya).
 */

const STUDENT = "grace.kalala@etu.unikin.ac.cd";
const PROFESSOR = "albert.mbaya@unikin.ac.cd";

async function openConversation(page: Page, space: "/etudiant" | "/professeur", name: RegExp) {
  await page.getByRole("link", { name: /^Messages/ }).first().click();
  await expect(page).toHaveURL(new RegExp(`${space}/messages`));
  await page.getByTestId("conversation-list").getByRole("link", { name }).click();
  await expect(page).toHaveURL(new RegExp(`${space}/messages/[0-9a-f-]{36}$`));
}

test("l'étudiante et son professeur référent échangent, avec accusé de lecture", async ({ page, browser }) => {
  const text = `Message E2E ${Date.now()}`;
  await loginViaUi(page, STUDENT, DEMO_PASSWORD, "/etudiant");
  // Badge du menu : le dernier message de démonstration du professeur n'est pas lu.
  await expect(page.getByRole("link", { name: /^Messages/ }).first()).toBeVisible();
  await openConversation(page, "/etudiant", /Prof\. Albert Mbaya/);
  await expect(page.getByRole("log", { name: "Messages de la conversation" })).toContainText("(démonstration)");
  await page.getByLabel("Votre message").fill(text);
  await page.getByRole("button", { name: "Envoyer le message" }).click();
  await expect(page.getByText(text)).toBeVisible();
  await expect(page.getByText("Envoyé").last()).toBeVisible();

  const professor = await (await browser.newContext()).newPage();
  await loginViaUi(professor, PROFESSOR, DEMO_PASSWORD, "/professeur");
  await openConversation(professor, "/professeur", /Grace Kalala/);
  await expect(professor.getByLabel("Messages de la conversation").getByText(text)).toBeVisible();
  const reply = `Réponse E2E ${Date.now()}`;
  await professor.getByLabel("Votre message").fill(reply);
  await professor.getByRole("button", { name: "Envoyer le message" }).click();

  // Rafraîchissement toutes les 10 secondes, annoncé aux lecteurs d'écran ; puis accusé « Lu ».
  await expect(page.getByLabel("Messages de la conversation").getByText(reply)).toBeVisible({ timeout: 15_000 });
  await expect(professor.getByText("Lu").last()).toBeVisible({ timeout: 15_000 });
});

test("sur téléphone, la liste et le fil sont deux écrans", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 760 } });
  const page = await context.newPage();
  await loginViaUi(page, STUDENT, DEMO_PASSWORD, "/etudiant");
  await page.goto("/etudiant/messages");
  await expect(page.getByTestId("conversation-list")).toBeVisible();
  await page.getByTestId("conversation-list").getByRole("link").first().click();
  await expect(page.getByTestId("conversation-list")).toBeHidden();
  await expect(page.getByLabel("Votre message")).toBeVisible();
  await page.getByRole("link", { name: "Retour aux conversations" }).click();
  await expect(page.getByTestId("conversation-list")).toBeVisible();
});

test("un message signalé n'est lisible que du responsable du suivi, jamais de l'administration", async ({ page, browser }) => {
  await loginViaUi(page, STUDENT, DEMO_PASSWORD, "/etudiant");
  await openConversation(page, "/etudiant", /Prof\. Albert Mbaya/);
  await page.getByRole("button", { name: /Signaler ce message de Prof\. Albert Mbaya/ }).first().click();
  await page.locator("#report-category").selectOption("NUISANCE");
  await page.locator("#report-reason").fill("Test E2E du signalement");
  await page.getByRole("button", { name: "Envoyer le signalement" }).click();
  // Rejouable : un message deja signale lors d'un passage precedent est refuse (une seule fois par message).
  await expect(page.getByText(/Code de suivi|Vous avez déjà signalé ce message/).first()).toBeVisible();

  const officer = await (await browser.newContext()).newPage();
  await loginInternalOfficer(officer, INTERNAL_OFFICERS.memoire.email, INTERNAL_OFFICERS.memoire.secret);
  await officer.goto("/suivi-memoire/messages-signales");
  await officer.getByRole("button", { name: "Lire" }).first().click();
  await expect(officer.getByText("Message signalé").first()).toBeVisible();

  const admin = await (await browser.newContext()).newPage();
  await loginViaUi(admin, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, "/admin");
  expect((await admin.request.get("/api/v1/messagerie/conversations")).status()).toBe(403);
  expect((await admin.request.get("/api/v1/messagerie/signalements")).status()).toBe(403);
});

test("le matching explique ses suggestions à l'étudiante et au professeur", async ({ page, browser }) => {
  await loginViaUi(page, STUDENT, DEMO_PASSWORD, "/etudiant");
  const panel = page.getByTestId("matching-panel");
  await expect(panel.getByText("Votre professeur référent")).toBeVisible();
  await expect(panel.getByText(/Vos domaines : /)).toBeVisible();
  await expect(panel.getByRole("list", { name: "Pourquoi cette suggestion" }).first()).toBeVisible();

  await page.goto("/etudiant/problematiques");
  const recommended = page.getByTestId("recommended-problems");
  await expect(recommended.getByRole("heading", { name: "Recommandé pour vous" })).toBeVisible();

  const professor = await (await browser.newContext()).newPage();
  await loginViaUi(professor, PROFESSOR, DEMO_PASSWORD, "/professeur");
  await expect(professor.getByTestId("professor-matching-panel")).toBeVisible();
  const reco = await professor.request.get("/api/v1/matching/professeur");
  expect(reco.status()).toBe(200);
});

test("le domaine de compétence se renseigne dans la fiche d'enregistrement", async ({ page }) => {
  await loginViaUi(page, STUDENT, DEMO_PASSWORD, "/etudiant");
  const domains = await page.request.get("/api/v1/matching/domaines");
  const codes = ((await domains.json()).data as { code: string }[]).map((d) => d.code);
  for (const code of ["ENERGIE", "ENVIRONNEMENT", "AGRICULTURE", "TECHNOLOGIE"]) expect(codes).toContain(code);
  await page.goto("/etudiant/fiche-enregistrement");
  // La fiche s'ouvre en modale à étapes : les champs des étapes suivantes sont montés mais masqués (« Suivant »
  // exige les rubriques obligatoires de l'étape), on vérifie donc leur présence plutôt que leur visibilité.
  await expect(page.getByRole("dialog", { name: "Ma fiche d'enregistrement" })).toBeVisible();
  await expect(page.getByText("Domaine de compétence principal")).toHaveCount(1);
  await expect(page.getByText("Autres domaines de compétence (facultatif)")).toHaveCount(1);
});
