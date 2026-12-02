import { readFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { test, expect, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { loginViaUi } from "../support/auth";
import { createArbitrageAccounts, djangoShell, sessionFor, type ArbitrageAccount, type ArbitrageRole } from "../support/arbitrage-accounts";
import { cookieConsentStorageState } from "../support/cookie-consent";

/**
 * Moteur d'arbitrage (MoU Partie III) : parcours de bout en bout sur les
 * ecrans web. Les comptes sont crees en base (voir
 * tests/support/arbitrage-accounts.ts : REGULATOR, AUDITOR, FIELD_SURVEYOR et
 * ADMIN ne s'inscrivent pas eux-memes) ; les donnees metier passent par l'API
 * publique, comme le ferait l'application.
 *
 * Deux ecarts assumes avec la production, documentes ici :
 * - l'IAC provient d'une campagne volontairement petite (1 menage, 1 chefferie,
 *   0 photo) alimentee par l'API de synchronisation des brigades ;
 * - le document PDF de la decision est genere par Celery ; sans worker en recette locale,
 *   la tache est executee de facon synchrone via `manage.py shell`.
 */

type Sample = Record<string, Record<string, number>>;
const FIXTURE = path.resolve(__dirname, "../../backend/arbitrage/fixtures/grids_v1.json");
const SAMPLE: Sample = Object.fromEntries(
  (JSON.parse(readFileSync(FIXTURE, "utf8")) as { grids: { code: string; pillars: { criteria: { ref: string; sample_score: number }[] }[] }[] }).grids.map(
    (g) => [g.code, Object.fromEntries(g.pillars.flatMap((p) => p.criteria.map((c) => [c.ref, c.sample_score])))],
  ),
);
const POLYGON = { type: "Polygon", coordinates: [[[25.4, -10.75], [25.5, -10.75], [25.5, -10.65], [25.4, -10.65], [25.4, -10.75]]] };
const PERIOD = "2026";

test.describe.configure({ mode: "serial" });

let accounts: Record<"principal" | "regulator" | "auditor" | "surveyor" | "admin" | "sme", ArbitrageAccount>;
let journey: { entityId: string; decisionId: string; contentHash: string; entityName: string } | null = null;

test.beforeAll(() => {
  const roles: ArbitrageRole[] = ["PRINCIPAL", "REGULATOR", "AUDITOR", "FIELD_SURVEYOR", "ADMIN", "SME"];
  const [principal, regulator, auditor, surveyor, admin, sme] = createArbitrageAccounts(roles, "arb");
  accounts = { principal: principal!, regulator: regulator!, auditor: auditor!, surveyor: surveyor!, admin: admin!, sme: sme! };
});

async function api<T>(request: APIRequestContext, method: "GET" | "POST" | "PATCH", url: string, data?: unknown, expected = [200, 201]): Promise<T> {
  const res = await request.fetch(`/api/v1${url}`, { method, data });
  const body = await res.json().catch(() => ({}));
  expect(expected, `${method} ${url} -> ${res.status()} ${JSON.stringify(body)}`).toContain(res.status());
  return body.data as T;
}

function scores(code: string) {
  return { scores: Object.fromEntries(Object.entries(SAMPLE[code]!).map(([ref, score]) => [ref, { score }])) };
}

/** Evaluation complete par l'API (creation, notes d'exemple, soumission) ; retourne son identifiant. */
async function scoredEvaluation(request: APIRequestContext, entityId: string, gridCode: string): Promise<string> {
  const ev = await api<{ id: string }>(request, "POST", "/arbitrage/evaluations", { entityId, gridCode, period: PERIOD });
  await api(request, "PATCH", `/arbitrage/evaluations/${ev.id}`, scores(gridCode));
  await api(request, "POST", `/arbitrage/evaluations/${ev.id}/soumettre`);
  return ev.id;
}

/**
 * Saisie des notes dans la modale « Saisir l'évaluation » : un pilier par étape ; on remplit les notes visibles de l'étape
 * (les autres étapes sont masquées), « Suivant » jusqu'au récapitulatif, case de confirmation, puis « Soumettre ».
 */
async function fillAndSubmitScores(page: Page, code: string): Promise<void> {
  await page.getByRole("button", { name: "Saisir l'évaluation" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  for (let step = 0; step < 20; step++) {
    const inputs = dialog.locator('input[aria-label^="Note "]:visible');
    const count = await inputs.count();
    for (let i = 0; i < count; i++) {
      const ref = ((await inputs.nth(i).getAttribute("aria-label")) ?? "").replace(/^Note /, "");
      await inputs.nth(i).fill(String(SAMPLE[code]![ref]));
    }
    if ((await dialog.getByRole("button", { name: "Soumettre" }).count()) > 0) break;
    await dialog.getByRole("button", { name: "Suivant" }).click();
  }
  await dialog.getByLabel("Je confirme la soumission définitive").check();
  await dialog.getByRole("button", { name: "Soumettre" }).click();
  await expect(dialog).toHaveCount(0, { timeout: 15_000 });
}

async function session(browser: Browser, account: ArbitrageAccount) {
  return sessionFor(browser, account);
}

test("l'index public LSO est à l'état « avant publication » (T1)", async ({ page }) => {
  const res = await page.request.get("/api/v1/arbitrage/index");
  expect(res.status()).toBe(200);
  const data = (await res.json()).data;
  expect(data.published).toBe(false);
  expect(data.items).toEqual([]);

  await page.goto("/index-lso");
  await expect(page.getByTestId("index-before-publication")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Index public des Licences Sociales d'Opérer" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Premier index : 30 juin 2028" })).toBeVisible();
  await expect(page.getByTestId("index-table")).toHaveCount(0);
  // Verification desactivee avant l'ouverture ; aucun mot interdit sur la page (T2).
  await expect(page.locator("#numero")).toBeDisabled();
  await expect(page.getByText("La vérification en ligne sera disponible à l'ouverture de l'index.")).toBeVisible();
  const text = (await page.locator("main").innerText()).toLowerCase();
  expect(text).not.toContain("régulateur");
  // Seule la mention imposee « ni une certification » (section 3.8) ; « certificat » est une sous-chaine de ce mot.
  expect(text.split("ni une certification").length - 1).toBe(1);
  expect(text.replace("ni une certification", "")).not.toContain("certificat");

  // Formulaire « Être averti » : la case de consentement est obligatoire (T13).
  await page.getByRole("button", { name: "Être averti de la publication" }).click();
  await page.getByLabel("Adresse électronique", { exact: true }).fill("veille@exemple.cd");
  await page.getByRole("button", { name: "M'avertir" }).click();
  await expect(page.getByText("Cochez la case de consentement pour être averti.").first()).toBeVisible();
});

test("parcours LSO : PCL saisi par le donneur d'ordre, validation, décision et certificat", async ({ browser }) => {
  test.setTimeout(240_000);
  const entityName = `E2E Mining ${Date.now()}`;

  // 1. Le donneur d'ordre se connecte par l'interface : redirection vers son espace (MoU tableau 13).
  const principalCtx = await browser.newContext({ baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000", storageState: cookieConsentStorageState() });
  const principal = await principalCtx.newPage();
  await loginViaUi(principal, accounts.principal.email, accounts.principal.password, "/tableau-de-bord/donneur-ordre");

  // 2. Declaration de l'entite puis auto-evaluation PCL pilotee par la grille.
  // La déclaration d'entité s'ouvre en modale à deux étapes (identification, puis activité).
  await principal.getByRole("button", { name: "Déclarer l'entité" }).click();
  const entityDialog = principal.getByRole("dialog", { name: "Déclarer votre entité" });
  await entityDialog.locator("#entity-name").fill(entityName);
  await entityDialog.locator("#entity-rccm").fill("CD/KZI/RCCM/26-B-777");
  await entityDialog.getByRole("button", { name: "Suivant" }).click();
  await entityDialog.getByRole("button", { name: "Déclarer", exact: true }).click();
  await expect(principal.getByRole("heading", { level: 1, name: entityName })).toBeVisible({ timeout: 15_000 });

  await principal.goto("/tableau-de-bord/donneur-ordre/evaluations");
  await principal.getByRole("button", { name: "Nouvelle évaluation" }).click();
  await principal.locator("#start-grid").selectOption("PCL");
  await principal.locator("#start-period").fill(PERIOD);
  await principal.getByRole("button", { name: "Créer l'évaluation" }).click();
  await principal.waitForURL(/\/tableau-de-bord\/donneur-ordre\/evaluations\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  const pclId = principal.url().split("/").pop()!;

  // Saisie dans la modale (un pilier par étape), puis soumission définitive confirmée au récapitulatif.
  await fillAndSubmitScores(principal, "PCL");
  await expect(principal.getByTestId("evaluation-total")).toContainText("94", { timeout: 15_000 });
  // Non-repudiation : plus aucun champ de note apres soumission.
  await expect(principal.getByLabel("Note PCL1.1", { exact: true })).toHaveCount(0);

  const entities = await api<{ id: string; name: string }[]>(principal.request, "GET", "/arbitrage/entites");
  const entityId = entities.find((e) => e.name === entityName)!.id;

  // 3. Le regulateur administre l'IIAC (jamais l'entite) et valide le PCL depuis sa file de travail.
  const regulator = await session(browser, accounts.regulator);
  const refused = await principal.request.post("/api/v1/arbitrage/evaluations", { data: { entityId, gridCode: "IIAC", period: PERIOD } });
  expect(refused.status()).toBe(403);
  const iiacId = await scoredEvaluation(regulator.page.request, entityId, "IIAC");

  await regulator.page.goto("/tableau-de-bord/regulateur/contestations");
  await regulator.page.getByTestId("validation-queue").getByText(`${entityName} · PCL ${PERIOD}`).click();
  await regulator.page.waitForURL(new RegExp(`/tableau-de-bord/regulateur/evaluations/${pclId}$`));
  await regulator.page.getByRole("button", { name: "Valider l'évaluation" }).click();
  await expect(regulator.page.getByText("Validée", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  await api(regulator.page.request, "POST", `/arbitrage/evaluations/${iiacId}/valider`);

  // 4. IAC issu d'une campagne de collecte recevable (administration + brigade + calcul).
  const admin = await session(browser, accounts.admin);
  const surveyor = await session(browser, accounts.surveyor);
  const campaign = await api<{ id: string; questions: { ref: string }[] }>(admin.page.request, "POST", "/collecte/campagnes", {
    entityId,
    title: `Baromètre E2E ${Date.now()}`,
    period: PERIOD,
    polygon: POLYGON,
    chefferies: ["Kawama"],
    minHouseholds: 1,
    minChefferies: 1,
    minPhotos: 0,
  });
  await api(admin.page.request, "POST", `/collecte/campagnes/${campaign.id}/enqueteurs`, { surveyorId: accounts.surveyor.id });
  await api(admin.page.request, "POST", `/collecte/campagnes/${campaign.id}/statut`, { status: "OPEN" });
  const [sync] = await api<{ status: string; reasons: string[] }[]>(surveyor.page.request, "POST", "/collecte/synchronisation", {
    submissions: [
      {
        clientSubmissionId: randomUUID(),
        campaignId: campaign.id,
        householdId: "MEN-E2E-1",
        chefferie: "Kawama",
        latitude: "-10.700000",
        longitude: "25.450000",
        gpsAccuracyM: "5.00",
        deviceCapturedAt: new Date(Date.now() - 60_000).toISOString(),
        answers: Object.fromEntries(campaign.questions.map((q) => [q.ref, 4])),
        photoIds: [],
        photoHashes: [],
        informedConsent: true,
      },
    ],
  });
  expect(sync!.status, sync!.reasons.join("; ")).toBe("ACCEPTED");
  // La brigade voit sa campagne ouverte sur sa page web minimale.
  await surveyor.page.goto("/tableau-de-bord/brigade");
  await expect(surveyor.page.getByText("Quorum atteint")).toBeVisible({ timeout: 15_000 });
  await api(admin.page.request, "POST", `/collecte/campagnes/${campaign.id}/statut`, { status: "CLOSED" });
  const iac = await api<{ id: string; totalScore: string }>(admin.page.request, "POST", `/collecte/campagnes/${campaign.id}/iac`);
  await api(regulator.page.request, "POST", `/arbitrage/evaluations/${iac.id}/valider`);

  // 5. Decision LSO rendue depuis la fiche entite du regulateur.
  await regulator.page.goto(`/tableau-de-bord/regulateur/entites/${entityId}`);
  await regulator.page.getByRole("button", { name: "Rendre la décision" }).click();
  await regulator.page.locator("#decision-period").fill(PERIOD);
  await regulator.page.getByRole("button", { name: "Confirmer la décision" }).click();
  await regulator.page.waitForURL(/\/tableau-de-bord\/regulateur\/decisions\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  const decisionId = regulator.page.url().split("/").pop()!;
  await expect(regulator.page.getByText("LSO validée").first()).toBeVisible();
  await expect(regulator.page.getByTestId("lso-score")).toContainText("94");
  await expect(regulator.page.getByText("Aucun verrou déclenché.")).toBeVisible();

  const decision = await api<{ contentHash: string; classification: string; outcome: string }>(
    principal.request,
    "GET",
    `/arbitrage/decisions/${decisionId}`,
  );
  expect(decision.classification).toBe("A");
  expect(decision.outcome).toBe("LICENSED");

  // 6. Document de decision : genere par Celery ; sans worker, execution synchrone de la meme tache.
  let decisionDoc = await principal.request.post(`/api/v1/arbitrage/decisions/${decisionId}/document`);
  for (let i = 0; i < 5 && decisionDoc.status() === 404; i++) {
    await new Promise((r) => setTimeout(r, 1_000));
    decisionDoc = await principal.request.post(`/api/v1/arbitrage/decisions/${decisionId}/document`);
  }
  if (decisionDoc.status() === 404) {
    djangoShell("import os\nfrom arbitrage.tasks import generate_decision_document\ngenerate_decision_document.apply(args=[os.environ['DECISION_ID']]).get()", {
      DECISION_ID: decisionId,
    });
  }

  await principal.goto(`/tableau-de-bord/donneur-ordre/decisions/${decisionId}`);
  await expect(principal.getByText("LSO validée").first()).toBeVisible({ timeout: 15_000 });
  const downloadPromise = principal.waitForEvent("download");
  await principal.getByRole("button", { name: "Télécharger le document de décision" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^decision-lso-2026\.pdf$/);
  const pdf = readFileSync((await download.path())!);
  expect(pdf.subarray(0, 4).toString()).toBe("%PDF");

  journey = { entityId, decisionId, contentHash: decision.contentHash, entityName };
  await Promise.all([principalCtx.close(), regulator.context.close(), admin.context.close(), surveyor.context.close()]);
});

test("vérification publique : une décision non publiée répond comme un numéro inconnu (T9)", async ({ page }) => {
  test.skip(!journey, "Dépend du parcours LSO précédent.");
  // Ancienne adresse par empreinte : redirigee vers /lso/verifier, sans rien reveler.
  await page.goto(`/lso/verification/${journey!.contentHash}`);
  await expect(page).toHaveURL(/\/lso\/verifier\//);
  await expect(page.getByTestId("verification-unknown")).toBeVisible();
  await expect(page.getByText(journey!.entityName)).toHaveCount(0);

  await page.goto("/lso/verifier/GCL-LSO-2028-99999");
  await expect(page.getByTestId("verification-unknown")).toBeVisible();
  await expect(page.getByText("Aucune attestation LSO ne porte ce numéro.", { exact: false })).toBeVisible();
});

test("auto-évaluation IVP d'une PME validée par le régulateur", async ({ browser }) => {
  test.setTimeout(120_000);
  const sme = await session(browser, accounts.sme);
  const regulator = await session(browser, accounts.regulator);
  const stamp = Date.now();

  const smeEntity = await api<{ id: string }>(sme.page.request, "POST", "/arbitrage/entites", { name: `PME Alpha ${stamp}` });
  const ivpId = await scoredEvaluation(sme.page.request, smeEntity.id, "IVP");
  await api(regulator.page.request, "POST", `/arbitrage/evaluations/${ivpId}/valider`);

  // L'espace PME affiche l'IVP valide et l'historique des auto-evaluations.
  await sme.page.goto("/tableau-de-bord/pme");
  await expect(sme.page.getByRole("heading", { level: 1, name: `PME Alpha ${stamp}` })).toBeVisible({ timeout: 15_000 });
  await expect(sme.page.getByText("IVP validé")).toBeVisible();
  await expect(sme.page.getByText("94 / 100")).toBeVisible();
  await Promise.all([sme.context, regulator.context].map((c) => c.close()));
});

test("invitation d'auditeur : refusée depuis un compte d'entreprise, acceptée depuis le régulateur", async ({ browser }) => {
  test.setTimeout(120_000);
  const principal = await session(browser, accounts.principal);
  const regulator = await session(browser, accounts.regulator);
  const auditor = await session(browser, accounts.auditor);
  const entityName = `Concession auditée ${Date.now()}`;
  const entity = await api<{ id: string }>(principal.page.request, "POST", "/arbitrage/entites", { name: entityName });
  const payload = { auditorId: accounts.auditor.id, entityId: entity.id, mission: "Audit forensic des marchés 2026", days: 10 };

  // MoU §13.1 : jamais depuis un compte d'entreprise.
  const refused = await principal.page.request.post("/api/v1/arbitrage/auditeurs/invitations", { data: payload });
  expect(refused.status()).toBe(403);
  expect((await auditor.page.request.get(`/api/v1/arbitrage/entites/${entity.id}`)).status()).toBe(404);

  // Le regulateur invite depuis son ecran.
  await regulator.page.goto(`/tableau-de-bord/regulateur/auditeurs?entite=${entity.id}`);
  // `?entite=` ouvre directement la modale d'invitation (deux étapes : auditeur et entité, puis mission et durée).
  const inviteDialog = regulator.page.getByRole("dialog", { name: "Nouvelle invitation" });
  await expect(inviteDialog).toBeVisible();
  await regulator.page.locator("#inv-auditor").selectOption(accounts.auditor.id);
  await expect(regulator.page.locator("#inv-entity")).toHaveValue(entity.id);
  await inviteDialog.getByRole("button", { name: "Suivant" }).click();
  await regulator.page.locator("#inv-mission").fill(payload.mission);
  await regulator.page.locator("#inv-days").fill("10");
  await inviteDialog.getByRole("button", { name: "Envoyer l'invitation" }).click();
  await expect(regulator.page.getByTestId("invitations")).toContainText(entityName, { timeout: 15_000 });

  // L'auditeur voit sa mission et accede a l'entite.
  await auditor.page.goto("/tableau-de-bord/auditeur");
  await auditor.page.getByText(entityName).click();
  await auditor.page.waitForURL(new RegExp(`/tableau-de-bord/auditeur/entites/${entity.id}$`));
  await expect(auditor.page.getByRole("heading", { level: 1, name: entityName })).toBeVisible();
  await Promise.all([principal.context, regulator.context, auditor.context].map((c) => c.close()));
});

test("Baromètre citoyen (ancienne doléance) : dépôt sans compte, traitement par la concession, suivi par code", async ({ page, browser }) => {
  test.skip(!journey, "Dépend du parcours LSO précédent.");
  test.setTimeout(120_000);
  await page.goto("/barometre/faire-entendre-votre-voix");
  await page.locator("#g-entity").selectOption(journey!.entityId);
  await page.locator("#g-chefferie").fill("Kawama");
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.locator("#g-category").selectOption("ENVIRONNEMENT");
  await page.locator("#g-description").fill("Le forage du village est à sec depuis trois semaines, les familles marchent 5 km.");
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.getByRole("button", { name: "Envoyer le signalement" }).click();
  const code = (await page.getByTestId("tracking-code").textContent({ timeout: 30_000 }))!.trim();
  expect(code.length).toBeGreaterThan(3);

  const principal = await session(browser, accounts.principal);
  await principal.page.goto("/tableau-de-bord/donneur-ordre/doleances");
  const item = principal.page.locator("li", { hasText: code });
  await item.getByRole("button", { name: "Traiter" }).click();
  // « Traiter » ouvre une modale (portail : hors de l'élément de liste).
  const treatDialog = principal.page.getByRole("dialog");
  await treatDialog.getByLabel("Réponse au citoyen").fill("Une citerne est dépêchée ; réparation du forage sous 10 jours.");
  await treatDialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(item.getByText("Pris en compte", { exact: true })).toBeVisible({ timeout: 15_000 });
  await principal.context.close();

  await page.goto(`/barometre/suivi?code=${encodeURIComponent(code)}`);
  await expect(page.getByText("Transmission", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Une citerne est dépêchée")).toBeVisible();
});

test("tableau de bord du régulateur : répartition, issues et analyse des écarts", async ({ browser }) => {
  test.skip(!journey, "Dépend du parcours LSO précédent.");
  const regulator = await session(browser, accounts.regulator);
  await regulator.page.goto("/tableau-de-bord/regulateur");
  await expect(regulator.page.getByTestId("gap-analysis")).toContainText(journey!.entityName, { timeout: 15_000 });
  await expect(regulator.page.getByTestId("outcome-counts")).toBeVisible();
  await expect(regulator.page.getByText("Délai médian dossier complet → décision")).toBeVisible();
  await regulator.context.close();
});

