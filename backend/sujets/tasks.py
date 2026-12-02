"""
Taches periodiques du Lot 3a (module Sujets), planifiees dans `config/celery.py` ; toutes idempotentes et sans effet
tant que `SUJETS_ENABLED` est faux.

- `signaler_sujets_sans_reponse` : sujets « à valider » au terme du delai de consultation : comite prevenu (doc 2 §8).
- `surveiller_plafond` : part « validés par le Programme » a 18 % ou plus : coordonnateur prevenu (doc 2 §8).
- `rappeler_dates_limites` : rappel J-7 avant la date limite des candidatures aux comptes qui suivent le sujet ou s'y
  sont declares capables et n'ont pas encore candidate (une fois par engagement).
- `rapprocher` : rattrapage des evenements manques (proposition d'engagement des sujets valides, etats Porté,
  En cours, Soutenu depuis le suivi et le Jury Special).
"""

from __future__ import annotations

import datetime
import logging

from celery import shared_task
from django.conf import settings
from django.utils import timezone

logger = logging.getLogger("sujets")
DEFAULT_RAPPEL_JOURS = 7


@shared_task
def signaler_sujets_sans_reponse() -> int:
    from sujets import access, comite

    return comite.signaler_echus() if access.enabled() else 0


@shared_task
def surveiller_plafond() -> bool:
    from sujets import access, comite

    return comite.verifier_alerte() if access.enabled() else False


def rappels(day: datetime.date | None = None) -> int:
    from applications.models import Application
    from core.enums import NotificationChannel, NotificationType
    from notifications.services import enqueue_notification
    from sujets.capacite import date_fr, titre
    from sujets.models import ApportEngagement, EngagementStatut, ManifestationCapacite, SuiviSujet, SujetStatut

    day = day or timezone.localdate()
    horizon = day + datetime.timedelta(days=int(getattr(settings, "SUJETS_RAPPEL_CANDIDATURE_JOURS", DEFAULT_RAPPEL_JOURS)))
    rows = ApportEngagement.objects.select_related("sujet__version_courante").filter(
        statut=EngagementStatut.CONFIRME,
        sujet__statut=SujetStatut.OUVERT,
        rappel_envoye_le__isnull=True,
        date_limite_candidature__gte=day,
        date_limite_candidature__lte=horizon,
    )
    sent = 0
    for e in rows:
        sujet = e.sujet
        users = set(SuiviSujet.objects.filter(sujet=sujet).values_list("user_id", flat=True))
        users |= set(ManifestationCapacite.objects.filter(sujet=sujet, statut="ACTIVE").values_list("user_id", flat=True))
        users -= set(Application.objects.filter(sujet=sujet).exclude(status="DRAFT").values_list("user_id", flat=True))
        body = (
            f"Le sujet {sujet.code} : {titre(sujet)} est financé et ouvert. Les candidatures sont reçues jusqu'au "
            f"{date_fr(e.date_limite_candidature)}."
        )
        for user_id in users:
            enqueue_notification(
                user_id=user_id,
                type=NotificationType.SUJET_OUVERT,
                channel=NotificationChannel.EMAIL,
                title=f"Date limite des candidatures : {sujet.code}",
                body=body,
                metadata={"kind": "sujet_rappel_date_limite", "sujet": sujet.code},
            )
            sent += 1
        ApportEngagement.objects.filter(id=e.id).update(rappel_envoye_le=timezone.now())
    return sent


@shared_task
def rappeler_dates_limites() -> int:
    from sujets import access

    return rappels() if access.enabled() else 0


def rapprochement() -> dict:
    from sujets import apport, sync_followup
    from sujets.models import EngagementStatut, Sujet, SujetStatut

    proposes = 0
    sans_engagement = Sujet.objects.filter(statut__in=[SujetStatut.VALIDE, SujetStatut.VALIDE_PROGRAMME]).exclude(
        engagements_apport__statut__in=[EngagementStatut.PROPOSE, EngagementStatut.EN_FILE, EngagementStatut.CONFIRME]
    )
    for code in sans_engagement.values_list("code", flat=True):
        try:
            if apport.proposer(code):
                proposes += 1
        except Exception:  # noqa: BLE001 - un sujet en erreur ne bloque pas les autres
            logger.exception("sujets.rapprocher.proposition", extra={"sujet": code})
    return {"proposes": proposes, "suivis": sync_followup.rapprocher_tous()}


@shared_task
def rapprocher() -> dict:
    from sujets import access

    return rapprochement() if access.enabled() else {}
