"""
Calcul des dates des rendez-vous (specification §9) : dernier jour de culte du mois selon la tradition,
levee de fonds le dernier jour de culte de mars, juin, septembre et decembre, cloture des soumissions
`delai_cloture_jours` avant. Sabbat avec `sabbat_horaire = DIMANCHE` : session et collecte reportees au
lendemain (aucune collecte pendant les heures du sabbat).

Fuseau de reference : Africa/Kinshasa (Africa/Lubumbashi pour les Eglises de l'Est, champ `fuseau_horaire`).
"""

import calendar as _cal
import datetime
from zoneinfo import ZoneInfo

from django.utils import timezone

from dcl import params
from dcl.enums import JOUR_CULTE, SabbatHoraire, Tradition, TypeDimanche

KINSHASA = ZoneInfo("Africa/Kinshasa")
# Heures du sabbat (approximation equatoriale, du vendredi au samedi au coucher du soleil, heure locale).
SABBAT_DEBUT = datetime.time(18, 0)
SABBAT_FIN = datetime.time(18, 45)


def today() -> datetime.date:
    return timezone.now().astimezone(KINSHASA).date()


def dernier_jour(annee: int, mois: int, jour_iso: int) -> datetime.date:
    d = datetime.date(annee, mois, _cal.monthrange(annee, mois)[1])
    while d.isoweekday() != jour_iso:
        d -= datetime.timedelta(days=1)
    return d


def report_sabbat(tradition: str) -> bool:
    return tradition == Tradition.ADVENTISTE_SABBAT and params.get("sabbat_horaire") == SabbatHoraire.DIMANCHE


def rendez_vous_mensuel(annee: int, mois: int, tradition: str) -> datetime.date:
    d = dernier_jour(annee, mois, JOUR_CULTE[Tradition(tradition)])
    return d + datetime.timedelta(days=1) if report_sabbat(tradition) else d


# Dates arretees par la procedure de la levee de fonds pour 2027 (note GCL-SITE-2026-11-COR, 4.3, tableau « Les levees
# de fonds 2027 » ; cahier des charges F6 : « dont la levee de decembre avancee ») : elles priment sur la regle du
# dernier jour de culte du trimestre. La levee de decembre est avancee (fetes de fin d'annee).
LEVEES_FIXEES: dict[tuple[int, int], dict[str, datetime.date]] = {
    trimestre: {"CHRETIEN_DIMANCHE": dim, "MUSULMAN_VENDREDI": ven, "ADVENTISTE_SABBAT": sab}
    for trimestre, dim, ven, sab in (
        ((2027, 1), datetime.date(2027, 3, 28), datetime.date(2027, 3, 26), datetime.date(2027, 3, 27)),
        ((2027, 2), datetime.date(2027, 6, 27), datetime.date(2027, 6, 25), datetime.date(2027, 6, 26)),
        ((2027, 3), datetime.date(2027, 9, 26), datetime.date(2027, 9, 24), datetime.date(2027, 9, 25)),
        ((2027, 4), datetime.date(2027, 12, 19), datetime.date(2027, 12, 17), datetime.date(2027, 12, 18)),
    )
}


def levee_fonds(annee: int, trimestre: int, tradition: str) -> datetime.date:
    fixee = LEVEES_FIXEES.get((annee, trimestre), {}).get(str(tradition))
    d = fixee or dernier_jour(annee, 3 * trimestre, JOUR_CULTE[Tradition(tradition)])
    return d + datetime.timedelta(days=1) if report_sabbat(tradition) else d


def cloture_soumissions(annee: int, trimestre: int, tradition: str) -> datetime.date:
    return levee_fonds(annee, trimestre, tradition) - datetime.timedelta(days=params.get("delai_cloture_jours"))


def code_trimestre(annee: int, trimestre: int) -> str:
    return f"{annee}T{trimestre}"


def parse_trimestre(code: str) -> tuple[int, int]:
    annee, _, t = code.partition("T")
    return int(annee), int(t)


def _quarters_from(day: datetime.date):
    annee, trimestre = day.year, (day.month - 1) // 3 + 1
    while True:
        yield annee, trimestre
        trimestre += 1
        if trimestre == 5:
            annee, trimestre = annee + 1, 1


def trimestre_eligible(tradition: str, day: datetime.date) -> str:
    """Premier trimestre dont la cloture des soumissions n'est pas passee au jour `day`."""
    for annee, trimestre in _quarters_from(day):
        if cloture_soumissions(annee, trimestre, tradition) >= day:
            return code_trimestre(annee, trimestre)
    raise AssertionError("unreachable")


def prochaine_levee(tradition: str, day: datetime.date | None = None) -> dict:
    day = day or today()
    for annee, trimestre in _quarters_from(day):
        date = levee_fonds(annee, trimestre, tradition)
        if date >= day:
            return {
                "date": date,
                "trimestre": code_trimestre(annee, trimestre),
                "cloture_soumissions": cloture_soumissions(annee, trimestre, tradition),
            }
    raise AssertionError("unreachable")


def prochain_mensuel(tradition: str, day: datetime.date | None = None) -> datetime.date:
    day = day or today()
    annee, mois = day.year, day.month
    while True:
        date = rendez_vous_mensuel(annee, mois, tradition)
        if date >= day:
            return date
        mois += 1
        if mois == 13:
            annee, mois = annee + 1, 1


def date_planifiee(annee: int, mois: int, tradition: str, type_: str) -> datetime.date:
    if type_ == TypeDimanche.LEVEE_FONDS:
        return levee_fonds(annee, mois // 3, tradition)
    return rendez_vous_mensuel(annee, mois, tradition)


def pendant_sabbat(moment: datetime.datetime | None = None) -> bool:
    """Heures du sabbat (vendredi soir -> samedi soir, heure de Kinshasa) : aucune notification de collecte ni d'inscription."""
    local = (moment or timezone.now()).astimezone(KINSHASA)
    if local.isoweekday() == 5:
        return local.time() >= SABBAT_DEBUT
    if local.isoweekday() == 6:
        return local.time() < SABBAT_FIN
    return False


def calendrier_annuel(tradition: str, annee: int) -> list[dict]:
    """Dates calculees de l'annee : 12 rendez-vous mensuels et 4 levees de fonds."""
    rows = []
    for mois in range(1, 13):
        rows.append({"date": rendez_vous_mensuel(annee, mois, tradition), "type": TypeDimanche.MENSUEL.value, "mois": mois, "trimestre": ""})
        if mois % 3 == 0:
            t = mois // 3
            rows.append(
                {
                    "date": levee_fonds(annee, t, tradition),
                    "type": TypeDimanche.LEVEE_FONDS.value,
                    "mois": mois,
                    "trimestre": code_trimestre(annee, t),
                    "cloture_soumissions": cloture_soumissions(annee, t, tradition),
                }
            )
    return rows
