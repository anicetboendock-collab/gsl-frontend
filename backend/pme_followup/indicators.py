"""
Indicateurs agreges du Parcours MPME (dossier v3.1, Partie C, section 2) : aucune donnee
personnelle, valeurs pretes pour JSON (entiers, flottants, decimaux en chaine).

Contrat partage avec le suivi-evaluation consolide (juries) : `pme_indicators()` renvoie au moins
`pme_total`, `by_step`, `by_class`, `average_class_progression`, `attested`, `referenced`,
`contracts_signed`, `jobs_declared` et `cost_per_pme`. Module importable sans effet de bord.

Cout moyen d'accompagnement par MPME (Partie E) : lu dans le module financier
(`finance.services.dispositif_spending`) lorsqu'il est disponible ; sinon l'indicateur le dit.
"""

from decimal import ROUND_HALF_UP, Decimal

FINANCE_UNAVAILABLE = {"available": False, "message": "Données financières non encore disponibles"}


def cost_per_pme(accompanied: int) -> dict:
    from pme_followup import rules

    try:
        from finance.services import dispositif_spending
    except (ImportError, AttributeError):
        return dict(FINANCE_UNAVAILABLE)
    try:
        spending = dispositif_spending(dispositif=rules.finance_dispositif()) or {}
    except (ImportError, AttributeError):
        return dict(FINANCE_UNAVAILABLE)
    amounts = []
    for currency, total in sorted(spending.items()):
        total = Decimal(str(total or 0))
        per = (total / accompanied).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) if accompanied else None
        amounts.append({"currency": currency, "total": _dec(total), "per_pme": _dec(per) if per is not None else None})
    return {"available": True, "accompanied": accompanied, "amounts": amounts}


def _dec(value: Decimal) -> str:
    from core.serialization import to_json_value

    return to_json_value(value)


def _days(start, end) -> int | None:
    import datetime

    if not start or not end:
        return None
    start = start.date() if isinstance(start, datetime.datetime) else start
    end = end.date() if isinstance(end, datetime.datetime) else end
    return (end - start).days


def summarize(states) -> dict:
    """Agregation d'une liste d'etats de parcours (`services.JourneyState`)."""
    from pme_followup import rules
    from pme_followup.models import STEP_ORDER, DossierStatus, Step

    total = len(states)
    by_step = {s: 0 for s in STEP_ORDER}
    by_class = {c: 0 for c in rules.CLASSES}
    not_diagnosed = 0
    gains, delays = [], {s: [] for s in STEP_ORDER[1:]}
    attested = referenced = contracts = jobs = issued = 0
    amounts: dict[str, Decimal] = {}
    for state in states:
        by_step[state.step] += 1
        cls = state.classification
        if cls in by_class:
            by_class[cls] += 1
        elif cls == "DISQUALIFIE":
            by_class["D"] += 1
        else:
            not_diagnosed += 1
        if len(state.diagnostics) >= 2:
            first, last = state.diagnostics[0].classification, state.diagnostics[-1].classification
            if first in rules.CLASS_RANK and last in rules.CLASS_RANK:
                gains.append(rules.CLASS_RANK[last] - rules.CLASS_RANK[first])
        previous = state.completions.get(Step.INSCRIPTION)
        for step in STEP_ORDER[1:]:
            done = state.completions.get(step)
            if done:
                days = _days(previous, done)
                if days is not None and days >= 0:
                    delays[step].append(days)
                previous = done
        j = state.journey
        attested += 1 if state.is_attested else 0
        issued += sum(1 for d in j.attestation_dossiers.all() if d.status == DossierStatus.ACCORDEE)
        referenced += 1 if j.referrals.all() else 0
        for contract in j.contracts.all():
            contracts += 1
            if contract.amount is not None and contract.currency:
                amounts[contract.currency] = amounts.get(contract.currency, Decimal("0")) + contract.amount
        jobs += sum(row.jobs_count for row in j.jobs.all())
    return {
        "pme_total": total,
        "by_step": [{"step": s, "label": Step(s).label, "count": by_step[s]} for s in STEP_ORDER],
        "by_class": [{"class": c, "count": by_class[c]} for c in rules.CLASSES],
        "not_diagnosed": not_diagnosed,
        "average_class_progression": round(sum(gains) / len(gains), 2) if gains else 0.0,
        "class_progression_sample": len(gains),
        "average_delays": [
            {
                "step": s,
                "label": Step(s).label,
                "average_days": round(sum(delays[s]) / len(delays[s]), 1) if delays[s] else None,
                "count": len(delays[s]),
            }
            for s in STEP_ORDER[1:]
        ],
        "attested": attested,
        "attestations_issued": issued,
        "referenced": referenced,
        "contracts_signed": contracts,
        "contract_amounts": [{"currency": c, "total": _dec(v)} for c, v in sorted(amounts.items())],
        "jobs_declared": jobs,
        "cost_per_pme": cost_per_pme(total),
    }


def pme_indicators() -> dict:
    """Indicateurs de toutes les MPME suivies (parcours ouverts au besoin)."""
    from pme_followup import services

    services.sync_journeys()
    day = services.today()
    states = [services.journey_state(j, day) for j in services.journeys_queryset()]
    return summarize(states)
