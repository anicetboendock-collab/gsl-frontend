"""Alerte aux MPME inscrites lors de la première mise en ligne d'un appel de la rubrique B (une seule fois)."""

from celery import shared_task


@shared_task(acks_late=True)
def alerter_mpme(publication_id: str) -> int:
    from appels_offres.services import envoyer_alerte

    return envoyer_alerte(publication_id)
