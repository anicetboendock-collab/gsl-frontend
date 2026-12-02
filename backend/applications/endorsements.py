"""
Encadrement des memoires : accord de l'encadreur et du centre de recherche (Parcours 1).

Avant de soumettre un memoire, le candidat designe dans son brouillon l'encadreur
(professeur deja inscrit, ou invite par e-mail) et le centre de recherche (centre
verifie, ou invite par e-mail). L'enregistrement du brouillon envoie les demandes ;
chacun accepte ou decline. La soumission exige :
- etudiant : encadreur ET centre de recherche ayant accepte ;
- chercheur : centre de recherche ayant accepte ; encadreur facultatif, mais s'il a
  ete designe, il doit avoir accepte.

Les controles d'acces sont faits ici (API-07) : un encadreur ne voit que les
demandes qui lui sont adressees, un membre de centre que celles de ses centres.
"""
from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from accounts.models import User
from applications.dynamic_form import DEFAULT_APPLICATION_FORM_SCHEMA, fields_for_profile
from applications.models import (
    ApplicantProfile,
    Application,
    ApplicationEndorsement,
    EndorsementKind,
    EndorsementStatus,
)
from core.audit import write_audit_log
from core.enums import ApplicationStatus, NotificationChannel, NotificationType, UserStatus
from core.errors import CodedError, ConflictError, NotFoundError, ValidationError
from core.permissions import AuthContext
from core.serialization import model_dict
from documents.models import Document
from problems import anonymity as problem_anonymity
from research import services as research
from research.models import InvitationKind, PlatformInvitation, ResearchCenter, ResearchCenterMember, ResearchCenterStatus

ACTIVE_STATUSES = (EndorsementStatus.PENDING, EndorsementStatus.ACCEPTED)
SUPERVISOR_DECLINED = "Cet encadreur a décliné votre demande : choisissez-en un autre."
CENTER_DECLINED = "Ce centre de recherche a décliné votre demande : choisissez-en un autre."
KIND_LABEL = {EndorsementKind.SUPERVISOR: "L'encadreur", EndorsementKind.RESEARCH_CENTER: "Le centre de recherche"}


def _now():
    return timezone.now()


# --- Lecture -----------------------------------------------------------------------------------------------


def current_endorsements(application: Application) -> dict[str, ApplicationEndorsement | None]:
    """Demande courante par type : la plus recente, sauf si elle a ete annulee (un refus reste courant jusqu'au remplacement)."""
    current: dict[str, ApplicationEndorsement | None] = {k: None for k in EndorsementKind.values}
    rows = (
        ApplicationEndorsement.objects.filter(application=application)
        .select_related("user__mentor_profile", "research_center__university", "invitation")
        .order_by("created_at")
    )
    for row in rows:
        # La derniere demande l'emporte ; annulee (retrait du choix), il n'y a plus de demande courante.
        current[row.kind] = None if row.status == EndorsementStatus.CANCELLED else row
    return current


def endorsement_dict(endorsement: ApplicationEndorsement, *, with_invitation: bool = True) -> dict:
    invitation = endorsement.invitation
    pending_invitation = invitation is not None and invitation.accepted_at is None
    center = endorsement.research_center
    return {
        **model_dict(endorsement, only=("id", "kind", "status", "comment", "decided_at", "created_at")),
        "supervisor": research.supervisor_summary(endorsement.user) if endorsement.user_id else None,
        "research_center": (
            {"id": str(center.id), "name": center.name, "acronym": center.acronym, "status": center.status}
            if center
            else None
        ),
        "invitation": (
            {
                "email": invitation.email,
                "invited_name": invitation.invited_name,
                "center_name": invitation.center_name,
                "expires_at": model_dict(invitation, only=("expires_at",))["expires_at"],
                "accepted": not pending_invitation,
            }
            if invitation is not None and with_invitation
            else None
        ),
        "awaiting_registration": pending_invitation and not endorsement.user_id and not center,
    }


def _missing_message(kind: str, endorsement: ApplicationEndorsement | None) -> str | None:
    label = KIND_LABEL[kind]
    if endorsement is None:
        return (
            "Choisissez l'encadreur de votre mémoire."
            if kind == EndorsementKind.SUPERVISOR
            else "Choisissez le centre de recherche qui accueille votre mémoire."
        )
    if endorsement.status == EndorsementStatus.ACCEPTED:
        return None
    if endorsement.status == EndorsementStatus.DECLINED:
        return f"{label} a décliné votre demande : choisissez-en un autre."
    if not endorsement.user_id and not endorsement.research_center_id:
        return f"{label} invité(e) n'a pas encore rejoint la plateforme."
    return f"{label} n'a pas encore accepté votre demande."


def endorsement_requirements(application: Application, current=None) -> dict:
    current = current if current is not None else current_endorsements(application)
    # Chercheur independant : pas d'encadreur impose. Entreprise (module Sujets) : le binome avec un jeune
    # chercheur remplace l'aval d'un encadreur.
    supervisor_required = application.applicant_profile not in (ApplicantProfile.RESEARCHER, ApplicantProfile.ENTREPRISE)
    missing = []
    supervisor = current.get(EndorsementKind.SUPERVISOR)
    if supervisor_required or supervisor is not None:
        message = _missing_message(EndorsementKind.SUPERVISOR, supervisor)
        if message:
            missing.append(message)
    message = _missing_message(EndorsementKind.RESEARCH_CENTER, current.get(EndorsementKind.RESEARCH_CENTER))
    if message:
        missing.append(message)
    return {
        "supervisor_required": supervisor_required,
        "research_center_required": True,
        "ready": not missing,
        "missing": missing,
    }


def application_endorsements_payload(application: Application, *, with_invitation: bool = True) -> dict:
    current = current_endorsements(application)
    return {
        "endorsements": [endorsement_dict(e, with_invitation=with_invitation) for e in current.values() if e],
        "endorsement_requirements": endorsement_requirements(application, current),
    }


def assert_ready_for_submission(application: Application) -> None:
    requirements = endorsement_requirements(application)
    if not requirements["ready"]:
        raise CodedError(
            409,
            "ENDORSEMENT_REQUIRED",
            "Votre candidature ne peut pas encore être soumise : " + " ".join(requirements["missing"]),
            {"missing": requirements["missing"]},
        )


# --- Notifications -----------------------------------------------------------------------------------------


def _recipients(endorsement: ApplicationEndorsement) -> list:
    if endorsement.kind == EndorsementKind.SUPERVISOR:
        return [endorsement.user_id] if endorsement.user_id else []
    if endorsement.research_center_id:
        return list(
            ResearchCenterMember.objects.filter(center_id=endorsement.research_center_id).values_list("user_id", flat=True)
        )
    return []


def _subject(application: Application) -> str:
    problem = application.problem
    if problem is not None:
        # Verrou anonyme : jamais le nom de l'entreprise dans une notification (charte §2).
        return f"sur la problématique « {problem.title} » ({problem_anonymity.company_name(problem)})"
    return f"au guichet {application.guichet.name}"


def notify_request(endorsement: ApplicationEndorsement, *, reason: str = "") -> None:
    application = endorsement.application
    candidate = application.user.full_name
    if endorsement.kind == EndorsementKind.SUPERVISOR:
        title = "Demande d'encadrement d'un mémoire"
        ask = f"{candidate} vous demande d'encadrer son mémoire {_subject(application)}."
        link = f"{settings.APP_URL}/professeur/encadrements/{endorsement.id}"
    else:
        title = "Demande d'accueil d'un mémoire par votre centre"
        ask = (
            f"{candidate} demande au centre de recherche « {endorsement.research_center.name} » d'accueillir son "
            f"mémoire {_subject(application)}."
        )
        link = f"{settings.APP_URL}/centre-recherche/demandes/{endorsement.id}"
    body = f"{reason}{ask} Consultez la candidature et indiquez si vous acceptez de travailler sur ce mémoire : {link}"
    for user_id in _recipients(endorsement):
        _notify(
            user_id=user_id,
            type=NotificationType.SUPERVISION_REQUESTED,
            title=title,
            body=body,
            metadata={"endorsementId": str(endorsement.id), "applicationId": str(application.id), "link": link},
        )


def _notify(**kwargs) -> None:
    from notifications.services import enqueue_notification

    enqueue_notification(channel=NotificationChannel.EMAIL, **kwargs)


def _notify_candidate(endorsement: ApplicationEndorsement) -> None:
    application = endorsement.application
    who = (
        f"{endorsement.user.full_name} a"
        if endorsement.kind == EndorsementKind.SUPERVISOR
        else f"Le centre de recherche « {endorsement.research_center.name} » a"
    )
    accepted = endorsement.status == EndorsementStatus.ACCEPTED
    if endorsement.kind == EndorsementKind.SUPERVISOR:
        verb = "accepté d'encadrer" if accepted else "décliné l'encadrement de"
    else:
        verb = "accepté d'accueillir" if accepted else "décliné l'accueil de"
    body = f"{who} {verb} votre mémoire {_subject(application)}."
    if endorsement.comment:
        body += f"\nCommentaire : {endorsement.comment}"
    if not accepted:
        body += "\nVous pouvez désigner un autre choix dans votre candidature."
    _notify(
        user_id=application.user_id,
        type=NotificationType.SUPERVISION_ACCEPTED if accepted else NotificationType.SUPERVISION_DECLINED,
        title="Demande d'encadrement acceptée" if accepted else "Demande d'encadrement déclinée",
        body=body,
        metadata={"applicationId": str(application.id), "endorsementId": str(endorsement.id)},
    )


# --- Choix du candidat (brouillon) -------------------------------------------------------------------------


def _create_request(application: Application, kind: str, *, user=None, center=None, invitation=None):
    try:
        with transaction.atomic():
            endorsement = ApplicationEndorsement.objects.create(
                application=application, kind=kind, user=user, research_center=center, invitation=invitation
            )
    except IntegrityError as exc:  # deux enregistrements simultanes du meme brouillon
        raise ConflictError("Une demande est déjà en cours ; rechargez la page.") from exc
    write_audit_log(
        user_id=application.user_id,
        action="application.endorsement_request",
        resource_type="ApplicationEndorsement",
        resource_id=endorsement.id,
        after={"kind": kind, "applicationId": str(application.id)},
    )
    return endorsement


def _cancel(endorsement: ApplicationEndorsement | None, *, revoke: bool = True, include_declined: bool = False) -> None:
    """
    Retire une demande (remplacement ou retrait par le candidat). Une invitation encore en attente
    est revoquee : son lien ne permet plus de s'inscrire. Un refus reste visible (historique), sauf
    retrait explicite (`include_declined`).
    """
    if endorsement is None:
        return
    if endorsement.status in ACTIVE_STATUSES or (include_declined and endorsement.status == EndorsementStatus.DECLINED):
        endorsement.status = EndorsementStatus.CANCELLED
        endorsement.save(update_fields=["status", "updated_at"])
    invitation = endorsement.invitation
    if revoke and invitation is not None and invitation.accepted_at is None and invitation.revoked_at is None:
        invitation.revoked_at = _now()
        invitation.save(update_fields=["revoked_at"])


def _same_choice(existing: ApplicationEndorsement | None, matches: bool, message: str) -> bool:
    """Meme choix que la demande courante : rien a faire, sauf s'il a decline (409)."""
    if existing is None or not matches:
        return False
    if existing.status == EndorsementStatus.DECLINED:
        raise ConflictError(message)
    return True


def _was_declined(application: Application, kind: str, **target) -> bool:
    return ApplicationEndorsement.objects.filter(
        application=application, kind=kind, status=EndorsementStatus.DECLINED, **target
    ).exists()


def _set_supervisor(application: Application, data: dict, current) -> list:
    existing = current[EndorsementKind.SUPERVISOR]
    candidate_id = str(application.user_id)
    if data.get("supervisor_invite"):
        invite = data["supervisor_invite"]
        email = invite["email"].strip().lower()
        if email == application.user.email.lower():
            raise ValidationError("Vous ne pouvez pas être votre propre encadreur.")
        professor = User.objects.filter(email=email).exclude(status=UserStatus.DISABLED).first()
        same = bool(existing) and (
            (existing.invitation_id is not None and existing.invitation.email == email)
            or (professor is not None and existing.user_id == professor.id)
        )
        if _same_choice(existing, same, SUPERVISOR_DECLINED):
            return []
        if professor is not None and _was_declined(application, EndorsementKind.SUPERVISOR, user=professor):
            raise ConflictError(SUPERVISOR_DECLINED)
        invitation, raw = research.create_invitation(
            kind=InvitationKind.SUPERVISOR,
            email=email,
            invited_name=invite["full_name"],
            invited_by_id=candidate_id,
            application=application,
        )
        _cancel(existing)
        if professor is not None:
            # Compte existant : rattachement direct, sans inscription.
            research.accept_invitation(invitation, professor)
            return []
        research.send_invitation_email(invitation, raw)
        _create_request(application, EndorsementKind.SUPERVISOR, invitation=invitation)
        return []
    supervisor_id = data.get("supervisor_id")
    if supervisor_id is None:  # `supervisorId: null` : retrait de l'encadreur
        _cancel(existing, include_declined=True)
        return []
    pk = research.parse_uuid(supervisor_id)
    professor = User.objects.filter(id=pk, roles__role="PROFESSOR", status=UserStatus.ACTIVE).first() if pk else None
    if professor is None:
        raise NotFoundError("Encadreur introuvable.")
    if str(professor.id) == candidate_id:
        raise ValidationError("Vous ne pouvez pas être votre propre encadreur.")
    if _same_choice(existing, bool(existing) and existing.user_id == professor.id, SUPERVISOR_DECLINED):
        return []
    if _was_declined(application, EndorsementKind.SUPERVISOR, user=professor):
        raise ConflictError(SUPERVISOR_DECLINED)
    _cancel(existing)
    return [_create_request(application, EndorsementKind.SUPERVISOR, user=professor)]


def _set_research_center(application: Application, data: dict, current) -> list:
    existing = current[EndorsementKind.RESEARCH_CENTER]
    candidate_id = str(application.user_id)
    if data.get("research_center_invite"):
        invite = data["research_center_invite"]
        email = invite["email"].strip().lower()
        if email == application.user.email.lower():
            raise ValidationError("Indiquez l'adresse du responsable du centre, pas la vôtre.")
        if _same_choice(existing, bool(existing) and existing.invitation_id is not None and existing.invitation.email == email, CENTER_DECLINED):
            return []
        responsible = User.objects.filter(email=email).exclude(status=UserStatus.DISABLED).first()
        invitation, raw = research.create_invitation(
            kind=InvitationKind.RESEARCH_CENTER,
            email=email,
            invited_name=invite.get("contact_name") or invite["name"],
            invited_by_id=candidate_id,
            application=application,
            center_name=invite["name"],
            center_acronym=invite.get("acronym"),
        )
        _cancel(existing)
        if responsible is not None:
            research.accept_invitation(invitation, responsible)
            return []
        research.send_invitation_email(invitation, raw)
        _create_request(application, EndorsementKind.RESEARCH_CENTER, invitation=invitation)
        return []
    center_id = data.get("research_center_id")
    if center_id is None:
        _cancel(existing, include_declined=True)
        return []
    pk = research.parse_uuid(center_id)
    center = ResearchCenter.objects.filter(id=pk, status=ResearchCenterStatus.ACTIVE).first() if pk else None
    if center is None:
        raise NotFoundError("Centre de recherche introuvable.")
    if _same_choice(existing, bool(existing) and existing.research_center_id == center.id, CENTER_DECLINED):
        return []
    if _was_declined(application, EndorsementKind.RESEARCH_CENTER, research_center=center):
        raise ConflictError(CENTER_DECLINED)
    _cancel(existing)
    return [_create_request(application, EndorsementKind.RESEARCH_CENTER, center=center)]


ENDORSEMENT_KEYS = ("supervisor_id", "supervisor_invite", "research_center_id", "research_center_invite")


def apply_choices(application: Application, data: dict) -> None:
    """
    Applique les choix d'encadrement d'un brouillon (sous la transaction de l'appelant).
    Cle absente : inchange ; `supervisorId: null` / `researchCenterId: null` : retrait.
    """
    if not any(key in data for key in ENDORSEMENT_KEYS):
        return
    current = current_endorsements(application)
    created = []
    if "supervisor_id" in data or data.get("supervisor_invite"):
        created += _set_supervisor(application, data, current)
    if "research_center_id" in data or data.get("research_center_invite"):
        created += _set_research_center(application, data, current)
    for endorsement in created:
        notify_request(endorsement)


def restart_after_problem_change(application: Application) -> None:
    """La problematique a change : les accords en cours sont redemandes pour le nouveau sujet."""
    renewed = []
    for endorsement in current_endorsements(application).values():
        if endorsement is None or endorsement.status not in ACTIVE_STATUSES:
            continue
        _cancel(endorsement, revoke=False)
        renewed.append(
            _create_request(
                application,
                endorsement.kind,
                user=endorsement.user,
                center=endorsement.research_center,
                invitation=endorsement.invitation,
            )
        )
    for endorsement in renewed:
        notify_request(endorsement, reason="La problématique visée par cette candidature a changé. ")


def attach_invitee(invitation: PlatformInvitation, *, user: User, center: ResearchCenter | None) -> None:
    """L'invite a rejoint la plateforme : ses demandes en attente lui sont adressees (et notifiees)."""
    rows = list(
        ApplicationEndorsement.objects.filter(
            invitation=invitation, status=EndorsementStatus.PENDING, application__status=ApplicationStatus.DRAFT
        )
    )
    attached = []
    if invitation.application_id and not ApplicationEndorsement.objects.filter(invitation=invitation).exists():
        # Compte existant invite depuis le brouillon : la demande est creee ici.
        application = invitation.application
        kind = (
            EndorsementKind.SUPERVISOR if invitation.kind == InvitationKind.SUPERVISOR else EndorsementKind.RESEARCH_CENTER
        )
        if application.status == ApplicationStatus.DRAFT:
            attached.append(
                _create_request(
                    application,
                    kind,
                    user=user if kind == EndorsementKind.SUPERVISOR else None,
                    center=center,
                    invitation=invitation,
                )
            )
    for endorsement in rows:
        if invitation.kind == InvitationKind.SUPERVISOR:
            endorsement.user = user
        else:
            endorsement.research_center = center
        endorsement.save(update_fields=["user", "research_center", "updated_at"])
        attached.append(endorsement)
    for endorsement in attached:
        notify_request(endorsement)


# --- Espace de l'encadreur et du centre --------------------------------------------------------------------


def _responder_filter(auth: AuthContext) -> Q:
    centers = ResearchCenterMember.objects.filter(user_id=auth.user_id).values("center_id")
    query = Q(pk__in=[])
    if auth.has("supervision:respond"):
        if "PROFESSOR" in auth.roles:
            query |= Q(kind=EndorsementKind.SUPERVISOR, user_id=auth.user_id)
        if "RESEARCH_CENTER" in auth.roles:
            query |= Q(kind=EndorsementKind.RESEARCH_CENTER, research_center_id__in=centers)
    return query


def _schema_for(application: Application) -> list[dict]:
    schema = application.guichet.application_form_schema or DEFAULT_APPLICATION_FORM_SCHEMA
    return fields_for_profile(schema, application.applicant_profile)


def _candidate_summary(application: Application) -> dict:
    """Presentation du candidat : informations academiques declarees, jamais ses coordonnees."""
    form = application.form_data if isinstance(application.form_data, dict) else {}
    fields = [
        {"label": f["label"], "value": ", ".join(map(str, v)) if isinstance(v, list) else str(v)}
        for f in _schema_for(application)
        if f.get("type") not in ("file", "checkbox")
        for v in [form.get(f.get("name"))]
        if v not in (None, "", [])
    ]
    return {"full_name": application.user.full_name, "profile_type": application.applicant_profile, "fields": fields}


def _document_names(application: Application) -> list[dict]:
    form = application.form_data if isinstance(application.form_data, dict) else {}
    refs = {
        f["name"]: form.get(f["name"]) for f in _schema_for(application) if f.get("type") == "file" and form.get(f["name"])
    }
    labels = {f["name"]: f["label"] for f in _schema_for(application)}
    ids = [research.parse_uuid(v) for v in refs.values()]
    docs = {
        str(d.id): d.original_name
        for d in Document.objects.filter(id__in=[i for i in ids if i], owner_id=application.user_id)
    }
    return [{"label": labels[name], "name": docs[str(ref)]} for name, ref in refs.items() if str(ref) in docs]


def request_dict(endorsement: ApplicationEndorsement) -> dict:
    application = endorsement.application
    problem = application.problem
    others = [
        {
            "kind": e.kind,
            "status": e.status,
            "name": e.user.full_name if e.user_id else (e.research_center.name if e.research_center_id else None),
        }
        for e in current_endorsements(application).values()
        if e is not None and e.id != endorsement.id
    ]
    center = endorsement.research_center
    return {
        **model_dict(endorsement, only=("id", "kind", "status", "comment", "decided_at", "created_at")),
        "research_center": {"id": str(center.id), "name": center.name, "acronym": center.acronym} if center else None,
        "application": {
            **model_dict(application, only=("id", "status", "applicant_profile", "motivation", "created_at", "submitted_at")),
            "guichet": model_dict(application.guichet, only=("id", "name", "code")),
            # Verrou anonyme : l'identite ne s'obtient que par l'acces sous engagement (problems.identity).
            "problem": problem_anonymity.problem_summary(problem) if problem else None,
            "candidate": _candidate_summary(application),
            "documents": _document_names(application),
        },
        "other_endorsements": others,
    }


def _requests_queryset(auth: AuthContext):
    return (
        ApplicationEndorsement.objects.filter(_responder_filter(auth))
        .exclude(status=EndorsementStatus.CANCELLED)
        .select_related(
            "application__user", "application__guichet", "application__problem__company", "research_center", "user"
        )
    )


def list_requests(auth: AuthContext, status: str | None = None) -> list[dict]:
    qs = _requests_queryset(auth)
    if status in EndorsementStatus.values:
        qs = qs.filter(status=status)
    return [request_dict(e) for e in qs.order_by("-created_at")]


def get_request(auth: AuthContext, endorsement_id) -> dict:
    pk = research.parse_uuid(endorsement_id)
    endorsement = _requests_queryset(auth).filter(id=pk).first() if pk else None
    if endorsement is None:
        raise NotFoundError("Demande introuvable.")
    return request_dict(endorsement)


def decide_request(auth: AuthContext, endorsement_id, decision: str, comment: str | None) -> dict:
    pk = research.parse_uuid(endorsement_id)
    with transaction.atomic():
        endorsement = (
            ApplicationEndorsement.objects.select_for_update()
            .filter(_responder_filter(auth), id=pk)
            .exclude(status=EndorsementStatus.CANCELLED)
            .first()
            if pk
            else None
        )
        if endorsement is None:
            raise NotFoundError("Demande introuvable.")
        if endorsement.status != EndorsementStatus.PENDING:
            raise ConflictError("Cette demande a déjà reçu une réponse.")
        if endorsement.application.status != ApplicationStatus.DRAFT:
            raise ConflictError("La candidature a déjà été soumise : la demande n'est plus modifiable.")
        endorsement.status = decision
        endorsement.comment = (comment or "").strip() or None
        endorsement.decided_by_id = auth.user_id
        endorsement.decided_at = _now()
        endorsement.save(update_fields=["status", "comment", "decided_by", "decided_at", "updated_at"])
        write_audit_log(
            user_id=auth.user_id,
            action="application.endorsement_decide",
            resource_type="ApplicationEndorsement",
            resource_id=endorsement.id,
            before={"status": EndorsementStatus.PENDING},
            after={"status": decision},
        )
        _notify_candidate(endorsement)
    return get_request(auth, endorsement.id)
