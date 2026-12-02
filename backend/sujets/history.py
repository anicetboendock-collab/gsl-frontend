"""Historique des sujets (ajout seul) : une ligne par evenement, avec l'auteur, la date et la version du cahier."""

from __future__ import annotations

from sujets.models import Sujet, SujetHistorique


def record(
    sujet: Sujet,
    *,
    evenement: str,
    acteur_id=None,
    motif: str = "",
    de_statut: str = "",
    de_phase: str = "",
    version=None,
    details: dict | None = None,
) -> SujetHistorique:
    """Etat APRES l'evenement lu sur `sujet` ; `de_*` : etat avant (vide a la creation)."""
    return SujetHistorique.objects.create(
        sujet=sujet,
        evenement=evenement,
        de_statut=de_statut,
        vers_statut=sujet.statut,
        de_phase=de_phase,
        vers_phase=sujet.phase,
        publie=sujet.publie,
        version=version if version is not None else sujet.version_courante,
        acteur_id=acteur_id,
        motif=motif,
        details=details or {},
    )
