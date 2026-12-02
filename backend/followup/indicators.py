"""
Indicateurs du Memoire-projet (dossier v3.1, Partie C, section 1) : projets par etape et par guichet,
taux de projets en retard, livrables valides, bourses versees par rapport aux bourses prevues, issues
obtenues. Agreges : aucune donnee personnelle (repris tel quel par le suivi-evaluation consolide).

`memoire_indicators(filters)` accepte les memes filtres que la vue d'ensemble du responsable du suivi.
"""

from collections import Counter
from decimal import Decimal

from django.db.models import Sum

from core.serialization import to_json_value
from followup import outcomes
from followup.models import Deliverable, DeliverableStatus, FollowUp, FollowUpStatus, Outcome, Payment

# Projets dont la bourse est engagee (convention signee) : base des montants prevus.
COMMITTED = (FollowUpStatus.CONVENTION_SIGNEE, FollowUpStatus.EN_COURS, FollowUpStatus.SUSPENDU, FollowUpStatus.TERMINE)


def memoire_indicators(queryset=None, *, eligible_count: int | None = None) -> dict:
    from followup import services

    day = services.today()
    rows = list((queryset if queryset is not None else FollowUp.objects.all()).select_related("guichet").prefetch_related("deliverables"))
    if eligible_count is None:
        eligible_count = len(services.eligible_applications()) if queryset is None else 0
    steps: Counter = Counter()
    guichets: dict = {}
    late_projects = 0
    validated = total_deliverables = 0
    planned: dict[str, Decimal] = {}
    for follow_up in rows:
        deliverables = list(follow_up.deliverables.all())
        steps[outcomes.step_of(follow_up, deliverables)] += 1
        entry = guichets.setdefault(
            follow_up.guichet_id,
            {"guichet_id": str(follow_up.guichet_id), "code": follow_up.guichet.code, "name": follow_up.guichet.name, "count": 0},
        )
        entry["count"] += 1
        if any(services.is_late(d, follow_up, day) for d in deliverables):
            late_projects += 1
        validated += sum(1 for d in deliverables if d.status == DeliverableStatus.VALIDE)
        total_deliverables += len(deliverables)
        if follow_up.status in COMMITTED:
            planned[follow_up.currency] = planned.get(follow_up.currency, Decimal("0")) + follow_up.total_amount
    steps[outcomes.CANDIDATURE] += eligible_count
    ids = [f.id for f in rows]
    paid: dict[str, Decimal] = {}
    for row in Payment.objects.filter(follow_up_id__in=ids).values("currency").annotate(total=Sum("amount")):
        paid[row["currency"]] = Decimal(row["total"] or 0)
    requested = Deliverable.objects.filter(follow_up_id__in=ids).exclude(payment_request_id="").count()
    running = [f for f in rows if f.status in (FollowUpStatus.CONVENTION_SIGNEE, FollowUpStatus.EN_COURS)]
    outcome_counts = Counter(f.outcome for f in rows if f.outcome)
    return {
        "projects_total": len(rows),
        "eligible_applications": eligible_count,
        "by_step": [{"step": code, "label": label, "count": steps.get(code, 0)} for code, label in outcomes.STEPS],
        "by_guichet": sorted(guichets.values(), key=lambda g: g["code"]),
        "running_projects": len(running),
        "late_projects": late_projects,
        "late_rate": round(late_projects / len(running), 4) if running else 0.0,
        "validated_deliverables": validated,
        "deliverables_total": total_deliverables,
        "payment_requests": requested,
        "bourses": [
            {
                "currency": currency,
                "planned": to_json_value(planned.get(currency, Decimal("0"))),
                "paid": to_json_value(paid.get(currency, Decimal("0"))),
                "rate": float(round(paid.get(currency, Decimal("0")) / planned[currency], 4)) if planned.get(currency) else 0.0,
            }
            for currency in sorted(set(planned) | set(paid))
        ],
        "outcomes": [{"outcome": o.value, "label": o.label, "count": outcome_counts.get(o.value, 0)} for o in Outcome],
    }
