import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { TEST_PASSWORD, uniqueEmail } from "./pdf";
import { throttle } from "./rate-limit";
import { createValidatedStudent } from "./kyu";

export type TestRole =
  | "STUDENT"
  | "RESEARCHER"
  | "PROFESSOR"
  | "EXPERT"
  | "COMPANY"
  | "INVESTOR"
  | "PARTNER"
  | "TECH_HOLDER"
  | "RESEARCH_CENTER";

export interface TestUser {
  fullName: string;
  email: string;
  password: string;
  role: TestRole;
  /** Laboratoire (obligatoire) ou organisation du detenteur de technologie. */
  organization?: string;
}

/**
 * Case « J'accepte les Conditions d'utilisation et la Politique de confidentialité » : obligatoire
 * (non pré-cochée) sur tous les formulaires d'inscription, y compris par invitation et KYU.
 */
export async function acceptTermsOnRegistration(page: Page): Promise<void> {
  await page.locator("#acceptTerms").check();
  // Dossier v7.5 : Politique anticorruption et Politique de tolerance zero, acceptees en ligne a l'inscription.
  await page.locator("#acceptPolicies").check();
}

export const ROLE_DASHBOARD: Record<TestRole | "ADMIN", string> = {
  STUDENT: "/etudiant",
  RESEARCHER: "/chercheur",
  PROFESSOR: "/professeur",
  EXPERT: "/professeur",
  COMPANY: "/entreprise",
  INVESTOR: "/investisseur",
  PARTNER: "/partenaire",
  TECH_HOLDER: "/detenteur",
  RESEARCH_CENTER: "/centre-recherche",
  ADMIN: "/admin",
};

export const ADMIN_CREDENTIALS = {
  email: "admin@gcl.cd",
  password: "ChangeMoi!2026#Admin",
};

export function makeTestUser(role: TestRole, prefix = "test"): TestUser {
  const email = uniqueEmail(prefix);
  return {
    fullName: `Test ${role} ${Date.now()}`,
    email,
    password: TEST_PASSWORD,
    role,
  };
}

/** Passe a l'etape suivante de la modale d'inscription (le dernier bouton devient « Créer mon compte »). */
export async function nextRegistrationStep(page: Page): Promise<void> {
  await page.getByRole("dialog").getByRole("button", { name: "Suivant" }).click();
}

/**
 * Remplit et soumet le formulaire d'inscription (modale a etapes) ; attend l'ecran de confirmation.
 * STUDENT : formulaire de l'etape 1 du KYU (e-mail, telephone, mot de passe,
 * politique de donnees) ; le compte reste inactif jusqu'a la validation du dossier.
 */
export async function registerViaUi(page: Page, user: TestUser): Promise<void> {
  await page.goto("/inscription");
  await page.locator("#role").selectOption(user.role);
  await nextRegistrationStep(page);
  if (user.role === "STUDENT") {
    await page.locator("#email").fill(user.email);
    await page.locator("#phone").fill("+243812345678");
    await nextRegistrationStep(page);
    await page.locator("#password").fill(user.password);
    await page.locator("#acceptDataPolicy").check();
    await acceptTermsOnRegistration(page);
    await throttle("register", 6, 70_000);
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    await expect(page.getByText("Vérifiez votre boîte mail")).toBeVisible({ timeout: 15_000 });
    return;
  }
  await page.locator("#fullName").fill(user.fullName);
  await page.locator("#email").fill(user.email);
  // BUG DE L'APPLICATION (src/modules/auth/schemas.ts, champ `phone`) : le
  // schema utilise `z.string().regex(...).optional()`, mais `.optional()` de
  // zod n'accepte que `undefined` comme "absent" - or un <input> non
  // controle laisse par react-hook-form soumet une chaine vide "" (pas
  // `undefined`) quand il n'est pas rempli, ce qui echoue la regex (8-20
  // caracteres requis) et bloque la soumission du formulaire cote client,
  // alors que le champ est documente et etiquete comme optionnel. On
  // renseigne donc systematiquement un numero valide ici pour contourner ce
  // bug et pouvoir exercer le reste du parcours ; voir le rapport final pour
  // le detail de la reproduction.
  await page.locator("#phone").fill("+243812345678");
  if (user.role === "RESEARCH_CENTER" || (user.role === "TECH_HOLDER" && user.organization)) {
    await page.locator("#organization").fill(user.organization ?? `Laboratoire E2E ${Date.now()}`);
  }
  await nextRegistrationStep(page);
  await page.locator("#password").fill(user.password);
  await acceptTermsOnRegistration(page);
  // Espace proactivement les inscriptions pour ne jamais declencher le rate
  // limiting anonyme de /api/v1/auth/register (10 requetes/60s/IP) - voir
  // tests/support/rate-limit.ts.
  await throttle("register", 6, 70_000);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText("Vérifiez votre boîte mail")).toBeVisible({ timeout: 10_000 });
}

/** Remplit et soumet le formulaire de connexion (ne verifie pas le resultat). */
export async function fillLoginForm(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/connexion");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  // Meme logique de throttling que pour l'inscription, pour /api/v1/auth/login.
  await throttle("login");
  await page.getByRole("button", { name: "Se connecter" }).click();
}

/** Connexion complete, attend la redirection vers le tableau de bord attendu. */
export async function loginViaUi(page: Page, email: string, password: string, expectDashboard?: string): Promise<void> {
  await fillLoginForm(page, email, password);
  await page.waitForURL((url) => url.pathname !== "/connexion", { timeout: 10_000 });
  if (expectDashboard) {
    await expect(page).toHaveURL(new RegExp(`${expectDashboard}(/|$)`));
  }
}

/**
 * Inscription + connexion via l'UI ; retourne l'utilisateur cree.
 * STUDENT : depuis le KYU, un etudiant inscrit par l'interface n'a acces a rien
 * avant la validation humaine de son dossier. Pour garder l'intention des tests
 * (un etudiant actif), le compte est cree valide par la commande de test du
 * backend `kyu_create_validated_student`, puis connecte par l'interface. Le
 * parcours d'inscription KYU lui-meme est couvert par tests/e2e/kyu.spec.ts.
 */
export async function registerAndLogin(page: Page, role: TestRole, prefix = "test"): Promise<TestUser> {
  if (role === "STUDENT") {
    const { email, password } = createValidatedStudent(prefix);
    await loginViaUi(page, email, password, ROLE_DASHBOARD.STUDENT);
    return { fullName: "Test STUDENT", email, password, role };
  }
  const user = makeTestUser(role, prefix);
  await registerViaUi(page, user);
  await loginViaUi(page, user.email, user.password, ROLE_DASHBOARD[role]);
  return user;
}
