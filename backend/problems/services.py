"""
Problematiques soumises par les entreprises et les donneurs d'ordre
(problem:create-own), evaluees par les referents de guichet
(problem:review-all/-scoped) et publiees pour consultation publique
(problem:read-published).

Portage fidele de l'ancien `src/modules/problems/service.ts`. Les fonctions
d'ecriture et de lecture privee font leur PROPRE controle d'acces (proprietaire
ou `can_access_guichet`), en plus de la permission generique de la vue (API-07).
"""
import uuid
from decimal import Decimal

from django.db import transaction

from accounts.models import CompanyProfile
from core.audit import write_audit_log
from core.enums import ApplicationStatus, GuichetStatus, NotificationChannel, NotificationType, ProblemConfidentiality, ProblemStatus
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext, can_access_guichet
from core.serialization import model_dict
from documents.models import Document
from guichets.models import Guichet
from notifications.services import enqueue_notification
from problems import anonymity
from problems.models import Problem, ProblemDocument

NOT_FOUND_MESSAGE = "Problematique introuvable."


def parse_uuid(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        return None


def _require_company_profile(user_id: str) -> CompanyProfile:
    profile = CompanyProfile.objects.filter(user_id=user_id).first()
    if not profile:
        # Un donneur d'ordre est avant tout une entreprise : un compte sans profil (cree hors
        # inscription publique) en recoit un, aligne sur son entite evaluee s'il en a declare une.
        from arbitrage.services import ensure_company_profile

        profile = ensure_company_profile(user_id)
    if not profile:
        raise ValidationError("Profil entreprise incomplet.")
    return profile


def _with_guichet(problem: Problem, fields: tuple[str, ...], *, company: bool, reveal: bool) -> dict:
    """`reveal` : nom reel de l'entreprise d'un verrou anonyme (proprietaire, revue) ; sinon « Entreprise confidentielle »."""
    data = anonymity.problem_dict(problem, reveal=reveal)
    data["guichet"] = model_dict(problem.guichet, only=fields)
    if company:
        data["company"] = anonymity.company_summary(problem, reveal=reveal)
    return data


def create_problem(user_id: str, data: dict) -> dict:
    company = _require_company_profile(user_id)
    guichet = Guichet.objects.filter(id=data["guichet_id"]).first()
    if not guichet or guichet.status != GuichetStatus.ACTIVE or guichet.is_sensitive:
        raise NotFoundError("Guichet introuvable ou inactif.")

    document_ids = data.get("document_ids") or []
    if document_ids:
        owned = Document.objects.filter(id__in=document_ids, owner_id=user_id).count()
        if owned != len(document_ids):
            raise ValidationError("Documents references invalides.")

    budget = data.get("budget_indicative")
    with transaction.atomic():
        problem = Problem.objects.create(
            company=company,
            guichet=guichet,
            title=data["title"],
            description=data["description"],
            challenge=data["challenge"],
            constraints=data.get("constraints"),
            required_skills=data.get("required_skills"),
            deliverables=data.get("deliverables"),
            location=data.get("location"),
            budget_indicative=Decimal(str(budget)) if budget is not None else None,
            deadline=data.get("deadline"),
            confidentiality=data.get("confidentiality") or ProblemConfidentiality.PUBLIC,
            is_anonymous=bool(data.get("is_anonymous")),
            is_public_institution=bool(data.get("is_public_institution")),
            status=ProblemStatus.SUBMITTED,
        )
        ProblemDocument.objects.bulk_create(
            [ProblemDocument(problem=problem, document_id=doc_id) for doc_id in document_ids]
        )

    write_audit_log(
        user_id=user_id,
        action="problem.submit",
        resource_type="Problem",
        resource_id=problem.id,
        after={
            "title": problem.title,
            "guichetId": str(problem.guichet_id),
            **({"isAnonymous": True} if problem.is_anonymous else {}),
            **({"isPublicInstitution": True} if problem.is_public_institution else {}),
        },
    )
    problem.refresh_from_db()
    return model_dict(problem)


def list_own_problems(user_id: str) -> list[dict]:
    company = _require_company_profile(user_id)
    problems = Problem.objects.filter(company=company).select_related("guichet").order_by("-created_at")
    return [_with_guichet(p, ("id", "name", "code"), company=False, reveal=True) for p in problems]


def published_problems_queryset():
    """
    Source unique de la visibilite publique d'une problematique : PUBLISHED + PUBLIC, hors
    guichet sensible (DSEC). Sert au catalogue, au compteur public des guichets et au
    rattachement d'une candidature a une problematique.
    """
    return Problem.objects.filter(
        status=ProblemStatus.PUBLISHED,
        confidentiality=ProblemConfidentiality.PUBLIC,
        guichet__is_sensitive=False,
    )


def get_published_problem(problem_id) -> Problem | None:
    pid = parse_uuid(problem_id)
    return published_problems_queryset().select_related("guichet", "company").filter(id=pid).first() if pid else None


def list_published_problems(guichet_id: str | None = None) -> list[dict]:
    """Catalogue public : PUBLISHED + PUBLIC uniquement ; un guichet sensible (DSEC) n'y figure jamais."""
    qs = published_problems_queryset()
    if guichet_id:
        gid = parse_uuid(guichet_id)
        if gid is None:
            return []
        qs = qs.filter(guichet_id=gid)
    qs = qs.select_related("guichet", "company").order_by("-created_at")
    return [_with_guichet(p, ("id", "name", "code", "slug"), company=True, reveal=False) for p in qs]


def list_problems_for_review(auth: AuthContext, guichet_id: str | None = None) -> list[dict]:
    """Un ADMIN voit tout ; un role scope est restreint a ses guichets (le filtre `guichetId` est alors ignore, comme en TS)."""
    qs = Problem.objects.filter(status__in=[ProblemStatus.SUBMITTED, ProblemStatus.UNDER_REVIEW])
    if auth.is_admin():
        if guichet_id:
            gid = parse_uuid(guichet_id)
            if gid is None:
                return []
            qs = qs.filter(guichet_id=gid)
    else:
        scopes = [s for s in (parse_uuid(g) for g in auth.guichet_scopes) if s]
        qs = qs.filter(guichet_id__in=scopes)
    qs = qs.select_related("guichet", "company").order_by("created_at")
    # Referents du guichet et administration : equipe du Programme chargee du dossier (nom reel).
    return [_with_guichet(p, ("id", "name", "code"), company=True, reveal=True) for p in qs]


def _can_review(auth: AuthContext, problem: Problem) -> bool:
    return can_access_guichet(auth, str(problem.guichet_id), "problem:review-all", "problem:review-scoped")


def get_problem_detail(problem_id: str, auth: AuthContext | None) -> dict:
    pid = parse_uuid(problem_id)
    problem = Problem.objects.select_related("guichet", "company").filter(id=pid).first() if pid else None
    if not problem:
        raise NotFoundError(NOT_FOUND_MESSAGE)

    # Meme regle que le catalogue public (`published_problems_queryset`) : jamais sur un guichet sensible.
    is_public = (
        problem.status == ProblemStatus.PUBLISHED
        and problem.confidentiality == ProblemConfidentiality.PUBLIC
        and not problem.guichet.is_sensitive
    )
    if not is_public:
        if not auth:
            raise ForbiddenError()
        is_owner = str(problem.company.user_id) == auth.user_id
        if not is_owner and not _can_review(auth, problem):
            raise ForbiddenError()

    reveal = anonymity.sees_identity(problem, auth)
    data = anonymity.problem_dict(problem, reveal=reveal)
    data["guichet"] = model_dict(problem.guichet)
    data["company"] = (
        model_dict(problem.company, only=("id", "name", "user_id")) if reveal else anonymity.company_summary(problem)
    )
    data["documents"] = [
        {**model_dict(link), "document": anonymity.document_dict(link.document, hide_owner=not reveal)}
        for link in problem.documents.select_related("document").order_by("id")
    ]
    if auth and str(problem.company.user_id) == auth.user_id:
        data["candidatures"] = list_retained_candidates(problem)
    return data


def _profile_value(profile, form_data: dict, field: str):
    value = getattr(profile, field, None) if profile else None
    if value:
        return value
    raw = form_data.get(field) if isinstance(form_data, dict) else None
    return raw if isinstance(raw, str) and raw.strip() else None


def list_retained_candidates(problem: Problem) -> list[dict]:
    """
    Candidats retenus pour une problematique, vus par l'entreprise proprietaire : uniquement les
    candidatures VALIDATED qui la visent, et uniquement des informations de presentation (ni
    documents, ni coordonnees, ni score, ni commentaire interne du programme).
    """
    from accounts.models import StudentProfile
    from applications.models import Application

    rows = list(
        Application.objects.filter(problem=problem, status=ApplicationStatus.VALIDATED)
        .select_related("user")
        .order_by("-decided_at", "-created_at")
    )
    profiles = {
        p.user_id: p
        for p in StudentProfile.objects.filter(user_id__in=[a.user_id for a in rows]).select_related("university")
    }
    candidates = []
    for application in rows:
        profile = profiles.get(application.user_id)
        form = application.form_data if isinstance(application.form_data, dict) else {}
        university = profile.university.name if profile and profile.university else None
        candidates.append(
            {
                "student_name": application.user.full_name,
                # Chercheur : son institution de rattachement tient lieu d'universite.
                "university": university or _profile_value(None, form, "university") or _profile_value(None, form, "institution"),
                "faculty": _profile_value(profile, form, "faculty"),
                "program": _profile_value(profile, form, "program"),
                "level": _profile_value(profile, form, "level"),
                "motivation": application.motivation,
                "validated_at": application.decided_at,
            }
        )
    return candidates


def review_problem(problem_id: str, auth: AuthContext, decision: str, comment: str | None) -> dict:
    pid = parse_uuid(problem_id)
    problem = Problem.objects.select_related("company").filter(id=pid).first() if pid else None
    if not problem:
        raise NotFoundError(NOT_FOUND_MESSAGE)
    if not _can_review(auth, problem):
        raise ForbiddenError()
    if problem.status == ProblemStatus.DRAFT:
        raise ConflictError("Une problematique en brouillon ne peut pas etre evaluee.")

    before_status = problem.status
    with transaction.atomic():
        problem.status = decision
        problem.save(update_fields=["status", "updated_at"])
        write_audit_log(
            user_id=auth.user_id,
            action="problem.review",
            resource_type="Problem",
            resource_id=problem.id,
            before={"status": before_status},
            after={"status": decision},
        )
        enqueue_notification(
            user_id=problem.company.user_id,
            type=NotificationType.NEW_PROBLEM,
            channel=NotificationChannel.EMAIL,
            title="Problématique publiée" if decision == ProblemStatus.PUBLISHED else "Mise à jour de votre problématique",
            body=comment
            if comment is not None
            else f'Le statut de votre problematique "{problem.title}" est desormais : {decision}.',
        )
    return model_dict(problem)


def set_problem_anonymity(problem_id: str, user_id: str, is_anonymous: bool) -> dict:
    """
    Le proprietaire choisit de publier (ou non) son verrou sans le nom de l'entreprise, a tout moment.
    L'entreprise reste identifiee aupres du Programme ; le choix est journalise.
    """
    pid = parse_uuid(problem_id)
    with transaction.atomic():
        problem = Problem.objects.select_for_update().select_related("company").filter(id=pid).first() if pid else None
        if not problem:
            raise NotFoundError(NOT_FOUND_MESSAGE)
        if str(problem.company.user_id) != str(user_id):
            raise ForbiddenError("Seule l'entreprise proprietaire peut modifier ce verrou.")
        before = problem.is_anonymous
        if before != is_anonymous:
            problem.is_anonymous = is_anonymous
            problem.save(update_fields=["is_anonymous", "updated_at"])
            write_audit_log(
                user_id=user_id,
                action="problem.anonymity_change",
                resource_type="Problem",
                resource_id=problem.id,
                before={"isAnonymous": before},
                after={"isAnonymous": is_anonymous},
            )
    return model_dict(problem)
