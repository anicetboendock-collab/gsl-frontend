import { test, expect } from "@playwright/test";
import { loginViaUi, ADMIN_CREDENTIALS, ROLE_DASHBOARD } from "../support/auth";
import { newIsolatedSession } from "../support/context";
import { createArbitrageAccounts, djangoShell, sessionFor } from "../support/arbitrage-accounts";

/**
 * Module « Sujets », Lot 1 (GCL-SPEC-VAL-2026-01 §11.2, scénarios 2, 3 et 5) : un visiteur voit la fiche publique sans
 * bouton de validation ; une société minière vérifiée valide un sujet depuis un téléphone (cahier complet affiché,
 * questionnaire, accusé de réception) ; le responsable du suivi vérifie la validation ; le sujet passe à « Validé ».
 *
 * Prérequis : SUJETS_ENABLED vrai (défaut en développement) et catalogue importé (`load_sujets`, appelé par seed_demo).
 */
/**
 * Rejouable : un sujet publie « à valider » du secteur minier, sans aucune validation (un passage precedent fait
 * passer le sien a « Validé »). Le premier libre dans l'ordre des codes, MPE-MIN-03 sur une base neuve.
 */
function sujetLibre(): string {
  const output = djangoShell(
    [
      "from matching.domains import guichets_for_secteur",
      "from sujets.models import Sujet",
      'qs = Sujet.objects.filter(publie=True, hors_ligne=False, statut="A_VALIDER", guichet__code__in=guichets_for_secteur("MINES"), validations__isnull=True, engagements_apport__isnull=True, preuves_comite__isnull=True)',
      'print("E2E_CODE=" + qs.filter(code__startswith="MPE-MIN").order_by("code").values_list("code", flat=True).first())',
    ].join("\n"),
  );
  const line = output.split("\n").find((l) => l.startsWith("E2E_CODE="));
  if (!line || line.endsWith("None")) throw new Error(`Aucun sujet libre :\n${output}`);
  return line.slice("E2E_CODE=".length).trim();
}

test.use({ viewport: { width: 375, height: 812 } });

test("visiteur, puis validation par une société minière vérifiée et vérification par l'Incubateur", async ({ browser, page }) => {
  test.setTimeout(300_000);
  const CODE = sujetLibre();

  // --- Scénario 2 : fiche publique sans bouton ni donnée confidentielle -------------------------------------------
  await page.goto(`/sujets/${CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Cahier des charges")).toBeVisible();
  await expect(page.getByRole("link", { name: /Voir dans le recueil, p\. \d+/ })).toHaveAttribute("href", /#page=\d+$/);
  await expect(page.getByRole("button", { name: /Valider/ })).toHaveCount(0);

  // --- Compte de la société, vérifié (fiche FE-GCL-DONNEUR-ORDRES-2026 recevable) -------------------------------
  const [account] = createArbitrageAccounts(["COMPANY"], "sujets");
  djangoShell(
    [
      "from accounts.models import CompanyProfile, User",
      "from registration.models import RegistrationFiche",
      `u = User.objects.get(email="${account!.email}")`,
      'CompanyProfile.objects.update_or_create(user=u, defaults={"name": "Société minière du Lualaba E2E", "sector": "MINES"})',
      'RegistrationFiche.objects.create(user=u, kind="DONNEUR_ORDRES", form_code="FE-GCL-DONNEUR-ORDRES-2026", schema_version="1", status="RECEVABLE")',
    ].join("\n"),
  );
  const company = await sessionFor(browser, account!);
  await company.page.setViewportSize({ width: 375, height: 812 });

  // --- Scénario 3 : validation depuis un téléphone -------------------------------------------------------------
  await company.page.goto(`/entreprise/sujets/${CODE}`);
  await expect(company.page.getByText("Cahier des charges à valider (intégral)")).toBeVisible({ timeout: 20_000 });
  await company.page.getByLabel(/J'ai lu l'intégralité du cahier des charges/).check();
  await company.page.getByLabel("Oui, de façon fréquente").check();
  await company.page.getByLabel("Oui", { exact: true }).check();
  await company.page.getByRole("group", { name: "Votre avis global *" }).getByLabel("Validé", { exact: true }).check();
  await company.page.getByLabel(/Quel volume achetez-vous par an/).fill("1 200 tonnes");
  await company.page.getByLabel(/Je déclare que ni mon organisation/).check();
  await company.page.getByLabel("Nom du signataire *").fill("Jeanne Mbuyi");
  await company.page.getByLabel("Fonction *").fill("Directrice des achats");
  await company.page.getByLabel(/dans la limite des ressources de l'exercice/).check();
  await expect(company.page.getByText(/Brouillon enregistré/)).toBeVisible();
  await company.page.getByRole("button", { name: "Envoyer ma réponse" }).click();
  const accuse = company.page.getByRole("status");
  await expect(accuse).toContainText(/Merci\. Votre validation n° VAL-\d{4}-\d{6} a bien été reçue\./, { timeout: 15_000 });
  const numero = (await accuse.textContent())!.match(/VAL-\d{4}-\d{6}/)![0];

  // --- Vérification par l'Incubateur ---------------------------------------------------------------------------
  const admin = await newIsolatedSession(browser);
  await loginViaUi(admin.page, ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password, ROLE_DASHBOARD.ADMIN);
  await admin.page.goto("/admin/sujets/verification");
  await admin.page.getByRole("link", { name: numero }).click();
  await expect(admin.page.getByText("Réservés au responsable du suivi")).toBeVisible({ timeout: 15_000 });
  await admin.page.getByRole("button", { name: "Confirmer la validation" }).click();
  await expect(admin.page.getByText("Vérifiée et confirmée")).toBeVisible({ timeout: 15_000 });
  await admin.context.close();

  // --- Le sujet est « Validé » sur la fiche publique ; la validation apparaît dans « Mes validations » ------------
  await page.goto(`/sujets/${CODE}`);
  await expect(page.getByText("Validé", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("1 200 tonnes")).toHaveCount(0);
  await company.page.goto("/entreprise/sujets/mes-validations");
  await expect(company.page.getByRole("link", { name: numero })).toBeVisible({ timeout: 15_000 });
  await company.context.close();
});
