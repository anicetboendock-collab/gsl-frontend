"""
Statistiques agregees du Registre (Partie F §14), sans aucune donnee nominative : nombre de dossiers par statut,
delais moyens, PCR moyenne par secteur, nombre de signaux par type — a verser au rapport annuel du Programme.
Les groupes de moins de 3 entreprises sont masques (pas de reidentification d'une MPME par son secteur).
"""

from collections import Counter, defaultdict
from decimal import Decimal

from ownership_registry import params, services
from ownership_registry.models import AlertSignal, Declaration, Outcome, SignalCheck, Status

MIN_GROUP = 3


def aggregates(include_examples: bool = True) -> dict:
    qs = Declaration.objects.exclude(status=Status.BROUILLON)
    if not include_examples:
        qs = qs.filter(company__is_example=False)
    by_status = Counter(qs.values_list("status", flat=True))
    by_outcome = Counter(qs.filter(is_current=True).exclude(outcome="").values_list("outcome", flat=True))
    delays = [
        d for d in (services.business_days_elapsed(x) for x in qs.filter(decided_at__isnull=False, admissible_at__isnull=False)) if d is not None
    ]
    pcr_by_sector: dict[str, list] = defaultdict(list)
    for d in qs.filter(is_current=True, indicator2_pcr__isnull=False):
        pcr_by_sector[d.sector_override_code or d.sector_code].append(Decimal(d.indicator2_pcr))
    labels = {t.code: t.label for t in params.current_thresholds()}
    sectors = []
    for code, values in sorted(pcr_by_sector.items()):
        masked = len(values) < MIN_GROUP
        sectors.append(
            {
                "sector": labels.get(code, code or "Non renseigné"),
                "count": len(values) if not masked else f"moins de {MIN_GROUP}",
                "average_pcr": None if masked else str((sum(values) / len(values)).quantize(Decimal("0.01"))),
            }
        )
    signal_labels = dict(AlertSignal.objects.values_list("code", "label"))
    signals = Counter(SignalCheck.objects.filter(checked=True, declaration__in=qs).values_list("signal_id", flat=True))
    return {
        "by_status": [{"status": s, "label": Status(s).label, "count": n} for s, n in sorted(by_status.items())],
        "by_outcome": [{"outcome": o, "label": Outcome(o).label, "count": n} for o, n in sorted(by_outcome.items())],
        "average_business_days": round(sum(delays) / len(delays), 1) if delays else None,
        "decided_count": len(delays),
        "pcr_by_sector": sectors,
        "signals": [{"code": c, "label": signal_labels.get(c, c), "count": n} for c, n in signals.most_common()],
        "note": "Statistiques agrégées sans donnée nominative ; secteurs de moins de 3 entreprises masqués.",
    }
