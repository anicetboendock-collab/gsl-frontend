"""
Suivi-evaluation consolide de l'Incubateur (dossier v3.1, Partie C, section 3, et Partie E, section 5).

Cadre de resultats : indicateurs consolides du Memoire-projet (`followup.indicators`), du Parcours MPME
(`pme_followup.indicators`, s'il est disponible) et des bootcamps (sessions du Bootcamp industriel
NMVF et orientations vers le Bootcamp de renforcement decidees par le Jury Special), compares aux
cibles de la periode (`ResultTarget`, `me:configure`). Valeurs cumulees a la date du calcul.

Rapprochement des resultats et des depenses (cout par resultat) : montants decaisses par dispositif,
lus dans le module financier (`finance.services.dispositif_spending`, Partie E) lorsqu'il est
disponible ; a defaut, le cadre de resultats reste affiche et le cout par resultat est signale
« donnees financieres non encore disponibles ». Agrege : aucune donnee personnelle.
"""

import logging
from decimal import ROUND_HALF_UP, Decimal

from django.utils import timezone

from core.serialization import to_json_value
from juries.models import CertificationStatus, Decision, DecisionOutcome, JurySession, ResultTarget, SessionDossier, SessionKind, SessionStatus

logger = logging.getLogger("juries")

MEMOIRE, PME, BOOTCAMP, JURYS = "MEMOIRE_PROJET", "PARCOURS_PME", "BOOTCAMP", "JURYS"
DISPOSITIF_LABELS = {MEMOIRE: "Mémoire-projet d'entreprise", PME: "Parcours MPME", BOOTCAMP: "Bootcamps", JURYS: "Jurys du Programme"}
FINANCE_UNAVAILABLE = "Données financières non encore disponibles"
PME_UNAVAILABLE = "Indicateurs du Parcours MPME non encore disponibles"

# (code, libelle, dispositif)
INDICATORS = (
    ("MP_PROJETS", "Projets de recherche suivis", MEMOIRE),
    ("MP_LIVRABLES_VALIDES", "Livrables validés", MEMOIRE),
    ("MP_ENTREPRISES_CREEES", "Entreprises créées", MEMOIRE),
    ("MP_EMBAUCHES", "Embauches", MEMOIRE),
    ("MP_ORIENTATIONS_BOOTCAMP", "Orientations vers le Bootcamp de renforcement", MEMOIRE),
    ("PME_ACCOMPAGNEES", "MPME accompagnées", PME),
    ("PME_ATTESTEES", "MPME attestées", PME),
    ("PME_REFERENCEES", "MPME référencées", PME),
    ("PME_CONTRATS", "Contrats de sous-traitance signés", PME),
    ("PME_EMPLOIS", "Emplois déclarés", PME),
    ("BC_SESSIONS", "Sessions de jury du Bootcamp NMVF tenues", BOOTCAMP),
    ("BC_PARTICIPANTS", "Participants évalués au Bootcamp NMVF", BOOTCAMP),
    ("BC_ADMIS", "Participants admis au Bootcamp NMVF", BOOTCAMP),
    ("JURY_SESSIONS_TENUES", "Sessions de jury tenues (procès-verbal signé)", JURYS),
    ("JURY_PV_CERTIFIES", "Résultats certifiés par le cabinet indépendant", JURYS),
)
INDICATOR_CODES = {code for code, _, _ in INDICATORS}
HELD = (SessionStatus.PV_SIGNE, SessionStatus.PUBLIEE)
CENT = Decimal("0.01")


def current_period() -> str:
    return str(timezone.localdate().year)


def finance_spending(dispositif: str) -> dict:
    """Montants decaisses par devise pour un dispositif, ou l'indisponibilite du module financier."""
    try:
        from finance.services import dispositif_spending

        totals = dispositif_spending(dispositif=dispositif)
    except (ImportError, AttributeError):
        return {"available": False, "message": FINANCE_UNAVAILABLE}
    except Exception:  # le module financier ne doit jamais faire tomber le suivi-evaluation
        logger.exception("Lecture des depenses impossible", extra={"dispositif": dispositif})
        return {"available": False, "message": FINANCE_UNAVAILABLE}
    return {"available": True, "totals": {str(k): Decimal(str(v)) for k, v in (totals or {}).items()}}


def pme_data() -> dict | None:
    try:
        from pme_followup.indicators import pme_indicators

        return pme_indicators()
    except (ImportError, AttributeError):
        return None
    except Exception:
        logger.exception("Indicateurs du Parcours MPME indisponibles")
        return None


def memoire_data() -> dict:
    from followup.indicators import memoire_indicators

    return memoire_indicators()


def bootcamp_data() -> dict:
    sessions = JurySession.objects.filter(kind=SessionKind.BOOTCAMP_NMVF)
    held = sessions.filter(status__in=HELD)
    participants = SessionDossier.objects.filter(session__in=held).count()
    published = Decision.objects.filter(session__kind=SessionKind.BOOTCAMP_NMVF, session__status=SessionStatus.PUBLIEE)
    return {
        "sessions_planned": sessions.exclude(status__in=[*HELD, SessionStatus.ANNULEE]).count(),
        "sessions_held": held.count(),
        "participants": participants,
        "admitted": published.filter(outcome=DecisionOutcome.ADMIS).count(),
        "deferred": published.filter(outcome=DecisionOutcome.AJOURNE).count(),
    }


def jury_data() -> dict:
    from juries.models import Certification

    return {
        "sessions_held": JurySession.objects.filter(status__in=HELD).count(),
        "sessions_upcoming": JurySession.objects.filter(
            status__in=[SessionStatus.PLANIFIEE, SessionStatus.CONVOQUEE, SessionStatus.EN_EVALUATION]
        ).count(),
        "certified": Certification.objects.filter(status__in=[CertificationStatus.CERTIFIE, CertificationStatus.CERTIFIE_RESERVES]).count(),
        "certification_pending": Certification.objects.exclude(
            status__in=[CertificationStatus.CERTIFIE, CertificationStatus.CERTIFIE_RESERVES, CertificationStatus.REFUSE]
        ).count(),
    }


def _outcome(memoire: dict, code: str) -> int:
    return next((o["count"] for o in memoire.get("outcomes", []) if o["outcome"] == code), 0)


def _values(memoire: dict, pme: dict | None, bootcamp: dict, jurys: dict) -> dict:
    values = {
        "MP_PROJETS": memoire.get("projects_total", 0),
        "MP_LIVRABLES_VALIDES": memoire.get("validated_deliverables", 0),
        "MP_ENTREPRISES_CREEES": _outcome(memoire, "CREATION_ENTREPRISE"),
        "MP_EMBAUCHES": _outcome(memoire, "EMBAUCHE"),
        "MP_ORIENTATIONS_BOOTCAMP": _outcome(memoire, "BOOTCAMP"),
        "BC_SESSIONS": bootcamp["sessions_held"],
        "BC_PARTICIPANTS": bootcamp["participants"],
        "BC_ADMIS": bootcamp["admitted"],
        "JURY_SESSIONS_TENUES": jurys["sessions_held"],
        "JURY_PV_CERTIFIES": jurys["certified"],
    }
    if pme is not None:
        values.update(
            {
                "PME_ACCOMPAGNEES": pme.get("pme_total", 0),
                "PME_ATTESTEES": pme.get("attested", 0),
                "PME_REFERENCEES": pme.get("referenced", 0),
                "PME_CONTRATS": pme.get("contracts_signed", 0),
                "PME_EMPLOIS": pme.get("jobs_declared", 0),
            }
        )
    return values


def _ratio(amount: Decimal, count: int):
    return to_json_value((amount / count).quantize(CENT, rounding=ROUND_HALF_UP)) if count else None


def cost_per_result(values: dict) -> list[dict]:
    """Cout par resultat et par devise : montants decaisses du dispositif rapportes a ses resultats."""
    results = {
        MEMOIRE: [
            ("par projet suivi", values["MP_PROJETS"]),
            ("par issue obtenue (entreprise créée ou embauche)", values["MP_ENTREPRISES_CREEES"] + values["MP_EMBAUCHES"]),
        ],
        PME: [
            ("par MPME accompagnée", values.get("PME_ACCOMPAGNEES", 0)),
            ("par MPME attestée", values.get("PME_ATTESTEES", 0)),
        ],
        BOOTCAMP: [
            ("par participant évalué", values["BC_PARTICIPANTS"]),
            ("par participant admis", values["BC_ADMIS"]),
        ],
    }
    rows = []
    for dispositif, measures in results.items():
        spending = finance_spending(dispositif)
        row = {"dispositif": dispositif, "label": DISPOSITIF_LABELS[dispositif], "available": spending["available"]}
        if not spending["available"]:
            row["message"] = spending["message"]
            row["spending"], row["costs"] = [], []
        else:
            totals = spending["totals"]
            row["spending"] = [{"currency": c, "amount": to_json_value(a)} for c, a in sorted(totals.items())]
            row["costs"] = [
                {"label": label, "results": count, "currency": c, "amount": _ratio(a, count)}
                for label, count in measures
                for c, a in sorted(totals.items())
            ]
        rows.append(row)
    return rows


def results_framework(period: str | None = None) -> dict:
    period = period or current_period()
    memoire, pme, bootcamp, jurys = memoire_data(), pme_data(), bootcamp_data(), jury_data()
    values = _values(memoire, pme, bootcamp, jurys)
    targets = {t.indicator: t for t in ResultTarget.objects.filter(period=period)}
    indicators = []
    for code, label, dispositif in INDICATORS:
        available = code in values
        target = targets.get(code)
        value = values.get(code)
        rate = float(round(Decimal(value) / target.target, 4)) if available and target and target.target else None
        indicators.append(
            {
                "code": code,
                "label": label,
                "dispositif": dispositif,
                "dispositif_label": DISPOSITIF_LABELS[dispositif],
                "available": available,
                "value": value,
                "target": to_json_value(target.target) if target else None,
                "target_note": target.note if target else "",
                "rate": rate,
            }
        )
    return {
        "period": period,
        "computed_at": timezone.now(),
        "indicators": indicators,
        "pme_available": pme is not None,
        "pme_message": "" if pme is not None else PME_UNAVAILABLE,
        "memoire": {"by_step": memoire.get("by_step", []), "late_rate": memoire.get("late_rate", 0.0), "bourses": memoire.get("bourses", [])},
        "pme": {k: pme.get(k) for k in ("by_step", "by_class", "average_class_progression", "cost_per_pme")} if pme else None,
        "bootcamp": bootcamp,
        "jurys": jurys,
        "cost_per_result": cost_per_result(values),
    }
