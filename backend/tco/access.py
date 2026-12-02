"""
Perimetre de lecture des dossiers TCO (anti-BOLA).

- Le porteur voit ses dossiers.
- Le Jury Special (`tco:review`) et l'administration (`tco:read-all`) voient les
  dossiers soumis, en correction ou acceptes, jamais un brouillon qui n'a pas ete soumis.
- L'encadrement (`tco:read-supervised`) voit les dossiers rattaches a une candidature
  dont il est l'encadreur accepte, ou membre du centre de recherche accepte.
- Un donneur d'ordre voit l'argumentaire d'une MPME que celle-ci lui a explicitement partage
  (`TcoShare` non revoque), en lecture et commentaire.
"""

import logging

from django.apps import apps
from django.db import transaction
from django.db.models import Q

from core.permissions import AuthContext
from tco.models import DossierStatus, TcoDossier

logger = logging.getLogger("tco")

REVIEWABLE = [DossierStatus.SUBMITTED, DossierStatus.CHANGES_REQUESTED, DossierStatus.ACCEPTED]


def supervised_dossier_ids(auth: AuthContext) -> set:
    """
    Identifiants des dossiers TCO que l'appelant suit en tant qu'encadreur ou centre de recherche.

    Un dossier est suivi lorsqu'il est rattache (`TcoDossier.application`) a une candidature
    portant un accord `applications.ApplicationEndorsement` au statut ACCEPTED :
    - de type SUPERVISOR dont `user` est l'appelant ;
    - ou de type RESEARCH_CENTER dont le `research_center` compte l'appelant parmi ses
      membres (`research.ResearchCenterMember(center, user)`).
    Exige la permission `tco:read-supervised`. Si ces modeles ne sont pas (encore)
    installes, l'ensemble est vide : aucun acces n'est accorde par defaut.
    """
    if not auth.has("tco:read-supervised"):
        return set()
    try:
        endorsement = apps.get_model("applications", "ApplicationEndorsement")
        member = apps.get_model("research", "ResearchCenterMember")
    except LookupError:
        return set()
    try:
        with transaction.atomic():
            centers = member.objects.filter(user_id=auth.user_id).values("center_id")
            application_ids = (
                endorsement.objects.filter(status="ACCEPTED")
                .filter(Q(kind="SUPERVISOR", user_id=auth.user_id) | Q(kind="RESEARCH_CENTER", research_center_id__in=centers))
                .values("application_id")
            )
            return set(TcoDossier.objects.filter(application_id__in=application_ids).values_list("id", flat=True))
    except Exception:  # schema en cours d'evolution (champ renomme...) : on refuse plutot que d'echouer
        logger.exception("Perimetre d'encadrement TCO indisponible")
        return set()


def is_shared_with(auth: AuthContext, dossier) -> bool:
    """Dossier partage explicitement par son porteur avec l'appelant (partage non revoque)."""
    from tco.models import TcoShare

    return TcoShare.objects.filter(dossier_id=dossier.id, recipient_id=auth.user_id, revoked_at__isnull=True).exists()


def can_view(auth: AuthContext, dossier) -> bool:
    if str(dossier.owner_id) == auth.user_id:
        return True
    if dossier.status in REVIEWABLE and (auth.has("tco:review") or auth.has("tco:read-all")):
        return True
    if is_shared_with(auth, dossier):
        return True
    return dossier.id in supervised_dossier_ids(auth)


def is_supervisor_of(auth: AuthContext, dossier) -> bool:
    return dossier.id in supervised_dossier_ids(auth)
