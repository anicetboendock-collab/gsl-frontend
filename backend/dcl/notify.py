"""
Notifications du module (specification §10) via l'application `notifications` (publiees apres commit).

Chaque evenement produit une notification dans la cloche (tableau de bord) et, selon le tableau §10, un
courriel et/ou un SMS. Les types de la plateforme sont reutilises (STATUS_CHANGED, DEADLINE_REMINDER) ;
`metadata.module = "dcl"` et `metadata.event` identifient l'evenement.
"""

from core.enums import NotificationChannel, NotificationType
from notifications.services import enqueue_notification

IN_APP, EMAIL, SMS = NotificationChannel.IN_APP, NotificationChannel.EMAIL, NotificationChannel.SMS


def notify(user_ids, event: str, title: str, body: str, channels=(IN_APP,), *, reminder: bool = False, **meta) -> None:
    seen = set()
    for user_id in user_ids:
        if not user_id or str(user_id) in seen:
            continue
        seen.add(str(user_id))
        for channel in channels:
            enqueue_notification(
                user_id=user_id,
                type=NotificationType.DEADLINE_REMINDER if reminder else NotificationType.STATUS_CHANGED,
                channel=channel,
                title=title,
                body=body,
                metadata={"module": "dcl", "event": event, **{k: str(v) for k, v in meta.items()}},
            )


def church_users(eglise_id, *roles: str) -> list:
    from dcl.models import EgliseRole

    return list(
        EgliseRole.objects.filter(eglise_id=eglise_id, role__in=roles, revoque_le__isnull=True).values_list("user_id", flat=True).distinct()
    )


def gcl_officers() -> list:
    """Referents GCL du module : comptes DCL_OFFICER actifs."""
    from accounts.models import UserRoleAssignment
    from core.enums import UserStatus

    return list(
        UserRoleAssignment.objects.filter(role="DCL_OFFICER", user__status=UserStatus.ACTIVE).values_list("user_id", flat=True).distinct()
    )
