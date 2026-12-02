"""
Alertes du suivi du Parcours MPME (tache periodique, `config/celery.py`) :

- attestation a renouveler : Attestation GCL expirant dans les 90 jours (ou expiree et non
  renouvelee) : responsables du suivi et MPME titulaire ;
- MPME inactive : aucune activite depuis 180 jours : responsables du suivi ;
- plan de mise a niveau en retard : action non realisee apres son echeance : responsables du suivi
  et MPME.

Idempotente : chaque alerte est journalisee par parcours, type et cle (`AlertLog` : attestation,
date de derniere activite, action et echeance) ; une alerte deja envoyee ne l'est plus, une
nouvelle echeance ou une nouvelle periode d'inactivite en declenche une nouvelle.
"""

import logging

from celery import shared_task
from django.db import IntegrityError, transaction

from core.enums import NotificationType
from pme_followup import services
from pme_followup.models import AlertKind, AlertLog

logger = logging.getLogger("pme_followup")

# Alertes adressees aussi au dirigeant de la MPME.
OWNER_ALERTS = {AlertKind.ATTESTATION_A_RENOUVELER, AlertKind.PLAN_EN_RETARD}
TITLES = {
    AlertKind.ATTESTATION_A_RENOUVELER: "Attestation GCL à renouveler",
    AlertKind.PME_INACTIVE: "MPME inactive",
    AlertKind.PLAN_EN_RETARD: "Plan de mise à niveau en retard",
}


def _log(journey, kind: str, key: str) -> bool:
    try:
        with transaction.atomic():
            AlertLog.objects.create(journey=journey, kind=kind, key=key[:120])
        return True
    except IntegrityError:  # deja envoyee (ou passage concurrent)
        return False


def run_alerts(day=None) -> dict:
    day = day or services.today()
    services.sync_journeys()
    sent = {kind: 0 for kind in AlertKind.values}
    officers = services.officer_ids()
    for journey in services.journeys_queryset():
        state = services.journey_state(journey, day)
        for alert in state.alerts():
            kind = alert["kind"]
            with transaction.atomic():
                fresh = [key for key in alert["keys"] if _log(journey, kind, key)]
                if not fresh:
                    continue
                recipients = list(officers)
                if kind in OWNER_ALERTS:
                    recipients.append(journey.entity.owner_id)
                services._notify(
                    recipients, NotificationType.DEADLINE_REMINDER, TITLES[kind], alert["message"], services._meta(journey, alert=kind)
                )
            sent[kind] += 1
    return sent


@shared_task
def send_alerts() -> dict:
    result = run_alerts()
    logger.info("Alertes du suivi du Parcours MPME envoyees", extra={"sent": result})
    return result
