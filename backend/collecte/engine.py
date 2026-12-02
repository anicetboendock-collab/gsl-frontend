"""
Regles de recevabilite et calcul de l'IAC — fonctions pures (MoU tableau 12).

Un formulaire est accepte seulement s'il respecte toute la chaine de preuve ;
une campagne n'est recevable qu'au-dela du quorum (100 menages distincts sur
au moins 3 chefferies). L'IAC n'est calcule que sur une campagne recevable.

Calcul des notes par critere :
- chaque menage note chaque critere sur une echelle de Likert de 0 a 4 ;
  note du critere = moyenne des reponses / 4 × points maximum ;
- AC1.3 (perception generale) vient du sondage USSD, selon le bareme du
  classeur : >= 75 % d'opinions favorables → 6 pts, 50-74 % → 3 pts, < 50 % → 0.
"""
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal

from shapely.geometry import Point, shape

LIKERT_MAX = 4
USSD_CRITERION = "AC1.3"
USSD_BANDS = [(Decimal("75"), Decimal("6")), (Decimal("50"), Decimal("3")), (Decimal("0"), Decimal("0"))]


@dataclass(frozen=True)
class CampaignRules:
    polygon: dict
    chefferies: tuple[str, ...]
    min_households: int = 100
    min_chefferies: int = 3
    max_gps_accuracy_m: Decimal = Decimal("10")
    max_clock_skew: timedelta = timedelta(hours=24)
    min_photos: int = 2


@dataclass
class SubmissionCheck:
    accepted: bool
    reasons: list[str] = field(default_factory=list)


def point_in_campaign(rules: CampaignRules, latitude: Decimal, longitude: Decimal) -> bool:
    # GeoJSON : coordonnees [longitude, latitude]. `covers` accepte un point sur la limite.
    return shape(rules.polygon).covers(Point(float(longitude), float(latitude)))


def check_submission(
    rules: CampaignRules,
    *,
    latitude: Decimal,
    longitude: Decimal,
    accuracy_m: Decimal,
    device_captured_at: datetime,
    server_received_at: datetime,
    chefferie: str,
    photo_count: int,
    answers: dict,
    expected_refs: set[str],
    household_already_counted: bool,
    position_duplicate: bool = False,
    informed_consent: bool = True,
) -> SubmissionCheck:
    reasons: list[str] = []
    if not informed_consent:
        reasons.append("Consentement eclaire du menage non recueilli.")
    if Decimal(str(accuracy_m)) > rules.max_gps_accuracy_m:
        reasons.append(f"Precision GPS insuffisante ({accuracy_m} m > {rules.max_gps_accuracy_m} m).")
    if not point_in_campaign(rules, latitude, longitude):
        reasons.append("Position hors du perimetre de la concession ciblee.")
    if device_captured_at > server_received_at + timedelta(minutes=5):
        reasons.append("Heure du terminal posterieure a la reception : horodatage incoherent.")
    elif server_received_at - device_captured_at > rules.max_clock_skew:
        reasons.append("Ecart horaire entre saisie et reception au-dela du delai autorise.")
    if chefferie not in rules.chefferies:
        reasons.append("Chefferie non rattachee a la campagne.")
    if photo_count < rules.min_photos:
        reasons.append(f"Au moins {rules.min_photos} photos prises dans l'application sont requises.")
    missing = expected_refs - set(answers)
    if missing:
        reasons.append(f"Reponses manquantes : {', '.join(sorted(missing))}.")
    invalid = [ref for ref, value in answers.items() if not (isinstance(value, int) and 0 <= value <= LIKERT_MAX)]
    if invalid:
        reasons.append(f"Reponses hors echelle (0 a {LIKERT_MAX}) : {', '.join(sorted(invalid))}.")
    if household_already_counted:
        reasons.append("Menage deja enquete dans cette campagne : doublon ecarte.")
    elif position_duplicate:
        reasons.append("Formulaire deja accepte a la meme position dans cette chefferie : doublon ecarte.")
    return SubmissionCheck(accepted=not reasons, reasons=reasons)


EARTH_RADIUS_M = 6_371_000


def distance_m(lat1: Decimal, lon1: Decimal, lat2: Decimal, lon2: Decimal) -> float:
    """Distance haversine en metres."""
    from math import asin, cos, radians, sin, sqrt

    p1, p2 = radians(float(lat1)), radians(float(lat2))
    dp, dl = p2 - p1, radians(float(lon2) - float(lon1))
    h = sin(dp / 2) ** 2 + cos(p1) * cos(p2) * sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_M * asin(sqrt(h))


@dataclass
class Quorum:
    households: int
    chefferies: int
    reached: bool
    missing: list[str]


def quorum(accepted: list[tuple[str, str]], rules: CampaignRules) -> Quorum:
    """`accepted` : couples (identifiant menage, chefferie) des formulaires acceptes."""
    households = {h for h, _ in accepted}
    chefferies = {c for _, c in accepted}
    missing = []
    if len(households) < rules.min_households:
        missing.append(f"{rules.min_households - len(households)} menage(s) manquant(s)")
    if len(chefferies) < rules.min_chefferies:
        missing.append(f"{rules.min_chefferies - len(chefferies)} chefferie(s) manquante(s)")
    return Quorum(len(households), len(chefferies), not missing, missing)


def _q(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def ussd_points(favorable: int, total: int) -> tuple[Decimal, Decimal]:
    """(pourcentage favorable, points AC1.3) selon le bareme du classeur IAC."""
    if total == 0:
        return Decimal("0"), Decimal("0")
    percent = _q(Decimal(favorable) * 100 / Decimal(total))
    for floor, points in USSD_BANDS:
        if percent >= floor:
            return percent, points
    return percent, Decimal("0")


def iac_scores(
    criteria_max: dict[str, Decimal],
    household_answers: list[dict],
    ussd_favorable: int,
    ussd_total: int,
) -> dict[str, Decimal]:
    """Notes par critere IAC a partir des formulaires acceptes et du sondage USSD."""
    scores: dict[str, Decimal] = {}
    for ref, max_points in criteria_max.items():
        if ref == USSD_CRITERION:
            scores[ref] = ussd_points(ussd_favorable, ussd_total)[1]
            continue
        values = [a[ref] for a in household_answers if ref in a]
        if not values:
            scores[ref] = Decimal("0")
            continue
        mean = Decimal(sum(values)) / Decimal(len(values))
        scores[ref] = _q(mean / LIKERT_MAX * max_points)
    return scores
