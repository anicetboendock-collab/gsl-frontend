"""Recapitulatif e-mail des messages non lus (tache periodique, `config/celery.py`) : au plus un par heure et par conversation."""

from celery import shared_task

from messagerie import services


@shared_task
def send_unread_digests() -> int:
    return services.send_unread_digests()
