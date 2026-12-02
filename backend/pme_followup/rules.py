"""
Regles du suivi-evaluation du Parcours MPME que le dossier v3.1 ne fixe pas : valeurs par defaut,
modifiables par reglage (`PME_FOLLOWUP_*` dans les settings) sans toucher au code, et toutes
« a valider par la direction de l'Incubateur » (docs/technical-guide, chapitre 13b).

Fixe par le dossier (Partie C, section 2 et page Parcours MPME) : bareme commun A >= 85,
B 60-84, C 35-59, D < 35 (lu dans `arbitrage.ThresholdSet`) ; Attestation GCL valable deux ans
avec un suivi annuel ; cloture des etapes diagnostic, mise a niveau et formation sur pieces ;
attestation soumise a la decision de l'Incubateur.
"""

import datetime

from django.conf import settings

# Duree de validite de l'Attestation GCL (fixee par le dossier : deux ans).
ATTESTATION_VALIDITY_YEARS = 2

# Alerte « attestation a renouveler » : 90 jours avant l'echeance (et apres, tant qu'elle n'est pas renouvelee).
DEFAULT_RENEWAL_WINDOW_DAYS = 90
# Alerte « MPME inactive » : aucune activite (action du suivi, diagnostic, piece deposee) depuis 180 jours.
DEFAULT_INACTIVITY_DAYS = 180
# Alerte « plan en retard » : action non realisee N jours apres son echeance (0 : des le lendemain).
DEFAULT_UPGRADE_GRACE_DAYS = 0
# « Une fois le niveau requis atteint » : classes du dernier diagnostic valide ouvrant l'Attestation GCL.
DEFAULT_ATTESTATION_CLASSES = ("A", "B")
# Dispositif finance lu dans le module financier (Partie E) pour le cout moyen d'accompagnement.
DEFAULT_FINANCE_DISPOSITIF = "PARCOURS_PME"


def renewal_window_days() -> int:
    return int(getattr(settings, "PME_FOLLOWUP_RENEWAL_WINDOW_DAYS", DEFAULT_RENEWAL_WINDOW_DAYS))


def inactivity_days() -> int:
    return int(getattr(settings, "PME_FOLLOWUP_INACTIVITY_DAYS", DEFAULT_INACTIVITY_DAYS))


def upgrade_grace_days() -> int:
    return int(getattr(settings, "PME_FOLLOWUP_UPGRADE_GRACE_DAYS", DEFAULT_UPGRADE_GRACE_DAYS))


def attestation_classes() -> tuple[str, ...]:
    return tuple(getattr(settings, "PME_FOLLOWUP_ATTESTATION_CLASSES", DEFAULT_ATTESTATION_CLASSES))


def finance_dispositif() -> str:
    return str(getattr(settings, "PME_FOLLOWUP_FINANCE_DISPOSITIF", DEFAULT_FINANCE_DISPOSITIF))


def add_years(day: datetime.date, years: int) -> datetime.date:
    try:
        return day.replace(year=day.year + years)
    except ValueError:  # 29 fevrier
        return day.replace(year=day.year + years, day=28)


# Rang des classes pour la progression moyenne (A = 4 ... D = 1 ; une grille disqualifiee compte comme D).
CLASS_RANK = {"A": 4, "B": 3, "C": 2, "D": 1, "DISQUALIFIE": 1}
CLASSES = ("A", "B", "C", "D")
