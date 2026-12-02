"""
Politiques a accepter par chaque utilisateur de 18 ans ou plus.

- A l'inscription : case non pre-cochee « J'accepte ... » (champ `acceptPolicies` de POST /auth/register).
- Comptes existants : un ecran d'acceptation obligatoire a la connexion suivante (GET /politiques/acceptation
  `required: true`). Sont concernes les comptes crees avant l'entree en vigueur (`POLICIES_EFFECTIVE_AT`) qui
  n'ont pas accepte la version en vigueur ; un compte cree ensuite a accepte en ligne a l'inscription.
"""

from datetime import datetime

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from accounts.consent import ip_hash
from accounts.models import User
from core.request_context import get_context
from politiques.models import PolicyAcceptance

POLICIES = [
    {
        "code": "GCL-POL-COR-2026-05",
        "version": "2026-05",
        "title": "Politique anticorruption",
        "href": "/telechargements/Politique_Anticorruption_GCL-POL-COR-2026-05.pdf",
    },
    {
        "code": "GCL-POL-ETH-2026-02",
        "version": "2026-02",
        "title": "Politique de tolérance zéro (harcèlement, abus et exploitation)",
        "href": "/telechargements/Politique_Tolerance_Zero_Harcelement_GCL-POL-ETH-2026-02.pdf",
    },
]
ENGAGEMENT_TEXT = (
    "Je certifie avoir 18 ans révolus. J'ai lu et j'accepte la Politique anticorruption (GCL-POL-COR-2026-05) et la "
    "Politique de tolérance zéro (GCL-POL-ETH-2026-02), et je signe en ligne l'acte d'engagement individuel."
)
DEFAULT_EFFECTIVE_AT = "2026-11-01T00:00:00+01:00"


def effective_at() -> datetime:
    raw = getattr(settings, "POLICIES_EFFECTIVE_AT", None) or DEFAULT_EFFECTIVE_AT
    return datetime.fromisoformat(raw)


def _accepted(user_id) -> dict[str, PolicyAcceptance]:
    rows = PolicyAcceptance.objects.filter(user_id=user_id).order_by("accepted_at")
    current = {(p["code"], p["version"]) for p in POLICIES}
    return {r.policy_code: r for r in rows if (r.policy_code, r.version) in current}


def status(user_id) -> dict:
    accepted = _accepted(user_id)
    user = User.objects.filter(id=user_id).only("created_at").first()
    missing = [p for p in POLICIES if p["code"] not in accepted]
    required = bool(missing) and bool(user) and user.created_at < effective_at()
    return {
        "required": required,
        "engagement_text": ENGAGEMENT_TEXT,
        "policies": [{**p, "accepted_at": accepted[p["code"]].accepted_at.isoformat() if p["code"] in accepted else None} for p in POLICIES],
    }


@transaction.atomic
def record(user_id, *, context: str, adult_certified: bool = True) -> list[PolicyAcceptance]:
    ctx = get_context()
    now = timezone.now()
    return [
        PolicyAcceptance.objects.create(
            user_id=user_id,
            policy_code=p["code"],
            version=p["version"],
            context=context,
            adult_certified=adult_certified,
            accepted_at=now,
            ip_hash=ip_hash(),
            user_agent=((ctx.user_agent or "")[:255] or None) if ctx else None,
        )
        for p in POLICIES
    ]
