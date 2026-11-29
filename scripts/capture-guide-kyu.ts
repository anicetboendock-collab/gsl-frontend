/**
 * Captures du KYU Etudiant pour le guide utilisateur : execute pour de vrai, par
 * l'interface et avec le compte de chaque acteur, le parcours 6 « Un etudiant de
 * l'inscription au compte valide » (captures s6-*.png) et les ecrans des chapitres
 * KYU (demandeur, verificateurs et superviseurs, administration ; captures k-*.png).
 *
 *   E2E_BASE_URL=http://localhost:3004 npx tsx scripts/capture-guide-kyu.ts
 *
 * Backend lance avec les reglages de demonstration de playwright.config.ts :
 * SMS_DEMO_ECHO=true (code SMS affiche a l'ecran), KYU_WEBAUTHN_ORIGIN=<E2E_BASE_URL>,
 * RATE_LIMIT_USER_PER_MINUTE=200 ; un worker celery.
 *
 * Simulations, comme dans les tests E2E (tests/support/kyu.ts) :
 * - camera : fausse camera de Chromium filmant des images fictives « SPECIMEN »
 *   (scripts/guide-kyu-fixtures.ts) ; un navigateur par image ;
 * - cle de securite des agents : authentificateur WebAuthn virtuel (CDP) ; la cle
 *   enregistree est conservee dans test-results/guide-kyu/ pour les passages suivants ;
 * - lien de confirmation de l'e-mail : jeton cree en base (equivalent du lien recu) ;
 * - application d'authentification : codes TOTP calcules a partir de la cle affichee.
 *
 * Re-executable : chaque action verifie d'abord l'etat en base ou a l'ecran.
 */
import {
  chromium,
  type Browser,
  type BrowserContext,
  type CDPSession,
  type Page,
} from "@playwright/test";
import { createHmac } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { presetCookieConsent } from "../tests/support/cookie-consent";
import {
  attestationPdf,
  cameraFixture,
  transcriptPdf,
  type CameraFixture,
} from "./guide-kyu-fixtures";
import {
  ADMIN,
  BASE_URL,
  DEMO_PASSWORD,
  ROOT,
  djangoShell,
  goto,
  installTestDataFilter,
  loadTestIds,
  sessionFor,
  settle,
  shoot,
} from "./guide-capture-lib";

const SCRATCH = join(ROOT, "test-results", "guide-kyu");
const FIXTURES = join(SCRATCH, "fixtures");
const STATE = join(SCRATCH, "state.json");
mkdirSync(SCRATCH, { recursive: true });

const SEED_TOTP =
  process.env.SEED_KYU_TOTP_SECRET ?? "GCLKYUDEMOTOTPSECRETAAAAAAAAAAAA";

const DATA = {
  email: "merveille.tshibola@etu-ispl.demo.cd",
  password: "Lufira!2026#Merveille",
  phone: "+243 997 214 365",
  identity: {
    lastName: "Tshibola",
    postName: "Kasongo",
    firstNames: "Merveille",
    birthDate: "2002-03-21",
    birthPlace: "Likasi",
    address: "18, avenue Kasa-Vubu, quartier Makomeno",
    idNumber: "1027 4583 9061",
    idIssueDate: "2023-06-15",
    idIssuingAuthority: "CENI",
    idIssuePlace: "Lubumbashi",
  },
  university: {
    name: "Institut Supérieur Polytechnique de la Lufira",
    acronym: "ISPL",
    foundedYear: "2009",
    officialCode: "ESU-DEMO-0517",
    address: "Avenue de la Lufira 12, quartier Kikula",
    email: "scolarite@ispl-lufira.demo.cd",
    website: "https://www.ispl-lufira.demo.cd",
    phone: "+243 998 517 000",
  },
  academic: {
    faculty: "Sciences appliquées",
    department: "Génie électrique",
    level: "L3",
    studentNumber: "ISPL-23-0417",
  },
  supervisor: "superviseur.kyu@kyu.demo.cd",
  verifier: "verificateur.kyu@kyu.demo.cd",
  complement: "josue.kabeya@kyu.demo.cd",
  rejected: "cedric.lukusa@kyu.demo.cd",
  validatedSeed: "ruth.ngalula@kyu.demo.cd",
  alerts: "divine.mukendi@kyu.demo.cd",
};

interface State {
  totpSecret?: string;
  usedCodes?: string[];
}

function loadState(): State {
  return existsSync(STATE)
    ? (JSON.parse(readFileSync(STATE, "utf8")) as State)
    : {};
}
function saveState(s: State) {
  writeFileSync(STATE, JSON.stringify(s, null, 2));
}

// --- Lecture de l'etat en base (lecture seule, sauf le jeton de confirmation) ---------------------

function py<T>(code: string): T {
  const out = djangoShell(
    `import json\n${code}\nprint("OUT=" + json.dumps(result, default=str))`,
  );
  const line = out.split("\n").find((l) => l.startsWith("OUT="));
  if (!line) throw new Error(`Lecture impossible :\n${out}`);
  return JSON.parse(line.slice(4)) as T;
}

interface DossierInfo {
  id: string;
  reference: string;
  status: string;
  email: string;
}

const dossierOf = (email: string) =>
  py<DossierInfo | null>(
    `from kyu.models import KyuDossier\nd = KyuDossier.objects.filter(user__email=${JSON.stringify(email)}).order_by("-created_at").first()\n` +
      `result = {"id": str(d.id), "reference": d.reference, "status": d.status, "email": ${JSON.stringify(email)}} if d else None`,
  );

const userExists = (email: string) =>
  py<boolean>(
    `from accounts.models import User\nresult = User.objects.filter(email=${JSON.stringify(email)}).exists()`,
  );
const emailVerified = (email: string) =>
  py<boolean>(
    `from accounts.models import User\nresult = bool(User.objects.get(email=${JSON.stringify(email)}).email_verified_at)`,
  );
const appealFiled = (email: string) =>
  py<boolean>(
    `from kyu.models import KyuAppeal\nresult = KyuAppeal.objects.filter(dossier__user__email=${JSON.stringify(email)}).exists()`,
  );

/** Jeton de confirmation (equivalent du lien recu par courriel : la plateforme n'expose pas la boite mail). */
function emailToken(email: string): string {
  return py<string>(
    `from datetime import timedelta\nfrom django.utils import timezone\nfrom accounts.models import EmailVerificationToken, User\nfrom core.crypto import generate_opaque_token\n` +
      `u = User.objects.get(email=${JSON.stringify(email)})\nraw, h = generate_opaque_token()\n` +
      `EmailVerificationToken.objects.create(user=u, token_hash=h, expires_at=timezone.now() + timedelta(hours=1))\nresult = raw`,
  );
}

/** Cle TOTP enregistree (repli si l'etat local a ete perdu). */
function totpSecretFromDb(email: string): string | null {
  return py<string | null>(
    `from accounts.models import User\nfrom core.crypto import decrypt_text\nu = User.objects.get(email=${JSON.stringify(email)})\n` +
      `result = decrypt_text(u.mfa_secret_encrypted) if u.mfa_secret_encrypted else None`,
  );
}

// --- TOTP (RFC 6238) -------------------------------------------------------------------------------

function base32Decode(input: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of input.replace(/=+$/, "").toUpperCase())
    bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8)
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function totp(secret: string, at = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const hmac = createHmac("sha1", base32Decode(secret))
    .update(counter)
    .digest();
  const offset = hmac[hmac.length - 1]! & 0xf;
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(
    6,
    "0",
  );
}

const usedCodes = new Set<string>();

/** Code different de ceux deja utilises (le serveur refuse le rejeu). */
async function freshTotp(secret: string): Promise<string> {
  for (;;) {
    const code = totp(secret);
    const key = `${secret}:${code}`;
    if (!usedCodes.has(key)) {
      usedCodes.add(key);
      return code;
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
}

// --- Sessions ----------------------------------------------------------------------------------------

const APPLICANT_STATE = join(SCRATCH, "applicant-session.json");
let lastLogin = 0;

async function contextFor(
  browser: Browser,
  storage?: string,
): Promise<BrowserContext> {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 860 },
    storageState: storage && existsSync(storage) ? storage : undefined,
    locale: "fr-FR",
    reducedMotion: "reduce",
    permissions: ["camera"],
  });
  await presetCookieConsent(context, BASE_URL);
  await installTestDataFilter(context);
  return context;
}

/** Connexion par l'interface, code TOTP compris si demande ; espacee (5 connexions par minute et par IP). */
async function uiLogin(
  page: Page,
  email: string,
  password: string,
  secret?: string | null,
): Promise<void> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const wait = 14_000 - (Date.now() - lastLogin);
    if (wait > 0) await page.waitForTimeout(wait);
    lastLogin = Date.now();
    await page.goto(`${BASE_URL}/connexion`, { waitUntil: "load" });
    await page.fill("#email", email);
    await page.fill("#password", password);
    await page.click('button[type="submit"]');
    const mfa = page.locator("#mfaCode");
    await Promise.race([
      page.waitForURL((url) => !url.pathname.startsWith("/connexion"), {
        timeout: 15_000,
      }),
      mfa.waitFor({ state: "visible", timeout: 15_000 }),
    ]).catch(() => {});
    if (
      page.url().includes("/connexion") &&
      (await mfa.isVisible()) &&
      secret
    ) {
      await mfa.fill(await freshTotp(secret));
      await page.click('button[type="submit"]');
      await page
        .waitForURL((url) => !url.pathname.startsWith("/connexion"), {
          timeout: 15_000,
        })
        .catch(() => {});
    }
    if (!page.url().includes("/connexion")) {
      await settle(page);
      return;
    }
    console.warn(
      `  connexion refusee pour ${email} (essai ${attempt}), nouvel essai dans 65 s`,
    );
    await page.waitForTimeout(65_000);
  }
  throw new Error(`Connexion impossible : ${email}`);
}

/** Session du demandeur, reprise du fichier d'etat ; toujours une seule a la fois (rotation du jeton de rafraichissement). */
async function applicantContext(
  browser: Browser,
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await contextFor(browser, APPLICANT_STATE);
  const page = await context.newPage();
  await page.goto(`${BASE_URL}/kyu/statut`, { waitUntil: "load" });
  await page.waitForTimeout(2000);
  if (page.url().includes("/connexion")) {
    const state = loadState();
    await uiLogin(page, DATA.email, DATA.password, state.totpSecret ?? null);
  }
  return { context, page };
}

async function closeApplicant(context: BrowserContext) {
  await context.storageState({ path: APPLICANT_STATE });
  await context.close();
}

async function cameraBrowser(kind: CameraFixture): Promise<Browser> {
  const file = await cameraFixture(FIXTURES, kind);
  return chromium.launch({
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-video-capture=${file}`,
    ],
  });
}

/** Demandeur de demonstration du seed (TOTP au secret de demonstration). */
async function seedApplicant(
  browser: Browser,
  email: string,
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await contextFor(browser);
  const page = await context.newPage();
  await uiLogin(page, email, DEMO_PASSWORD, SEED_TOTP);
  return { context, page };
}

// --- Agents : cle de securite virtuelle -------------------------------------------------------------

interface AgentSession {
  context: BrowserContext;
  page: Page;
  cdp: CDPSession;
  authenticatorId: string;
  keyFile: string;
}

async function agentSession(
  browser: Browser,
  email: string,
  shots: { enroll?: string; present?: string } = {},
): Promise<AgentSession> {
  const { context, page } = await sessionFor(browser, email);
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = (await cdp.send(
    "WebAuthn.addVirtualAuthenticator",
    {
      options: {
        protocol: "ctap2",
        transport: "usb",
        hasResidentKey: false,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    },
  )) as { authenticatorId: string };
  const keyFile = join(
    SCRATCH,
    `cle-${email.replace(/[^a-z0-9]+/gi, "_")}.json`,
  );
  if (existsSync(keyFile)) {
    const rpId = new URL(BASE_URL).hostname;
    for (const credential of JSON.parse(
      readFileSync(keyFile, "utf8"),
    ) as Record<string, unknown>[]) {
      await cdp.send("WebAuthn.addCredential", {
        authenticatorId,
        credential: { rpId, ...credential },
      } as never);
    }
  }
  const session = { context, page, cdp, authenticatorId, keyFile };
  await goto(page, "/kyu-revue");
  const enroll = page.getByRole("button", { name: "Enregistrer ma clé" });
  const present = page.getByRole("heading", {
    name: "Présentez votre clé de sécurité",
  });
  if (await enroll.isVisible()) {
    await page.fill("#key-name", "Clé USB personnelle");
    if (shots.enroll) await shoot(page, shots.enroll);
    await enroll.click();
  } else if (await present.isVisible()) {
    if (shots.present) await shoot(page, shots.present);
    await page.locator("main").getByRole("button").last().click();
  }
  await page
    .getByRole("heading", { name: "File de revue KYU" })
    .waitFor({ timeout: 25_000 });
  await saveKeys(session);
  return session;
}

async function saveKeys(s: AgentSession) {
  const { credentials } = (await s.cdp.send("WebAuthn.getCredentials", {
    authenticatorId: s.authenticatorId,
  })) as { credentials: unknown[] };
  if (credentials.length) writeFileSync(s.keyFile, JSON.stringify(credentials));
}

async function closeAgent(s: AgentSession) {
  await saveKeys(s).catch(() => {});
  await s.context.close();
}

// --- Outils d'ecran -------------------------------------------------------------------------------

async function click(page: Page, name: string | RegExp) {
  await page.getByRole("button", { name }).first().click();
}

/** Choisit l'option d'une liste dont le libelle correspond (les libelles du referentiel portent parfois un suffixe : « (ville) »). */
async function selectMatching(page: Page, selector: string, pattern: RegExp) {
  const select = page.locator(selector);
  await select
    .locator("option", { hasText: pattern })
    .first()
    .waitFor({ state: "attached", timeout: 15_000 });
  const options = await select.locator("option").allTextContents();
  const label = options.find((o) => pattern.test(o));
  if (!label) throw new Error(`Option absente dans ${selector} : ${pattern}`);
  await select.selectOption({ label });
}

async function step(page: Page, n: number) {
  await goto(page, `/kyu?etape=${n}`);
  await page.getByTestId(`step-panel-${n}`).waitFor({ timeout: 20_000 });
}

async function stepComplete(page: Page, n: number): Promise<boolean> {
  return (
    (await page.getByTestId(`step-${n}`).getAttribute("data-complete")) ===
    "true"
  );
}

/** Photo par la camera d'un emplacement de piece ; capture facultative de la visee et de la photo prise. */
async function photo(
  page: Page,
  slotTestId: string,
  shots: { live?: string; review?: string } = {},
) {
  const slot = page.getByTestId(slotTestId);
  await slot
    .getByRole("button", { name: /Prendre en photo|Reprendre la capture/ })
    .click();
  await slot.getByRole("button", { name: "Activer la caméra" }).click();
  const take = slot.getByRole("button", { name: "Prendre la photo" });
  await take.waitFor({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  if (shots.live) await shoot(page, shots.live, { element: slot });
  await take.click();
  const use = slot.getByRole("button", { name: "Utiliser cette photo" });
  await use.waitFor({ timeout: 15_000 });
  if (shots.review) await shoot(page, shots.review, { element: slot });
  await use.click();
  await slot
    .getByText("Enregistrée", { exact: true })
    .waitFor({ timeout: 30_000 });
}

function header(title: string) {
  console.log(`\n== ${title} ==`);
}

// --- Parcours du demandeur ---------------------------------------------------------------------------

async function applicantJourney(browser: Browser) {
  header("Demandeur : inscription et dossier");
  const state = loadState();
  if (!userExists(DATA.email)) {
    const context = await contextFor(browser);
    const page = await context.newPage();
    await goto(page, "/inscription");
    await page.selectOption("#role", "STUDENT");
    await page.getByTestId("kyu-register-form").waitFor();
    await page.fill("#email", DATA.email);
    await page.fill("#phone", DATA.phone);
    await page.fill("#password", DATA.password);
    await page.check("#acceptDataPolicy");
    await page.check("#acceptTerms");
    await page.check("#acceptPolicies"); // Dossier v7.5 : politiques anticorruption et tolerance zero.
    await shoot(page, "s6-01-inscription", { fullPage: true, maxHeight: 1300 });
    await click(page, "Créer mon compte");
    await page
      .getByRole("heading", { name: "Vérifiez votre boîte mail" })
      .waitFor({ timeout: 30_000 });
    await shoot(page, "s6-02-verifiez-boite-mail");
    await context.close();
  } else {
    // Compte deja cree : le formulaire est rempli a l'identique, sans etre envoye, pour
    // reprendre la capture apres une evolution de la page d'inscription (profils, libelles).
    const context = await contextFor(browser);
    const page = await context.newPage();
    await goto(page, "/inscription");
    await page.selectOption("#role", "STUDENT");
    await page.getByTestId("kyu-register-form").waitFor();
    await page.fill("#email", DATA.email);
    await page.fill("#phone", DATA.phone);
    await page.fill("#password", DATA.password);
    await page.check("#acceptDataPolicy");
    await page.check("#acceptTerms");
    await page.check("#acceptPolicies"); // Dossier v7.5 : politiques anticorruption et tolerance zero.
    await shoot(page, "s6-01-inscription", { fullPage: true, maxHeight: 1300 });
    await context.close();
  }
  if (!emailVerified(DATA.email)) {
    const context = await contextFor(browser);
    const page = await context.newPage();
    await page.goto(`${BASE_URL}/verifier-email/${emailToken(DATA.email)}`, {
      waitUntil: "load",
    });
    await page
      .getByRole("heading", { name: "Email vérifié" })
      .waitFor({ timeout: 20_000 });
    await shoot(page, "k-03-email-confirme");
    await context.close();
  }

  let dossier = dossierOf(DATA.email);
  if (dossier?.status !== "DRAFT") return;

  // Etape 1 : telephone puis application d'authentification.
  {
    const { context, page } = await applicantContext(browser);
    await step(page, 1);
    if (!(await stepComplete(page, 1))) {
      if (
        await page
          .getByRole("button", { name: "Recevoir le code" })
          .isVisible()
          .catch(() => false)
      )
        await shoot(page, "s6-03-etape1-compte");
      const receive = page.getByRole("button", {
        name: /Recevoir le code|Renvoyer le code$/,
      });
      if (await receive.isVisible().catch(() => false)) {
        await page.fill("#kyu-phone", DATA.phone).catch(() => {});
        await receive.click();
        await page
          .getByTestId("demo-otp")
          .waitFor({ timeout: 15_000 })
          .catch(async (e) => {
            await page.screenshot({ path: join(SCRATCH, "echec-otp.png"), fullPage: true });
            const alert = await page.getByRole("alert").allInnerTexts().catch(() => []);
            console.error("  code SMS non affiche ; alertes :", alert);
            throw e;
          });
        const otp = (
          await page.getByTestId("demo-otp-code").innerText()
        ).trim();
        await page.fill("#kyu-otp", otp);
        await shoot(page, "s6-04-code-sms-demonstration");
        await click(page, "Vérifier le code");
        await page.waitForTimeout(2500);
      }
      const configure = page.getByRole("button", {
        name: "Configurer l'application",
      });
      if (await configure.isVisible().catch(() => false)) {
        await configure.click();
        await page.getByTestId("totp-secret").waitFor({ timeout: 15_000 });
        const secret = (await page.getByTestId("totp-secret").innerText())
          .replace(/\s+/g, "")
          .trim();
        state.totpSecret = secret;
        saveState(state);
        await page.fill("#kyu-totp", await freshTotp(secret));
        await shoot(page, "s6-05-application-authentification", {
          fullPage: true,
          maxHeight: 1500,
        });
        // Code recalcule juste avant l'envoi : la capture peut durer plus d'une fenetre de 30 s.
        await page.fill("#kyu-totp", await freshTotp(secret));
        await click(page, /^Activer$/);
        await page
          .getByTestId("step-1")
          .and(page.locator('[data-complete="true"]'))
          .waitFor({ timeout: 20_000 });
      }
    }
    await closeApplicant(context);
  }
  if (!state.totpSecret) {
    state.totpSecret = totpSecretFromDb(DATA.email) ?? undefined;
    saveState(state);
  }

  // Etape 2 : identite.
  {
    const { context, page } = await applicantContext(browser);
    await step(page, 2);
    if (!(await stepComplete(page, 2))) {
      const id = DATA.identity;
      await page.fill("#lastName", id.lastName);
      await page.fill("#postName", id.postName);
      await page.fill("#firstNames", id.firstNames);
      await page.selectOption("#sex", "F");
      await page.fill("#birthDate", id.birthDate);
      await page.fill("#birthPlace", id.birthPlace);
      await page.selectOption("#nationality", "CD").catch(() => {});
      await selectMatching(page, "#residence-province", /^Haut-Katanga/);
      await selectMatching(page, "#residence-city", /^Lubumbashi/);
      await selectMatching(page, "#residence-commune", /^Kampemba/);
      await page.fill("#address", id.address);
      await page.selectOption("#idType", "VOTER_CARD");
      await page.fill("#idNumber", id.idNumber);
      await page.fill("#idIssueDate", id.idIssueDate);
      await page.fill("#idIssuingAuthority", id.idIssuingAuthority);
      await page.fill("#idIssuePlace", id.idIssuePlace);
      await shoot(page, "s6-06-identite", { fullPage: true, maxHeight: 2100 });
      await click(page, "Enregistrer");
      await page
        .getByTestId("step-2")
        .and(page.locator('[data-complete="true"]'))
        .waitFor({ timeout: 20_000 });
    }
    await closeApplicant(context);
  }

  // Etape 3 : piece d'identite (exemple de photo floue refusee, puis recto et verso nets).
  for (const [fixture, slot, shots] of [
    ["idFrontBlurred", "piece-ID_FRONT-1", null],
    [
      "idFront",
      "piece-ID_FRONT-1",
      { live: "s6-07-cadre-de-visee", review: "k-09-photo-a-verifier" },
    ],
    ["idBack", "piece-ID_BACK-1", {}],
  ] as const) {
    const cam = await cameraBrowser(fixture);
    const { context, page } = await applicantContext(cam);
    await step(page, 3);
    const done = await page
      .getByTestId(slot)
      .getByText("Enregistrée", { exact: true })
      .isVisible();
    if (fixture === "idFrontBlurred") {
      if (!done) {
        const s = page.getByTestId(slot);
        await s
          .getByRole("button", {
            name: /Prendre en photo|Reprendre la capture/,
          })
          .click();
        await s.getByRole("button", { name: "Activer la caméra" }).click();
        await s
          .getByRole("button", { name: "Prendre la photo" })
          .click({ timeout: 15_000 });
        await s.getByTestId("quality-rejected").waitFor({ timeout: 15_000 });
        await shoot(page, "k-08-photo-floue-refusee", { element: s });
      }
    } else if (!done) {
      await photo(page, slot, shots ?? {});
    }
    if (fixture === "idBack")
      await shoot(page, "s6-08-piece-identite-enregistree", {
        fullPage: true,
        maxHeight: 1500,
      });
    await closeApplicant(context);
    await cam.close();
  }

  // Etape 4 : video de presence.
  {
    const cam = await cameraBrowser("face");
    const { context, page } = await applicantContext(cam);
    await step(page, 4);
    if (!(await stepComplete(page, 4))) {
      const video = page.getByTestId("presence-video");
      await video
        .getByRole("button", { name: /Activer la caméra frontale|Recommencer/ })
        .click();
      await video.getByTestId("gesture").waitFor({ timeout: 15_000 });
      await page.waitForTimeout(1500);
      await shoot(page, "s6-09-geste-demande", {
        fullPage: true,
        maxHeight: 1400,
      });
      await video
        .getByRole("button", { name: /Démarrer l'enregistrement/ })
        .click();
      await page.waitForTimeout(1600);
      await page.screenshot({
        path: join(
          ROOT,
          "docs",
          "user-guide",
          "screenshots",
          "k-10-enregistrement-en-cours.png",
        ),
      });
      console.log("  captured: k-10-enregistrement-en-cours");
      await video
        .and(page.locator('[data-state="review"]'))
        .waitFor({ timeout: 15_000 });
      await shoot(page, "k-11-video-a-valider", {
        fullPage: true,
        maxHeight: 1500,
      });
      await video.getByRole("button", { name: "Valider cette vidéo" }).click();
      await page
        .getByTestId("piece-VIDEO-1")
        .getByText("Enregistrée", { exact: true })
        .waitFor({ timeout: 40_000 });
    }
    await closeApplicant(context);
    await cam.close();
  }

  // Etape 5 : universite (recherche, puis fiche d'un etablissement absent du referentiel) et parcours.
  {
    const { context, page } = await applicantContext(browser);
    await step(page, 5);
    if (!(await stepComplete(page, 5))) {
      await page.fill("#university-search", "Lufira");
      await click(page, "Rechercher");
      await page.getByTestId("university-results").waitFor({ timeout: 15_000 });
      await page.waitForTimeout(800);
      await shoot(page, "k-12-recherche-etablissement", {
        element: page.getByTestId("step-panel-5"),
      });
      const own = page
        .getByTestId("university-results")
        .getByText(DATA.university.name);
      if (await own.count()) {
        await page
          .getByTestId("university-results")
          .locator("li", { hasText: DATA.university.name })
          .getByRole("button")
          .click();
      } else {
        await page
          .getByRole("button", {
            name: "Mon établissement n'est pas dans la liste",
          })
          .click();
        const u = DATA.university;
        await page.fill("#u-name", u.name);
        await page.fill("#u-acronym", u.acronym);
        await page.fill("#u-year", u.foundedYear);
        await page.fill("#u-code", u.officialCode);
        await selectMatching(page, "#u-province", /^Haut-Katanga/);
        await selectMatching(page, "#u-city", /^Likasi/);
        await page.waitForTimeout(800);
        const commune = page.locator("#u-commune");
        if (await commune.count()) {
          const options = await commune.locator("option").allTextContents();
          const pick =
            options.find((o) => /Kikula/i.test(o)) ??
            options.find((o) => o && !/Choisir/.test(o));
          if (pick) await commune.selectOption({ label: pick });
        } else {
          await page.fill("#u-commune-text", "Kikula");
        }
        await page.fill("#u-address", u.address);
        await page.fill("#u-email", u.email);
        await page.fill("#u-website", u.website);
        await page.fill("#u-phone", u.phone);
      }
      const a = DATA.academic;
      await page.fill("#faculty", a.faculty);
      await page.fill("#department", a.department);
      await page.selectOption("#level", a.level);
      await page.fill("#studentNumber", a.studentNumber);
      await shoot(page, "s6-10-universite-et-parcours", {
        fullPage: true,
        maxHeight: 2200,
      });
      await click(page, "Enregistrer");
      await page
        .getByTestId("step-5")
        .and(page.locator('[data-complete="true"]'))
        .waitFor({ timeout: 20_000 });
    }
    await closeApplicant(context);
  }

  // Etape 6 : carte d'etudiant (camera), attestation et releves (PDF).
  for (const [fixture, slot] of [
    ["cardFront", "piece-STUDENT_CARD_FRONT-1"],
    ["cardBack", "piece-STUDENT_CARD_BACK-1"],
  ] as const) {
    const cam = await cameraBrowser(fixture);
    const { context, page } = await applicantContext(cam);
    await step(page, 6);
    if (
      !(await page
        .getByTestId(slot)
        .getByText("Enregistrée", { exact: true })
        .isVisible())
    )
      await photo(page, slot);
    await closeApplicant(context);
    await cam.close();
  }
  {
    const { context, page } = await applicantContext(browser);
    await step(page, 6);
    const academicYear = await page.evaluate(() => {
      const d = new Date();
      const start = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
      return `${start}-${start + 1}`;
    });
    if (
      !(await page
        .getByTestId("piece-ATTESTATION-1")
        .getByText("Enregistrée", { exact: true })
        .isVisible())
    ) {
      await page
        .locator("#pdf-ATTESTATION-1")
        .setInputFiles({
          name: "attestation-frequentation.pdf",
          mimeType: "application/pdf",
          buffer: await attestationPdf(academicYear),
        });
      await page
        .getByTestId("piece-ATTESTATION-1")
        .getByText("Enregistrée", { exact: true })
        .waitFor({ timeout: 40_000 });
    }
    for (const slot of [1, 2]) {
      const piece = page.getByTestId(`piece-TRANSCRIPT-${slot}`);
      if (await piece.getByText("Enregistrée", { exact: true }).isVisible())
        continue;
      const year = await page.locator(`#transcript-year-${slot}`).inputValue();
      const level = slot === 1 ? "Licence 2 (LMD)" : "Licence 1 (LMD)";
      await page.locator(`#pdf-TRANSCRIPT-${slot}`).setInputFiles({
        name: `releve-${year}.pdf`,
        mimeType: "application/pdf",
        buffer: await transcriptPdf(
          year,
          level,
          slot === 1 ? "14,2/20" : "13,6/20",
        ),
      });
      await piece
        .getByText("Enregistrée", { exact: true })
        .waitFor({ timeout: 40_000 });
    }
    await page.waitForTimeout(1500);
    await shoot(page, "s6-11-legitimite", { fullPage: true, maxHeight: 2200 });
    await closeApplicant(context);
  }

  // Etape 7 : recapitulatif, declaration, TOTP, soumission.
  {
    const { context, page } = await applicantContext(browser);
    await step(page, 7);
    await page.getByTestId("dossier-summary").waitFor({ timeout: 20_000 });
    await page.waitForTimeout(2500);
    await shoot(page, "s6-12-recapitulatif", {
      fullPage: true,
      maxHeight: 2200,
    });
    await page.check("#kyu-declaration");
    await page.fill("#kyu-submit-totp", await freshTotp(state.totpSecret!));
    const panel = page
      .getByTestId("declaration-text")
      .locator("xpath=ancestor::div[contains(@class,'rounded-2xl')][1]");
    await shoot(
      page,
      "s6-13-declaration-et-code",
      (await panel.count()) ? { element: panel } : {},
    );
    await click(page, "Soumettre mon dossier");
    await page.waitForURL(/\/kyu\/statut/, { timeout: 30_000 });
    await page.getByTestId("kyu-status").waitFor();
    await shoot(page, "s6-14-statut-soumis");
    await closeApplicant(context);
  }
  dossier = dossierOf(DATA.email);
  console.log(`  dossier ${dossier?.reference} : ${dossier?.status}`);
}

// --- Revue : verificateur et superviseur ---------------------------------------------------------------

async function review(browser: Browser) {
  header("Revue du dossier");
  let dossier = dossierOf(DATA.email);
  if (!dossier) throw new Error("Dossier du demandeur absent.");

  const verifier = await agentSession(browser, DATA.verifier, {
    enroll: "k-20-enregistrer-cle",
    present: "k-20b-presenter-cle",
  });
  const supervisor = await agentSession(browser, DATA.supervisor, {
    enroll: "k-20c-enregistrer-cle-superviseur",
  });

  if (dossier.status === "SUBMITTED") {
    await goto(verifier.page, "/kyu-revue");
    await shoot(verifier.page, "s6-15-file-verificateur");
    // La file contient d'autres dossiers : le superviseur affecte celui-ci au verificateur.
    await goto(supervisor.page, `/kyu-revue/dossiers/${dossier.id}`);
    const panel = supervisor.page.getByTestId("supervisor-panel");
    const option = supervisor.page
      .locator("#reassign-agent option", { hasText: "Patrick Ilunga" })
      .first();
    await supervisor.page.selectOption("#reassign-agent", {
      value: (await option.getAttribute("value"))!,
    });
    await shoot(supervisor.page, "s6-16-reaffectation", { element: panel });
    await click(supervisor.page, "Réaffecter");
    await supervisor.page
      .getByTestId("dossier-status")
      .filter({ hasText: "En revue" })
      .waitFor({ timeout: 20_000 });
    dossier = dossierOf(DATA.email)!;
  }

  if (dossier.status === "IN_REVIEW") {
    const p = verifier.page;
    await goto(p, "/kyu-revue");
    await shoot(p, "k-21-file-dossier-en-cours");
    await p
      .getByRole("button", { name: "Reprendre le dossier en cours" })
      .click();
    await p.getByTestId("review-dossier").waitFor({ timeout: 20_000 });
    await p.getByTestId("protected-image").first().waitFor({ timeout: 30_000 });
    await settle(p);
    await p.waitForTimeout(2500);
    // Premier passage seulement (avant toute action sur le dossier) : etat initial du dossier.
    const fresh =
      (await p
        .getByTestId("section-G7")
        .getByTestId("university-confirmation")
        .count()) > 0;
    await shoot(p, "s6-17-dossier-alertes", {
      fullPage: true,
      maxHeight: 1300,
    });
    if (fresh) {
      await shoot(p, "k-22-g1-identite-cote-a-cote", {
        element: p.getByTestId("section-G1"),
      });
      await shoot(p, "k-23-g2-piece-identite", {
        element: p.getByTestId("section-G2"),
      });
      await shoot(p, "s6-18-presence-video", {
        element: p.getByTestId("section-G3"),
      });
      await shoot(p, "k-24-g4-carte-etudiant", {
        element: p.getByTestId("section-G4"),
      });
      await shoot(p, "k-25-g5-attestation", {
        element: p.getByTestId("section-G5"),
      });
      await shoot(p, "k-26-decision-bloquee", {
        element: p.getByTestId("decision-panel"),
      });

      // Conflit d'interets : formulaire ouvert puis referme, sans le declarer.
      await click(p, "Conflit d'intérêts");
      await p.waitForTimeout(600);
      const conflict = p
        .getByText("Vous connaissez le demandeur")
        .locator("xpath=ancestor::div[contains(@class,'rounded-2xl')][1]");
      await shoot(p, "k-27-conflit-interets", { element: conflict });
      await click(p, "Conflit d'intérêts");
    }

    // G7 : l'etablissement saisi par la demandeuse est confirme sur une source independante.
    const uni = p.getByTestId("section-G7");
    const confirm = uni.getByTestId("university-confirmation");
    if (await confirm.count()) {
      await p.fill(
        "#uni-source",
        "Liste des établissements agréés publiée par le ministère de l'ESU (édition 2026), entrée ESU-DEMO-0517 ; appel au secrétariat général académique le 8 octobre 2026.",
      );
      await p.getByLabel("Contact scolarité : nom").fill("Jean-Pierre Mwamba");
      await p.getByLabel("Fonction").fill("Secrétaire général académique");
      await p.getByLabel("E-mail du contact").fill("sga@ispl-lufira.demo.cd");
      await p.getByLabel("Téléphone du contact").fill("+243 998 517 001");
      await shoot(p, "s6-19-universite-a-verifier", { element: uni });
      await click(p, "Confirmer l'établissement");
      await p.waitForTimeout(2500);
    }

    // G8 : chaque alerte examinee ; ici l'alerte « universite a verifier » est levee.
    const comments: [RegExp, string][] = [
      [
        /universit|établissement/i,
        "Établissement confirmé sur la liste officielle de l'ESU et par le secrétariat académique : alerte sans objet.",
      ],
      [
        /compte|appareil|adresse IP/i,
        "Adresse IP partagée d'un réseau de campus (plusieurs inscriptions légitimes) ; aucun autre indice : alerte sans objet.",
      ],
    ];
    for (let guard = 0; guard < 6; guard++) {
      const pending = p
        .getByTestId("alert")
        .filter({ has: p.getByRole("button", { name: /Lever l'alerte/ }) })
        .first();
      if (!(await pending.count())) break;
      const label = await pending.innerText();
      const comment =
        comments.find(([re]) => re.test(label))?.[1] ??
        "Alerte examinée : sans objet au vu des pièces.";
      await pending.getByRole("textbox").fill(comment);
      await pending.getByRole("button", { name: /Lever l'alerte/ }).click();
      await p.waitForTimeout(2500);
    }

    // Grille G1 a G8.
    for (const point of ["G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8"]) {
      const row = p.getByTestId(`grid-${point}`);
      if ((await row.getAttribute("data-verdict")) === "CONFORME") continue;
      await row.getByLabel("Conforme", { exact: true }).check();
      await row.getByRole("button", { name: `Enregistrer ${point}` }).click();
      await p
        .getByTestId(`grid-${point}`)
        .and(p.locator('[data-verdict="CONFORME"]'))
        .waitFor({ timeout: 15_000 });
    }
    await shoot(p, "k-28-grille-g7-g8", {
      element: p.getByTestId("section-G8"),
    });

    // Demande de complement : formulaire ouvert puis referme (non envoye).
    await click(p, "Demander un complément");
    await p.waitForTimeout(600);
    await shoot(p, "k-29-demande-complement", {
      element: p.getByTestId("decision-panel"),
    });
    await click(p, "Demander un complément");
    await p.waitForTimeout(600);
    await shoot(p, "s6-20-decision-proposee", {
      element: p.getByTestId("decision-panel"),
    });
    await click(p, /Proposer la validation|Valider le dossier/);
    await p.waitForURL(/\/kyu-revue$/, { timeout: 20_000 });
    dossier = dossierOf(DATA.email)!;
  }

  if (dossier.status === "PENDING_COUNTER_VALIDATION") {
    // La demandeuse ne voit toujours que « soumis ».
    const { context, page } = await applicantContext(browser);
    await goto(page, "/kyu/statut");
    await shoot(page, "k-04-statut-pendant-la-revue");
    await closeApplicant(context);

    const s = supervisor.page;
    await goto(s, "/kyu-revue/supervision");
    await shoot(s, "s6-21-supervision-a-contre-valider", {
      fullPage: true,
      maxHeight: 1500,
    });
    await goto(s, `/kyu-revue/dossiers/${dossier.id}`);
    const cv = s.getByTestId("counter-validation");
    await cv.waitFor({ timeout: 20_000 });
    await cv
      .getByRole("textbox")
      .fill(
        "Contre-validation : établissement confirmé sur source indépendante, alerte levée à bon droit, grille conforme.",
      );
    await shoot(s, "s6-22-contre-validation", {
      element: s.getByTestId("supervisor-panel"),
    });
    await cv.getByRole("button", { name: "Confirmer" }).click();
    await s
      .getByTestId("dossier-status")
      .filter({ hasText: "Validé" })
      .waitFor({ timeout: 20_000 });
    await settle(s);
    await shoot(s, "k-30-dossier-valide-cote-agent");
    dossier = dossierOf(DATA.email)!;
  }

  // Ecrans du superviseur (consultation seulement).
  const s = supervisor.page;
  await goto(s, "/kyu-revue");
  await shoot(s, "k-31-file-superviseur");
  await goto(s, "/kyu-revue/tableau-de-bord");
  await shoot(s, "k-32-tableau-de-bord-72h", {
    fullPage: true,
    maxHeight: 1600,
  });
  await goto(s, "/kyu-revue/exclusions");
  await shoot(s, "k-33-liste-exclusion");
  await goto(s, "/kyu-revue/agents");
  await shoot(s, "k-34-agents-approbations");
  await goto(s, "/kyu-revue/cles");
  await shoot(s, "k-35-cles-de-securite");
  const divine = dossierOf(DATA.alerts);
  if (divine) {
    await goto(s, `/kyu-revue/dossiers/${divine.id}`);
    await s
      .getByTestId("alerts")
      .waitFor({ timeout: 20_000 })
      .catch(() => {});
    await shoot(s, "k-36-alertes-document-suspect", {
      element: s.getByTestId("alerts"),
    });
  }
  const ruth = dossierOf(DATA.validatedSeed);
  if (ruth) {
    await goto(s, `/kyu-revue/dossiers/${ruth.id}`);
    await shoot(s, "k-37-revocation", {
      element: s.getByTestId("supervisor-panel"),
    });
  }
  await closeAgent(verifier);
  await closeAgent(supervisor);
}

// --- Demandeurs du jeu de demonstration : complement, rejet et recours ---------------------------------

async function otherApplicants(browser: Browser) {
  header("Demandeurs de démonstration : complément, rejet, recours");
  {
    const { context, page } = await seedApplicant(browser, DATA.complement);
    await goto(page, "/kyu");
    await page.getByTestId("complement-banner").waitFor({ timeout: 20_000 });
    await shoot(page, "k-14-complement-demande", {
      fullPage: true,
      maxHeight: 1500,
    });
    await context.close();
  }
  {
    const { context, page } = await seedApplicant(browser, DATA.rejected);
    await goto(page, "/kyu/statut");
    if (!appealFiled(DATA.rejected)) {
      await page.fill(
        "#kyu-appeal",
        "Ma carte d'étudiant a été renouvelée en septembre : l'établissement indiqué au recto est bien l'Université de Kinshasa, où je suis inscrit en Licence 3. Je peux fournir l'attestation de la scolarité.",
      );
      await shoot(page, "k-15-statut-rejete-recours", {
        fullPage: true,
        maxHeight: 1500,
      });
      await click(page, /Déposer le recours|Envoyer/);
      await page.waitForTimeout(2500);
    }
    await goto(page, "/kyu/statut");
    await shoot(page, "k-16-recours-en-cours", {
      fullPage: true,
      maxHeight: 1500,
    });
    await context.close();
  }
  // Recours vu par le superviseur (sans decision).
  const sup = await agentSession(browser, DATA.supervisor);
  const cedric = dossierOf(DATA.rejected);
  if (cedric) {
    await goto(sup.page, `/kyu-revue/dossiers/${cedric.id}`);
    await shoot(sup.page, "k-38-recours-superviseur", {
      element: sup.page.getByTestId("supervisor-panel"),
    });
  }
  await closeAgent(sup);
}

// --- L'etudiante validee -------------------------------------------------------------------------

async function validatedStudent(browser: Browser) {
  header("Étudiante validée");
  const dossier = dossierOf(DATA.email);
  if (dossier?.status !== "VALIDATED") {
    console.warn("  dossier non valide : etape ignoree");
    return;
  }
  const context = await contextFor(browser);
  const page = await context.newPage();
  await uiLogin(page, DATA.email, DATA.password, loadState().totpSecret ?? totpSecretFromDb(DATA.email) ?? undefined);
  await goto(page, "/kyu/statut");
  await shoot(page, "s6-23-statut-valide");
  await goto(page, "/etudiant/candidatures/nouvelle");
  await shoot(page, "s6-24-candidater-a-un-guichet", {
    fullPage: true,
    maxHeight: 1300,
  });
  await context.storageState({ path: APPLICANT_STATE });
  await context.close();
}

// --- Administration ------------------------------------------------------------------------------------

async function administration(browser: Browser) {
  header("Administration KYU");
  const admin = await sessionFor(browser, ADMIN.email, ADMIN.password);
  const p = admin.page;
  await goto(p, "/admin/kyu");
  await shoot(p, "k-40-admin-parametres");
  await goto(p, "/admin/kyu/divisions");
  await shoot(p, "k-41-admin-divisions");
  await goto(p, "/admin/kyu/universites");
  await shoot(p, "k-42-admin-universites", { fullPage: true, maxHeight: 1500 });
  await goto(p, "/admin/kyu/agents");
  await shoot(p, "k-43-admin-agents", { fullPage: true, maxHeight: 1500 });
  await goto(p, "/admin/kyu/tableau-de-bord");
  await shoot(p, "k-44-admin-tableau-de-bord");
  await goto(p, "/kyu-revue", { allowError: true });
  await shoot(p, "k-45-admin-acces-refuse");
  await admin.context.close();
}

async function main() {
  const wanted = new Set(process.argv.slice(2));
  const run = (part: string) => wanted.size === 0 || wanted.has(part);
  loadTestIds();
  const browser = await chromium.launch();
  try {
    if (run("demandeur")) await applicantJourney(browser);
    if (run("revue")) await review(browser);
    if (run("etudiant")) await validatedStudent(browser);
    if (run("autres")) await otherApplicants(browser);
    if (run("admin")) await administration(browser);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
