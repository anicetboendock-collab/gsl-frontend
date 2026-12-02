"""
Rappels des echeances des livrables (tache periodique, `config/celery.py`).

- J-14 et J-3 (reglables : FOLLOWUP_REMINDER_DAYS) : rappel au boursier, encadreur en copie ;
- J+1 (FOLLOWUP_LATE_ALERT_DAYS) : alerte de retard au boursier, a l'encadreur, au tuteur industriel, au
  gestionnaire du dossier et au responsable du suivi du Memoire-projet (dossier v3.1), avec une relance
  automatique ajoutee au fil d'echanges du projet.

Idempotente : chaque rappel est journalise par livrable, type et echeance (`ReminderLog`) ; un
passage manque est rattrape au suivant (fenetre et non jour exact), et une nouvelle echeance
(correction demandee) redeclenche ses propres rappels.
"""

import logging

from celery import shared_task
from django.db import IntegrityError, transaction

from core.enums import NotificationType
from followup import officer, outcomes, rules, services
from followup.models import Deliverable, ReminderLog

logger = logging.getLogger("followup")


def _already(deliverable: Deliverable, kind: str) -> bool:
    return ReminderLog.objects.filter(deliverable=deliverable, kind=kind, due_date=deliverable.due_date).exists()


def _log(deliverable: Deliverable, kind: str) -> bool:
    try:
        with transaction.atomic():
            ReminderLog.objects.create(deliverable=deliverable, kind=kind, due_date=deliverable.due_date)
        return True
    except IntegrityError:  # passage concurrent
        return False


def run_reminders(day=None) -> dict:
    day = day or services.today()
    sent = {"reminders": 0, "late": 0}
    windows = rules.reminder_days()
    late_after = rules.late_alert_days()
    rows = Deliverable.objects.select_related("follow_up__scholar", "follow_up__supervisor", "follow_up__funder_company").filter(
        follow_up__status__in=services.ACTIVE, status__in=services.LATE_STATUSES
    )
    for deliverable in rows:
        follow_up = deliverable.follow_up
        delta = (deliverable.due_date - day).days
        due = services._date_fr(deliverable.due_date)
        meta = services._meta(follow_up, deliverable)
        if delta < 0:
            if -delta < late_after or _already(deliverable, "LATE"):
                continue
            with transaction.atomic():
                if not _log(deliverable, "LATE"):
                    continue
                body = (
                    f"« {deliverable.title} » du projet « {follow_up.project_title} » ({follow_up.scholar.full_name}) était attendu "
                    f"le {due} et n'a pas été déposé."
                )
                services._notify([follow_up.scholar_id], NotificationType.DELIVERABLE_LATE, "Livrable en retard", body, meta)
                services._notify(
                    [
                        follow_up.supervisor_id,
                        *services.funder_side_ids(follow_up),
                        *services.manager_ids(follow_up),
                        *outcomes.officer_ids(follow_up),
                    ],
                    NotificationType.DELIVERABLE_LATE,
                    "Livrable en retard",
                    body,
                    meta,
                )
                officer.system_reminder(
                    follow_up,
                    f"Relance automatique : « {deliverable.title} » était attendu le {due} selon le calendrier de la convention. "
                    "Merci de le déposer au plus vite ou d'indiquer ici la nouvelle date prévue.",
                )
            sent["late"] += 1
            continue
        # Plus petite fenetre atteinte (J-3 avant J-14) : un seul rappel par fenetre et par echeance.
        reached = [w for w in windows if delta <= w]
        if not reached:
            continue
        window = min(reached)
        kind = f"J-{window}"
        if _already(deliverable, kind):
            continue
        with transaction.atomic():
            if not _log(deliverable, kind):
                continue
            days = "aujourd'hui" if delta == 0 else f"dans {delta} jour{'s' if delta > 1 else ''}"
            services._notify(
                [follow_up.scholar_id],
                NotificationType.DELIVERABLE_REMINDER,
                f"Échéance proche : {deliverable.title}",
                f"Votre livrable « {deliverable.title} » est attendu le {due} ({days}). Déposez-le depuis « Mon projet et ma bourse ».",
                meta,
            )
            services._notify(
                [follow_up.supervisor_id],
                NotificationType.DELIVERABLE_REMINDER,
                f"Échéance proche : {deliverable.title} ({follow_up.scholar.full_name})",
                f"Copie : « {deliverable.title} » de {follow_up.scholar.full_name} est attendu le {due} ({days}).",
                meta,
            )
        sent["reminders"] += 1
    return sent


@shared_task
def send_due_reminders() -> dict:
    result = run_reminders()
    logger.info("Rappels des livrables envoyes", extra=result)
    return result
