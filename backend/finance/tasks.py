"""
Taches du module financier. Synchronisation et concordance quotidiennes (beat), transmission
immediate des operations validees. Aucune tache de purge : conservation d'au moins dix ans.
"""

import logging

from celery import shared_task

logger = logging.getLogger("finance")


@shared_task(name="finance.tasks.push_operation", autoretry_for=(ConnectionError,), retry_backoff=True, max_retries=5)
def push_operation(object_type: str, object_id: str) -> str:
    from finance.sync import push_operation as push

    return push(object_type, object_id).status


@shared_task(name="finance.tasks.daily_sync")
def daily_sync() -> str:
    from finance.sync import run_sync

    return run_sync(trigger="SCHEDULED").status


@shared_task(name="finance.tasks.daily_concordance")
def daily_concordance() -> str:
    from finance.sync import run_concordance

    return run_concordance().status
