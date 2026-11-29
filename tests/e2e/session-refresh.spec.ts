import { expect, test } from "@playwright/test";
import { registerAndLogin } from "../support/auth";

/**
 * Jeton d'acces expire (15 min) : un rechargement complet d'une page protegee renouvelle la
 * session grace au jeton de rafraichissement, au lieu de renvoyer vers /connexion.
 */
test("rechargement d'une page protégée après expiration du jeton d'accès : la session est renouvelée", async ({ page, context }) => {
  await registerAndLogin(page, "STUDENT", "refresh");
  const home = new URL(page.url()).pathname;

  // Simule l'expiration : le cookie d'acces disparait (sa duree de vie est celle du jeton).
  const cookies = await context.cookies();
  const access = cookies.find((c) => /gcl_access_token$/.test(c.name));
  expect(access, "cookie d'accès posé à la connexion").toBeTruthy();
  await context.clearCookies({ name: access!.name });

  await page.reload();
  await expect(page).toHaveURL(new RegExp(`${home.replace(/\//g, "\\/")}$`));
  const renewed = (await context.cookies()).find((c) => c.name === access!.name);
  expect(renewed?.value, "nouveau cookie d'accès posé par le middleware").toBeTruthy();

  // Sans jeton de rafraichissement non plus : retour a la connexion.
  await context.clearCookies();
  await page.reload();
  await expect(page).toHaveURL(/\/connexion/);
});
