import { execFileSync } from "node:child_process";
import path from "node:path";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { BASE_URL } from "./context";
import { TEST_PASSWORD, uniqueEmail } from "./pdf";
import { cookieConsentStorageState } from "./cookie-consent";

/**
 * Comptes du moteur d'arbitrage pour les tests E2E.
 *
 * REGULATOR, AUDITOR, FIELD_SURVEYOR et ADMIN ne peuvent pas s'inscrire
 * eux-memes (backend/accounts/api.py, SELF_REGISTRABLE_ROLES) et
 * l'inscription publique exige une preuve de travail ALTCHA. Tant que
 * `manage.py seed_demo` n'existe pas, les comptes sont donc crees directement
 * en base via `manage.py shell`, actifs et email verifie.
 *
 * Les jetons de session sont emis cote serveur par la meme fonction que la
 * connexion (`accounts.services._issue_tokens`) : cela evite de consommer le
 * quota anonyme de /auth/login (5 requetes/60 s/IP, voir
 * tests/support/rate-limit.ts), partage avec le reste de la suite. Le parcours
 * de connexion par l'interface reste couvert par tests/e2e/auth.spec.ts et par
 * une connexion reelle dans tests/e2e/moteur-arbitrage.spec.ts.
 *
 * Prerequis : `backend/.venv` installe et le referentiel charge
 * (`manage.py load_arbitrage_referentials`, rejoue ici de facon idempotente).
 */
export type ArbitrageRole =
  | "SME"
  | "PRINCIPAL"
  | "REGULATOR"
  | "AUDITOR"
  | "FIELD_SURVEYOR"
  | "ADMIN"
  // Calculateurs TCO (tests/e2e/tco.spec.ts) : comptes crees de la meme facon, sans inscription.
  | "JURY"
  | "RESEARCHER"
  | "COMPANY"
  // Dossier v3.1 : telechargement des modeles D2 (tests/e2e/mes-documents-v31.spec.ts).
  | "RESEARCH_CENTER";

export interface ArbitrageAccount {
  id: string;
  email: string;
  password: string;
  role: ArbitrageRole;
  accessToken: string;
  refreshToken: string;
}

const ROOT = path.resolve(__dirname, "../..");
const PYTHON = process.env.BACKEND_PYTHON ?? path.join(ROOT, "backend/.venv/bin/python");
const MANAGE = path.join(ROOT, "backend/manage.py");

const SHELL_CODE = `
import json, os
from django.utils import timezone
from accounts.models import User, UserRoleAssignment
from accounts.services import _issue_tokens
from core.crypto import hash_password
from arbitrage.models import GridTemplate
if not GridTemplate.objects.exists():
    from arbitrage.management.commands.load_arbitrage_referentials import load_referentials
    load_referentials()
import uuid
spec = json.loads(os.environ["E2E_ACCOUNTS"])
out = []
for item in spec:
    user = User.objects.create(
        email=item["email"], password_hash=hash_password(item["password"]), full_name=item["fullName"],
        status="ACTIVE", email_verified_at=timezone.now(),
    )
    UserRoleAssignment.objects.create(user=user, role=item["role"])
    access, refresh, _ = _issue_tokens(user, uuid.uuid4(), record_client=False)
    out.append({"id": str(user.id), "email": user.email, "password": item["password"], "role": item["role"], "accessToken": access, "refreshToken": refresh})
print("E2E_ACCOUNTS_JSON=" + json.dumps(out))
`;

/** Cree les comptes demandes (un par role, dans l'ordre) et retourne leurs jetons. */
export function createArbitrageAccounts(roles: ArbitrageRole[], prefix = "arb"): ArbitrageAccount[] {
  const spec = roles.map((role) => ({
    role,
    email: uniqueEmail(`${prefix}-${role.toLowerCase()}`),
    password: TEST_PASSWORD,
    fullName: `E2E ${role} ${Date.now()}`,
  }));
  const output = execFileSync(PYTHON, [MANAGE, "shell", "-c", SHELL_CODE], {
    cwd: path.join(ROOT, "backend"),
    env: { ...process.env, E2E_ACCOUNTS: JSON.stringify(spec) },
    encoding: "utf8",
  });
  const line = output.split("\n").find((l) => l.startsWith("E2E_ACCOUNTS_JSON="));
  if (!line) throw new Error(`Creation des comptes impossible :\n${output}`);
  return JSON.parse(line.slice("E2E_ACCOUNTS_JSON=".length)) as ArbitrageAccount[];
}

/** Execute du code Python dans le contexte Django (utilitaire de test, jamais expose par l'application). */
export function djangoShell(code: string, env: Record<string, string> = {}): string {
  return execFileSync(PYTHON, [MANAGE, "shell", "-c", code], {
    cwd: path.join(ROOT, "backend"),
    env: { ...process.env, ...env },
    encoding: "utf8",
  });
}

/** Contexte navigateur isole portant la session du compte (cookies de developpement, sans prefixe __Host-). */
export async function sessionFor(browser: Browser, account: ArbitrageAccount): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ baseURL: BASE_URL, storageState: cookieConsentStorageState(BASE_URL) });
  const url = new URL(BASE_URL);
  await context.addCookies(
    [
      { name: "gcl_access_token", value: account.accessToken },
      { name: "gcl_refresh_token", value: account.refreshToken },
    ].map((c) => ({ ...c, domain: url.hostname, path: "/", httpOnly: true, sameSite: "Strict" as const, secure: false })),
  );
  const page = await context.newPage();
  return { context, page };
}
