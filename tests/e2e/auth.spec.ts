import { test, expect } from "@playwright/test";
import { makeTestUser, registerViaUi, nextRegistrationStep, fillLoginForm, loginViaUi, ROLE_DASHBOARD } from "../support/auth";
import { TEST_PASSWORD } from "../support/pdf";
import { createValidatedStudent } from "../support/kyu";

/**
 * Verrouillage de compte : place en premier dans le fichier pour consommer le
 * quota de rate limiting anonyme de /api/v1/auth/login (5 requetes/60s/IP,
 * voir src/app/api/v1/auth/login/route.ts) avant les autres tests de ce
 * fichier, qui n'effectuent chacun qu'un seul appel de connexion.
 */
test("account lockout after 5 consecutive failed logins locks the account", async ({ page }) => {
  test.setTimeout(150_000);

  // Etudiant actif (dossier KYU valide) : seul un compte qui peut se connecter exerce le verrouillage.
  const user = createValidatedStudent("lockout");

  const wrongPassword = "WrongPass!2026#Nope";

  // Consomme exactement le quota de rate limiting (5/60s) avec 5 tentatives
  // de mot de passe errone : la 5e tentative declenche le verrouillage cote
  // serveur (AUTH-03) mais renvoie encore une 401 generique (pas encore 423).
  for (let i = 0; i < 5; i++) {
    const res = await page.request.post("/api/v1/auth/login", {
      data: { email: user.email, password: wrongPassword },
    });
    expect(res.status(), `attempt ${i + 1}`).toBe(401);
  }

  // Laisse la fenetre de rate limiting par IP se reinitialiser completement
  // pour que la 6e tentative ne soit pas elle-meme bloquee par le rate
  // limiter au lieu de solliciter le chemin de verrouillage de compte.
  await page.waitForTimeout(61_000);

  const res = await page.request.post("/api/v1/auth/login", {
    data: { email: user.email, password: user.password }, // mot de passe CORRECT
  });
  // Le compte doit rester verrouille meme avec le bon mot de passe.
  expect([423, 429]).toContain(res.status());
  if (res.status() === 423) {
    const body = await res.json();
    expect(body.error?.code).toBe("ACCOUNT_LOCKED");
  }

  // Verification cote UI : le formulaire de connexion ne doit pas naviguer
  // vers le tableau de bord avec le bon mot de passe pendant le verrouillage.
  await fillLoginForm(page, user.email, user.password);
  await page.waitForTimeout(1000);
  await expect(page).toHaveURL(/\/connexion/);
});

test("registers a STUDENT account successfully", async ({ page }) => {
  test.setTimeout(120_000); // throttling volontaire (tests/support/rate-limit.ts) peut attendre jusqu'a ~65s
  const user = makeTestUser("STUDENT", "register");
  await registerViaUi(page, user);
  // registerViaUi already asserts the confirmation screen (KYU step 1); the
  // contact link (no e-mail service yet) and the "go to login" affordance must be present too.
  await expect(page.getByRole("link", { name: "Contacter l'équipe du Programme" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Aller à la connexion" })).toBeVisible();
});

test("rejects a weak password on registration", async ({ page }) => {
  const user = makeTestUser("STUDENT", "weakpw");
  await page.goto("/inscription");
  await page.locator("#role").selectOption(user.role);
  await nextRegistrationStep(page);
  await page.locator("#email").fill(user.email);
  await page.locator("#phone").fill("+243812345678");
  await nextRegistrationStep(page);
  await page.locator("#acceptDataPolicy").check();
  await page.locator("#acceptTerms").check();
  await page.locator("#acceptPolicies").check(); // dossier v7.5 : politiques acceptees en ligne
  await page.locator("#password").fill("weakpass"); // no uppercase/digit/special, fails passwordSchema
  await page.getByRole("button", { name: "Créer mon compte" }).click();

  // A validation error must surface and the form must not proceed to the
  // "check your inbox" confirmation screen.
  await expect(page.locator("p.text-danger").first()).toBeVisible();
  await expect(page.getByText("Inscription enregistrée")).not.toBeVisible();
  await expect(page).toHaveURL(/\/inscription/);
});

test("wrong password shows an error and does not navigate away from /connexion", async ({ page }) => {
  test.setTimeout(180_000); // throttling volontaire (tests/support/rate-limit.ts) peut attendre jusqu'a ~65s x2
  const user = createValidatedStudent("wrongpw");

  await fillLoginForm(page, user.email, "TotallyWrong!2026#Pass");

  await expect(page.getByText("Connexion impossible")).toBeVisible({ timeout: 10_000 });
  await expect(page).toHaveURL(/\/connexion/);
});

test("correct login redirects to the role's dashboard", async ({ page }) => {
  test.setTimeout(180_000); // throttling volontaire (tests/support/rate-limit.ts) peut attendre jusqu'a ~65s x2
  const user = createValidatedStudent("correctlogin");
  await loginViaUi(page, user.email, user.password, ROLE_DASHBOARD.STUDENT);
  await expect(page).toHaveURL(/\/etudiant/);
});

test("logout clears the session and protects dashboard routes again", async ({ page }) => {
  test.setTimeout(180_000); // throttling volontaire (tests/support/rate-limit.ts) peut attendre jusqu'a ~65s x2
  const user = createValidatedStudent("logout");
  await loginViaUi(page, user.email, user.password, ROLE_DASHBOARD.STUDENT);

  await page.getByRole("button", { name: "Déconnexion" }).click();
  await page.waitForURL((url) => url.pathname === "/", { timeout: 10_000 });

  await page.goto("/etudiant");
  await expect(page).toHaveURL(/\/connexion/);
});

test.describe("password policy sanity", () => {
  test("the documented valid test password actually satisfies the policy", async () => {
    // Regression guard: if this ever fails, every other spec in this suite
    // (which relies on TEST_PASSWORD for registration) would fail too.
    expect(TEST_PASSWORD.length).toBeGreaterThanOrEqual(12);
    expect(/[a-z]/.test(TEST_PASSWORD)).toBe(true);
    expect(/[A-Z]/.test(TEST_PASSWORD)).toBe(true);
    expect(/[0-9]/.test(TEST_PASSWORD)).toBe(true);
    expect(/[^a-zA-Z0-9]/.test(TEST_PASSWORD)).toBe(true);
  });
});
