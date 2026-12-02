"""
Candidatures aux guichets — port de `src/modules/applications/service.ts`.

application:create/-read-own pour le candidat, application:review-scoped/-all
pour l'evaluation. Les fonctions d'ecriture et de lecture privee font leur
PROPRE controle de propriete ou de portee (API-07 anti-BOLA) plutot que de
s'appuyer sur la seule permission generique verifiee par la vue.
"""
import uuid

from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone

from accounts.models import UserRoleAssignment
from applications import endorsements
from applications.dynamic_form import DEFAULT_APPLICATION_FORM_SCHEMA, fields_for_profile, validate_dynamic_form_data
from applications.models import ApplicantProfile, Application, ApplicationDocument
from core.audit import write_audit_log
from core.enums import ApplicationStatus, GuichetStatus, NotificationChannel, NotificationType
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext, can_access_guichet
from core.serialization import model_dict
from documents.models import Document
from guichets.models import Guichet
from notifications.services import enqueue_notification
from problems import anonymity as problem_anonymity
from problems.models import Problem
from problems.services import get_published_problem

REVIEW_STATUSES = [ApplicationStatus.SUBMITTED, ApplicationStatus.UNDER_REVIEW, ApplicationStatus.INCOMPLETE]

NOTIFICATION_BY_DECISION = {
    "UNDER_REVIEW": ("STATUS_CHANGED", "Candidature en cours d'évaluation"),
    "INCOMPLETE": ("APPLICATION_INCOMPLETE", "Candidature incomplète"),
    "VALIDATED": ("APPLICATION_VALIDATED", "Candidature validée"),
    "REJECTED": ("APPLICATION_REJECTED", "Candidature non retenue"),
}


def parse_uuid(value) -> uuid.UUID | None:
    """Un identifiant mal forme se comporte comme un identifiant inconnu (404), comme sous Prisma."""
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        return None


def _get_application(application_id, **related) -> Application:
    pk = parse_uuid(application_id)
    application = Application.objects.select_related(*related.get("select", ())).filter(id=pk).first() if pk else None
    if not application:
        raise NotFoundError("Candidature introuvable.")
    return application


def _guichet_summary(guichet: Guichet, fields: tuple[str, ...]) -> dict:
    return model_dict(guichet, only=fields)


def _user_summary(user) -> dict:
    return {"id": str(user.id), "full_name": user.full_name, "email": user.email}


def _problem_summary(problem: Problem | None, auth: AuthContext | None = None) -> dict | None:
    """
    Problematique visee, reduite a ce qu'en montre le catalogue public : un verrou anonyme
    affiche « Entreprise confidentielle », sauf pour l'administration et les referents du guichet.
    """
    if problem is None:
        return None
    return problem_anonymity.problem_summary(problem, reveal=problem_anonymity.sees_identity(problem, auth))


DUPLICATE_PROBLEM_MESSAGE = "Vous avez déjà une candidature en cours pour cette problématique."


def _resolve_problem(problem_id, guichet: Guichet | None) -> Problem:
    """
    La problematique visee doit etre visible du public (PUBLISHED, PUBLIC, guichet non sensible)
    et relever du guichet de la candidature. Une problematique invisible repond 404, comme le
    catalogue : son existence n'est pas revelee.
    """
    problem = get_published_problem(problem_id)
    if problem is None:
        raise NotFoundError("Problématique introuvable ou non publiée.")
    if guichet is not None and problem.guichet_id != guichet.id:
        raise ValidationError("Cette problématique ne relève pas du guichet de la candidature.")
    return problem


def _assert_no_active_application(user_id, problem_id, exclude_id=None) -> None:
    """Une seule candidature non rejetee par etudiant et par problematique (doublee d'une contrainte en base)."""
    qs = Application.objects.filter(user_id=user_id, problem_id=problem_id).exclude(status=ApplicationStatus.REJECTED)
    if exclude_id is not None:
        qs = qs.exclude(id=exclude_id)
    if qs.exists():
        raise ConflictError(DUPLICATE_PROBLEM_MESSAGE)


def applicant_profile_for(user_id) -> str:
    """Chercheur s'il n'a que ce profil de candidat ; etudiant sinon (comportement historique)."""
    roles = set(UserRoleAssignment.objects.filter(user_id=user_id).values_list("role", flat=True))
    return ApplicantProfile.RESEARCHER if "RESEARCHER" in roles and "STUDENT" not in roles else ApplicantProfile.STUDENT


def form_schema_for(application: Application) -> list[dict]:
    """Formulaire du guichet reduit aux champs du profil du candidat."""
    schema = application.guichet.application_form_schema or DEFAULT_APPLICATION_FORM_SCHEMA
    return fields_for_profile(schema, application.applicant_profile)


def create_draft_application(user_id: str, data: dict) -> dict:
    """
    Leve NotFoundError si le guichet n'existe pas, n'est pas actif, ou est sensible (GCL-DSEC, jamais
    ouvert aux candidatures). Avec `problem_id`, la candidature repond a une problematique publiee :
    le guichet est alors celui de la problematique (`guichet_id`, s'il est fourni, doit concorder).
    Sans `problem_id` : « candidature libre » au guichet.
    """
    problem = None
    guichet = None
    if data.get("guichet_id"):
        guichet = Guichet.objects.filter(id=data["guichet_id"]).first()
        if not guichet:
            raise NotFoundError("Guichet introuvable ou non ouvert aux candidatures.")
    if data.get("problem_id"):
        problem = _resolve_problem(data["problem_id"], guichet)
        guichet = problem.guichet
    if not guichet or guichet.status != GuichetStatus.ACTIVE or guichet.is_sensitive:
        raise NotFoundError("Guichet introuvable ou non ouvert aux candidatures.")
    if problem is not None:
        _assert_no_active_application(user_id, problem.id)

    try:
        with transaction.atomic():
            application = Application.objects.create(
                user_id=user_id,
                guichet=guichet,
                problem=problem,
                applicant_profile=applicant_profile_for(user_id),
                motivation=data.get("motivation"),
                form_data=data.get("form_data", {}),
                status=ApplicationStatus.DRAFT,
            )
            # Encadreur et centre de recherche choisis des la creation : les demandes partent au commit.
            endorsements.apply_choices(application, data)
    except IntegrityError as exc:  # deux creations simultanees : la contrainte en base tranche
        raise ConflictError(DUPLICATE_PROBLEM_MESSAGE) from exc
    return model_dict(application)


def update_draft_application(application_id, user_id: str, data: dict) -> dict:
    """`form_data` est fusionne (superficiellement) avec l'existant, pour une sauvegarde incrementale."""
    with transaction.atomic():
        pk = parse_uuid(application_id)
        application = Application.objects.select_for_update().select_related("guichet").filter(id=pk).first() if pk else None
        if not application:
            raise NotFoundError("Candidature introuvable.")
        if str(application.user_id) != str(user_id):
            raise ForbiddenError()
        if application.status != ApplicationStatus.DRAFT:
            raise ConflictError("Seul un brouillon peut etre modifie.")

        if data.get("motivation") is not None:
            application.motivation = data["motivation"]
        if data.get("form_data") is not None:
            current = application.form_data if isinstance(application.form_data, dict) else {}
            application.form_data = {**current, **data["form_data"]}
        previous_problem_id = application.problem_id
        if "problem_id" in data:  # `problemId: null` detache la problematique (candidature libre)
            if data["problem_id"]:
                problem = _resolve_problem(data["problem_id"], application.guichet)
                _assert_no_active_application(user_id, problem.id, exclude_id=application.id)
                application.problem = problem
            else:
                application.problem = None
        try:
            with transaction.atomic():
                application.save(update_fields=["motivation", "form_data", "problem", "updated_at"])
        except IntegrityError as exc:
            raise ConflictError(DUPLICATE_PROBLEM_MESSAGE) from exc
        if application.problem_id != previous_problem_id:
            # L'accord porte sur un memoire POUR une problematique : il est redemande pour la nouvelle.
            endorsements.restart_after_problem_change(application)
        endorsements.apply_choices(application, data)
    return model_dict(application)


def submit_application(application_id, user_id: str, document_ids: list[str]) -> dict:
    """
    19.2 : controle de completude avant tout passage a SUBMITTED (formulaire
    dynamique valide contre le schema du guichet, GEN-02). Les documents
    references doivent appartenir a l'appelant (API-07) et avoir passe
    l'analyse antivirale (MoU tableau 15).
    Les accords d'encadrement exiges par le profil du candidat doivent etre acquis
    (409 ENDORSEMENT_REQUIRED sinon, voir applications/endorsements.py).
    Effets de bord : audit `application.submit`, notification in-app.
    """
    application = _get_application(application_id, select=("guichet",))
    if str(application.user_id) != str(user_id):
        raise ForbiddenError()
    if application.status != ApplicationStatus.DRAFT:
        raise ConflictError("Cette candidature a deja ete soumise.")

    schema = application.guichet.application_form_schema or DEFAULT_APPLICATION_FORM_SCHEMA
    validated_form_data = validate_dynamic_form_data(schema, application.form_data, application.applicant_profile)

    if document_ids:
        documents = list(Document.objects.filter(id__in=document_ids, owner_id=user_id))
        # Meme semantique que `count({ id: { in } })` : un doublon dans la liste la rend invalide.
        if len(documents) != len(document_ids):
            raise ValidationError("Un ou plusieurs documents references sont invalides.")
        if any(not doc.is_usable for doc in documents):
            raise ValidationError(
                "Un ou plusieurs documents n'ont pas ete valides par l'analyse antivirale (analyse en cours ou fichier bloque)."
            )

    with transaction.atomic():
        locked = Application.objects.select_for_update().get(id=application.id)
        if locked.status != ApplicationStatus.DRAFT:
            raise ConflictError("Cette candidature a deja ete soumise.")
        # Verifie sous verrou : une demande ne peut plus changer d'etat une fois la candidature soumise.
        endorsements.assert_ready_for_submission(locked)
        # Module Sujets : sujet encore ouvert, date limite non depassee, moins de 40 ans a la date du depot.
        if locked.sujet_id is not None:
            from sujets.candidatures import controle_soumission

            controle_soumission(locked, timezone.localdate())
        locked.form_data = validated_form_data
        locked.status = ApplicationStatus.SUBMITTED
        locked.submitted_at = timezone.now()
        locked.save(update_fields=["form_data", "status", "submitted_at", "updated_at"])
        if document_ids:
            ApplicationDocument.objects.bulk_create(
                [ApplicationDocument(application_id=locked.id, document_id=doc_id) for doc_id in document_ids],
                ignore_conflicts=True,
            )

    write_audit_log(
        user_id=user_id,
        action="application.submit",
        resource_type="Application",
        resource_id=locked.id,
        after={"status": "SUBMITTED"},
    )
    enqueue_notification(
        user_id=user_id,
        type="APPLICATION_SUBMITTED",
        channel="IN_APP",
        title="Candidature soumise",
        body=f"Votre candidature pour le guichet {application.guichet.name} a été soumise avec succès.",
    )
    # Accuse de reception officiel (numerote, verifiable), range dans « Mes documents officiels ».
    from documents.official import issue_application_receipt, safely

    application_id = locked.id
    transaction.on_commit(lambda: safely(issue_application_receipt, application_id))
    return model_dict(locked)


def list_own_applications(user_id: str) -> list[dict]:
    rows = Application.objects.filter(user_id=user_id).select_related("guichet", "problem__company").order_by("-created_at")
    return [
        {
            **model_dict(a),
            "guichet": _guichet_summary(a.guichet, ("id", "name", "code", "slug")),
            "problem": _problem_summary(a.problem),
        }
        for a in rows
    ]


def list_applications_for_review(auth: AuthContext, guichet_id: str | None = None) -> list[dict]:
    """Un ADMIN voit toutes les candidatures a evaluer ; un role scope est restreint a `auth.guichet_scopes`."""
    queryset = Application.objects.filter(status__in=REVIEW_STATUSES)
    if guichet_id is not None:
        pk = parse_uuid(guichet_id)
        # Un role scope ne peut pas elargir sa portee via `?guichetId=` (anti-BOLA).
        if pk is None or (not auth.is_admin() and str(pk) not in auth.guichet_scopes):
            return []
        queryset = queryset.filter(guichet_id=pk)
    elif not auth.is_admin():
        queryset = queryset.filter(guichet_id__in=[s for s in (parse_uuid(g) for g in auth.guichet_scopes) if s])

    rows = queryset.select_related("guichet", "user", "problem__company").order_by(F("submitted_at").asc(nulls_first=True))
    return [
        {
            **model_dict(a),
            "guichet": _guichet_summary(a.guichet, ("id", "name", "code")),
            "user": _user_summary(a.user),
            "problem": _problem_summary(a.problem, auth),
        }
        for a in rows
    ]


def get_application_detail(application_id, auth: AuthContext) -> dict:
    """Accessible au proprietaire OU a un evaluateur habilite sur le guichet de la candidature (API-07)."""
    application = _get_application(application_id, select=("guichet", "user", "problem__company"))

    is_owner = str(application.user_id) == auth.user_id
    can_review = can_access_guichet(auth, str(application.guichet_id), "application:review-all", "application:review-scoped")
    if not is_owner and not can_review:
        raise ForbiddenError()

    links = ApplicationDocument.objects.filter(application_id=application.id).select_related("document")
    return {
        **model_dict(application),
        "guichet": model_dict(application.guichet),
        "documents": [{**model_dict(link), "document": model_dict(link.document)} for link in links],
        "user": _user_summary(application.user),
        "problem": _problem_summary(application.problem, auth),
        "form_schema": form_schema_for(application),
        **endorsements.application_endorsements_payload(application),
    }


def review_application(application_id, auth: AuthContext, data: dict) -> dict:
    """
    19.2 : decision + justification + notification. L'appelant doit avoir
    autorite sur LE guichet de CETTE candidature (API-07).
    Effets de bord : audit `application.review`, notification email au candidat.
    """
    application = _get_application(application_id, select=("user", "problem__company"))
    if not can_access_guichet(auth, str(application.guichet_id), "application:review-all", "application:review-scoped"):
        raise ForbiddenError()
    if application.status == ApplicationStatus.DRAFT:
        raise ConflictError("Une candidature en brouillon ne peut pas etre evaluee.")

    previous_status = application.status
    decision = data["decision"]
    if (
        application.problem_id
        and previous_status == ApplicationStatus.REJECTED
        and decision != ApplicationStatus.REJECTED
    ):
        # Reprendre une candidature rejetee ne doit pas creer un doublon actif sur la problematique.
        try:
            _assert_no_active_application(application.user_id, application.problem_id, exclude_id=application.id)
        except ConflictError as exc:
            raise ConflictError("L'étudiant a déjà une autre candidature en cours pour cette problématique.") from exc
    application.status = decision
    # Comme Prisma : un champ absent de la requete n'est pas modifie.
    if "decision_comment" in data:
        application.decision_comment = data["decision_comment"]
    if "score" in data:
        application.score = data["score"]
    application.decided_by_id = auth.user_id
    application.decided_at = timezone.now()
    application.save()

    after = {"status": decision}
    if "decision_comment" in data:
        after["decisionComment"] = data["decision_comment"]
    write_audit_log(
        user_id=auth.user_id,
        action="application.review",
        resource_type="Application",
        resource_id=application.id,
        before={"status": previous_status},
        after=after,
    )

    notification_type, title = NOTIFICATION_BY_DECISION[decision]
    comment = data.get("decision_comment")
    enqueue_notification(
        user_id=application.user_id,
        type=notification_type,
        channel="EMAIL",
        title=title,
        body=comment if comment is not None else "Le statut de votre candidature a été mis à jour.",
    )
    if decision == ApplicationStatus.VALIDATED and previous_status != ApplicationStatus.VALIDATED and application.problem:
        _notify_company_of_retained_candidate(application)
    return model_dict(application)


def _notify_company_of_retained_candidate(application: Application) -> None:
    """
    L'entreprise porteuse apprend qu'un memoire repond a sa problematique : titre de la problematique
    et nom de l'etudiant seulement (le reste est consultable, limite, dans « Candidats retenus »).
    Canal EMAIL : la notification est aussi enregistree dans l'application (cloche).
    """
    problem = application.problem
    enqueue_notification(
        user_id=problem.company.user_id,
        type=NotificationType.PROBLEM_CANDIDATE_RETAINED,
        channel=NotificationChannel.EMAIL,
        title="Un candidat retenu pour votre problématique",
        body=(
            f"{application.user.full_name} a été retenu(e) par le programme pour proposer son mémoire sur votre "
            f"problématique « {problem.title} ». Retrouvez-le dans la rubrique « Candidats retenus » de la problématique."
        ),
        metadata={"problemId": str(problem.id)},
    )
