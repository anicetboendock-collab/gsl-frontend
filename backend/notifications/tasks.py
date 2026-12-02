import html
import logging

from celery import shared_task
from django.core.mail import EmailMultiAlternatives
from django.utils import timezone

from core.enums import NotificationChannel

logger = logging.getLogger("notifications")


def email_layout(title: str, body: str) -> str:
    """Gabarit sobre, sans ressource distante ni pixel de suivi (WEB-01)."""
    return f"""<!doctype html>
<html lang="fr">
  <body style="margin:0;padding:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:32px 0;">
      <tr><td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;">
          <tr><td style="background:#1c2d9c;padding:24px 32px;">
            <span style="color:#ffffff;font-size:18px;font-weight:bold;">Génération Contenu Local</span>
          </td></tr>
          <tr><td style="padding:32px;color:#1f2937;font-size:15px;line-height:1.6;">
            <h1 style="font-size:18px;margin:0 0 16px;color:#111827;">{html.escape(title)}</h1>
            <p style="margin:0 0 16px;white-space:pre-line;">{html.escape(body)}</p>
          </td></tr>
          <tr><td style="padding:16px 32px;background:#f9fafb;color:#6b7280;font-size:12px;">
            Ce message est envoyé automatiquement par la plateforme GCL. Ne partagez jamais les liens reçus par email.
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>"""


@shared_task(bind=True, max_retries=5, retry_backoff=5, retry_backoff_max=600, acks_late=True)
def send_notification(self, payload: dict) -> None:
    from accounts.models import User
    from notifications.models import Notification

    user = User.objects.filter(id=payload["user_id"]).first()
    if not user:
        logger.warning("Notification ignoree : utilisateur introuvable")
        return

    channel = payload["channel"]
    # La notification dans l'application est enregistree d'abord, quel que soit le canal :
    # une panne de messagerie ne doit jamais la priver de la cloche. Seul l'envoi est
    # retente, et l'identifiant transmis aux reprises evite tout doublon.
    notification = None
    if payload.get("notification_id"):
        notification = Notification.objects.filter(id=payload["notification_id"]).first()
    if notification is None:
        notification = Notification.objects.create(
            user=user,
            type=payload["type"],
            channel=channel,
            title=payload["title"],
            body=payload["body"],
            metadata=payload.get("metadata"),
        )
        payload = {**payload, "notification_id": str(notification.id)}

    if channel == NotificationChannel.EMAIL:
        try:
            message = EmailMultiAlternatives(subject=payload["title"], body=payload["body"], to=[user.email])
            message.attach_alternative(email_layout(payload["title"], payload["body"]), "text/html")
            message.send()
        except Exception as exc:
            raise self.retry(exc=exc, args=[payload]) from exc
        notification.sent_at = timezone.now()
    elif channel == NotificationChannel.SMS:
        from ussd.sms import send_sms

        if user.phone:
            send_sms(user.phone, payload["body"])
            notification.sent_at = timezone.now()
    elif channel == NotificationChannel.PUSH:
        logger.info("Canal PUSH non actif dans ce perimetre")
    if notification.sent_at:
        notification.save(update_fields=["sent_at"])


@shared_task(bind=True, max_retries=5, retry_backoff=5, retry_backoff_max=600, acks_late=True)
def send_external_email(self, payload: dict) -> None:
    """E-mail a une adresse sans compte (invitation a rejoindre la plateforme) : aucune notification in-app."""
    try:
        message = EmailMultiAlternatives(subject=payload["title"], body=payload["body"], to=[payload["email"]])
        message.attach_alternative(email_layout(payload["title"], payload["body"]), "text/html")
        message.send()
    except Exception as exc:
        raise self.retry(exc=exc, args=[payload]) from exc
