"""
Indicateurs agreges (ex-`src/modules/reporting/service.ts`, section 27).

reporting:read-all pour la vue globale, reporting:read-scoped pour un guichet :
`guichet_id` est recoupe avec `auth.guichet_scopes` par la vue (audit F1).
Seul ecart volontaire : un appelant sans guichet:manage ne voit jamais le guichet
sensible GCL-DSEC (regle 33.5), ni dans `by_guichet` ni via `?guichetId=`.
"""

from django.db.models import Count, Sum

from applications.models import Application
from core.enums import ApplicationStatus, FundingRequestStatus, ProblemStatus, ProjectStatus
from core.serialization import to_json_value
from guichets.models import Guichet
from guichets.services import VALIDATED_PROJECT_STATUSES, parse_uuid, sensitive_guichet_ids
from problems.models import Problem
from projects.models import SME, FundingRequest, Project


def get_global_kpis(include_sensitive: bool) -> dict:
    breakdown = list(Project.objects.values("guichet_id").annotate(n=Count("id")).order_by("guichet_id"))
    if not include_sensitive:
        hidden = sensitive_guichet_ids()
        breakdown = [row for row in breakdown if row["guichet_id"] not in hidden]
    guichets = {
        g["id"]: {"id": str(g["id"]), "name": g["name"], "code": g["code"]}
        for g in Guichet.objects.filter(id__in=[r["guichet_id"] for r in breakdown]).values("id", "name", "code")
    }
    funding = FundingRequest.objects.filter(status=FundingRequestStatus.APPROVED).aggregate(s=Sum("amount"))["s"]
    return {
        "pipeline": {
            "applications_received": Application.objects.count(),
            "applications_validated": Application.objects.filter(status=ApplicationStatus.VALIDATED).count(),
            "projects_submitted": Project.objects.count(),
            "projects_validated": Project.objects.filter(status__in=VALIDATED_PROJECT_STATUSES).count(),
        },
        "entrepreneurship": {
            "smes_created": SME.objects.count(),
            "jobs_created": SME.objects.aggregate(s=Sum("employees_count"))["s"] or 0,
        },
        "finance": {"funding_approved": to_json_value(funding) if funding is not None else 0},
        "impact": {"projects_funded": Project.objects.filter(status=ProjectStatus.FUNDED).count()},
        "by_guichet": [{"guichet": guichets.get(row["guichet_id"]), "projects_count": row["n"]} for row in breakdown],
    }


def _status_breakdown(model, status_enum, guichet_id) -> list[dict]:
    """`groupBy(status)` trie par statut : MySQL ordonnait l'ENUM par ordre de declaration, reproduit ici."""
    rank = {value: i for i, value in enumerate(status_enum.values)}
    rows = model.objects.filter(guichet_id=guichet_id).values("status").annotate(n=Count("id"))
    ordered = sorted(rows, key=lambda r: rank.get(r["status"], len(rank)))
    return [{"_count": r["n"], "status": r["status"]} for r in ordered]


def get_guichet_kpis(guichet_id: str, include_sensitive: bool) -> dict:
    as_uuid = parse_uuid(guichet_id)
    if as_uuid is None or (not include_sensitive and as_uuid in sensitive_guichet_ids()):
        # Un id inconnu donnait des groupes vides ; un guichet masque est indiscernable d'un id inconnu.
        return {"applications": [], "projects": [], "problems": []}
    return {
        "applications": _status_breakdown(Application, ApplicationStatus, as_uuid),
        "projects": _status_breakdown(Project, ProjectStatus, as_uuid),
        "problems": _status_breakdown(Problem, ProblemStatus, as_uuid),
    }
