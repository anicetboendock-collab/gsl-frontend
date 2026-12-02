import { test, expect } from "@playwright/test";
import { createArbitrageAccounts, djangoShell, sessionFor } from "../support/arbitrage-accounts";
import { BASE_URL } from "../support/context";
import { cookieConsentStorageState } from "../support/cookie-consent";

/**
 * Tableaux de bord (dossier des contenus v1.8, Partie C) :
 * - message de bienvenue : complet a la premiere connexion (une seule fois, etat conserve par le
 *   serveur), puis message court « Bon retour, … » et lien « Revoir le message de bienvenue » ;
 * - « Mes documents » : l'accuse de reception de candidature est delivre a la soumission, il est
 *   verifiable sans connexion sur /verifier ; l'administration le revoque et il reste verifiable,
 *   au statut « Révoquée ».
 */

/** Candidature soumise par les vrais services (accords d'encadrement acquis en base) ; renvoie le code de l'accuse. */
function submitResearcherApplication(userId: string): { applicationId: string; number: string; code: string } {
  const output = djangoShell(
    `
import json, os
from applications import services
from applications.testing import grant_endorsements
from core.demo.runtime import make_pdf, upload_scanned
from documents.models import OfficialDocument
from guichets.models import Guichet
uid = os.environ["E2E_USER_ID"]
guichet = Guichet.objects.filter(status="ACTIVE", is_sensitive=False).order_by("order").first()
cv = upload_scanned(make_pdf("CV E2E", ["Curriculum vitae de test"]), "cv.pdf", uid, "CONFIDENTIAL")
form = {"institution": "Universite de Lubumbashi", "grade": "Chercheur", "highest_degree": "Doctorat",
        "research_domains": "Hydrometallurgie", "cv": str(cv.id)}
draft = services.create_draft_application(uid, {"guichet_id": str(guichet.id), "form_data": form})
grant_endorsements(draft["id"])
services.submit_application(draft["id"], uid, [str(cv.id)])
doc = OfficialDocument.objects.get(kind="ACCUSE_RECEPTION", source_id=str(draft["id"]))
print("E2E_JSON=" + json.dumps({"applicationId": str(draft["id"]), "number": doc.number, "code": doc.verification_code}))
`,
    { E2E_USER_ID: userId },
  );
  const line = output.split("\n").find((l) => l.startsWith("E2E_JSON="));
  if (!line) throw new Error(`Soumission impossible :\n${output}`);
  return JSON.parse(line.slice("E2E_JSON=".length));
}

test("le message de bienvenue complet n'est affiché qu'une fois, puis le message court", async ({ browser }) => {
  const [researcher] = createArbitrageAccounts(["RESEARCHER"], "bienvenue");
  const { page, context } = await sessionFor(browser, researcher!);

  await page.goto("/chercheur");
  const first = page.getByTestId("welcome-first");
  await expect(first).toBeVisible({ timeout: 15_000 });
  // Dossier v3.1 : message de presentation du profil, puis message de bienvenue et premieres actions.
  await expect(first.getByRole("heading", { level: 2 })).toHaveText("Bienvenue, E2E !");
  await expect(first.getByTestId("welcome-presentation")).toContainText("Dans votre tableau de bord :");
  await expect(first.getByRole("heading", { level: 3 })).toHaveText("Bienvenue dans Génération Contenu Local, E2E !");
  await expect(first).toContainText("Pour bien commencer :");
  await expect(first.getByRole("link", { name: "Compléter mon profil" })).toHaveAttribute("href", "/chercheur/profil");
  await expect(first.getByRole("link", { name: "Explorer les verrous" })).toHaveAttribute("href", "/chercheur/problematiques");

  // Connexion suivante : message court calcule a partir de l'etat reel du compte.
  await page.reload();
  await expect(page.getByTestId("welcome-first")).toHaveCount(0);
  await expect(page.getByTestId("welcome-short-text")).toContainText("Bon retour, E2E. Votre projet avance : votre fiche d'enregistrement n'est pas encore commencée.", {
    timeout: 15_000,
  });
  await page.getByTestId("welcome-replay").click();
  await expect(page.getByTestId("welcome-first")).toBeVisible();
  // « À propos de mon espace » : la presentation seule, accessible a tout moment.
  await page.getByRole("button", { name: "Fermer le message de bienvenue" }).click();
  await page.getByTestId("welcome-about-link").click();
  await expect(page.getByTestId("welcome-about")).toContainText("Génération Contenu Local est une initiative privée d'intérêt public");
  await expect(page.getByTestId("welcome-actions")).toHaveCount(0);
  await context.close();
});

test("accusé de réception délivré à la soumission, vérifiable publiquement, puis révoqué par l'administration", async ({ browser }) => {
  test.setTimeout(180_000);
  const [researcher, admin] = createArbitrageAccounts(["RESEARCHER", "ADMIN"], "mesdocs");
  const receipt = submitResearcherApplication(researcher!.id);

  // --- Le titulaire le retrouve dans « Mes documents officiels » ---------------------------------------
  const owner = await sessionFor(browser, researcher!);
  await owner.page.goto("/chercheur/documents");
  await expect(owner.page.getByRole("heading", { name: "À consulter" })).toBeVisible({ timeout: 15_000 });
  await expect(owner.page.getByTestId("consult-dossier-guichets")).toContainText("À paraître");
  await expect(owner.page.getByTestId("consult-guide-marches")).toContainText("Télécharger");
  await expect(owner.page.getByTestId("consult-modele-d1")).toContainText("Télécharger (.docx)");
  const official = owner.page.getByTestId(`official-${receipt.number}`);
  await expect(official).toContainText("Accusé de réception de candidature");
  await expect(official).toContainText(receipt.code);
  await expect(official.getByTestId("official-status")).toHaveText("Valide");
  // Téléchargement protégé (bouton, plus un lien direct) et lien de vérification publique.
  await expect(official.getByRole("button", { name: "Télécharger le PDF" })).toBeVisible();
  await expect(official.getByRole("link", { name: "Vérifier" })).toHaveAttribute("href", `/verifier/${receipt.code}`);

  // --- Verification publique, sans connexion --------------------------------------------------------------
  const anonymous = await browser.newContext({ baseURL: BASE_URL, storageState: cookieConsentStorageState(BASE_URL) });
  const publicPage = await anonymous.newPage();
  await publicPage.goto("/verifier");
  await publicPage.locator("#verification-code").fill(receipt.code.replace(/-/g, "").toLowerCase());
  await publicPage.getByRole("button", { name: "Vérifier" }).click();
  await publicPage.waitForURL(new RegExp(`/verifier/${receipt.code}$`));
  const result = publicPage.getByTestId("verification-result");
  await expect(result).toContainText("Document authentique et valide");
  await expect(result).toContainText("Accusé de réception de candidature");
  await expect(publicPage.getByTestId("verification-status")).toHaveText("Valide");
  // Aucune donnee personnelle autre que le titulaire : pas d'adresse e-mail.
  await expect(result).not.toContainText(researcher!.email);

  // --- L'administration revoque le document --------------------------------------------------------------
  const staff = await sessionFor(browser, admin!);
  await staff.page.goto("/admin/documents-officiels");
  await staff.page.locator("#filter-search").fill(receipt.number);
  const row = staff.page.getByTestId("official-documents").locator("tr").filter({ hasText: receipt.number });
  await expect(row).toHaveCount(1, { timeout: 15_000 });
  await row.getByRole("button", { name: "Révoquer" }).click();
  await staff.page.locator("#revocation-reason").fill("Candidature déposée en double (test E2E).");
  await staff.page.getByRole("dialog").getByRole("button", { name: "Révoquer", exact: true }).click();
  await expect(row).toContainText("Révoquée", { timeout: 15_000 });

  // Le document reste verifiable, avec son statut.
  await publicPage.reload();
  await expect(publicPage.getByTestId("verification-status")).toHaveText("Révoquée");
  await expect(publicPage.getByTestId("verification-result")).toContainText("Document authentique, révoqué");
  await owner.page.reload();
  await expect(owner.page.getByTestId(`official-${receipt.number}`).getByTestId("official-status")).toHaveText("Révoquée", { timeout: 15_000 });

  // Un code inconnu n'est jamais presente comme authentique.
  await publicPage.goto("/verifier/ZZZZ-ZZZZ-ZZZZ");
  await expect(publicPage.getByTestId("verification-not-found")).toContainText("Aucun document ne correspond à ce code");

  await Promise.all([owner.context.close(), staff.context.close(), anonymous.close()]);
});
