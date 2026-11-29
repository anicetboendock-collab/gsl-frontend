import { expect, test } from "@playwright/test";
import { ADMIN_CREDENTIALS, loginViaUi } from "../support/auth";
import { DEMO_PASSWORD } from "../support/internal";
import { DEMO_STUDENT_EMAIL } from "../support/v75";

/**
 * Note GCL-SITE-2026-11-SM : cellule d'écoute (numéro dédié 0999 900 057, WhatsApp 24 h/24).
 *
 * La page « Santé mentale et bien-être » est publiée à /ecoute (demande du 19 novembre 2026) ; l'ancienne adresse
 * /sante-mentale redirige en 301, l'espace connecté de l'équipe d'écoute est à /espace-ecoute. Le numéro, la ligne
 * Contact et le bouton « Parler à quelqu'un » sont visibles partout. Prérequis du dernier test : `manage.py seed_demo`.
 */

const WHATSAPP = "https://wa.me/243999900057";
const TEL = "tel:+243999900057";
const MAIL = "mailto:ecoute@generationcontenulocal.cd";

test("ancienne adresse /sante-mentale redirigée en 301 vers /ecoute", async ({ request }) => {
  const response = await request.get("/sante-mentale", { maxRedirects: 0 });
  expect(response.status()).toBe(301);
  expect(new URL(response.headers().location ?? "", "http://x").pathname).toBe("/ecoute");
});

test("page « Santé mentale et bien-être » publiée à /ecoute : texte, trois boutons et encadré d'urgence", async ({ page }) => {
  const response = await page.goto("/ecoute");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("Santé mentale et bien-être · Génération Contenu Local");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Santé mentale et bien-être");
  for (const heading of [
    "Pourquoi ce service est indispensable",
    "Brisons le tabou",
    "Une équipe à votre service",
    "N'attendez pas le pire",
    "Pour qui ?",
    "Ce que nous offrons",
    "Nos engagements",
    "Comment nous joindre",
  ]) {
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
  }
  const main = page.locator("main");
  await expect(main.getByRole("link", { name: "Écrire sur WhatsApp" })).toHaveAttribute("href", WHATSAPP);
  await expect(main.getByRole("link", { name: "Appeler la cellule d'écoute" })).toHaveAttribute("href", TEL);
  await expect(main.getByRole("link", { name: "Écrire à la cellule d'écoute" })).toHaveAttribute("href", MAIL);
  await expect(main.getByRole("heading", { level: 3, name: "En cas d'urgence" })).toBeVisible();
  await expect(main).toContainText("La cellule d'écoute ne remplace pas les services d'urgence.");
  // Aucun tiret long, aucune photo, aucun script tiers (mesure d'audience), aucun encadré « Point à valider ».
  expect(await main.innerText()).not.toContain("—");
  await expect(main).not.toContainText(/point à valider|règle du programme/i);
  await expect(main.locator("img")).toHaveCount(0);
  const thirdPartyScripts = await page
    .locator("script[src]")
    .evaluateAll((scripts) => scripts.map((s) => (s as HTMLScriptElement).src).filter((src) => new URL(src).origin !== location.origin));
  expect(thirdPartyScripts).toEqual([]);

  // Liens vers la page : menu « Participer », pied de page, rubriques « Vous n'êtes pas seul ».
  await expect(page.locator("footer").getByRole("link", { name: "Cellule d'écoute", exact: true })).toHaveAttribute("href", "/ecoute");
  for (const path of ["/etudiants-chercheurs", "/pme", "/foi-et-prosperite", "/bootcamps"]) {
    await page.goto(path);
    await expect(page.getByTestId("vous-n-etes-pas-seul").getByRole("link", { name: /Santé mentale et bien-être/ })).toHaveAttribute(
      "href",
      "/ecoute",
    );
  }
});

test("rubrique « Vous n'êtes pas seul » : phrase de la note et coordonnées de la cellule sur les quatre parcours", async ({ page }) => {
  for (const path of ["/etudiants-chercheurs", "/pme", "/foi-et-prosperite", "/bootcamps"]) {
    await page.goto(path);
    const block = page.getByTestId("vous-n-etes-pas-seul");
    await expect(page.getByRole("heading", { level: 2, name: "Vous n'êtes pas seul" })).toBeVisible();
    await expect(block).toContainText(
      "Le Programme accompagne la personne entière. Une cellule d'écoute gratuite et confidentielle est à votre disposition.",
    );
    await expect(block.locator(`a[href="${WHATSAPP}"]`)).toHaveCount(1);
    await expect(block.locator(`a[href="${MAIL}"]`)).toHaveCount(1);
  }
});

test("« Parler à quelqu'un » : coordonnées affichées au clic, aucune requête vers /api", async ({ page }) => {
  await loginViaUi(page, DEMO_STUDENT_EMAIL, DEMO_PASSWORD, "/etudiant");
  await page.waitForLoadState("networkidle");
  const button = page.getByRole("button", { name: "Parler à quelqu'un" });
  await expect(button).toBeVisible();

  const apiRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api")) apiRequests.push(`${request.method()} ${request.url()}`);
  });
  await button.click();
  const panel = page.getByRole("region", { name: "Cellule d'écoute" });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("link", { name: /WhatsApp, 24 h\/24 : 0999 900 057/ })).toHaveAttribute("href", WHATSAPP);
  await expect(panel.getByRole("link", { name: /Appeler/ })).toHaveAttribute("href", TEL);
  await expect(panel.getByRole("link", { name: "ecoute@generationcontenulocal.cd" })).toHaveAttribute("href", MAIL);
  await button.click();
  await expect(panel).toBeHidden();
  await page.waitForTimeout(1000);
  expect(apiRequests).toEqual([]);
});

test("« Parler à quelqu'un » absent des espaces internes du personnel", async ({ page }) => {
  await loginViaUi(page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, "/admin");
  await expect(page.getByRole("button", { name: "Déconnexion" }).first()).toBeAttached();
  await expect(page.getByRole("button", { name: "Parler à quelqu'un" })).toHaveCount(0);
});
