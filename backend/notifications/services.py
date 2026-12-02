"""
Notifications asynchrones (Celery remplace l'ancienne file BullMQ).

La tache n'est publiee qu'apres validation de la transaction courante
(`on_commit`) : le worker ne peut pas traiter une notification dont les
donnees ne sont pas encore visibles, ni envoyer un email pour une operation
finalement annulee.
"""
from django.db import transaction

from notifications import tasks


def enqueue_notification(*, user_id, type: str, channel: str, title: str, body: str, metadata: dict | None = None) -> None:
    payload = {
        "user_id": str(user_id),
        "type": str(type),
        "channel": str(channel),
        "title": title,
        "body": body,
        "metadata": metadata,
    }
    transaction.on_commit(lambda: tasks.send_notification.delay(payload))


def enqueue_external_email(*, email: str, title: str, body: str) -> None:
    """E-mail a une adresse qui n'a pas (encore) de compte ; envoye apres validation de la transaction."""
    payload = {"email": email, "title": title, "body": body}
    transaction.on_commit(lambda: tasks.send_external_email.delay(payload))
