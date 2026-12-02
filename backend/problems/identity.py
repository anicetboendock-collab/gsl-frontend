"""
Acces a l'identite d'une entreprise ayant publie un verrou anonyme (charte de confidentialite
des verrous et des technologies, §2 a §4).

Seules les personnes qui en ont besoin pour traiter le verrou y accedent : l'encadreur et le
centre de recherche ayant accepte d'accompagner un candidat RETENU (candidature VALIDATED) sur
ce verrou. Chacune signe d'abord un engagement de confidentialite (ajout seul), puis chaque
consultation est enregistree nominativement (`ProblemIdentityAccess`) et journalisee.
L'administration et l'entreprise proprietaire voient le nom sans passer par ici.
"""
from django.db import transaction
from django.utils import timezone

from accounts.consent import ip_hash
from core.audit import write_audit_log
from core.enums import ApplicationStatus
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext
from core.serialization import model_dict
from problems.models import Problem, ProblemIdentityAccess, ProblemIdentityUndertaking

UNDERTAKING_VERSION = "1.0"
# Projet de texte — a valider par la direction du Programme avant mise en production.
UNDERTAKING_TITLE = "Engagement de confidentialité : identité d'une entreprise ayant déposé un verrou anonyme"
UNDERTAKING_TEXT = (
    "Projet à valider par la direction.\n\n"
    "L'entreprise qui a déposé ce verrou a demandé à publier son besoin sans son nom. Son identité vous est "
    "communiquée uniquement parce que vous accompagnez un candidat retenu sur ce verrou.\n\n"
    "En signant cet engagement, je m'engage à :\n"
    "1. utiliser l'identité de l'entreprise et les informations non publiques liées à ce verrou uniquement pour "
    "l'encadrement et l'accueil du projet concerné ;\n"
    "2. ne pas les communiquer à des tiers, ni les mentionner dans une publication, une présentation ou un travail "
    "académique sans l'accord écrit de l'entreprise ;\n"
    "3. signaler sans délai tout incident à protection.donnees@generationcontenulocal.cd.\n\n"
    "Cet engagement s'applique pendant toute la durée du projet et pendant la durée prévue par la Charte de "
    "confidentialité des verrous et des technologies après sa fin. Chaque consultation de l'identité est "
    "nominative et enregistrée. Tout manquement entraîne l'exclusion du Programme, sans préjudice des actions "
    "que l'entreprise peut engager."
)

CAPACITY_LABELS = {"SUPERVISOR": "Encadreur du candidat retenu", "RESEARCH_CENTER": "Centre de recherche du candidat retenu"}


def _problem(problem_id) -> Problem:
    from problems.services import NOT_FOUND_MESSAGE, parse_uuid

    pid = parse_uuid(problem_id)
    problem = Problem.objects.select_related("company").filter(id=pid).first() if pid else None
    if not problem:
        raise NotFoundError(NOT_FOUND_MESSAGE)
    return problem


def capacity_for(user_id, problem: Problem) -> str | None:
    """Qualite qui justifie le besoin d'en connaitre : encadreur ou membre du centre d'un candidat retenu."""
    from applications.models import Application, ApplicationEndorsement, EndorsementKind, EndorsementStatus
    from research.models import ResearchCenterMember

    retained = Application.objects.filter(problem_id=problem.id, status=ApplicationStatus.VALIDATED)
    accepted = ApplicationEndorsement.objects.filter(application__in=retained, status=EndorsementStatus.ACCEPTED)
    if accepted.filter(kind=EndorsementKind.SUPERVISOR, user_id=user_id).exists():
        return "SUPERVISOR"
    centers = ResearchCenterMember.objects.filter(user_id=user_id).values("center_id")
    if accepted.filter(kind=EndorsementKind.RESEARCH_CENTER, research_center_id__in=centers).exists():
        return "RESEARCH_CENTER"
    return None


def _undertaking(user_id, problem: Problem) -> ProblemIdentityUndertaking | None:
    return ProblemIdentityUndertaking.objects.filter(
        user_id=user_id, problem_id=problem.id, text_version=UNDERTAKING_VERSION
    ).first()


def access_status(auth: AuthContext, problem_id) -> dict:
    """Etat de l'acces de l'appelant (jamais l'identite elle-meme)."""
    problem = _problem(problem_id)
    capacity = capacity_for(auth.user_id, problem) if problem.is_anonymous else None
    undertaking = _undertaking(auth.user_id, problem) if capacity else None
    return {
        "problem_id": str(problem.id),
        "is_anonymous": problem.is_anonymous,
        "eligible": capacity is not None,
        "capacity": capacity,
        "undertaking": {
            "version": UNDERTAKING_VERSION,
            "title": UNDERTAKING_TITLE,
            "text": UNDERTAKING_TEXT,
            "accepted_at": model_dict(undertaking, only=("accepted_at",))["accepted_at"] if undertaking else None,
        },
    }


def _assert_eligible(auth: AuthContext, problem: Problem) -> str:
    if not problem.is_anonymous:
        raise ConflictError("Ce verrou n'est pas anonyme : le nom de l'entreprise est déjà affiché.")
    capacity = capacity_for(auth.user_id, problem)
    if capacity is None:
        raise ForbiddenError(
            "L'identité de l'entreprise n'est communiquée qu'à l'encadreur et au centre de recherche d'un candidat retenu."
        )
    return capacity


def sign_undertaking(auth: AuthContext, problem_id, signature_name: str) -> dict:
    problem = _problem(problem_id)
    capacity = _assert_eligible(auth, problem)
    name = (signature_name or "").strip()
    if len(name) < 2:
        raise ValidationError("Saisissez votre nom complet pour signer l'engagement.")
    with transaction.atomic():
        if _undertaking(auth.user_id, problem) is None:
            record = ProblemIdentityUndertaking.objects.create(
                user_id=auth.user_id,
                problem_id=problem.id,
                signature_name=name[:200],
                text_version=UNDERTAKING_VERSION,
                accepted_at=timezone.now(),
                ip_hash=ip_hash(),
            )
            write_audit_log(
                user_id=auth.user_id,
                action="problem.identity_undertaking",
                resource_type="Problem",
                resource_id=problem.id,
                after={"version": UNDERTAKING_VERSION, "capacity": capacity, "undertakingId": str(record.id)},
            )
    return access_status(auth, problem.id)


def reveal_identity(auth: AuthContext, problem_id) -> dict:
    """Identite de l'entreprise, apres engagement signe ; chaque consultation est enregistree."""
    problem = _problem(problem_id)
    capacity = _assert_eligible(auth, problem)
    if _undertaking(auth.user_id, problem) is None:
        raise ForbiddenError("Signez d'abord l'engagement de confidentialité.")
    company = problem.company
    with transaction.atomic():
        access = ProblemIdentityAccess.objects.create(
            user_id=auth.user_id, problem_id=problem.id, capacity=capacity, accessed_at=timezone.now(), ip_hash=ip_hash()
        )
        write_audit_log(
            user_id=auth.user_id,
            action="problem.identity_access",
            resource_type="Problem",
            resource_id=problem.id,
            after={"capacity": capacity, "accessId": str(access.id)},
        )
    return {
        "problem_id": str(problem.id),
        "capacity": capacity,
        "accessed_at": model_dict(access, only=("accessed_at",))["accessed_at"],
        "company": {
            "name": company.name,
            "rccm": company.rccm,
            "sector": company.sector,
            "address": company.address,
            "website": company.website,
        },
    }


def access_log(problem_id) -> list[dict]:
    """Administration et proprietaire : qui a consulte l'identite, quand, en quelle qualite."""
    from accounts.models import User

    problem = _problem(problem_id)
    rows = list(ProblemIdentityAccess.objects.filter(problem_id=problem.id).order_by("-accessed_at"))
    names = dict(User.objects.filter(id__in={r.user_id for r in rows}).values_list("id", "full_name"))
    return [
        {
            "id": str(r.id),
            "user_id": str(r.user_id),
            "full_name": names.get(r.user_id),
            "capacity": r.capacity,
            "accessed_at": model_dict(r, only=("accessed_at",))["accessed_at"],
        }
        for r in rows
    ]
