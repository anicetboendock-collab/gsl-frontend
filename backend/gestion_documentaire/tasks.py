"""Tâches périodiques du module Documents (idempotentes : un passage manqué est rattrapé au suivant)."""

from celery import shared_task


@shared_task
def alertes_revision() -> int:
    """Alerte au propriétaire et au Secrétariat Général 30 jours avant la date de révision (chapitre 9)."""
    from gestion_documentaire.notifications import alertes_revision as run

    return run()


@shared_task
def relances_lecture() -> int:
    """Relance unique des accusés de lecture attendus depuis sept jours (chapitre 10)."""
    from gestion_documentaire.notifications import relances_lecture as run

    return run()
