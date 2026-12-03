import { test, expect } from "@playwright/test";
import { ADMIN_CREDENTIALS, loginViaUi, makeTestUser, nextRegistrationStep } from "../support/auth";
import { BASE_URL, newIsolatedSession } from "../support/context";
import { invitationLinkFor } from "../support/encadrement";
import { throttle } from "../support/rate-limit";

/**
 * Profil « Institutions » (dossier des contenus v3.1, Partie C) : comptes ouverts uniquement par
 * l'administration (decision du 25 octobre 2026). Pas d'inscription libre (?profil=institution affiche un
 * avis), invitation depuis /admin/institutions, inscription par le lien (role impose, institution
 * pre-remplie, consentement obligatoire), message de presentation, depot d'un verrou marque « institution
 * publique », fiche d'enregistrement FE-GCL-DONNEUR-ORDRES-2026 dans l'espace, suivi du verrou et
 * indicateurs nationaux en donnees agregees seulement.
 * Prerequis : guichets actifs (seed de demonstration).
 */
test("institution : invitation par l'administration, verrou « institution publique », données agrégées seulement", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const user = makeTestUser("COMPANY", "institution");
  const name = `Ministère E2E ${Date.now()}`;

  // --- 0. Plus d'inscription libre : avis et lien vers le contact ------------------------------------------
  const visitor = await newIsolatedSession(browser);
  await visitor.page.goto("/inscription?profil=institution");
  const notice = visitor.page.getByTestId("institution-notice");
  await expect(notice).toContainText("sont créés par l'équipe du Programme", { timeout: 15_000 });
  await expect(notice.getByRole("link", { name: "Contacter l'équipe du Programme" })).toHaveAttribute("href", "/contact?objet=autre");
  await visitor.page.goto("/inscription");
  await expect(visitor.page.locator("#role option[value='INSTITUTION']")).toHaveCount(0);
  await visitor.context.close();

  // --- 1. L'administration invite l'institution -------------------------------------------------------------
  const admin = await newIsolatedSession(browser);
  await loginViaUi(admin.page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, "/admin");
  await admin.page.goto("/admin/institutions");
  await expect(admin.page.getByRole("heading", { level: 1, name: "Institutions" })).toBeVisible({ timeout: 15_000 });
  // Formulaire en modale à deux étapes : institution, puis personne de contact.
  await admin.page.getByRole("button", { name: "Inviter une institution" }).click();
  await admin.page.locator("#institution-name").fill(name);
  await admin.page.getByRole("button", { name: "Suivant" }).click();
  await admin.page.locator("#institution-contact-name").fill(user.fullName);
  await admin.page.locator("#institution-contact-title").fill("Directeur de cabinet");
  await admin.page.locator("#institution-contact-email").fill(user.email);
  await admin.page.getByRole("button", { name: "Enregistrer l'invitation" }).click();
  await expect(admin.page.getByText("Invitation enregistrée")).toBeVisible({ timeout: 15_000 });
  const row = admin.page.getByTestId("institution-invitation").filter({ hasText: name });
  await expect(row).toContainText("En attente", { timeout: 15_000 });
  await expect(row).toContainText(user.email);

  // --- 2. La personne de contact s'inscrit par le lien : role impose, institution pre-remplie -------------
  const { page, context } = await newIsolatedSession(browser);
  await page.goto(invitationLinkFor(user.email));
  await expect(page.getByTestId("invitation-banner")).toContainText(name, { timeout: 15_000 });
  await expect(page.locator("#role")).toBeDisabled();
  await expect(page.locator("#role")).toHaveValue("INSTITUTION");
  await expect(page.locator("#organization")).toHaveValue(name);
  await expect(page.locator("#fullName")).toHaveValue(user.fullName);
  await page.locator("#email").fill(user.email);
  await page.locator("#phone").fill("+243812345678");
  await nextRegistrationStep(page);
  await page.locator("#password").fill(user.password);
  // Consentement obligatoire (case non pre-cochee) : sans elle, la demande n'est pas envoyee.
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText("Vous devez accepter les Conditions d'utilisation et la Politique de confidentialité.")).toBeVisible();
  await page.locator("#acceptTerms").check();
  await page.locator("#acceptPolicies").check(); // dossier v7.5 : politiques acceptees en ligne
  await throttle("register", 6, 70_000);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText("Votre compte est prêt")).toBeVisible({ timeout: 15_000 });
  await loginViaUi(page, user.email, user.password, "/institution");

  // --- 3. Message de presentation (aucun message de bienvenue n'est prevu pour ce profil) -----------------
  const first = page.getByTestId("welcome-first");
  await expect(first.getByRole("heading", { level: 2 })).toHaveText(`Bienvenue, ${name}.`, { timeout: 15_000 });
  await expect(first).toContainText("Montrer l'exemple : confier nos besoins à notre jeunesse.");
  await expect(first.getByTestId("welcome-actions")).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("welcome-about-link")).toBeVisible({ timeout: 15_000 });
  // Seul rappel des connexions suivantes : la fiche d'enregistrement, tant qu'elle n'est pas soumise.
  const short = page.getByTestId("welcome-short");
  await expect(short.getByTestId("welcome-short-text")).toContainText("votre fiche d'enregistrement");
  await expect(short.getByRole("link", { name: "Compléter ma fiche d'enregistrement" })).toHaveAttribute(
    "href",
    "/institution/fiche-enregistrement",
  );

  // --- 3 bis. Ma fiche d'enregistrement : fiche donneur d'ordres, statut « Entreprise publique » d'office ----
  const sidebar = page.locator("aside").first();
  await sidebar.getByRole("link", { name: "Ma fiche d'enregistrement" }).click();
  await page.waitForURL(/\/institution\/fiche-enregistrement$/);
  await expect(page.getByTestId("fiche-form-code")).toContainText("FE-GCL-DONNEUR-ORDRES-2026", { timeout: 15_000 });
  await expect(page.locator("#fiche-statut-PUBLIQUE")).toBeChecked();
  await expect(sidebar.locator("a[aria-current='page']")).toHaveText("Ma fiche d'enregistrement");
  // « Mes documents » : la pièce « Fiche entreprise » suit la fiche en ligne (« Fournie » une fois soumise, cf. pytest).
  await page.goto("/institution/documents");
  await expect(page.getByTestId("piece-status-fiche-entreprise")).toHaveText("À déposer", { timeout: 15_000 });
  const overview = await page.request.get(`${BASE_URL}/api/v1/fiches-enregistrement`);
  expect((await overview.json()).data).toEqual([expect.objectContaining({ formCode: "FE-GCL-DONNEUR-ORDRES-2026", href: "/institution/fiche-enregistrement" })]);

  // --- 4. Depot d'un verrou : case « institution publique » cochee d'office --------------------------------
  await page.goto("/institution/verrous/nouvelle");
  // La route « nouvelle » ouvre la modale de dépôt (3 étapes) ; la case « institution publique » est à la dernière étape.
  await expect(page.getByRole("dialog", { name: "Déposer un verrou" })).toBeVisible();
  await expect(page.getByTestId("public-institution-fixed")).toContainText("Institution publique");
  // Une seule entree de menu active : « Déposer un verrou », pas aussi « Mes verrous » (prefixe commun).
  await expect(sidebar.locator("a[aria-current='page']")).toHaveCount(1);
  await expect(sidebar.locator("a[aria-current='page']")).toHaveText("Déposer un verrou");
  await page.locator("#guichetId").selectOption({ index: 1 });
  await page.locator("#title").fill("Compteurs d'eau importés (E2E)");
  await page.locator("#description").fill("Nos bâtiments sont équipés de compteurs d'eau entièrement importés.");
  await page.locator("#challenge").fill("Produire localement des compteurs d'eau étalonnés et réparables.");
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.getByRole("button", { name: "Déposer le verrou" }).click();
  await page.waitForURL(/\/institution\/verrous\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("public-institution-badge")).toBeVisible();
  const id = page.url().split("/").pop()!;
  const detail = await page.request.get(`${BASE_URL}/api/v1/problematiques/${id}`);
  expect((await detail.json()).data.isPublicInstitution).toBe(true);

  // --- 5. Vue d'ensemble et indicateurs : nombres seulement -------------------------------------------------
  await page.goto("/institution");
  await expect(page.getByTestId("own-problems-followup")).toContainText("Compteurs d'eau importés (E2E)", { timeout: 15_000 });
  await page.goto("/institution/indicateurs");
  const national = page.getByTestId("national-indicators");
  await expect(national).toContainText("Données agrégées uniquement", { timeout: 15_000 });
  await expect(page.getByTestId("problems-by-guichet")).toBeVisible();
  const api = await page.request.get(`${BASE_URL}/api/v1/tableau-de-bord/institution/indicateurs`);
  expect(api.status()).toBe(200);
  const body = await api.text();
  // Aucune donnee individuelle : ni adresse e-mail, ni nom d'entreprise de demonstration.
  expect(body).not.toMatch(/@[a-z0-9-]+\.demo\.cd/);
  expect(body).not.toContain("Nzuri Cuivre");

  // Les espaces des autres profils lui sont fermes.
  expect((await page.request.get(`${BASE_URL}/api/v1/tableau-de-bord/entreprise/documents`)).status()).toBe(403);
  expect((await page.request.get(`${BASE_URL}/api/v1/reporting/kpi`)).status()).toBe(403);

  // --- 6. L'administration voit l'invitation acceptee et le compte ------------------------------------------
  await admin.page.reload();
  await expect(admin.page.getByTestId("institution-invitation").filter({ hasText: name })).toContainText("Acceptée", { timeout: 15_000 });
  const account = admin.page.getByTestId("institution-accounts").locator("li").filter({ hasText: name });
  await expect(account).toContainText(user.email);
  await expect(account.getByRole("link", { name: "Voir l'utilisateur" })).toHaveAttribute(
    "href",
    `/admin/utilisateurs?search=${encodeURIComponent(user.email)}`,
  );
  await Promise.all([context.close(), admin.context.close()]);
});
