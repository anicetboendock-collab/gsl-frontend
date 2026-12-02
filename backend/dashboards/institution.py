"""
Tableau de bord « Institutions » (dossier des contenus v3.1, Partie C) : ministeres, regulateurs,
organismes et entreprises publics.

L'institution depose et suit ses propres verrous comme une entreprise donneuse d'ordre (routes
/problematiques, case « institution publique ») ; pour le reste, elle « n'affiche que des donnees
agregees, jamais de donnees individuelles ni d'informations confidentielles d'entreprises ».

Ce module calcule :
- le suivi de SES verrous (propositions recues, projets de recherche en cours, solutions validees),
  en nombres seulement : aucun nom de candidat, d'encadreur ni d'entreprise ;
- les indicateurs nationaux du Programme (projets de recherche, MPME accompagnees et leur classe,
  emplois, contrats de sous-traitance, verrous), par guichet, par province et par universite.

Regles de protection :
- le guichet sensible (GCL-DSEC) n'apparait jamais ;
- toute case d'une repartition comptant 1 ou 2 elements est masquee (`value` nul, `masked` vrai,
  affichee « < 3 ») : une petite case designerait une personne ou une entreprise ;
- aucun identifiant, nom, montant individuel ni score individuel n'est renvoye.
"""

from collections import Counter

from django.db.models import Count, Sum
from django.utils import timezone

from core.permissions import AuthContext

# Taille minimale d'une case publiee dans une repartition.
MIN_CELL = 3

# Projets de recherche comptes (dossiers de suivi des boursiers) : hors abandons.
RESEARCH_ACTIVE = ("CONVENTION_SIGNEE", "EN_COURS", "SUSPENDU")
RESEARCH_COUNTED = ("EN_PREPARATION", "CONVENTION_SIGNEE", "EN_COURS", "SUSPENDU", "TERMINE")

PROBLEM_STATUS_LABELS = {
    "SUBMITTED": "Soumis",
    "UNDER_REVIEW": "En revue",
    "PUBLISHED": "Publiés",
    "CLOSED": "Clôturés",
}
CLASS_ORDER = ("A", "B", "C", "D")
UNKNOWN = "Non renseignée"


def _cell(label: str, value: int) -> dict:
    if 0 < value < MIN_CELL:
        return {"label": label, "value": None, "masked": True}
    return {"label": label, "value": value, "masked": False}


def _breakdown(counter: Counter, order: list[str] | None = None) -> list[dict]:
    keys = order if order is not None else sorted(counter, key=lambda k: (k == UNKNOWN, -counter[k], k))
    return [_cell(k, counter.get(k, 0)) for k in keys if counter.get(k, 0) or order is not None]


def _visible_guichets():
    from guichets.models import Guichet

    return list(Guichet.objects.filter(is_sensitive=False, status="ACTIVE").order_by("code").values("id", "code", "name"))


# --- Mes verrous (nombres seulement) ------------------------------------------------------------------------


def own_problems_followup(user_id) -> dict:
    """Suivi des verrous de l'institution : propositions recues, projets de recherche, solutions validees."""
    from applications.models import Application
    from followup.models import FollowUp
    from problems.models import Problem

    problems = list(Problem.objects.filter(company__user_id=user_id).select_related("guichet").order_by("-created_at"))
    ids = [p.id for p in problems]
    proposals = Counter(
        dict(
            Application.objects.filter(problem_id__in=ids)
            .exclude(status__in=["DRAFT"])
            .values_list("problem_id")
            .annotate(n=Count("id"))
        )
    )
    retained = Counter(
        dict(Application.objects.filter(problem_id__in=ids, status="VALIDATED").values_list("problem_id").annotate(n=Count("id")))
    )
    projects = Counter(
        dict(FollowUp.objects.filter(problem_id__in=ids, status__in=RESEARCH_ACTIVE).values_list("problem_id").annotate(n=Count("id")))
    )
    solutions = Counter(
        dict(FollowUp.objects.filter(problem_id__in=ids, status="TERMINE").values_list("problem_id").annotate(n=Count("id")))
    )
    rows = [
        {
            "id": str(p.id),
            "title": p.title,
            "status": p.status,
            "guichet": {"code": p.guichet.code, "name": p.guichet.name},
            "is_public_institution": p.is_public_institution,
            "proposals": proposals.get(p.id, 0),
            "retained": retained.get(p.id, 0),
            "research_projects": projects.get(p.id, 0),
            "validated_solutions": solutions.get(p.id, 0),
            "created_at": p.created_at.isoformat(),
        }
        for p in problems
    ]
    return {
        "total": len(rows),
        "published": sum(1 for p in problems if p.status == "PUBLISHED"),
        "in_review": sum(1 for p in problems if p.status in ("SUBMITTED", "UNDER_REVIEW")),
        "proposals": sum(r["proposals"] for r in rows),
        "research_projects": sum(r["research_projects"] for r in rows),
        "validated_solutions": sum(r["validated_solutions"] for r in rows),
        "problems": rows,
    }


# --- Indicateurs nationaux ------------------------------------------------------------------------------------


def _research_projects(guichets: list[dict]) -> dict:
    from accounts.models import StudentProfile
    from followup.models import FollowUp

    visible = {g["id"] for g in guichets}
    rows = list(
        FollowUp.objects.filter(status__in=RESEARCH_COUNTED, guichet_id__in=visible).values(
            "guichet_id", "scholar_id", "status", "research_center__province"
        )
    )
    students = {
        p["user_id"]: p
        for p in StudentProfile.objects.filter(user_id__in={r["scholar_id"] for r in rows}).values(
            "user_id", "university__name", "university__province"
        )
    }
    codes = {g["id"]: g["code"] for g in guichets}
    by_guichet, by_province, by_university = Counter(), Counter(), Counter()
    for row in rows:
        by_guichet[codes[row["guichet_id"]]] += 1
        student = students.get(row["scholar_id"]) or {}
        by_province[student.get("university__province") or row["research_center__province"] or UNKNOWN] += 1
        by_university[student.get("university__name") or UNKNOWN] += 1
    return {
        "total": len(rows),
        "in_progress": sum(1 for r in rows if r["status"] in RESEARCH_ACTIVE),
        "completed": sum(1 for r in rows if r["status"] == "TERMINE"),
        "by_guichet": _breakdown(by_guichet, [g["code"] for g in guichets]),
        "by_province": _breakdown(by_province),
        "by_university": _breakdown(by_university),
    }


def _smes() -> dict:
    """MPME accompagnees (entites MPME evaluees) et leur classe IVP-MPME (derniere evaluation validee)."""
    from arbitrage.models import EntityKind, EvaluatedEntity, Evaluation
    from documents.models import OfficialDocument, OfficialDocumentRevocation

    entities = list(EvaluatedEntity.objects.filter(kind=EntityKind.SME).values_list("id", flat=True))
    latest: dict = {}
    for entity_id, classification in (
        Evaluation.objects.filter(entity_id__in=entities, grid__code="IVP", status="VALIDATED")
        .order_by("entity_id", "-validated_at")
        .values_list("entity_id", "classification")
    ):
        latest.setdefault(entity_id, (classification or "").strip()[:1].upper())
    classes = Counter(c for c in latest.values() if c in CLASS_ORDER)
    revoked = OfficialDocumentRevocation.objects.values_list("document_id", flat=True)
    today = timezone.localdate()
    attested = (
        OfficialDocument.objects.filter(kind="ATTESTATION_GCL")
        .exclude(id__in=revoked)
        .exclude(valid_until__lt=today)
        .values("holder_id")
        .distinct()
        .count()
    )
    return {
        "accompanied": len(entities),
        "diagnosed": len(latest),
        "attested": attested,
        "by_class": _breakdown(classes, list(CLASS_ORDER)),
    }


def _enterprises() -> dict:
    from projects.models import SME

    agg = SME.objects.aggregate(n=Count("id"), jobs=Sum("employees_count"))
    return {"created": agg["n"] or 0, "jobs": agg["jobs"] or 0}


def _problems(guichets: list[dict]) -> dict:
    from problems.models import Problem

    visible = {g["id"]: g["code"] for g in guichets}
    rows = Problem.objects.filter(guichet_id__in=visible, status__in=list(PROBLEM_STATUS_LABELS)).values_list(
        "guichet_id", "status", "is_public_institution"
    )
    by_guichet, by_status = Counter(), Counter()
    public = 0
    for guichet_id, status, is_public in rows:
        by_guichet[visible[guichet_id]] += 1
        by_status[PROBLEM_STATUS_LABELS[status]] += 1
        public += 1 if is_public else 0
    return {
        "total": sum(by_status.values()),
        "public_institutions": public,
        "by_guichet": _breakdown(by_guichet, [g["code"] for g in guichets]),
        "by_status": _breakdown(by_status, list(PROBLEM_STATUS_LABELS.values())),
    }


def national_indicators() -> dict:
    guichets = _visible_guichets()
    return {
        "generated_at": timezone.now().isoformat(),
        "min_cell": MIN_CELL,
        "guichets": [{"code": g["code"], "name": g["name"]} for g in guichets],
        "research_projects": _research_projects(guichets),
        "smes": _smes(),
        "enterprises": _enterprises(),
        # Aucun contrat de sous-traitance n'est encore enregistre par la plateforme.
        "subcontracting_contracts": None,
        "problems": _problems(guichets),
    }


def institution_dashboard(auth: AuthContext) -> dict:
    return {"own": own_problems_followup(auth.user_id), "national": national_indicators()}
