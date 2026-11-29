import type { Browser, BrowserContext, Page } from "@playwright/test";
import { BASE_URL } from "./context";
import { djangoShell } from "./arbitrage-accounts";
import { TEST_PASSWORD, uniqueEmail } from "./pdf";
import { cookieConsentStorageState } from "./cookie-consent";

/**
 * Outils E2E de l'encadrement des memoires (Parcours 1) : avant la soumission d'une candidature,
 * l'encadreur et le centre de recherche doivent avoir accepte (backend/applications/endorsements.py).
 *
 * - `grantEndorsements` : accords acquis directement en base (applications/testing.py), pour les
 *   scenarios qui ne portent pas sur l'encadrement lui-meme ;
 * - `createResearchCenterAccount` : centre verifie et son responsable, session ouverte cote serveur
 *   (sans consommer le quota anonyme de /auth/login) ;
 * - `invitationLinkFor` : l'invitation n'est envoyee que par e-mail et seule l'empreinte du jeton est
 *   stockee : un nouveau jeton est emis (l'ancien lien cesse de fonctionner) et le lien renvoye.
 */

function parse<T>(output: string, marker: string): T {
  const line = output.split("\n").find((l) => l.startsWith(`${marker}=`));
  if (!line) throw new Error(`Sortie inattendue du shell Django :\n${output}`);
  return JSON.parse(line.slice(marker.length + 1)) as T;
}

export function grantEndorsements(applicationId: string): void {
  djangoShell(
    `import os\nfrom applications.testing import grant_endorsements\ngrant_endorsements(os.environ["E2E_APPLICATION_ID"])`,
    { E2E_APPLICATION_ID: applicationId },
  );
}

export interface ResearchCenterAccount {
  email: string;
  password: string;
  fullName: string;
  centerName: string;
  accessToken: string;
  refreshToken: string;
}

const CENTER_CODE = `
import json, os, uuid
from django.utils import timezone
from accounts.models import User, UserRoleAssignment
from accounts.services import _issue_tokens
from core.crypto import hash_password
from research.models import ResearchCenter, ResearchCenterMember
spec = json.loads(os.environ["E2E_SPEC"])
user = User.objects.create(email=spec["email"], password_hash=hash_password(spec["password"]), full_name=spec["fullName"],
                           status="ACTIVE", email_verified_at=timezone.now())
UserRoleAssignment.objects.create(user=user, role="RESEARCH_CENTER")
center = ResearchCenter.objects.create(name=spec["centerName"], acronym=spec["acronym"], city="Lubumbashi", status="ACTIVE")
ResearchCenterMember.objects.create(center=center, user=user)
access, refresh, _ = _issue_tokens(user, uuid.uuid4(), record_client=False)
print("E2E_JSON=" + json.dumps({"accessToken": access, "refreshToken": refresh}))
`;

export function createResearchCenterAccount(prefix = "centre"): ResearchCenterAccount {
  const stamp = Date.now();
  const spec = {
    email: uniqueEmail(prefix),
    password: TEST_PASSWORD,
    fullName: `Responsable Centre ${stamp}`,
    centerName: `Centre de Recherche E2E ${stamp}`,
    acronym: `CRE${String(stamp).slice(-4)}`,
  };
  const tokens = parse<{ accessToken: string; refreshToken: string }>(
    djangoShell(CENTER_CODE, { E2E_SPEC: JSON.stringify(spec) }),
    "E2E_JSON",
  );
  return { ...spec, ...tokens };
}

/** Contexte navigateur portant la session du compte (cookies de developpement). */
export async function sessionWithTokens(
  browser: Browser,
  tokens: { accessToken: string; refreshToken: string },
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ baseURL: BASE_URL, storageState: cookieConsentStorageState(BASE_URL) });
  const url = new URL(BASE_URL);
  await context.addCookies(
    [
      { name: "gcl_access_token", value: tokens.accessToken },
      { name: "gcl_refresh_token", value: tokens.refreshToken },
    ].map((c) => ({ ...c, domain: url.hostname, path: "/", httpOnly: true, sameSite: "Strict" as const, secure: false })),
  );
  return { context, page: await context.newPage() };
}

const INVITATION_CODE = `
import os
from research.models import PlatformInvitation
from research.services import reissue_invitation_token
invitation = PlatformInvitation.objects.filter(
    email=os.environ["E2E_EMAIL"].lower(), accepted_at__isnull=True, revoked_at__isnull=True
).latest("created_at")
print("E2E_TOKEN=" + reissue_invitation_token(invitation))
`;

/** Lien d'inscription de la derniere invitation en attente adressee a `email` (chemin relatif). */
export function invitationLinkFor(email: string): string {
  const output = djangoShell(INVITATION_CODE, { E2E_EMAIL: email });
  const line = output.split("\n").find((l) => l.startsWith("E2E_TOKEN="));
  if (!line) throw new Error(`Sortie inattendue du shell Django :\n${output}`);
  return `/inscription?invitation=${line.slice("E2E_TOKEN=".length).trim()}`;
}

const REQUEST_CODE = `
import json, os
from accounts.models import User, UserRoleAssignment
from applications.models import Application, ApplicationEndorsement
from guichets.models import Guichet
from research.models import ResearchCenter
spec = json.loads(os.environ["E2E_SPEC"])
student = User.objects.create(email=spec["studentEmail"], password_hash="!", full_name="Candidat Responsive", status="ACTIVE")
UserRoleAssignment.objects.create(user=student, role="STUDENT")
guichet = Guichet.objects.filter(status="ACTIVE", is_sensitive=False).order_by("order").first()
application = Application.objects.create(
    user=student, guichet=guichet, motivation="Memoire sur l'electrification des sites isoles par mini-reseaux solaires.",
    form_data={"university": "Universite de Kinshasa", "faculty": "Faculte Polytechnique", "program": "Genie electrique", "level": "MASTER"},
)
out = {}
if spec.get("professorEmail"):
    professor = User.objects.get(email=spec["professorEmail"])
    out["supervisorRequestId"] = str(ApplicationEndorsement.objects.create(application=application, kind="SUPERVISOR", user=professor).id)
if spec.get("centerName"):
    center = ResearchCenter.objects.get(name=spec["centerName"])
    out["centerRequestId"] = str(ApplicationEndorsement.objects.create(application=application, kind="RESEARCH_CENTER", research_center=center).id)
print("E2E_JSON=" + json.dumps(out))
`;

/** Demande(s) d'encadrement en attente, adressees a un professeur et/ou a un centre (pages de detail). */
export function createSupervisionRequest(target: { professorEmail?: string; centerName?: string }): {
  supervisorRequestId?: string;
  centerRequestId?: string;
} {
  const spec = { studentEmail: uniqueEmail("enc-candidat"), ...target };
  return parse(djangoShell(REQUEST_CODE, { E2E_SPEC: JSON.stringify(spec) }), "E2E_JSON");
}
