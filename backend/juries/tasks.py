"""
Rappels du module des jurys (tache periodique, `config/celery.py`).

- accuse de reception : convocation non accusee apres JURY_ACK_REMINDER_HOURS (48 h), session a venir ;
- conflits d'interets : declaration incomplete a JURY_COI_REMINDER_DAYS (3 jours) de la session ou moins ;
- certification : echeance depassee sans certification close, rappel aux responsables des jurys.

Idempotente : chaque rappel est journalise (`ReminderLog`, par objet et par cle : numero de convocation,
date de la session, echeance de la certification) ; un passage manque est rattrape au suivant.
"""

import datetime
import logging

from celery import shared_task
from django.db import IntegrityError, transaction
from django.utils import timezone

from core.enums import NotificationType
from juries import access, rules, services
from juries.models import Certification, Convocation, JurySession, ReminderLog, SessionStatus

logger = logging.getLogger("juries")
OPEN = (SessionStatus.CONVOQUEE, SessionStatus.EN_EVALUATION)


def _log(kind: str, object_id, key: str) -> bool:
    try:
        with transaction.atomic():
            ReminderLog.objects.create(kind=kind, object_id=object_id, key=key)
        return True
    except IntegrityError:  # deja envoye (ou passage concurrent)
        return False


def run_reminders(now: datetime.datetime | None = None) -> dict:
    now = now or timezone.now()
    sent = {"acknowledgements": 0, "conflicts": 0, "certifications": 0}
    ack_before = now - datetime.timedelta(hours=rules.reminder_ack_hours())
    convocations = Convocation.objects.select_related("member__user", "session").filter(
        session__status__in=OPEN, session__scheduled_at__gt=now, member__withdrawn_at__isnull=True, sent_at__lte=ack_before
    )
    for convocation in convocations:
        member, session = convocation.member, convocation.session
        if access.latest_convocation(member).id != convocation.id or hasattr(convocation, "acknowledgement"):
            continue
        with transaction.atomic():
            if not _log("ACK", convocation.id, str(convocation.number)):
                continue
            services._notify(
                [member.user_id],
                NotificationType.DEADLINE_REMINDER,
                "Convocation en attente d'accusé de réception",
                f"Merci d'accuser réception de votre convocation à la session « {session.title} » du {services._when(session.scheduled_at)}.",
                services._meta(session),
            )
            sent["acknowledgements"] += 1
    horizon = now + datetime.timedelta(days=rules.reminder_coi_days())
    for session in JurySession.objects.filter(status__in=OPEN, scheduled_at__gt=now, scheduled_at__lte=horizon):
        dossiers = list(session.dossiers.all())
        for member in services.active_members(session):
            if not member.convocations.exists():
                continue
            covered = access.covered_dossier_ids(member, dossiers)
            if all(d.id in covered for d in dossiers):
                continue
            with transaction.atomic():
                if not _log("COI", member.id, session.scheduled_at.isoformat()):
                    continue
                services._notify(
                    [member.user_id],
                    NotificationType.DEADLINE_REMINDER,
                    "Déclaration de conflit d'intérêts attendue",
                    f"La session « {session.title} » se tient le {services._when(session.scheduled_at)} : déclarez vos éventuels "
                    "conflits d'intérêts pour accéder aux dossiers.",
                    services._meta(session),
                )
                sent["conflicts"] += 1
    day = timezone.localdate(now)
    overdue = Certification.objects.select_related("session").filter(due_date__lt=day).exclude(status__in=services.FINAL_CERTIFICATION)
    for certification in overdue:
        with transaction.atomic():
            if not _log("CERTIFICATION", certification.id, certification.due_date.isoformat()):
                continue
            session = certification.session
            services._notify(
                services.officer_ids(),
                NotificationType.DEADLINE_REMINDER,
                "Certification des résultats en retard",
                f"La certification des résultats de la session « {session.title} » ({session.reference}) par "
                f"{certification.firm} était attendue le {certification.due_date.strftime('%d/%m/%Y')}.",
                services._meta(session),
            )
            sent["certifications"] += 1
    return sent


@shared_task
def send_reminders() -> dict:
    sent = run_reminders()
    logger.info("Rappels des jurys envoyes", extra=sent)
    return sent
