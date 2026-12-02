"""
Messagerie candidat / professeur referent : lecture, envoi, accuses de lecture, pieces jointes, signalement.

REGLES D'ACCES (controlees ici, objet par objet, API-07) :
- seuls les DEUX participants d'une conversation la lisent et y ecrivent (`messagerie:use`) ; pour tout autre
  compte, la conversation n'existe pas (404), sans distinction entre « inexistante » et « interdite » ;
- l'administration (ADMIN) n'a AUCUN acces par defaut : `messagerie:*` ne lui est pas attribue (403), dans la
  logique de cloisonnement du dispositif d'ecoute. La base ne contient que du texte chiffre ;
- le responsable du suivi du Memoire-projet (FOLLOWUP_OFFICER, `messagerie:review-reported`, double
  authentification) ne lit QUE les messages signales par un participant (« Signaler ce message ») et les
  `CONTEXT_MESSAGES` messages qui les precedent ; chaque lecture est journalisee (qui, quand, quel signalement) ;
- une conversation fermee (fin de l'encadrement) reste lisible par ses participants, en lecture seule (409).

Historique en ajout seul : aucun message n'est modifie ni supprime (declencheur de la base). Les notifications
ne contiennent jamais le texte d'un message : seulement l'auteur et un lien vers la messagerie.
"""

import datetime
import uuid

from django.conf import settings
from django.db import transaction
from django.db.models import F, Max, Q
from django.utils import timezone

from accounts.models import User
from core.audit import write_audit_log
from core.crypto import decrypt_text, encrypt_text
from core.enums import NotificationChannel, NotificationType
from core.errors import ConflictError, NotFoundError, ValidationError
from core.permissions import AuthContext
from core.ratelimit import check_rate_limit
from core.serialization import to_json_value
from documents.models import Document
from messagerie import links
from messagerie.models import (
    CONTEXT_MESSAGES,
    Conversation,
    ConversationKind,
    ConversationStatus,
    Message,
    MessageReport,
    ParticipantState,
    ReportStatus,
)

MAX_BODY = 4000
PAGE_SIZE = 50
# Envoi : 20 messages par minute et 300 par jour et par compte (anti-abus), en plus de la limite generale de l'API.
SEND_LIMITS = ((20, 60), (300, 24 * 3600))
REPORT_LIMIT = (10, 24 * 3600)
NOT_FOUND = "Conversation introuvable."
CLOSED = "Cet encadrement a pris fin : la conversation est en lecture seule."
REPORT_CATEGORIES = ("HARASSMENT", "CORRUPTION", "DATA", "NUISANCE")
ROLE_SPACE = {"PROFESSOR": "/professeur", "RESEARCHER": "/chercheur", "STUDENT": "/etudiant"}
# Lot 2b : messagerie de la MPME (conversations BINOME), dans sa rubrique « Sujets ».
ROLE_SPACE["SME"] = "/tableau-de-bord/pme/sujets"


def _iso(value):
    return to_json_value(value)


def _uuid(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError):
        return None


def _open(cipher: str) -> str:
    try:
        return decrypt_text(cipher) if cipher else ""
    except Exception:  # pragma: no cover - cle tournee ou donnee alteree : jamais d'erreur 500 a la lecture
        return ""


def space_of(user_id) -> str:
    from accounts.models import UserRoleAssignment

    roles = set(UserRoleAssignment.objects.filter(user_id=user_id).values_list("role", flat=True))
    return next((path for role, path in ROLE_SPACE.items() if role in roles), "/etudiant")


def link_for(user_id, conversation_id) -> str:
    return f"{settings.APP_URL}{space_of(user_id)}/messages/{conversation_id}"


# --- Acces ------------------------------------------------------------------------------------------------------


def _participant_filter(auth: AuthContext) -> Q:
    return Q(candidate_id=auth.user_id) | Q(professor_id=auth.user_id)


def get_for(auth: AuthContext, conversation_id, *, lock: bool = False) -> Conversation:
    """La conversation si l'appelant en est participant ; 404 sinon (aucune autre relation n'ouvre la lecture)."""
    pk = _uuid(conversation_id)
    qs = Conversation.objects.select_related("candidate", "professor").filter(_participant_filter(auth))
    if lock:
        qs = qs.select_for_update(of=("self",))
    conversation = qs.filter(id=pk).first() if pk else None
    if conversation is None:
        raise NotFoundError(NOT_FOUND)
    return conversation


def _other(conversation: Conversation, user_id) -> User:
    return conversation.professor if str(conversation.candidate_id) == str(user_id) else conversation.candidate


def _state(conversation: Conversation, user_id) -> ParticipantState:
    state, _ = ParticipantState.objects.get_or_create(conversation=conversation, user_id=user_id)
    return state


# --- Presentation -----------------------------------------------------------------------------------------------


def _attachment(document: Document | None) -> dict | None:
    if document is None:
        return None
    return {"id": str(document.id), "name": document.original_name, "mime_type": document.mime_type, "size_bytes": document.size_bytes}


def message_dict(message: Message, user_id, other_read_at) -> dict:
    mine = str(message.author_id) == str(user_id)
    return {
        "id": str(message.id),
        "author_id": str(message.author_id),
        "author_name": message.author.full_name,
        "mine": mine,
        "body": _open(message.body_encrypted),
        "attachment": _attachment(message.attachment),
        "created_at": _iso(message.created_at),
        # Accuse de lecture : seulement pour ses propres messages.
        "read_by_other": bool(mine and other_read_at and other_read_at >= message.created_at),
    }


def _unread_counts(user_id, conversation_ids) -> dict[str, int]:
    states = {
        str(s.conversation_id): s.last_read_at for s in ParticipantState.objects.filter(user_id=user_id, conversation_id__in=conversation_ids)
    }
    counts: dict[str, int] = {}
    rows = Message.objects.filter(conversation_id__in=conversation_ids).exclude(author_id=user_id)
    for conversation_id in conversation_ids:
        key = str(conversation_id)
        last_read = states.get(key)
        scoped = rows.filter(conversation_id=conversation_id)
        if last_read is not None:
            scoped = scoped.filter(created_at__gt=last_read)
        counts[key] = scoped.count()
    return counts


def _role_label(conversation: Conversation, user_id) -> str:
    if conversation.kind == ConversationKind.BINOME:  # Lot 2b
        return "MPME ou start-up" if str(conversation.candidate_id) == str(user_id) else "Jeune chercheur (binôme)"
    return "Professeur référent" if str(conversation.candidate_id) == str(user_id) else "Étudiant ou chercheur encadré"


def conversation_dict(conversation: Conversation, user_id, *, unread: int, last: Message | None) -> dict:
    other = _other(conversation, user_id)
    return {
        "id": str(conversation.id),
        "kind": conversation.kind,
        "status": conversation.status,
        "subject": conversation.subject,
        "closed_reason": conversation.closed_reason,
        "closed_at": _iso(conversation.closed_at),
        "other": {"id": str(other.id), "full_name": other.full_name, "role_label": _role_label(conversation, user_id)},
        "unread_count": unread,
        "last_message_at": _iso(conversation.last_message_at),
        "last_message_preview": (_open(last.body_encrypted)[:140] or ("Pièce jointe" if last.attachment_id else "")) if last else "",
        "last_message_mine": bool(last and str(last.author_id) == str(user_id)),
    }


# --- Lecture ----------------------------------------------------------------------------------------------------


def list_conversations(auth: AuthContext) -> list[dict]:
    links.sync_user(auth.user_id)
    conversations = list(
        Conversation.objects.select_related("candidate", "professor")
        .filter(_participant_filter(auth))
        .order_by(F("last_message_at").desc(nulls_last=True), "-created_at")
    )
    ids = [c.id for c in conversations]
    unread = _unread_counts(auth.user_id, ids)
    # Dernier message de chaque conversation (apercu dans la liste) : une requete DISTINCT ON.
    last_by_conversation = {
        str(m.conversation_id): m
        for m in Message.objects.filter(conversation_id__in=ids).order_by("conversation_id", "-created_at").distinct("conversation_id")
    }
    return [conversation_dict(c, auth.user_id, unread=unread.get(str(c.id), 0), last=last_by_conversation.get(str(c.id))) for c in conversations]


def unread_summary(auth: AuthContext) -> dict:
    ids = list(Conversation.objects.filter(_participant_filter(auth)).values_list("id", flat=True))
    counts = _unread_counts(auth.user_id, ids)
    return {"total": sum(counts.values()), "conversations": sum(1 for n in counts.values() if n)}


def thread(auth: AuthContext, conversation_id, *, after=None, before=None) -> dict:
    """
    Fil d'une conversation : les `PAGE_SIZE` derniers messages, ou ceux posterieurs a `after` (rafraichissement
    toutes les 10 secondes), ou anterieurs a `before` (historique). Aucune lecture n'est journalisee pour les
    participants : leur propre conversation n'a pas a laisser de trace lisible par l'administration.
    """
    conversation = get_for(auth, conversation_id)
    other = _other(conversation, auth.user_id)
    other_state = ParticipantState.objects.filter(conversation=conversation, user_id=other.id).first()
    other_read_at = other_state.last_read_at if other_state else None
    qs = Message.objects.select_related("author", "attachment").filter(conversation=conversation)
    if after is not None:
        rows = list(qs.filter(created_at__gt=after).order_by("created_at")[: PAGE_SIZE * 4])
        has_more = False
    else:
        if before is not None:
            qs = qs.filter(created_at__lt=before)
        page = list(qs.order_by("-created_at")[: PAGE_SIZE + 1])
        has_more = len(page) > PAGE_SIZE
        rows = list(reversed(page[:PAGE_SIZE]))
    unread = _unread_counts(auth.user_id, [conversation.id]).get(str(conversation.id), 0)
    return {
        "conversation": conversation_dict(conversation, auth.user_id, unread=unread, last=None),
        "messages": [message_dict(m, auth.user_id, other_read_at) for m in rows],
        "has_more": has_more,
        "other_last_read_at": _iso(other_read_at),
        "can_write": conversation.status == ConversationStatus.OPEN,
        "report_categories": list(REPORT_CATEGORIES),
    }


# --- Ecriture ---------------------------------------------------------------------------------------------------


def _usable_attachment(auth: AuthContext, document_id) -> Document:
    pk = _uuid(document_id)
    document = Document.objects.filter(id=pk).first() if pk else None
    if document is None or str(document.owner_id) != str(auth.user_id):
        raise NotFoundError("Document introuvable.")
    if not document.is_usable:
        raise ConflictError("Ce fichier est en cours d'analyse antivirale ou a été bloqué ; réessayez dans quelques instants.")
    if Message.objects.filter(attachment=document).exists():
        raise ConflictError("Ce fichier est déjà joint à un message.")
    return document


def send_message(auth: AuthContext, conversation_id, data: dict) -> dict:
    body = (data.get("body") or "").strip()
    has_attachment = bool(data.get("attachment_document_id"))
    if not body and not has_attachment:
        raise ValidationError("Rédigez votre message ou joignez un fichier.")
    if len(body) > MAX_BODY:
        raise ValidationError(f"Votre message dépasse {MAX_BODY} caractères : scindez-le en plusieurs messages.")
    for limit, window in SEND_LIMITS:
        check_rate_limit(f"messagerie:send:{auth.user_id}:{window}", limit, window)
    with transaction.atomic():
        conversation = get_for(auth, conversation_id, lock=True)
        if conversation.status != ConversationStatus.OPEN:
            raise ConflictError(CLOSED)
        attachment = _usable_attachment(auth, data["attachment_document_id"]) if has_attachment else None
        message = Message.objects.create(
            conversation=conversation, author_id=auth.user_id, body_encrypted=encrypt_text(body), attachment=attachment
        )
        conversation.last_message_at = message.created_at
        conversation.save(update_fields=["last_message_at", "updated_at"])
        # Ecrire vaut lecture de ce qui precede.
        state = _state(conversation, auth.user_id)
        state.last_read_at = message.created_at
        state.save(update_fields=["last_read_at", "updated_at"])
        write_audit_log(
            user_id=auth.user_id,
            action="messagerie.message_send",
            resource_type="ChatMessage",
            resource_id=message.id,
            after={"conversationId": str(conversation.id), "attachment": str(attachment.id) if attachment else None},
        )
        _notify_new_message(conversation, message)
    message = Message.objects.select_related("author", "attachment").get(id=message.id)
    return message_dict(message, auth.user_id, None)


def _notify_new_message(conversation: Conversation, message: Message) -> None:
    """Notification dans l'application a chaque nouveau message, sans son contenu (le recapitulatif e-mail est horaire)."""
    from notifications.services import enqueue_notification

    recipient = _other(conversation, message.author_id)
    author = conversation.candidate if str(conversation.candidate_id) == str(message.author_id) else conversation.professor
    link = link_for(recipient.id, conversation.id)
    space = "messagerie (binôme sur un sujet)" if conversation.kind == ConversationKind.BINOME else "messagerie d'encadrement"  # Lot 2b
    enqueue_notification(
        user_id=recipient.id,
        type=NotificationType.STATUS_CHANGED,
        channel=NotificationChannel.IN_APP,
        title=f"Nouveau message de {author.full_name}"[:200],
        body=f"{author.full_name} vous a écrit dans votre {space}. Ouvrez la conversation pour le lire : {link}",
        metadata={"kind": "chat_message", "conversationId": str(conversation.id), "messageId": str(message.id), "link": link},
    )


def mark_read(auth: AuthContext, conversation_id) -> dict:
    with transaction.atomic():
        conversation = get_for(auth, conversation_id)
        state = ParticipantState.objects.select_for_update().filter(conversation=conversation, user_id=auth.user_id).first()
        if state is None:
            state = _state(conversation, auth.user_id)
        latest = Message.objects.filter(conversation=conversation).aggregate(last=Max("created_at"))["last"]
        if latest is not None and (state.last_read_at is None or state.last_read_at < latest):
            state.last_read_at = latest
            state.save(update_fields=["last_read_at", "updated_at"])
    return {"conversation_id": str(conversation.id), "unread_count": 0, "last_read_at": _iso(state.last_read_at)}


# --- Pieces jointes ---------------------------------------------------------------------------------------------


def attachment_for(auth: AuthContext, message_id) -> Message:
    """Piece jointe d'un message : participants ; responsable du suivi pour un message signale. Lecture journalisee."""
    pk = _uuid(message_id)
    message = Message.objects.select_related("attachment", "conversation").filter(id=pk).first() if pk else None
    if message is None or message.attachment is None:
        raise NotFoundError("Document introuvable.")
    participant = str(auth.user_id) in message.conversation.participant_ids() and auth.has("messagerie:use")
    officer = auth.has("messagerie:review-reported") and message.reports.exists()
    if not (participant or officer):
        raise NotFoundError("Document introuvable.")
    if not message.attachment.is_usable:
        raise NotFoundError("Document introuvable.")
    write_audit_log(
        user_id=auth.user_id,
        action="messagerie.attachment_read" if participant else "messagerie.reported_attachment_read",
        resource_type="ChatMessage",
        resource_id=message.id,
    )
    return message


# --- Signalement (« Signaler ce message ») ---------------------------------------------------------------------


def report_message(auth: AuthContext, message_id, data: dict) -> dict:
    """
    Un participant signale un message de l'AUTRE participant : signalement nominatif depose au RUP (organe
    competent selon la categorie : Cellule Ethique et Equite, Cellule anticorruption ou Incubateur), et lecture du
    message (et du contexte) ouverte au responsable du suivi du Memoire-projet.
    """
    from doleances import rup

    category = data.get("category")
    if category not in REPORT_CATEGORIES:
        raise ValidationError("Choisissez le motif du signalement.")
    reason = (data.get("reason") or "").strip()[:2000]
    pk = _uuid(message_id)
    message = Message.objects.select_related("conversation", "author").filter(id=pk).first() if pk else None
    if message is None or str(auth.user_id) not in message.conversation.participant_ids():
        raise NotFoundError("Message introuvable.")
    if str(message.author_id) == str(auth.user_id):
        raise ValidationError("Vous ne pouvez signaler que les messages de votre interlocuteur.")
    if MessageReport.objects.filter(message=message, reporter_id=auth.user_id).exists():
        raise ConflictError("Vous avez déjà signalé ce message.")
    check_rate_limit(f"messagerie:report:{auth.user_id}", *REPORT_LIMIT)
    excerpt = _open(message.body_encrypted)[:1500]
    description = (
        "Signalement d'un message de la messagerie d'encadrement (étudiant ou chercheur et professeur référent).\n"
        f"Auteur du message : {message.author.full_name}.\n"
        f"Envoyé le : {timezone.localtime(message.created_at).strftime('%d/%m/%Y %H:%M')}.\n"
        f"Message signalé : « {excerpt} »" + (f"\nMotif indiqué : {reason}" if reason else "")
    )
    tracking = rup.submit(auth, {"identity_mode": "NOMINATIVE", "category": category, "description": description})
    with transaction.atomic():
        report = MessageReport.objects.create(
            message=message,
            reporter_id=auth.user_id,
            category=category,
            reason_encrypted=encrypt_text(reason) if reason else "",
            rup_tracking_code=tracking.get("tracking_code") or "",
        )
        write_audit_log(
            user_id=auth.user_id,
            action="messagerie.message_report",
            resource_type="ChatMessageReport",
            resource_id=report.id,
            after={"messageId": str(message.id), "category": category},
        )
        _notify_officers(report)
    return {
        "id": str(report.id),
        "status": report.status,
        "tracking_code": report.rup_tracking_code,
        "organ_label": tracking.get("organ_label", ""),
        "created_at": _iso(report.created_at),
    }


def _notify_officers(report: MessageReport) -> None:
    from accounts.models import UserRoleAssignment
    from notifications.services import enqueue_notification

    officers = UserRoleAssignment.objects.filter(role="FOLLOWUP_OFFICER", user__status="ACTIVE").values_list("user_id", flat=True)
    for user_id in set(officers):
        enqueue_notification(
            user_id=user_id,
            type=NotificationType.STATUS_CHANGED,
            channel=NotificationChannel.IN_APP,
            title="Message signalé dans une messagerie d'encadrement",
            body="Un participant a signalé un message. Il est consultable dans « Messages signalés » de votre espace.",
            metadata={"kind": "chat_report", "reportId": str(report.id), "link": f"{settings.APP_URL}/suivi-memoire/messages-signales"},
        )


# --- Responsable du suivi du Memoire-projet ---------------------------------------------------------------------


def _report_summary(report: MessageReport) -> dict:
    conversation = report.message.conversation
    return {
        "id": str(report.id),
        "category": report.category,
        "status": report.status,
        "created_at": _iso(report.created_at),
        "reviewed_at": _iso(report.reviewed_at),
        "reporter_name": report.reporter.full_name,
        "candidate_name": conversation.candidate.full_name,
        "professor_name": conversation.professor.full_name,
        "subject": conversation.subject,
        "rup_tracking_code": report.rup_tracking_code,
    }


def _reports_queryset():
    return MessageReport.objects.select_related("reporter", "message__conversation__candidate", "message__conversation__professor")


def list_reports(auth: AuthContext, status: str | None = None) -> list[dict]:
    qs = _reports_queryset()
    if status in ReportStatus.values:
        qs = qs.filter(status=status)
    # Liste sans contenu : la lecture d'un message signale passe par le detail, journalise.
    return [_report_summary(r) for r in qs.order_by("-created_at")[:200]]


def report_detail(auth: AuthContext, report_id) -> dict:
    pk = _uuid(report_id)
    report = _reports_queryset().filter(id=pk).first() if pk else None
    if report is None:
        raise NotFoundError("Signalement introuvable.")
    message = report.message
    context = list(
        Message.objects.select_related("author", "attachment")
        .filter(conversation_id=message.conversation_id, created_at__lt=message.created_at)
        .order_by("-created_at")[:CONTEXT_MESSAGES]
    )
    write_audit_log(
        user_id=auth.user_id,
        action="messagerie.reported_message_read",
        resource_type="ChatMessageReport",
        resource_id=report.id,
        after={"messageId": str(message.id), "contextMessages": len(context)},
    )
    message = Message.objects.select_related("author", "attachment").get(id=message.id)

    def row(m: Message, reported: bool) -> dict:
        return {
            "id": str(m.id),
            "author_name": m.author.full_name,
            "body": _open(m.body_encrypted),
            "attachment": _attachment(m.attachment),
            "created_at": _iso(m.created_at),
            "reported": reported,
        }

    return {
        **_report_summary(report),
        "reason": _open(report.reason_encrypted),
        "review_note": _open(report.review_note_encrypted),
        "messages": [row(m, False) for m in reversed(context)] + [row(message, True)],
        "context_size": CONTEXT_MESSAGES,
    }


def review_report(auth: AuthContext, report_id, note: str | None) -> dict:
    pk = _uuid(report_id)
    with transaction.atomic():
        report = MessageReport.objects.select_for_update().filter(id=pk).first() if pk else None
        if report is None:
            raise NotFoundError("Signalement introuvable.")
        report.status = ReportStatus.REVIEWED
        report.review_note_encrypted = encrypt_text(note.strip()) if note and note.strip() else ""
        report.reviewed_by_id = auth.user_id
        report.reviewed_at = timezone.now()
        report.save(update_fields=["status", "review_note_encrypted", "reviewed_by", "reviewed_at"])
        write_audit_log(user_id=auth.user_id, action="messagerie.report_review", resource_type="ChatMessageReport", resource_id=report.id)
    return report_detail(auth, report.id)


# --- Recapitulatif e-mail horaire -------------------------------------------------------------------------------

DIGEST_EVERY = datetime.timedelta(hours=1)
# Delai de grace : un message lu dans l'application dans les 10 minutes ne declenche pas d'e-mail.
DIGEST_GRACE = datetime.timedelta(minutes=10)


def send_unread_digests(now=None) -> int:
    """
    Au plus un e-mail par heure et par conversation, a chaque participant qui a des messages non lus (et seulement
    pour des messages arrives depuis le precedent recapitulatif). Sans le texte des messages : nombre et auteur.
    """
    from notifications.services import enqueue_external_email

    now = now or timezone.now()
    sent = 0
    states = (
        ParticipantState.objects.select_related("conversation__candidate", "conversation__professor", "user")
        .filter(user__status="ACTIVE")
        .filter(Q(last_digest_at__isnull=True) | Q(last_digest_at__lte=now - DIGEST_EVERY))
    )
    for state in states.iterator():
        conversation = state.conversation
        since = max(t for t in (state.last_read_at, state.last_digest_at, conversation.opened_at) if t is not None)
        unread = Message.objects.filter(conversation=conversation, created_at__gt=since).exclude(author_id=state.user_id)
        oldest = unread.order_by("created_at").values_list("created_at", flat=True).first()
        if oldest is None or oldest > now - DIGEST_GRACE:
            continue
        other = _other(conversation, state.user_id)
        count = unread.count()
        plural = "s" if count > 1 else ""
        enqueue_external_email(
            email=state.user.email,
            title=f"{count} message{plural} non lu{plural} de {other.full_name}"[:200],
            body=(
                f"Bonjour {state.user.full_name},\n\n{other.full_name} vous a envoyé {count} message{plural} que vous n'avez pas "
                f"encore lu{plural} dans votre messagerie d'encadrement sur la plateforme Génération Contenu Local.\n\n"
                f"Pour des raisons de confidentialité, le contenu des messages n'est pas repris dans cet e-mail. "
                f"Connectez-vous pour les lire : {link_for(state.user_id, conversation.id)}"
            ),
        )
        state.last_digest_at = now
        state.save(update_fields=["last_digest_at", "updated_at"])
        sent += 1
    return sent
