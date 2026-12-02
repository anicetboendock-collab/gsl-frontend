"""Recalcul par la plateforme (section 8) en tache de fond : LibreOffice peut prendre plusieurs secondes."""

from celery import shared_task


@shared_task(name="classeurs.recalculer_version", acks_late=True, soft_time_limit=300, time_limit=330)
def recalculer_version(version_id: str) -> str:
    from classeurs.services import executer_recalcul

    return executer_recalcul(version_id).statut
