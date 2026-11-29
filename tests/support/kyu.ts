import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { BASE_URL } from "./context";
import { djangoShell } from "./arbitrage-accounts";
import { TEST_PASSWORD, uniqueEmail } from "./pdf";
import { cookieConsentStorageState } from "./cookie-consent";

/**
 * Outils E2E du KYU (contrat docs/kyu/contrat-api.md §11).
 *
 * Reglages du backend pour la suite (a passer a `runserver` et au worker celery,
 * jamais en production ; voir playwright.config.ts) :
 *   SMS_DEMO_ECHO=true                         code OTP renvoye par l'API (parcours jouable sans SMS)
 *   KYU_WEBAUTHN_ORIGIN=http://localhost:3004  origine du front servi pour les tests (WebAuthn)
 *   KYU_TEST_TOOLS_ENABLED=true                (defaut = DJANGO_DEBUG) commande kyu_create_validated_student
 *   RATE_LIMIT_USER_PER_MINUTE=200             parcours automatise plus rapide qu'un humain (defaut 50, API-03)
 * Le seuil SEUIL_INSCRIPTIONS (3 par IP et par heure) est releve le temps de la suite
 * par tests/support/global-setup.ts, puis restaure.
 */

const ROOT = path.resolve(__dirname, "../..");
const PYTHON = process.env.BACKEND_PYTHON ?? path.join(ROOT, "backend/.venv/bin/python");
const MANAGE = path.join(ROOT, "backend/manage.py");
export const FIXTURE_DIR = path.join(ROOT, "test-results", "kyu-fixtures");

export interface Session {
  accessToken: string;
  refreshToken: string;
}

function parse<T>(output: string, marker: string): T {
  const line = output.split("\n").find((l) => l.startsWith(`${marker}=`));
  if (!line) throw new Error(`Sortie inattendue du shell Django :\n${output}`);
  return JSON.parse(line.slice(marker.length + 1)) as T;
}

// --- Comptes -------------------------------------------------------------------------------------------

/** Etudiant au dossier KYU VALIDATED (outil de test du backend, KYU_TEST_TOOLS_ENABLED). */
export function createValidatedStudent(prefix = "etu"): { email: string; password: string } {
  const email = uniqueEmail(prefix);
  execFileSync(PYTHON, [MANAGE, "kyu_create_validated_student", "--email", email, "--password", TEST_PASSWORD, "--first-names", "Test", "--last-name", "STUDENT"], {
    cwd: path.join(ROOT, "backend"),
    encoding: "utf8",
  });
  return { email, password: TEST_PASSWORD };
}

const PENDING_CODE = `
import json, os, uuid, pyotp
from django.utils import timezone
from accounts.models import User
from accounts.services import _issue_tokens
from core.crypto import encrypt_text
from kyu import services
from kyu.models import KyuDossier
spec = json.loads(os.environ["E2E_SPEC"])
uid = services.register_applicant(email=spec["email"], password=spec["password"], phone=spec["phone"], accept_data_policy=True, device_id=None)
User.objects.filter(id=uid).update(email_verified_at=timezone.now(), status="ACTIVE")
secret = None
if spec["phoneVerified"]:
    KyuDossier.objects.filter(user_id=uid).update(phone_verified_at=timezone.now())
if spec["totp"]:
    secret = pyotp.random_base32()
    User.objects.filter(id=uid).update(mfa_enabled=True, mfa_secret_encrypted=encrypt_text(secret))
user = User.objects.get(id=uid)
access, refresh, _ = _issue_tokens(user, uuid.uuid4(), record_client=False)
d = KyuDossier.objects.get(user_id=uid)
print("E2E_JSON=" + json.dumps({"id": str(uid), "email": user.email, "accessToken": access, "refreshToken": refresh, "totpSecret": secret, "dossierId": str(d.id)}))
`;

export interface Applicant extends Session {
  id: string;
  email: string;
  totpSecret: string | null;
  dossierId: string;
}

/** Demandeur en brouillon, e-mail confirme, avec une session (sans passer par /auth/login, limite a 5/min/IP). */
export function createPendingApplicant(opts: { phoneVerified?: boolean; totp?: boolean; prefix?: string } = {}): Applicant {
  const spec = {
    email: uniqueEmail(opts.prefix ?? "kyu"),
    password: TEST_PASSWORD,
    phone: `+24381${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`,
    phoneVerified: !!opts.phoneVerified,
    totp: !!opts.totp,
  };
  return parse<Applicant>(djangoShell(PENDING_CODE, { E2E_SPEC: JSON.stringify(spec) }), "E2E_JSON");
}

const SUBMITTED_CODE = `
import json, os, random, uuid
from accounts.services import _issue_tokens
from kyu import services
from kyu.testing import ready_applicant, totp_now
spec = json.loads(os.environ["E2E_SPEC"])
seed = random.randint(10000, 99999)
user, d, secret = ready_applicant(spec["email"], password=spec["password"], seed=seed, phone="+24382%07d" % random.randint(0, 9999999),
    id_number="E2E%09d" % random.randint(0, 999999999), first_names="Esther", last_name="Mbuyi")
services.submit(user.id, totp_code=totp_now(secret), declaration_version=services.DECLARATION_VERSION, device_id=None)
d.refresh_from_db()
access, refresh, _ = _issue_tokens(user, uuid.uuid4(), record_client=False)
print("E2E_JSON=" + json.dumps({"id": str(user.id), "email": user.email, "accessToken": access, "refreshToken": refresh, "totpSecret": secret, "dossierId": str(d.id), "reference": d.reference}))
`;

/** Dossier complet et soumis (fabrique du backend `kyu.testing.ready_applicant` + vraie soumission). */
export function createSubmittedDossier(prefix = "kyu-soumis"): Applicant & { reference: string } {
  return parse(djangoShell(SUBMITTED_CODE, { E2E_SPEC: JSON.stringify({ email: uniqueEmail(prefix), password: TEST_PASSWORD }) }), "E2E_JSON");
}

const COMPLEMENT_CODE = `
import json, os
from datetime import timedelta
from django.utils import timezone
from kyu.models import KyuDossier
spec = json.loads(os.environ["E2E_SPEC"])
now = timezone.now()
KyuDossier.objects.filter(id=spec["dossierId"]).update(status="COMPLEMENT_REQUESTED", complement_pieces=spec["pieces"],
    complement_requested_at=now, complement_deadline=now + timedelta(days=7), complement_count=1, locked_by=None, locked_until=None)
print("E2E_JSON=true")
`;

/**
 * Place un dossier soumis en « complement demande » (etat que produit la transition T5 d'un
 * verificateur), pour tester l'ecran du demandeur sans rejouer toute la revue.
 */
export function forceComplementRequested(dossierId: string, pieces: string[]): void {
  parse(djangoShell(COMPLEMENT_CODE, { E2E_SPEC: JSON.stringify({ dossierId, pieces }) }), "E2E_JSON");
}

const AGENTS_CODE = `
import json, os, uuid
from django.utils import timezone
from accounts.models import User, UserRoleAssignment
from accounts.services import _issue_tokens
from core.crypto import hash_password
from kyu.agents import approved_supervisor_ids
from kyu.models import KyuRoleApproval
spec = json.loads(os.environ["E2E_SPEC"])
approvers = approved_supervisor_ids()
out = []
for item in spec:
    user = User.objects.create(email=item["email"], password_hash=hash_password(item["password"]), full_name=item["fullName"],
        status="ACTIVE", email_verified_at=timezone.now())
    a = UserRoleAssignment.objects.create(user=user, role=item["role"])
    if item.get("approved", True):
        KyuRoleApproval.objects.create(assignment=a, approved_by_id=approvers[0] if approvers else None, bootstrap=not approvers)
    access, refresh, _ = _issue_tokens(user, uuid.uuid4(), record_client=False)
    out.append({"id": str(user.id), "email": user.email, "fullName": user.full_name, "role": item["role"], "accessToken": access, "refreshToken": refresh})
print("E2E_JSON=" + json.dumps(out))
`;

export interface Agent extends Session {
  id: string;
  email: string;
  fullName: string;
  role: "KYU_VERIFIER" | "KYU_SUPERVISOR";
}

/** Agents KYU nominatifs, roles approuves par un superviseur existant (seed) sauf `approved: false`. */
export function createAgents(spec: { role: Agent["role"]; name: string; approved?: boolean }[]): Agent[] {
  const stamp = Date.now();
  const items = spec.map((s, i) => ({
    role: s.role,
    approved: s.approved ?? true,
    fullName: `${s.name} ${stamp % 10000}${i}`,
    email: uniqueEmail(`agent-${s.role.toLowerCase()}`),
    password: TEST_PASSWORD,
  }));
  return parse(djangoShell(AGENTS_CODE, { E2E_SPEC: JSON.stringify(items) }), "E2E_JSON");
}

const TOKEN_CODE = `
import os
from datetime import timedelta
from django.utils import timezone
from accounts.models import EmailVerificationToken, User
from core.crypto import generate_opaque_token
user = User.objects.get(email=os.environ["E2E_EMAIL"])
raw, token_hash = generate_opaque_token()
EmailVerificationToken.objects.create(user=user, token_hash=token_hash, expires_at=timezone.now() + timedelta(hours=1))
print("E2E_JSON=" + __import__("json").dumps(raw))
`;

/** Jeton de confirmation d'e-mail (equivalent du lien recu par courriel, que la suite ne lit pas). */
export function emailVerificationToken(email: string): string {
  return parse<string>(djangoShell(TOKEN_CODE, { E2E_EMAIL: email }), "E2E_JSON");
}

const PARAM_CODE = `
import json, os
from kyu.params import get_param, set_param
key = os.environ["E2E_KEY"]
before = get_param(key)
if os.environ.get("E2E_VALUE"):
    set_param(key, json.loads(os.environ["E2E_VALUE"]), None)
print("E2E_JSON=" + json.dumps(before))
`;

/** Lit (et modifie si `value` est fourni) un parametre KYU ; renvoie l'ancienne valeur. */
export function kyuParam(key: string, value?: unknown): unknown {
  return parse(djangoShell(PARAM_CODE, { E2E_KEY: key, ...(value !== undefined ? { E2E_VALUE: JSON.stringify(value) } : {}) }), "E2E_JSON");
}

// --- Sessions et navigateur ----------------------------------------------------------------------------

export async function addSession(context: BrowserContext, session: Session): Promise<void> {
  const url = new URL(BASE_URL);
  await context.addCookies(
    [
      { name: "gcl_access_token", value: session.accessToken },
      { name: "gcl_refresh_token", value: session.refreshToken },
    ].map((c) => ({ ...c, domain: url.hostname, path: "/", httpOnly: true, sameSite: "Strict" as const, secure: false })),
  );
}

/** Authentificateur WebAuthn virtuel (cle USB « cross-platform ») attache a la page (CDP). */
export async function addVirtualSecurityKey(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "usb",
      hasResidentKey: false,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

/** Ouvre l'espace des agents et franchit la porte WebAuthn (enregistrement de la cle puis presentation). */
export async function openAgentSpace(browser: Browser, agent: Agent): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ baseURL: BASE_URL, storageState: cookieConsentStorageState(BASE_URL) });
  await addSession(context, agent);
  const page = await context.newPage();
  await addVirtualSecurityKey(page);
  await page.goto("/kyu-revue");
  await page.getByRole("button", { name: "Enregistrer ma clé" }).click();
  await page.getByRole("heading", { name: "File de revue KYU" }).waitFor({ timeout: 20_000 });
  return { context, page };
}

// --- Camera simulee --------------------------------------------------------------------------------------

export type CameraFixture = "sharp" | "blurred" | "dark";

const FILTERS: Record<CameraFixture, string> = {
  // Mire nette et coloree, 1920 x 1080 : passe les controles de nettete, luminosite et reflets.
  sharp: "null",
  // Flou gaussien : variance du laplacien ~0,5 (seuil 40).
  blurred: "gblur=sigma=14",
  // Luminance divisee par 8 : moyenne ~30 (seuil 60).
  dark: "lutyuv=y=val*0.12",
};

/** Genere (une fois) les videos Y4M servies par la fausse camera de Chromium. */
export function cameraFixture(kind: CameraFixture): string {
  mkdirSync(FIXTURE_DIR, { recursive: true });
  const file = path.join(FIXTURE_DIR, `camera-${kind}.y4m`);
  if (!existsSync(file)) {
    execFileSync(process.env.FFMPEG ?? "ffmpeg", [
      "-loglevel", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30",
      "-frames:v", "2", "-vf", FILTERS[kind], "-pix_fmt", "yuv420p", file,
    ]); // prettier-ignore
  }
  return file;
}

/** Navigateur dont la camera (avant et arriere) filme le fichier de mire donne, autorisation accordee d'office. */
export async function launchWithCamera(kind: CameraFixture): Promise<Browser> {
  return chromium.launch({
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${cameraFixture(kind)}`],
  });
}

// --- TOTP (RFC 6238) ---------------------------------------------------------------------------------------

function base32Decode(input: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of input.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export function totp(secret: string, at = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const hmac = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1]! & 0xf;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, "0");
}

/** Code TOTP different du dernier utilise (le serveur refuse le rejeu d'un code). */
export async function freshTotp(secret: string, used: Set<string>): Promise<string> {
  for (;;) {
    const code = totp(secret);
    if (!used.has(code)) {
      used.add(code);
      return code;
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
}
