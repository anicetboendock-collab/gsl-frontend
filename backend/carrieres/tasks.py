"""
Conservation des candidatures (note GCL-SITE-2026-11-CAR) : CV, lettres et résumés supprimés douze mois après le dépôt,
sauf nouvel accord du candidat ; données personnelles anonymisées au même moment. Quotidienne (config/celery.py),
idempotente : un passage manqué est rattrapé au suivant.
"""

import logging

from celery import shared_task

logger = logging.getLogger("carrieres")


@shared_task
def retention_purge() -> int:
    from carrieres.services import purge_expired

    count = purge_expired()
    logger.info("Purge de conservation des candidatures", extra={"count": count})
    return count
