"""
Regles du suivi des boursiers que le dossier des contenus ne fixe pas : valeurs par defaut,
modifiables par reglage (`FOLLOWUP_*` dans les settings) sans toucher au code, et toutes
« a valider par la direction du Programme » (docs/technical-guide, chapitre suivi des boursiers).

Fixe par le dossier (B5 p. 34, modele D1 §7-8) : livrables minimaux (rapport a mi-parcours,
memoire ou chapitre de these, livrable technique pour l'entreprise), duree type de six mois,
montant de la bourse variable selon le sujet et arrete dans la convention tripartite.
"""

import datetime
from dataclasses import dataclass
from decimal import ROUND_DOWN, Decimal

from django.conf import settings

from followup.models import DeliverableType


@dataclass(frozen=True)
class PlannedDeliverable:
    type: str
    title: str
    expected_content: str
    # Echeance en mois apres le debut du projet.
    month: int
    # Part de la bourse en pourcentage (proposition, ajustee par l'administration).
    share: int


# Plan par defaut : les livrables minimaux du modele D1 §8, precedes du plan de recherche valide.
DEFAULT_PLAN = (
    PlannedDeliverable(
        DeliverableType.PLAN_RECHERCHE,
        "Plan de recherche validé",
        "Plan de recherche (modèle D1) validé par l'étudiant-chercheur, le directeur de mémoire et le tuteur industriel.",
        1,
        25,
    ),
    PlannedDeliverable(
        DeliverableType.RAPPORT_MI_PARCOURS,
        "Rapport à mi-parcours",
        "État d'avancement au regard de l'objectif technique et des indicateurs, résultats intermédiaires, suite des travaux.",
        3,
        25,
    ),
    PlannedDeliverable(
        DeliverableType.MEMOIRE,
        "Mémoire ou chapitre de thèse",
        "Version finale du mémoire (ou du chapitre de thèse) issu du projet.",
        6,
        25,
    ),
    PlannedDeliverable(
        DeliverableType.LIVRABLE_TECHNIQUE,
        "Livrable technique pour l'entreprise",
        "Prototype, protocole, modèle ou plan d'optimisation remis à l'entreprise, avec sa notice.",
        6,
        25,
    ),
)

# Duree type du projet (D1 §7 : six mois, renouvelable une fois).
DEFAULT_DURATION_MONTHS = 6

# Rappels : J-14 et J-3 avant l'echeance au boursier (encadreur en copie), alerte de retard a J+1
# au boursier, a l'encadreur et a l'administration.
DEFAULT_REMINDER_DAYS = (14, 3)
DEFAULT_LATE_ALERT_DAYS = 1


def reminder_days() -> tuple[int, ...]:
    return tuple(sorted(getattr(settings, "FOLLOWUP_REMINDER_DAYS", DEFAULT_REMINDER_DAYS), reverse=True))


def late_alert_days() -> int:
    return int(getattr(settings, "FOLLOWUP_LATE_ALERT_DAYS", DEFAULT_LATE_ALERT_DAYS))


def default_plan() -> tuple[PlannedDeliverable, ...]:
    return getattr(settings, "FOLLOWUP_DEFAULT_PLAN", DEFAULT_PLAN)


def add_months(day: datetime.date, months: int) -> datetime.date:
    month = day.month - 1 + months
    year = day.year + month // 12
    month = month % 12 + 1
    for candidate in (day.day, 30, 29, 28):
        try:
            return day.replace(year=year, month=month, day=candidate)
        except ValueError:
            continue
    return day  # pragma: no cover - 28 existe toujours


def split_amount(total: Decimal, shares: list[int]) -> list[Decimal]:
    """Repartit `total` selon des pourcentages, au centime pres ; l'arrondi va a la derniere tranche."""
    total = Decimal(total or 0)
    if not shares:
        return []
    weight = sum(shares) or 1
    parts = [(total * share / weight).quantize(Decimal("0.01"), rounding=ROUND_DOWN) for share in shares[:-1]]
    parts.append(total - sum(parts, Decimal("0")))
    return parts


def expected_opinion_roles(follow_up) -> list[str]:
    """
    Validations attendues avant le controle de conformite du responsable du suivi (dossier v3.1) :
    le directeur de memoire (s'il est connu) et, si la convention le prevoit
    (`tutor_validation_required`), le tuteur industriel. L'avis du laboratoire d'accueil reste
    facultatif. Une tranche n'est payable qu'une fois ces validations donnees (followup.services).
    """
    roles = []
    if follow_up.supervisor_id:
        roles.append("ENCADREUR")
    if follow_up.tutor_validation_required:
        roles.append("TUTEUR")
    return roles
