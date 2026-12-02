import { test, expect } from "@playwright/test";
import { COOKIE_CONSENT_NAME } from "../support/cookie-consent";

/**
 * Bandeau cookies (note p. 62 du dossier des contenus) : « Accepter » et « Refuser » de meme
 * visibilite, choix garde dans un cookie interne, aucun cookie de mesure d'audience depose.
 * Ces tests partent SANS le cookie de choix preenregistre par la configuration Playwright.
 */
test.use({ storageState: { cookies: [], origins: [] } });

test("les deux boutons ont la même visibilité et le refus est mémorisé", async ({ page, context }) => {
  await page.goto("/");
  const banner = page.getByTestId("cookie-banner");
  await expect(banner).toBeVisible();
  await expect(banner.getByRole("link", { name: "En savoir plus" })).toHaveAttribute("href", "/confidentialite#cookies");

  const accept = banner.getByRole("button", { name: "Accepter" });
  const refuse = banner.getByRole("button", { name: "Refuser" });
  const [a, r] = [await accept.boundingBox(), await refuse.boundingBox()];
  expect(a && r).toBeTruthy();
  expect(Math.round(a!.width)).toBe(Math.round(r!.width));
  expect(Math.round(a!.height)).toBe(Math.round(r!.height));
  expect(await accept.getAttribute("class")).toBe(await refuse.getAttribute("class"));

  // Clavier : le bandeau est atteint en premier, le choix se fait sans souris.
  await page.keyboard.press("Tab");
  await expect(banner.getByRole("link", { name: "En savoir plus" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(accept).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(refuse).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(banner).toBeHidden();

  const cookies = await context.cookies();
  expect(cookies.find((c) => c.name === COOKIE_CONSENT_NAME)?.value).toBe("refused");
  // Seuls des cookies strictement necessaires : aucun cookie de mesure d'audience.
  expect(cookies.filter((c) => /^_ga|^_gid|^_fbp|matomo|_pk_/i.test(c.name))).toHaveLength(0);

  // Choix memorise : le bandeau n'est plus rendu (y compris par le serveur).
  await page.reload();
  await expect(page.getByTestId("cookie-banner")).toHaveCount(0);
  await page.goto("/connexion");
  await expect(page.getByTestId("cookie-banner")).toHaveCount(0);
});

test("« Accepter » est mémorisé et ne dépose aucun cookie de mesure d'audience", async ({ page, context }) => {
  // Pas /connexion : sa modale recouvre le bandeau.
  await page.goto("/");
  await page.getByTestId("cookie-banner").getByRole("button", { name: "Accepter" }).click();
  await expect(page.getByTestId("cookie-banner")).toBeHidden();
  const cookies = await context.cookies();
  expect(cookies.find((c) => c.name === COOKIE_CONSENT_NAME)?.value).toBe("accepted");
  expect(cookies.filter((c) => /^_ga|^_gid|^_fbp|matomo|_pk_/i.test(c.name))).toHaveLength(0);
  await page.reload();
  await expect(page.getByTestId("cookie-banner")).toHaveCount(0);
});

test("« Gérer les cookies » du pied de page rouvre le bandeau pour changer le choix", async ({ page, context }) => {
  await page.goto("/");
  await page.getByTestId("cookie-banner").getByRole("button", { name: "Accepter" }).click();
  await expect(page.getByTestId("cookie-banner")).toHaveCount(0);
  await page.getByRole("contentinfo").getByRole("link", { name: "Gérer les cookies" }).click();
  const banner = page.getByTestId("cookie-banner");
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Refuser" }).click();
  await expect(banner).toBeHidden();
  const cookies = await context.cookies();
  expect(cookies.find((c) => c.name === COOKIE_CONSENT_NAME)?.value).toBe("refused");
});
