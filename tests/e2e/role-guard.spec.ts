import { test, expect } from "@playwright/test";
import { registerAndLogin } from "../support/auth";
import { BASE_URL, newIsolatedSession } from "../support/context";
import { financeSession } from "../support/finance";

/**
 * Audit de securite du 9 novembre 2026.
 * F2 : la garde de role du middleware (roles du jeton signe, `SPACE_ACCESS` de src/lib/role-routes.ts)
 * renvoie un compte vers son propre espace AVANT tout rendu : ni la page ni le menu de l'espace
 * d'un autre role ne s'affichent.
 * F6 : les redirections ne portent jamais l'adresse interne du serveur Next (localhost:3000) ; elles
 * sont relatives ou sur l'origine publique (APP_URL).
 */
test.describe("garde de role des espaces (audit F2)", () => {
  test("un etudiant qui ouvre /admin est renvoye vers son espace, sans rendu de l'administration", async ({ browser }) => {
    test.setTimeout(180_000);
    const student = await newIsolatedSession(browser);
    await registerAndLogin(student.page, "STUDENT", "garde-admin");

    // Redirection decidee par le middleware : la reponse a /admin n'est jamais la page d'administration.
    const raw = await student.page.request.get(`${BASE_URL}/admin`, { maxRedirects: 0 });
    expect([302, 303, 307, 308]).toContain(raw.status());
    expect(new URL(raw.headers()["location"] ?? "", BASE_URL).pathname).toBe("/etudiant");

    for (const path of ["/admin", "/admin/utilisateurs"]) {
      await student.page.goto(path);
      await expect(student.page).toHaveURL(/\/etudiant$/);
      await expect(student.page.getByText("Administration", { exact: true })).toHaveCount(0);
      await expect(student.page.getByRole("link", { name: "Utilisateurs" })).toHaveCount(0);
    }
    await student.context.close();
  });

  test("un partenaire qui ouvre /entreprise est renvoye vers son espace", async ({ browser }) => {
    test.setTimeout(180_000);
    // Compte de demonstration (backend/core/demo/finance_seed.py), double authentification comprise.
    const partner = await financeSession(browser, "partnerLevel1");

    const raw = await partner.page.request.get(`${BASE_URL}/entreprise`, { maxRedirects: 0 });
    expect([302, 303, 307, 308]).toContain(raw.status());
    expect(new URL(raw.headers()["location"] ?? "", BASE_URL).pathname).toBe("/partenaire");

    await partner.page.goto("/entreprise");
    await expect(partner.page).toHaveURL(/\/partenaire$/);
    await expect(partner.page.getByText("Espace entreprise", { exact: true })).toHaveCount(0);
    await partner.context.close();
  });
});

test.describe("redirections sur l'origine publique (audit F6)", () => {
  test("la redirection vers /connexion ne revele pas l'adresse interne", async ({ request }) => {
    const res = await request.get("/entreprise", { maxRedirects: 0 });
    expect([302, 303, 307, 308]).toContain(res.status());
    const location = res.headers()["location"] ?? "";
    const publicOrigin = new URL(BASE_URL).origin;
    // Relative, ou absolue sur l'origine publique de la plateforme.
    expect(location.startsWith("/") || location.startsWith(`${publicOrigin}/`), location).toBe(true);
    expect(new URL(location, BASE_URL).pathname).toBe("/connexion");
    // Hors execution locale, aucune trace de localhost ou de 127.0.0.1.
    if (!/localhost|127\.0\.0\.1/.test(publicOrigin)) expect(location).not.toMatch(/localhost|127\.0\.0\.1/);
  });
});
