import { test, expect } from "@playwright/test";
import { djangoShell } from "../support/arbitrage-accounts";
import { sessionWithTokens } from "../support/encadrement";
import { INTERNAL_OFFICERS, loginInternalOfficer } from "../support/internal";
import { uniqueEmail } from "../support/pdf";

/**
 * Tableau de bord du responsable du suivi du Mémoire-projet (dossier v3.1, Partie C, section 1) :
 * connexion avec double authentification (compte de démonstration, secret TOTP connu), vue d'ensemble
 * filtrable, fiche du projet de démonstration (validations de la supervision, tranches, fil d'échanges),
 * indicateurs et annuaire ; un responsable sans MFA ne voit que l'écran d'activation.
 * Prérequis : `manage.py seed_demo` (compte suivi.memoire@gcl.demo.cd et dossier de démonstration).
 */

test("le responsable du suivi se connecte avec sa double authentification et suit les projets", async ({ page }) => {
  test.setTimeout(120_000);
  const officer = INTERNAL_OFFICERS.memoire;
  await loginInternalOfficer(page, officer.email, officer.secret);
  await expect(page).toHaveURL(/\/suivi-memoire(\/|$)/);
  await expect(page.getByRole("heading", { level: 1, name: "Suivi du Mémoire-projet d'entreprise" })).toBeVisible({ timeout: 20_000 });
  const table = page.getByTestId("officer-projects");
  await expect(table).toBeVisible({ timeout: 20_000 });
  const demo = table.locator("tr").filter({ hasText: "Micro-assurance paramétrique" });
  await expect(demo).toHaveCount(1);

  // Filtre par étape (boutons de la synthèse) puis retour.
  await page.getByLabel("Recherche").fill("Micro-assurance");
  await expect(table.locator("tbody tr")).toHaveCount(1, { timeout: 15_000 });

  // Fiche du projet : supervision, tranches, fil d'échanges et historique, sans saisie de montant ni de paiement.
  await demo.getByRole("link", { name: /Ouvrir/ }).click();
  await page.waitForURL(/\/suivi-memoire\/projets\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 2, name: "Livrables et tranches de bourse" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("deliverable-timeline")).toBeVisible();
  await expect(page.getByTestId("payment-form-1")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Fiche du dossier" })).toHaveCount(0);
  await expect(page.getByTestId("project-thread")).toContainText("Réunion tripartite");
  await page.getByTestId("thread-compose-open").click();
  await page.getByLabel("Votre message").fill("Point d'étape prévu la semaine prochaine (test E2E).");
  await page.getByRole("dialog").getByRole("button", { name: "Envoyer" }).click();
  await expect(page.getByTestId("project-thread")).toContainText("Point d'étape prévu la semaine prochaine", { timeout: 15_000 });

  await page.goto("/suivi-memoire/indicateurs");
  await expect(page.getByRole("heading", { level: 1, name: "Indicateurs du Mémoire-projet" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("list", { name: "Projets par étape" })).toBeVisible();

  await page.goto("/suivi-memoire/annuaire");
  await expect(page.getByRole("heading", { level: 1, name: "Annuaire des interlocuteurs" })).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("Type d'organisation").selectOption("ENTREPRISE");
  await expect(page.getByText("AgroCongo", { exact: false }).first()).toBeVisible({ timeout: 15_000 });
});

test("un responsable du suivi sans double authentification ne voit que son activation", async ({ browser }) => {
  const email = uniqueEmail("suivi-sans-mfa");
  const output = djangoShell(
    `
import uuid
from django.utils import timezone
from accounts.models import User, UserRoleAssignment
from accounts.services import _issue_tokens
u = User.objects.create(email=${JSON.stringify(email)}, password_hash="!", full_name="Responsable sans MFA", status="ACTIVE", email_verified_at=timezone.now())
UserRoleAssignment.objects.create(user=u, role="FOLLOWUP_OFFICER")
access, refresh, _ = _issue_tokens(u, uuid.uuid4(), record_client=False)
print("E2E_TOKENS=" + access + " " + refresh)
`,
  );
  const line = output.split("\n").find((l) => l.startsWith("E2E_TOKENS="));
  if (!line) throw new Error(`Preparation impossible :\n${output}`);
  const [accessToken, refreshToken] = line.slice("E2E_TOKENS=".length).split(" ");
  const session = await sessionWithTokens(browser, { accessToken: accessToken!, refreshToken: refreshToken! });
  await session.page.goto("/suivi-memoire");
  await expect(session.page.getByText("Double authentification obligatoire")).toBeVisible({ timeout: 20_000 });
  await expect(session.page.getByRole("button", { name: "Activer la double authentification" })).toBeVisible();
  await expect(session.page.getByTestId("officer-projects")).toHaveCount(0);
  const api = await session.page.request.get("/api/v1/suivi-memoire/projets");
  expect(api.status()).toBe(403);
  expect((await api.json()).error.code).toBe("MFA_REQUIRED");
  await session.context.close();
});
