"""Taches Celery periodiques du KYU (planification : config/celery.py, `celery -A config beat`)."""

from celery import shared_task

from kyu import review, system


@shared_task(name="kyu.tasks.expire_locks")
def expire_locks() -> int:
    return review.expire_locks()


@shared_task(name="kyu.tasks.watch_sla")
def watch_sla() -> dict:
    return system.watch_sla()


@shared_task(name="kyu.tasks.watch_complements")
def watch_complements() -> dict:
    return system.watch_complements()


@shared_task(name="kyu.tasks.watch_drafts")
def watch_drafts() -> dict:
    return system.watch_drafts()


@shared_task(name="kyu.tasks.retention_purge")
def retention_purge() -> dict:
    return system.retention_purge()
