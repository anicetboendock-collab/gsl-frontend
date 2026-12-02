"""
Messages au demandeur (section 10). KYU-NOT-01 : seuls le prenom et le statut
y figurent, jamais une donnee d'identite ou de piece. KYU-NOT-02 : le message
de rejet est unique et ne dit rien du motif ni du point de controle en echec.
Chaque envoi est trace au journal d'audit (KYU-AUD-01, « notification envoyee »).
"""

from django.conf import settings

from core.audit import write_audit_log
from core.enums import NotificationChannel, NotificationType
from kyu.enums import PieceKind
from notifications.services import enqueue_notification

REJECTION_MESSAGE = "Votre dossier n'a pas pu être validé."
EMAIL, SMS, IN_APP = NotificationChannel.EMAIL, NotificationChannel.SMS, NotificationChannel.IN_APP


def _pieces_label(kinds: list[str]) -> str:
    return ", ".join(PieceKind(k).label for k in kinds)


def _fmt(dt) -> str:
    from django.utils import timezone

    return timezone.localtime(dt).strftime("%d/%m/%Y")


def _message(event: str, dossier, **ctx) -> tuple[str, str, str, tuple]:
    name = dossier.first_name
    login = f"{settings.APP_URL}/connexion"
    if event == "submitted":
        return (
            NotificationType.KYU_SUBMITTED,
            "Dossier KYU soumis",
            f"Bonjour {name}, votre dossier a bien été reçu. Il sera traité dans un délai de 72 heures.",
            (EMAIL, SMS),
        )
    if event == "complement":
        return (
            NotificationType.KYU_COMPLEMENT_REQUESTED,
            "Complément demandé pour votre dossier",
            f"Bonjour {name}, un complément est demandé pour votre dossier. Pièces attendues : "
            f"{_pieces_label(dossier.complement_pieces)}. Date limite de réponse : {_fmt(dossier.complement_deadline)}.",
            (EMAIL, SMS),
        )
    if event == "complement_reminder":
        return (
            NotificationType.KYU_COMPLEMENT_REMINDER,
            "Rappel : complément attendu",
            f"Bonjour {name}, nous attendons toujours votre complément. Pièces attendues : "
            f"{_pieces_label(dossier.complement_pieces)}. Date limite de réponse : {_fmt(dossier.complement_deadline)}.",
            (EMAIL,),
        )
    if event == "validated":
        return (
            NotificationType.KYU_VALIDATED,
            "Votre compte est actif",
            f"Bonjour {name}, votre dossier a été validé : votre compte est actif. Connectez-vous : {login}",
            (EMAIL, SMS),
        )
    if event == "rejected":
        return (
            NotificationType.KYU_REJECTED,
            "Décision sur votre dossier",
            f"Bonjour {name}, {REJECTION_MESSAGE[0].lower()}{REJECTION_MESSAGE[1:]}",
            (EMAIL,),
        )
    if event == "closed":
        return (
            NotificationType.KYU_CLOSED,
            "Dossier clos",
            f"Bonjour {name}, votre dossier a été clos. Vous pouvez soumettre un nouveau dossier depuis votre espace : {login}",
            (EMAIL,),
        )
    if event == "draft_reminder":
        return (
            NotificationType.KYU_DRAFT_REMINDER,
            "Votre dossier n'est pas encore soumis",
            f"Bonjour {name}, votre dossier est toujours en brouillon. Sans soumission avant le {_fmt(ctx['deadline'])}, il sera supprimé.",
            (EMAIL,),
        )
    if event == "appeal_decided":
        return (
            NotificationType.KYU_APPEAL_DECIDED,
            "Votre recours a été examiné",
            f"Bonjour {name}, votre recours a été examiné. "
            + ("Votre dossier est de nouveau en cours de traitement." if ctx.get("reopened") else "La décision est maintenue."),
            (EMAIL,),
        )
    raise ValueError(event)


def notify_applicant(dossier, event: str, **ctx) -> None:
    type_, title, body, channels = _message(event, dossier, **ctx)
    for channel in channels:
        enqueue_notification(user_id=dossier.user_id, type=type_, channel=channel, title=title, body=body, metadata={"kyuEvent": event})
    write_audit_log(
        user_id=None,
        action="kyu.notification_sent",
        resource_type="KyuDossier",
        resource_id=dossier.id,
        after={"event": event, "type": str(type_), "channels": [str(c) for c in channels]},
    )


def notify_agents(user_ids, title: str, body: str, dossier) -> None:
    """Alerte interne (cloche) aux superviseurs : reference du dossier seulement, aucune donnee personnelle."""
    for user_id in user_ids:
        enqueue_notification(
            user_id=user_id,
            type=NotificationType.KYU_ESCALATION,
            channel=IN_APP,
            title=title,
            body=body,
            metadata={"kyuDossierId": str(dossier.id), "reference": dossier.reference},
        )
    if user_ids:
        write_audit_log(
            user_id=None,
            action="kyu.notification_sent",
            resource_type="KyuDossier",
            resource_id=dossier.id,
            after={"event": "agents", "title": title, "recipients": len(user_ids)},
        )
