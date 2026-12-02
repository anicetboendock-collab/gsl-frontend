"""
Lien d'encadrement entre un candidat (etudiant ou chercheur) et son professeur referent, et synchronisation
des conversations avec ce lien.

Le lien est ACTIF lorsque :
- une demande d'encadrement (`ApplicationEndorsement` SUPERVISOR) adressee a ce professeur est ACCEPTED, sur une
  candidature du candidat qui n'est pas REJECTED, et dont le dossier de suivi eventuel n'est ni termine ni
  abandonne ni confie a un autre encadreur ;
- ou le professeur est l'encadreur (`FollowUp.supervisor`) d'un dossier de suivi du candidat non termine.

La conversation est creee a la premiere activation du lien, fermee (lecture seule) quand le lien prend fin et
rouverte s'il est retabli. La synchronisation est declenchee par les signaux (messagerie.signals) et repetee a
l'ouverture de la messagerie (reprise des liens anterieurs a ce module, ou d'une ecriture sans signal).
"""

import logging

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from core.audit import write_audit_log
from messagerie.models import Conversation, ConversationKind, ConversationStatus, ParticipantState

logger = logging.getLogger("messagerie")

FINISHED_FOLLOWUP = ("TERMINE", "ABANDONNE")
CLOSED_REASON = "L'encadrement a pris fin : la conversation reste consultable, en lecture seule."


def _subject(application) -> str:
    if application is None:
        return ""
    if application.problem_id:
        return f"Problématique « {application.problem.title} » ({application.guichet.code})"[:300]
    return f"Guichet {application.guichet.name}"[:300]


def active_links(*, candidate_id=None, professor_id=None) -> dict[tuple[str, str], str]:
    """Liens actifs {(candidat, professeur): sujet}, filtres sur un candidat et/ou un professeur."""
    from applications.models import ApplicationEndorsement, EndorsementKind, EndorsementStatus
    from core.enums import ApplicationStatus
    from followup.models import FollowUp

    endorsements = (
        ApplicationEndorsement.objects.filter(kind=EndorsementKind.SUPERVISOR, status=EndorsementStatus.ACCEPTED, user__isnull=False)
        .exclude(application__status=ApplicationStatus.REJECTED)
        .select_related("application__problem", "application__guichet")
        .order_by("created_at")
    )
    follow_ups = FollowUp.objects.filter(supervisor__isnull=False).exclude(status__in=FINISHED_FOLLOWUP)
    if candidate_id is not None:
        endorsements = endorsements.filter(application__user_id=candidate_id)
        follow_ups = follow_ups.filter(scholar_id=candidate_id)
    if professor_id is not None:
        endorsements = endorsements.filter(user_id=professor_id)
        follow_ups = follow_ups.filter(supervisor_id=professor_id)
    endorsements = list(endorsements)
    by_application = {
        f.application_id: f
        for f in FollowUp.objects.filter(application_id__in=[e.application_id for e in endorsements]).only(
            "application_id", "status", "supervisor_id"
        )
    }
    links: dict[tuple[str, str], str] = {}
    for e in endorsements:
        follow_up = by_application.get(e.application_id)
        if follow_up is not None and (
            follow_up.status in FINISHED_FOLLOWUP or (follow_up.supervisor_id and follow_up.supervisor_id != e.user_id)
        ):
            continue
        links[(str(e.application.user_id), str(e.user_id))] = _subject(e.application)
    for f in follow_ups.select_related("application__problem", "application__guichet"):
        links.setdefault((str(f.scholar_id), str(f.supervisor_id)), _subject(f.application) or f.project_title[:300])
    return links


def _ensure_states(conversation: Conversation) -> None:
    for user_id in conversation.participant_ids():
        ParticipantState.objects.get_or_create(conversation=conversation, user_id=user_id)


def _apply(conversation: Conversation | None, candidate_id: str, professor_id: str, subject: str | None) -> Conversation | None:
    now = timezone.now()
    if subject is not None:
        if conversation is None:
            conversation = Conversation.objects.create(
                kind=ConversationKind.REFERENT, candidate_id=candidate_id, professor_id=professor_id, subject=subject
            )
            _ensure_states(conversation)
            write_audit_log(
                user_id=None,
                action="messagerie.conversation_open",
                resource_type="ChatConversation",
                resource_id=conversation.id,
                after={"candidateId": candidate_id, "professorId": professor_id},
            )
        elif conversation.status == ConversationStatus.CLOSED or conversation.subject != subject:
            reopened = conversation.status == ConversationStatus.CLOSED
            conversation.status = ConversationStatus.OPEN
            conversation.closed_at = None
            conversation.closed_reason = ""
            conversation.subject = subject
            conversation.save(update_fields=["status", "closed_at", "closed_reason", "subject", "updated_at"])
            if reopened:
                write_audit_log(
                    user_id=None, action="messagerie.conversation_reopen", resource_type="ChatConversation", resource_id=conversation.id
                )
        return conversation
    if conversation is not None and conversation.status == ConversationStatus.OPEN:
        conversation.status = ConversationStatus.CLOSED
        conversation.closed_at = now
        conversation.closed_reason = CLOSED_REASON
        conversation.save(update_fields=["status", "closed_at", "closed_reason", "updated_at"])
        write_audit_log(user_id=None, action="messagerie.conversation_close", resource_type="ChatConversation", resource_id=conversation.id)
    return conversation


def sync_pair(candidate_id, professor_id) -> Conversation | None:
    """Ouvre, ferme ou rouvre la conversation de la paire selon l'etat du lien d'encadrement."""
    if not candidate_id or not professor_id or str(candidate_id) == str(professor_id):
        return None
    candidate_id, professor_id = str(candidate_id), str(professor_id)
    subject = active_links(candidate_id=candidate_id, professor_id=professor_id).get((candidate_id, professor_id))
    with transaction.atomic():
        conversation = (
            Conversation.objects.select_for_update()
            .filter(kind=ConversationKind.REFERENT, candidate_id=candidate_id, professor_id=professor_id)
            .first()
        )
        return _apply(conversation, candidate_id, professor_id, subject)


def sync_user(user_id) -> None:
    """Toutes les paires d'un compte (candidat ou professeur) : liens actifs et conversations existantes."""
    user_id = str(user_id)
    links = {**active_links(candidate_id=user_id), **active_links(professor_id=user_id)}
    existing = {
        (str(c.candidate_id), str(c.professor_id)): c
        for c in Conversation.objects.filter(Q(candidate_id=user_id) | Q(professor_id=user_id), kind=ConversationKind.REFERENT)
    }
    for pair in set(links) | set(existing):
        conversation = existing.get(pair)
        subject = links.get(pair)
        if conversation is None and subject is None:
            continue
        up_to_date = conversation is not None and conversation.status == ConversationStatus.OPEN and conversation.subject == subject
        if subject is not None and up_to_date:
            continue
        if conversation is not None and subject is None and conversation.status == ConversationStatus.CLOSED:
            continue
        sync_pair(*pair)


def safe_sync_pair(candidate_id, professor_id) -> None:
    """Appel depuis un signal : une erreur de la messagerie ne doit jamais faire echouer l'encadrement."""
    try:
        with transaction.atomic():
            sync_pair(candidate_id, professor_id)
    except Exception:  # pragma: no cover - journalise, rattrape a la prochaine ouverture de la messagerie
        logger.exception("Synchronisation de la conversation impossible")
