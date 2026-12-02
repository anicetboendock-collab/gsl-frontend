"""Accuse de reception par SMS au telephone declare dans la candidature (le courriel passe par `notifications`)."""

import logging

from celery import shared_task

logger = logging.getLogger("elle_fournit")


@shared_task(bind=True, max_retries=5, retry_backoff=5, retry_backoff_max=600, acks_late=True)
def send_ack_sms(self, phone: str, text: str) -> None:
    from ussd.sms import send_sms

    try:
        send_sms(phone, text)
    except Exception as exc:  # agregateur indisponible : nouvel essai, sans le numero dans les journaux
        logger.warning("Accuse de reception SMS Elle Fournit : echec d'envoi, nouvel essai")
        raise self.retry(exc=exc) from exc
