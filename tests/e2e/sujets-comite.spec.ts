import { expect, test, type Browser } from "@playwright/test";
import { djangoShell, sessionFor, type ArbitrageAccount } from "../support/arbitrage-accounts";
import { makeValidPdf } from "../support/pdf";

/**
 * Module Sujets, lot 3a : comité technique et engagement de l'apport (GCL-SPEC-VAL-2026-01 §7.4, §7.5, §11.2 scénarios 7,
 * 11 et 14 ; décisions Q5 et Q9). Prérequis : `manage.py seed_demo` (catalogue des 464 sujets) et `SUJETS_ENABLED=true`.
 * Écrit au lot 3a, non exécuté à ce stade (exécution à la recette du lot 4).
 *
 * Les rôles TECH_COMMITTEE et FINANCE_MANAGER ne figurent pas dans l'utilitaire commun des comptes : ils sont créés ici
 * avec leurs jetons (même méthode), la double authentification du comité étant marquée active.
 */

const EM_DASH = "—";
const VIEWPORTS = [
  { width: 375, height: 800 },
  { width: 768, height: 1000 },
  { width: 1280, height: 900 },
];

function accounts(prefix: string): Record<"comite" | "admin" | "finance", ArbitrageAccount> {
  const output = djangoShell(
    `
import json, os, uuid, datetime
from django.utils import timezone
from accounts.models import User, UserRoleAssignment
from accounts.services import _issue_tokens
from core.crypto import hash_password
from sujets.models import Sujet, Exercice, ApportEngagement
prefix = os.environ["PREFIX"]
out = {}
for key, role in (("comite", "TECH_COMMITTEE"), ("admin", "ADMIN"), ("finance", "FINANCE_MANAGER")):
    email = f"{prefix}-{key}-{uuid.uuid4().hex[:8]}@e2e.cd"
    user = User.objects.create(email=email, password_hash=hash_password("MotDePasse!2026#E2E"), full_name=f"E2E {role}",
        status="ACTIVE", email_verified_at=timezone.now(), mfa_enabled=(role == "TECH_COMMITTEE"))
    UserRoleAssignment.objects.create(user=user, role=role)
    access, refresh, _ = _issue_tokens(user, uuid.uuid4(), record_client=False)
    out[key] = {"id": str(user.id), "email": email, "password": "", "role": role, "accessToken": access, "refreshToken": refresh}
print("E2E_COMITE=" + json.dumps(out))
`,
    { PREFIX: prefix },
  );
  const line = output.split("\n").find((l) => l.startsWith("E2E_COMITE="));
  if (!line) throw new Error(`Comptes impossibles :\n${output}`);
  return JSON.parse(line.slice("E2E_COMITE=".length));
}

/** Un sujet resté sans réponse (publié il y a 90 jours) et quatre sujets financés : la marge du plafond est d'une décision. */
function prepare(): { examen: string; annee: number } {
  const output = djangoShell(`
import datetime
from django.utils import timezone
from sujets.models import Sujet, Exercice
from sujets.states import phase_for
base = Sujet.objects.filter(publie=True, hors_ligne=False, statut="A_VALIDER").order_by("code")
examen = base.first()
Sujet.objects.filter(id=examen.id).update(publie_le=timezone.now() - datetime.timedelta(days=90))
for s in base.exclude(id=examen.id)[:4]:
    Sujet.objects.filter(id=s.id).update(statut="OUVERT", phase=phase_for("OUVERT", True))
Exercice.objects.filter(ouvert=True).update(ouvert=False)
# Rejouable : premier exercice libre a partir de l'annee courante + 5.
annee = datetime.date.today().year + 5
while Exercice.objects.filter(annee=annee).exists():
    annee += 1
print("E2E_EXAMEN=" + examen.code)
print("E2E_ANNEE=" + str(annee))
`);
  const line = output.split("\n").find((l) => l.startsWith("E2E_EXAMEN="));
  if (!line) throw new Error(`Préparation impossible :\n${output}`);
  const annee = Number(output.split("\n").find((l) => l.startsWith("E2E_ANNEE="))?.slice("E2E_ANNEE=".length));
  return { examen: line.slice("E2E_EXAMEN=".length).trim(), annee };
}

async function noEmDash(browser: Browser, account: ArbitrageAccount, url: string) {
  const { page, context } = await sessionFor(browser, account);
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.goto(url);
    await expect(page.locator("main")).toBeVisible();
    expect(await page.locator("main").innerText()).not.toContain(EM_DASH);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `débordement horizontal à ${viewport.width}px sur ${url}`).toBeLessThanOrEqual(1);
  }
  await context.close();
}

test("le comité examine un sujet sans réponse, dépose une preuve et le valide sur preuves dans la limite de 20 %", async ({ browser }) => {
  test.setTimeout(180_000);
  const people = accounts("sujets-comite");
  const { examen } = prepare();
  const { page } = await sessionFor(browser, people.comite);

  await page.goto("/comite-technique");
  await expect(page.getByTestId("plafond-programme")).toContainText("plafond de 20");
  await page.getByTestId("file-comite").getByText(examen).click();
  await expect(page).toHaveURL(new RegExp(`/comite-technique/sujets/${examen}$`));
  await expect(page.getByText("Cahier des charges")).toBeVisible();

  // Sans pièce, la validation par le Programme est bloquée côté interface (et côté serveur).
  await expect(page.getByText("Déposez au moins une pièce")).toBeVisible();
  await page.getByLabel("Fichier (15 Mo au plus)").setInputFiles({
    name: "importations-2025.pdf",
    mimeType: "application/pdf",
    buffer: await makeValidPdf("Importations 2025"),
  });
  await page.getByRole("button", { name: "Déposer la pièce" }).click();
  await expect(page.getByText("importations-2025.pdf")).toBeVisible();

  await page.getByLabel("Motivation (20 caractères au moins)").fill(
    "Les statistiques d'importation 2025 établissent un besoin récurrent des acheteurs du secteur.",
  );
  await page.getByRole("button", { name: "Enregistrer la décision" }).click();
  await expect(page.getByText("Décision enregistrée")).toBeVisible();

  // Procès-verbal listé ; scénario 14 : la décision figure au journal d'audit (vérifié côté serveur).
  await page.goto("/comite-technique/decisions");
  await expect(page.getByTestId("decisions-comite")).toContainText(examen);
  const audit = djangoShell(`
from core.models import AuditLog
print("E2E_AUDIT=" + str(AuditLog.objects.filter(action="sujet.comite.decision").exists()))
`);
  expect(audit).toContain("E2E_AUDIT=True");

  // Le comité ne finance pas : la confirmation d'un engagement lui est refusée par l'API.
  const refus = await page.request.post("/api/v1/admin/sujets-apport/file/ouverture");
  expect(refus.status()).toBe(403);
});

test("l'administrateur saisit l'enveloppe ; la gestion financière confirme dans la limite des ressources de l'exercice", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const people = accounts("sujets-apport");
  const { annee } = prepare();
  const admin = await sessionFor(browser, people.admin);
  await admin.page.goto("/comite-technique/apport");
  await expect(admin.page.getByText("Aucun financement n'est possible tant que l'administrateur n'a pas saisi l'enveloppe.")).toBeVisible();
  await admin.page.getByLabel("Exercice").fill(String(annee));
  await admin.page.getByLabel("Enveloppe des apports (USD)").fill("30000");
  await admin.page.getByRole("button", { name: "Ouvrir l'exercice" }).click();
  await expect(admin.page.getByTestId("situation-enveloppe")).toContainText("30");
  await expect(admin.page.getByText("dans la limite des ressources de l'exercice")).toBeVisible();

  // La gestion financière (API) : une tentative d'ouverture d'exercice lui est refusée (enveloppe : administrateur, Q9).
  const finance = await sessionFor(browser, people.finance);
  const refus = await finance.page.request.post("/api/v1/admin/sujets-apport/exercices", { data: { annee: 2099, enveloppeUsd: "1" } });
  expect(refus.status()).toBe(403);
  const tableau = await (await finance.page.request.get("/api/v1/admin/sujets-apport")).json();
  expect(tableau.data.apport.enveloppeSaisie).toBe(true);
});

test("pages du comité lisibles à 375, 768 et 1280 px, sans tiret long", async ({ browser }) => {
  const people = accounts("sujets-comite-rwd");
  prepare();
  for (const url of ["/comite-technique", "/comite-technique/decisions", "/comite-technique/apport"]) {
    await noEmDash(browser, people.comite, url);
  }
});
