import { expect, test } from "@playwright/test";
import { createArbitrageAccounts, djangoShell, sessionFor } from "../support/arbitrage-accounts";

/**
 * Module Sujets, lot 2b : espace MPME et start-up (GCL-SPEC-VAL-2026-01 §5 ; GCL-SPEC-DASH-2026-01 §4.4).
 * « Sujets pour votre entreprise », « Nous pouvons réaliser ce sujet », mise en relation avec un jeune chercheur
 * (invitation puis conversation dans la messagerie, décision Q10), candidature d'une MPME porteuse, guichet DSEC.
 * Prérequis : `manage.py seed_demo` (catalogue des 464 sujets importé) et `SUJETS_ENABLED=true`.
 * Écrit au lot 2b, non exécuté à ce stade (exécution à la recette du lot 4).
 */

const BASE = "/tableau-de-bord/pme/sujets";

/** Prépare les données : fiche entreprise et déclaration de la MPME, date de naissance du chercheur, un sujet ouvert. */
function prepare(smeId: string, researcherId: string): { aValider: string; ouvert: string; dsec: string } {
  const output = djangoShell(
    `
import json, os, datetime
from arbitrage.models import EvaluatedEntity
from registration.models import RegistrationFiche
from sujets.models import ManifestationCapacite, ProfilCapacite, Sujet, SuiviSujet
sme, researcher = os.environ["SME_ID"], os.environ["RESEARCHER_ID"]
EvaluatedEntity.objects.get_or_create(owner_id=sme, kind="SME", defaults={"name": "Atelier E2E SARL", "sector": "Mines"})
ProfilCapacite.objects.update_or_create(user_id=sme, defaults={"domaines": ["INGENIERIE_MINES"], "guichets": ["GCL-MVCS"]})
today = datetime.date.today()
RegistrationFiche.objects.create(user_id=researcher, kind="ETUDIANT", form_code="FE-GCL-ETUDIANT-2026", schema_version="1",
    answers={"date_naissance": today.replace(year=today.year - 30).isoformat(), "statut_academique": "DOCTORAT"})
base = Sujet.objects.filter(publie=True, hors_ligne=False, niveau="MOYEN", porteurs_code="MIXTE", province="", guichet__code="GCL-MVCS").order_by("code")
a_valider = base.filter(statut="A_VALIDER").first()
ouvert = base.exclude(id=a_valider.id).first()
# Rejouable : les declarations laissees par un passage precedent sont retirees (le compteur repart de zero).
ManifestationCapacite.objects.filter(sujet=a_valider, statut="ACTIVE").update(statut="RETIREE")
# Seul le chercheur de ce passage suit le sujet ouvert : la carte a inviter est la sienne.
SuiviSujet.objects.filter(sujet=ouvert).exclude(user_id=researcher).delete()
Sujet.objects.filter(id=ouvert.id).update(statut="OUVERT", phase="FINANCE_OUVERT")
dsec = Sujet.objects.filter(hors_ligne=True).order_by("code").first()
print("E2E_SUJETS=" + json.dumps({"aValider": a_valider.code, "ouvert": ouvert.code, "dsec": dsec.code}))
`,
    { SME_ID: smeId, RESEARCHER_ID: researcherId },
  );
  const line = output.split("\n").find((l) => l.startsWith("E2E_SUJETS="));
  if (!line) throw new Error(`Préparation impossible :\n${output}`);
  return JSON.parse(line.slice("E2E_SUJETS=".length));
}

test("la MPME déclare sa capacité, invite un jeune chercheur, échange avec lui et candidate", async ({ browser }) => {
  test.setTimeout(180_000);
  const [sme, researcher, otherSme] = createArbitrageAccounts(["SME", "RESEARCHER", "SME"], "sujets-mpme");
  const codes = prepare(sme!.id, researcher!.id);
  const { page } = await sessionFor(browser, sme!);

  // « Sujets pour votre entreprise » : encadré du doc 2 §9.2, sujets routés, élargissement.
  await page.goto("/tableau-de-bord/pme");
  await page.getByRole("link", { name: "Sujets pour votre entreprise" }).first().click();
  await expect(page).toHaveURL(new RegExp(`${BASE}$`));
  await expect(page.getByTestId("encart-sujets-mpme")).toContainText("Des sujets pour votre entreprise");
  await expect(page.getByTestId("sujets-mpme-liste")).toBeVisible();
  await page.getByTestId("elargir").check();
  await expect(page.getByText(/sujets? dans tout le catalogue/)).toBeVisible();

  // « Nous pouvons réaliser ce sujet » avant la validation : message de confirmation du doc 2 §9.5.
  await page.goto(`${BASE}/${codes.aValider}`);
  await page.getByLabel("Courte description de votre capacité").fill("Nous usinons déjà ces pièces pour deux sociétés minières du Katanga.");
  await page.getByLabel("Équipements").fill("Tour CN, fraiseuse, banc d'essai");
  await page.getByRole("button", { name: "Nous pouvons réaliser ce sujet" }).click();
  await expect(page.getByTestId("confirmation-capacite")).toHaveText(
    "Votre entreprise figure parmi celles qui peuvent réaliser ce sujet. Vous serez prévenu dès son ouverture.",
  );
  await expect(page.getByTestId("entreprises-capables")).toContainText("1 entreprise capable");

  // Le jeune chercheur suit le sujet ouvert ; la MPME le voit (sans coordonnées) et l'invite.
  const chercheur = await sessionFor(browser, researcher!);
  expect((await chercheur.page.request.post(`/api/v1/sujets/${codes.ouvert}/suivi`)).status()).toBe(200);
  await page.goto(`${BASE}/${codes.ouvert}`);
  const card = page.getByTestId("chercheurs").locator("li").first();
  await expect(card).not.toContainText("@");
  await card.getByRole("button", { name: "Inviter à former un binôme" }).click();
  await card.getByLabel("Message (facultatif)").fill("Rejoignez notre équipe pour ce prototype.");
  await card.getByRole("button", { name: "Envoyer l'invitation" }).click();
  await expect(page.getByTestId("mes-invitations")).toContainText("En attente de réponse");

  // Le chercheur accepte (composant de son espace, Lot 2a) : la conversation BINOME s'ouvre.
  const invitations = await (await chercheur.page.request.get("/api/v1/binomes/invitations")).json();
  const invitationId = invitations.data[0].id as string;
  const accepted = await chercheur.page.request.post(`/api/v1/binomes/invitations/${invitationId}/reponse`, { data: { decision: "ACCEPT" } });
  const conversationId = (await accepted.json()).data.conversationId as string;
  await page.reload();
  await expect(page.getByTestId("mes-invitations")).toContainText("Acceptée");
  await page.getByTestId("mes-invitations").getByRole("link", { name: "Conversation" }).click();
  await expect(page).toHaveURL(new RegExp(`${BASE}/messages/${conversationId}$`));
  const text = `Bonjour, parlons du prototype (E2E ${Date.now()})`;
  await page.getByLabel("Votre message").fill(text);
  await page.getByRole("button", { name: "Envoyer le message" }).click();
  await expect(page.getByText(text)).toBeVisible();
  await chercheur.page.goto(`/chercheur/messages/${conversationId}`);
  await expect(chercheur.page.getByLabel("Messages de la conversation").getByText(text)).toBeVisible();

  // Personne d'autre ne lit la conversation.
  const intrus = await sessionFor(browser, otherSme!);
  expect((await intrus.page.request.get(`/api/v1/messagerie/conversations/${conversationId}`)).status()).toBe(404);

  // Candidature comme porteur : au moins un jeune chercheur associé, participation facultative et masquée.
  await page.goto(`${BASE}/${codes.ouvert}/candidater`);
  await page.getByLabel(/société à capitaux congolais/).check();
  await page.getByLabel(/Capacité technique/).fill("Atelier de 400 m2, 12 techniciens, commandes en cours pour deux mines.");
  await page.getByLabel(/Programme de travail/).fill("Prototype en quatre mois, essais au laboratoire, livrables trimestriels.");
  await expect(page.getByText("Ce champ est facultatif. Il n'est pas pris en compte dans la sélection.")).toBeVisible();
  await page.getByRole("button", { name: "Déposer ma candidature" }).click();
  await expect(page.getByTestId("confirmation-candidature")).toContainText(`Votre candidature pour le sujet ${codes.ouvert} a bien été reçue`);
  await page.goto(`${BASE}/mes-sujets`);
  await expect(page.getByText(codes.ouvert).first()).toBeVisible();
});

test("un sujet DSEC est affiché sans action en ligne", async ({ browser }) => {
  const [sme, researcher] = createArbitrageAccounts(["SME", "RESEARCHER"], "sujets-mpme-dsec");
  const codes = prepare(sme!.id, researcher!.id);
  const { page } = await sessionFor(browser, sme!);
  await page.goto(`${BASE}/${codes.dsec}`);
  await expect(page.getByText(/relève du guichet DSEC/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Nous pouvons réaliser ce sujet" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Candidater" })).toHaveCount(0);
});

for (const width of [375, 768, 1280]) {
  test(`rubrique Sujets lisible à ${width} px`, async ({ browser }) => {
    const [sme] = createArbitrageAccounts(["SME"], `sujets-mpme-${width}`);
    const { page } = await sessionFor(browser, sme!);
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${BASE}?statut=A_VALIDER`);
    await expect(page.getByRole("navigation", { name: "Rubrique Sujets" })).toBeVisible();
    await expect(page.getByTestId("encart-sujets-mpme")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
}
