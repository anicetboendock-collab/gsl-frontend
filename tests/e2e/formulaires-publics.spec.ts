import { test, expect } from "@playwright/test";
import { createArbitrageAccounts, djangoShell, sessionFor } from "../support/arbitrage-accounts";
import { uniqueEmail } from "../support/pdf";

/**
 * Formulaires publics (dossier des contenus v1.8) : contact avec objet pre-rempli
 * (« Signaler un abus »), abonnement a double consentement, demande d'invitation a un
 * evenement a venir, puis traitement par l'administration.
 *
 * La preuve de travail ALTCHA est resolue par le navigateur, comme en production.
 * L'evenement est cree en base (`manage.py shell`) et le lien de confirmation de
 * l'abonnement est recalcule cote serveur : la suite ne lit aucune boite aux lettres.
 */

const SEED_EVENT = `
import os
from datetime import timedelta
from django.utils import timezone
from projects.models import Event
event = Event.objects.create(
    name=os.environ["E2E_EVENT_NAME"], type="LANCEMENT", location="Kinshasa", city="Kinshasa",
    start_date=timezone.now() + timedelta(days=30), is_published=True,
)
print("E2E_EVENT_ID=" + str(event.id))
`;

const CONFIRMATION_TOKEN = `
import os
from contact.models import NewsletterSubscription
from contact.services import confirmation_token
subscription = NewsletterSubscription.objects.get(list="AGENDA", email=os.environ["E2E_EMAIL"])
print("E2E_TOKEN=" + confirmation_token(subscription))
`;

function readLine(output: string, prefix: string): string {
  const line = output.split("\n").find((l) => l.startsWith(prefix));
  if (!line) throw new Error(`Sortie inattendue :\n${output}`);
  return line.slice(prefix.length).trim();
}

test("public forms: abuse report, newsletter double opt-in, invitation request, admin follow-up", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const stamp = Date.now();

  // --- 1. « Signaler un abus » ouvre le formulaire de contact (modale à étapes) avec l'objet pre-rempli ---
  await page.goto("/contact?objet=abus");
  await expect(page.getByRole("heading", { level: 1, name: "Contact" })).toBeVisible();
  const dialog = page.getByRole("dialog", { name: "Écrivez-nous" });
  await expect(dialog).toBeVisible();
  await expect(page.locator("#contact-subject")).toHaveValue("ABUS");
  const next = dialog.getByRole("button", { name: "Suivant" });
  const previous = dialog.getByRole("button", { name: "Précédent" });

  // Étape 1 sans rien remplir : erreurs accessibles, focus sur le premier champ, on reste sur l'étape.
  await expect(dialog).toContainText("Étape 1 sur 3");
  await next.click();
  await expect(dialog.getByRole("alert").filter({ hasText: "à corriger" })).toContainText("à corriger");
  await expect(page.locator("#contact-fullName")).toBeFocused();
  await expect(dialog).toContainText("Étape 1 sur 3");

  const reporter = `Signalement E2E ${stamp}`;
  await page.locator("#contact-fullName").fill(reporter);
  await page.locator("#contact-email").fill(uniqueEmail("abus"));
  await next.click();

  // Étape 2 : « Je suis… » ne remplace pas l'objet pre-rempli ; « Précédent » conserve la saisie.
  await expect(dialog).toContainText("Étape 2 sur 3");
  await page.locator("#contact-audience").selectOption("PME");
  await expect(page.locator("#contact-subject")).toHaveValue("ABUS");
  await previous.click();
  await expect(dialog).toContainText("Étape 1 sur 3");
  await expect(page.locator("#contact-fullName")).toHaveValue(reporter);
  await next.click();
  await page.locator("#contact-message").fill("Une personne demande 50 dollars pour inscrire mon entreprise au Parcours PME.");
  await next.click();

  // Étape 3 : consentement obligatoire.
  await expect(dialog).toContainText("Étape 3 sur 3");
  const consent = dialog.getByRole("checkbox", { name: /J'accepte la Politique de confidentialité/ });
  await expect(consent).not.toBeChecked();
  await dialog.getByRole("button", { name: "Envoyer mon message" }).click();
  await expect(dialog.getByRole("alert").filter({ hasText: "à corriger" })).toBeVisible();
  await consent.check();
  await dialog.getByRole("button", { name: "Envoyer mon message" }).click();
  const success = page.getByTestId("form-success");
  await expect(success).toContainText("Votre message a bien été envoyé", { timeout: 60_000 });
  await expect(success).toContainText("Nous répondons sous 5 jours ouvrables.");
  const reference = (await success.locator(".font-mono").innerText()).trim();
  expect(reference).toMatch(/^MSG-\d{4}-[0-9A-F]{6}$/);
  await dialog.getByRole("button", { name: "Fermer" }).last().click();
  await expect(dialog).toBeHidden();

  // --- 2. Abonnement a l'agenda : double consentement -----------------------------------------------------
  const subscriber = uniqueEmail("agenda");
  await page.goto("/formulaires/newsletter?liste=agenda");
  await expect(page.getByRole("heading", { level: 1, name: "Recevoir l'agenda par courriel" })).toBeVisible();
  // Le formulaire s'ouvre en modale (une seule étape) dès le chargement de la page.
  const newsletterDialog = page.getByRole("dialog", { name: "Recevoir nos messages" });
  await expect(newsletterDialog).toBeVisible();
  await newsletterDialog.locator("#newsletter-email").fill(subscriber);
  await newsletterDialog.getByRole("checkbox", { name: /J'accepte les Conditions d'utilisation et la Politique de confidentialité/ }).check();
  await newsletterDialog.getByRole("button", { name: "M'inscrire" }).click();
  await expect(newsletterDialog.getByTestId("form-success")).toContainText("Vérifiez votre boîte de réception", { timeout: 60_000 });
  await newsletterDialog.getByRole("button", { name: "Fermer" }).last().click();
  await expect(newsletterDialog).toBeHidden();

  const token = readLine(djangoShell(CONFIRMATION_TOKEN, { E2E_EMAIL: subscriber }), "E2E_TOKEN=");
  await page.goto(`/formulaires/newsletter/confirmation?jeton=${encodeURIComponent(token)}`);
  await page.getByRole("button", { name: "Confirmer mon inscription" }).click();
  await expect(page.getByTestId("form-success")).toContainText("Inscription confirmée");

  // --- 3. Demande d'invitation sur un evenement a venir ------------------------------------------------------
  const eventName = `Lancement E2E ${stamp}`;
  const eventId = readLine(djangoShell(SEED_EVENT, { E2E_EVENT_NAME: eventName }), "E2E_EVENT_ID=");
  await page.goto(`/formulaires/demande-invitation?evenement=${eventId}`);
  await expect(page.getByTestId("invitation-event")).toContainText(eventName);
  // Le formulaire s'ouvre en modale (une seule étape) dès le chargement de la page.
  const invitationDialog = page.getByRole("dialog", { name: "Votre demande d'invitation" });
  await expect(invitationDialog).toBeVisible();
  const guest = `Invitée E2E ${stamp}`;
  await invitationDialog.locator("#invitation-fullName").fill(guest);
  await invitationDialog.locator("#invitation-institution").fill("Gécamines");
  await invitationDialog.locator("#invitation-function").fill("Directrice des achats");
  await invitationDialog.locator("#invitation-email").fill(uniqueEmail("invitation"));
  await invitationDialog.locator("#invitation-motive").fill("Présenter nos besoins d'achat aux PME congolaises.");
  await invitationDialog.getByRole("checkbox", { name: /J'accepte les Conditions d'utilisation/ }).check();
  await invitationDialog.getByRole("button", { name: "Demander une invitation" }).click();
  await expect(invitationDialog.getByTestId("form-success")).toContainText("Votre demande d'invitation est enregistrée", { timeout: 60_000 });

  // Un evenement inconnu est refuse.
  await page.goto("/formulaires/demande-invitation?evenement=00000000-0000-0000-0000-000000000000");
  await expect(page.getByTestId("invitation-closed")).toBeVisible();

  // --- 4. L'administration voit le message, l'abonnement et la demande ---------------------------------------
  const [account] = createArbitrageAccounts(["ADMIN"], "forms");
  const admin = await sessionFor(browser, account!);
  await admin.page.goto("/admin/messages");
  await admin.page.locator("#messages-search").fill(reference);
  const item = admin.page.getByTestId("messages-list").getByRole("button", { name: new RegExp(reporter) });
  await expect(item).toBeVisible({ timeout: 15_000 });
  await item.click();
  const detail = admin.page.getByTestId("message-detail");
  await expect(detail).toContainText("Signaler un abus");
  await expect(detail).toContainText("50 dollars");
  // Clore un message passe par une modale qui exige un motif (au moins 10 caractères).
  await detail.getByRole("button", { name: "Clore le message" }).click();
  const closeDialog = admin.page.getByRole("dialog", { name: "Clore le message" });
  await closeDialog.getByRole("button", { name: "Clore le message" }).click();
  await expect(closeDialog.getByRole("alert")).toContainText("motif");
  await closeDialog.getByLabel(/Motif/).fill("Signalement traité, sans suite nécessaire.");
  await closeDialog.getByRole("button", { name: "Clore le message" }).click();
  await expect(detail).toContainText("Clos", { timeout: 10_000 });

  await admin.page.goto("/admin/abonnements");
  await expect(admin.page.getByTestId("subscriptions-list")).toContainText(subscriber, { timeout: 15_000 });

  await admin.page.goto(`/admin/invitations?evenement=${eventId}`);
  const request = admin.page.getByTestId("invitation-requests").locator("div", { hasText: guest }).first();
  await expect(request).toBeVisible({ timeout: 15_000 });
  await admin.page.getByTestId("invitation-requests").getByRole("button", { name: "Accepter et envoyer l'invitation" }).first().click();
  // Confirmation en modale : l'envoi de l'invitation est définitif.
  await admin.page.getByRole("dialog", { name: "Accepter la demande" }).getByRole("button", { name: "Accepter et envoyer l'invitation" }).click();
  await expect(admin.page.getByText("Invitation envoyée")).toBeVisible({ timeout: 10_000 });

  await admin.context.close();
});
