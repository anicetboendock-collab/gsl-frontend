"""
Chiffres des tableaux de bord : UNE seule fonction de calcul par indicateur, utilisee par l'espace
partenaire (E6), les tableaux de bord internes (gestion financiere, chef de projet, coordination,
suivi-evaluation) et les exports. « Un chiffre affiche a un partenaire est toujours identique a celui
du tableau de bord interne correspondant » (Partie E §5) : il n'y a pas de seconde formule.

Definitions (devise de la convention, sommes de montants enregistres au centime) :
- recu      = recettes (contre-passations comprises) + encaissements nes dans le logiciel comptable ;
- engage    = depenses validees (validees, payees, contre-passees exclues) ;
- en attente= depenses engagees non encore validees (interne seulement) ;
- decaisse  = paiements (contre-passations comprises) + decaissements nes dans le logiciel ;
- solde     = recu - decaisse ; disponible budgetaire = prevu - engagements en cours ou valides.
Les echos des operations de la plateforme dans le logiciel (`platform_ref`) ne sont jamais recomptes.
"""

import datetime
from collections import defaultdict
from dataclasses import dataclass
from decimal import Decimal

from django.db.models import Max, Q, Sum
from django.db.models.functions import TruncMonth
from django.utils import timezone

from applications.services import parse_uuid
from core.errors import ValidationError
from finance.access import Scope
from finance.defaults import LINE_NEARLY_EXHAUSTED_PCT, PENDING_ALERT_DAYS, SYNC_STALE_HOURS
from finance.models import (
    PENDING_STATUSES,
    SUPPORTING_KINDS,
    VALIDATED_STATUSES,
    AccountingEntry,
    BudgetAmount,
    BudgetLine,
    BudgetVersionStatus,
    ConcordanceStatus,
    Convention,
    EntryDirection,
    Expense,
    ExpenseDocumentKind,
    ExpensePayment,
    ExpenseStatus,
    Receipt,
    TreasuryAccount,
)
from finance.money import ZERO, cents, convert, money, rate_of_the_day
from tco.models import ExchangeRate

UNASSIGNED = "Écritures du logiciel comptable non affectées à une ligne"
OPERATIONS_LIMIT = 500


@dataclass
class Filters:
    date_from: datetime.date | None = None
    date_to: datetime.date | None = None
    project_id: object = None
    line_id: object = None
    nature_id: object = None

    @classmethod
    def from_params(cls, params, *, detailed: bool = True) -> "Filters":
        def day(key):
            try:
                return datetime.date.fromisoformat(params.get(key)) if params.get(key) else None
            except ValueError:
                return None

        f = cls(date_from=day("from"), date_to=day("to"))
        if detailed:
            f.project_id, f.line_id, f.nature_id = (parse_uuid(params.get(k)) if params.get(k) else None for k in ("project", "line", "nature"))
        return f

    def dates(self, field: str) -> Q:
        q = Q()
        if self.date_from:
            q &= Q(**{f"{field}__gte": self.date_from})
        if self.date_to:
            q &= Q(**{f"{field}__lte": self.date_to})
        return q

    @property
    def narrows_lines(self) -> bool:
        return bool(self.project_id or self.line_id or self.nature_id)

    def as_json(self) -> dict:
        return {
            "from": self.date_from.isoformat() if self.date_from else None,
            "to": self.date_to.isoformat() if self.date_to else None,
            "project": str(self.project_id) if self.project_id else None,
            "line": str(self.line_id) if self.line_id else None,
            "nature": str(self.nature_id) if self.nature_id else None,
        }


def _pct(part: Decimal, whole: Decimal) -> str | None:
    if not whole:
        return None
    return str((Decimal(part) * 100 / Decimal(whole)).quantize(Decimal("0.1")))


def _sums(qs, key: str, field: str = "amount_convention") -> dict:
    return {row[key]: row["t"] or ZERO for row in qs.values(key).annotate(t=Sum(field))}


def scoped_lines(conventions, scope: Scope, f: Filters):
    lines = BudgetLine.objects.filter(convention__in=conventions).filter(scope.line_filter())
    if f.project_id:
        lines = lines.filter(project_id=f.project_id)
    if f.line_id:
        lines = lines.filter(id=f.line_id)
    if f.nature_id:
        lines = lines.filter(Q(nature_id=f.nature_id) | Q(expenses__nature_id=f.nature_id)).distinct()
    return lines.select_related("convention", "project", "nature", "dispositif").order_by("convention__reference", "order", "code")


def line_rows(
    conventions,
    scope: Scope,
    f: Filters,
    *,
    include_unassigned: bool = False,
    field: str = "amount_convention",
    budget_rates: dict | None = None,
) -> list[dict]:
    """
    Lignes budgetaires du perimetre. `field` choisit la contre-valeur sommee (`amount_convention` par defaut,
    `amount_usd` pour la vue consolidee) ; le prevu, saisi dans la devise de la convention, est alors converti
    au taux `budget_rates[convention_id]` (voir `budget_usd_rates`).
    """
    lines = list(scoped_lines(conventions, scope, f))
    ids = [line.id for line in lines]
    planned = {a.line_id: a.amount for a in BudgetAmount.objects.filter(line_id__in=ids, version__status=BudgetVersionStatus.ACTIVE)}
    if field == "amount_usd":
        rates = budget_rates or {}
        planned = {
            line.id: convert(planned[line.id], line.convention.currency, "USD", rates.get(line.convention_id))
            for line in lines
            if line.id in planned
        }
    nature_q = Q(nature_id=f.nature_id) if f.nature_id else Q()
    expenses = Expense.objects.filter(budget_line_id__in=ids).filter(nature_q)
    in_period = expenses.filter(f.dates("committed_at__date"))
    validated = _sums(in_period.filter(status__in=VALIDATED_STATUSES), "budget_line_id", field)
    pending = _sums(in_period.filter(status__in=PENDING_STATUSES), "budget_line_id", field)
    consuming = _sums(expenses.filter(status__in=(*PENDING_STATUSES, *VALIDATED_STATUSES)), "budget_line_id", field)
    payments = ExpensePayment.objects.filter(expense__budget_line_id__in=ids)
    if f.nature_id:
        payments = payments.filter(expense__nature_id=f.nature_id)
    paid = _sums(payments.filter(f.dates("paid_on")), "expense__budget_line_id", field)
    own = AccountingEntry.objects.filter(budget_line_id__in=ids, platform_ref="", direction=EntryDirection.DECAISSEMENT).filter(nature_q)
    own_period = _sums(own.filter(f.dates("entry_date")), "budget_line_id", field)
    own_all = _sums(own, "budget_line_id", field)
    rows = []
    for line in lines:
        plan = planned.get(line.id, ZERO)
        disbursed = paid.get(line.id, ZERO) + own_period.get(line.id, ZERO)
        consumed = consuming.get(line.id, ZERO) + own_all.get(line.id, ZERO)
        rows.append(
            {
                "id": str(line.id),
                "convention_id": str(line.convention_id),
                "code": line.code,
                "label": line.label,
                "rubrique": line.rubrique,
                "dispositif": line.dispositif.code,
                "project": {"id": str(line.project_id), "code": line.project.code, "name": line.project.name} if line.project_id else None,
                "nature": line.nature.label if line.nature_id else None,
                "currency": "USD" if field == "amount_usd" else line.convention.currency,
                "planned": plan,
                "committed": validated.get(line.id, ZERO) + own_period.get(line.id, ZERO),
                "pending": pending.get(line.id, ZERO),
                "disbursed": disbursed,
                "available": plan - consumed,
                "execution_rate": _pct(disbursed, plan),
                "consumption_rate": _pct(consumed, plan),
            }
        )
    if include_unassigned and not f.narrows_lines:
        for convention in conventions:
            extra = AccountingEntry.objects.filter(
                convention=convention, budget_line__isnull=True, platform_ref="", direction=EntryDirection.DECAISSEMENT
            ).filter(f.dates("entry_date"))
            total = extra.aggregate(t=Sum(field))["t"] or ZERO
            if total:
                rows.append(
                    {
                        "id": f"unassigned-{convention.id}",
                        "convention_id": str(convention.id),
                        "code": "-",
                        "label": UNASSIGNED,
                        "rubrique": UNASSIGNED,
                        "dispositif": "",
                        "project": None,
                        "nature": None,
                        "currency": "USD" if field == "amount_usd" else convention.currency,
                        "planned": ZERO,
                        "committed": total,
                        "pending": ZERO,
                        "disbursed": total,
                        "available": -total,
                        "execution_rate": None,
                        "consumption_rate": None,
                    }
                )
    return rows


def received_total(conventions, f: Filters, field: str = "amount_convention") -> Decimal:
    receipts = Receipt.objects.filter(convention__in=conventions).filter(f.dates("received_on")).aggregate(t=Sum(field))["t"] or ZERO
    own = (
        AccountingEntry.objects.filter(convention__in=conventions, platform_ref="", direction=EntryDirection.ENCAISSEMENT)
        .filter(f.dates("entry_date"))
        .aggregate(t=Sum(field))["t"]
        or ZERO
    )
    return receipts + own


def summary(rows: list[dict], received: Decimal | None) -> dict:
    planned = sum((r["planned"] for r in rows), ZERO)
    disbursed = sum((r["disbursed"] for r in rows), ZERO)
    return {
        "received": received,
        "committed": sum((r["committed"] for r in rows), ZERO),
        "pending": sum((r["pending"] for r in rows), ZERO),
        "disbursed": disbursed,
        "balance": (received - disbursed) if received is not None else None,
        "budget": planned,
        "budget_available": sum((r["available"] for r in rows), ZERO),
        "execution_rate": _pct(disbursed, planned),
    }


def group_rows(rows: list[dict], key) -> list[dict]:
    groups: dict = {}
    for r in rows:
        k = key(r)
        if k is None:
            continue
        g = groups.setdefault(k, {"label": k, "planned": ZERO, "committed": ZERO, "pending": ZERO, "disbursed": ZERO, "available": ZERO})
        for field in ("planned", "committed", "pending", "disbursed", "available"):
            g[field] += r[field]
    out = list(groups.values())
    for g in out:
        g["execution_rate"] = _pct(g["disbursed"], g["planned"])
    return out


def by_rubrique(rows):
    return group_rows(rows, lambda r: r["rubrique"])


def by_project(rows):
    return group_rows(rows, lambda r: f"{r['project']['code']} · {r['project']['name']}" if r["project"] else "Hors projet (transversal)")


def monthly(conventions, scope: Scope, f: Filters, *, with_receipts: bool) -> list[dict]:
    lines = scoped_lines(conventions, scope, f)
    nature_q = Q(expense__nature_id=f.nature_id) if f.nature_id else Q()
    months: dict = defaultdict(lambda: {"received": ZERO, "committed": ZERO, "disbursed": ZERO})

    def add(qs, date_field, metric, value_field="amount_convention"):
        # Champs horodates (`…_at`) compares sur leur date : pas de comparaison date / datetime naive.
        period = f.dates(f"{date_field}__date" if date_field.endswith("_at") else date_field)
        for row in qs.filter(period).annotate(m=TruncMonth(date_field)).values("m").annotate(t=Sum(value_field)):
            month = row["m"].date() if isinstance(row["m"], datetime.datetime) else row["m"]
            months[month.strftime("%Y-%m")][metric] += row["t"] or ZERO

    add(ExpensePayment.objects.filter(expense__budget_line__in=lines).filter(nature_q), "paid_on", "disbursed")
    own = AccountingEntry.objects.filter(budget_line__in=lines, platform_ref="")
    if f.nature_id:
        own = own.filter(nature_id=f.nature_id)
    add(own.filter(direction=EntryDirection.DECAISSEMENT), "entry_date", "disbursed")
    validated = Expense.objects.filter(budget_line__in=lines, status__in=VALIDATED_STATUSES)
    if f.nature_id:
        validated = validated.filter(nature_id=f.nature_id)
    add(validated, "committed_at", "committed")
    if with_receipts:
        add(Receipt.objects.filter(convention__in=conventions), "received_on", "received")
        add(
            AccountingEntry.objects.filter(convention__in=conventions, platform_ref="", direction=EntryDirection.ENCAISSEMENT),
            "entry_date",
            "received",
        )
    return [{"month": k, **v} for k, v in sorted(months.items())]


def operations(conventions, scope: Scope, f: Filters, *, for_partner: bool) -> dict:
    """
    Liste des operations. Pour le partenaire (niveau 2) : sans pieces, sans beneficiaire, et les
    remunerations individuelles (bourses, indemnites, personnel) agregees par mois, ligne et nature.
    """
    lines = scoped_lines(conventions, scope, f)
    expenses = (
        Expense.objects.filter(budget_line__in=lines).filter(f.dates("committed_at__date")).select_related("budget_line", "project", "nature")
    )
    if f.nature_id:
        expenses = expenses.filter(nature_id=f.nature_id)
    if for_partner:
        expenses = expenses.filter(status__in=(*VALIDATED_STATUSES, ExpenseStatus.CONTREPASSEE))
    rows, aggregated = [], {}
    for e in expenses:
        base = {
            "date": e.committed_at.date(),
            "kind": "DEPENSE",
            "line": e.budget_line.code,
            "project": e.project.code if e.project_id else None,
            "nature": e.nature.label,
            "amount": e.amount,
            "currency": e.currency,
            "amount_convention": e.amount_convention,
            "status": e.status,
        }
        if for_partner and e.nature.aggregated_for_partner:
            key = (e.committed_at.strftime("%Y-%m"), e.budget_line.code, e.nature.label, e.status)
            agg = aggregated.setdefault(
                key,
                {
                    **base,
                    "date": e.committed_at.date().replace(day=1),
                    "reference": None,
                    "label": None,
                    "count": 0,
                    "amount": ZERO,
                    "amount_convention": ZERO,
                    "currency": None,
                },
            )
            agg["count"] += 1
            agg["amount_convention"] += e.amount_convention
            agg["label"] = f"{e.nature.label} : {agg['count']} opération(s) agrégée(s)"
            continue
        rows.append({**base, "reference": e.reference, "label": e.label, "count": 1})
    rows += list(aggregated.values())
    if not f.narrows_lines and scope.is_global:
        for r in Receipt.objects.filter(convention__in=conventions).filter(f.dates("received_on")):
            rows.append(
                {
                    "date": r.received_on,
                    "kind": "RECETTE",
                    "reference": r.reference,
                    "label": r.label,
                    "line": None,
                    "project": None,
                    "nature": None,
                    "amount": r.amount,
                    "currency": r.currency,
                    "amount_convention": r.amount_convention,
                    "status": "CONTREPASSEE" if r.amount < 0 else "ENCAISSEE",
                    "count": 1,
                }
            )
    own = (
        AccountingEntry.objects.filter(convention__in=conventions, platform_ref="")
        .exclude(direction=EntryDirection.AUTRE)
        .filter(f.dates("entry_date"))
    )
    if f.narrows_lines or not scope.is_global:
        own = own.filter(budget_line__in=lines)
    for entry in own.select_related("budget_line"):
        rows.append(
            {
                "date": entry.entry_date,
                "kind": "ECRITURE_COMPTABLE",
                "reference": entry.external_id,
                "label": entry.label,
                "line": entry.budget_line.code if entry.budget_line_id else None,
                "project": entry.project_code or None,
                "nature": entry.nature_code or None,
                "amount": entry.amount,
                "currency": entry.currency,
                "amount_convention": entry.amount_convention,
                "status": entry.direction,
                "count": 1,
            }
        )
    rows.sort(key=lambda r: (r["date"], r["reference"] or ""), reverse=True)
    return {"rows": rows[:OPERATIONS_LIMIT], "total": len(rows), "truncated": len(rows) > OPERATIONS_LIMIT}


def treasury() -> list[dict]:
    """Solde de chaque compte (devise du compte) : recettes - paiements + ecritures nees dans le logiciel."""
    out = []
    for account in TreasuryAccount.objects.filter(active=True).order_by("code"):
        field = "amount_usd" if account.currency == "USD" else "amount_cdf"
        inflow = Receipt.objects.filter(account=account).aggregate(t=Sum(field))["t"] or ZERO
        outflow = ExpensePayment.objects.filter(account=account).aggregate(t=Sum(field))["t"] or ZERO
        own = ZERO
        if account.syscohada_account:
            entries = AccountingEntry.objects.filter(account_code=account.syscohada_account, platform_ref="")
            own = (entries.filter(direction=EntryDirection.ENCAISSEMENT).aggregate(t=Sum(field))["t"] or ZERO) - (
                entries.filter(direction=EntryDirection.DECAISSEMENT).aggregate(t=Sum(field))["t"] or ZERO
            )
        out.append(
            {
                "id": str(account.id),
                "code": account.code,
                "name": account.name,
                "kind": account.kind,
                "institution": account.institution,
                "number_masked": account.number_masked,
                "currency": account.currency,
                "balance": inflow - outflow + own,
                "is_example": account.is_example,
            }
        )
    return out


def mobilisation(conventions) -> list[dict]:
    """Etat de la mobilisation des fonds : echeancier du partenaire face aux versements recus."""
    today = timezone.localdate()
    out = []
    for c in conventions:
        instalments = list(c.instalments.all())
        expected = sum((i.amount for i in instalments if i.due_date <= today), ZERO)
        received = received_total([c], Filters())
        upcoming = next((i for i in instalments if i.due_date > today), None)
        out.append(
            {
                "convention_id": str(c.id),
                "reference": c.reference,
                "partner": c.partner.name,
                "currency": c.currency,
                "total": c.total_amount,
                "expected_to_date": expected,
                "received": received,
                "mobilisation_rate": _pct(received, c.total_amount),
                "overdue": received < expected,
                "next_instalment": {"due_date": upcoming.due_date, "amount": upcoming.amount} if upcoming else None,
            }
        )
    return out


def missing_documents(expenses) -> list[dict]:
    out = []
    for e in (
        expenses.filter(status__in=(*PENDING_STATUSES, ExpenseStatus.VALIDEE))
        .select_related("convention", "budget_line")
        .prefetch_related("documents")
    ):
        kinds = {d.kind for d in e.documents.all()}
        missing = []
        if not kinds & set(SUPPORTING_KINDS):
            missing.append("Pièce justificative (facture, contrat ou état de paiement signé)")
        if e.amount_usd > e.convention.competition_threshold_usd and ExpenseDocumentKind.MISE_EN_CONCURRENCE not in kinds:
            missing.append("Preuve de mise en concurrence (au moins trois offres)")
        if missing:
            out.append(
                {
                    "id": str(e.id),
                    "reference": e.reference,
                    "label": e.label,
                    "status": e.status,
                    "amount": e.amount,
                    "currency": e.currency,
                    "missing": missing,
                }
            )
    return out


def alerts(conventions, rows: list[dict], sync: dict | None, *, scope: Scope) -> list[dict]:
    out = []
    now = timezone.now()
    conv_by_id = {str(c.id): c for c in conventions}
    for r in rows:
        c = conv_by_id.get(r["convention_id"])
        if c is None or not r["planned"]:
            continue
        consumed = r["planned"] - r["available"]
        if consumed > r["planned"] * (1 + c.alert_threshold_pct / 100):
            out.append(
                {
                    "level": "danger",
                    "code": "LINE_OVERRUN",
                    "message": f"{c.reference} · ligne {r['code']} dépassée de plus de {c.alert_threshold_pct} %.",
                }
            )
        elif consumed * 100 >= r["planned"] * LINE_NEARLY_EXHAUSTED_PCT:
            out.append(
                {
                    "level": "warning",
                    "code": "LINE_NEARLY_EXHAUSTED",
                    "message": f"{c.reference} · ligne {r['code']} consommée à {r['consumption_rate']} %.",
                }
            )
    stale = Expense.objects.filter(
        convention__in=conventions, status__in=PENDING_STATUSES, committed_at__lt=now - datetime.timedelta(days=PENDING_ALERT_DAYS)
    )
    if scope.project_ids is not None:
        stale = stale.filter(budget_line__project_id__in=scope.project_ids)
    if (n := stale.count()) > 0:
        out.append(
            {
                "level": "warning",
                "code": "PENDING_TOO_LONG",
                "message": f"{n} dépense(s) en attente de validation depuis plus de {PENDING_ALERT_DAYS} jours.",
            }
        )
    if scope.is_global:
        for m in mobilisation(conventions):
            if m["overdue"]:
                out.append(
                    {
                        "level": "warning",
                        "code": "INSTALMENT_OVERDUE",
                        "message": f"{m['reference']} · versements reçus inférieurs à l'échéancier.",
                    }
                )
        for c in conventions:
            if c.thresholds_provisional:
                out.append(
                    {
                        "level": "info",
                        "code": "PROVISIONAL_THRESHOLDS",
                        "message": f"{c.reference} · seuils provisoires, à valider par la direction.",
                    }
                )
        unassigned = AccountingEntry.objects.filter(convention__isnull=True).count()
        if unassigned:
            out.append(
                {
                    "level": "warning",
                    "code": "UNASSIGNED_ENTRIES",
                    "message": f"{unassigned} écriture(s) du logiciel comptable sans convention reconnue (axe « source »).",
                }
            )
    if sync:
        last = sync.get("last_success_at")
        if last is None or last < now - datetime.timedelta(hours=SYNC_STALE_HOURS):
            out.append(
                {"level": "danger", "code": "SYNC_STALE", "message": "Synchronisation avec le logiciel comptable en retard (plus de 24 heures)."}
            )
        if sync.get("last_status") == "FAILED":
            out.append(
                {
                    "level": "danger",
                    "code": "SYNC_FAILED",
                    "message": "Dernière synchronisation en échec : " + (sync.get("last_error") or "")[:200],
                }
            )
        concordance = sync.get("concordance")
        if concordance and concordance["status"] == ConcordanceStatus.ECART:
            out.append(
                {
                    "level": "danger",
                    "code": "CONCORDANCE_GAP",
                    "message": f"Écart de concordance avec le logiciel comptable : {money(concordance['max_gap'])}.",
                }
            )
    return out


def last_update(conventions) -> datetime.datetime | None:
    """Date et heure de la derniere operation enregistree ou validee (affichees en permanence)."""
    candidates = [
        Receipt.objects.filter(convention__in=conventions).aggregate(m=Max("created_at"))["m"],
        Expense.objects.filter(convention__in=conventions).aggregate(m=Max("updated_at"))["m"],
        ExpensePayment.objects.filter(expense__convention__in=conventions).aggregate(m=Max("created_at"))["m"],
        AccountingEntry.objects.filter(convention__in=conventions).aggregate(m=Max("imported_at"))["m"],
    ]
    values = [c for c in candidates if c]
    return max(values) if values else None


def budget_usd_rates(conventions) -> dict | None:
    """
    Taux BCC (CDF pour 1 USD) servant a exprimer en USD le budget des conventions en CDF : celui du jour
    d'entree en vigueur de la version active du budget (a defaut le dernier connu avant ce jour, puis le
    plus ancien enregistre), fige avec la version : la contre-valeur consolidee ne varie pas d'un jour a
    l'autre. None si un budget en CDF existe mais qu'aucun taux n'a jamais ete enregistre.
    """
    rates = {}
    for c in conventions:
        if c.currency == "USD":
            continue
        version = c.budget_versions.filter(status=BudgetVersionStatus.ACTIVE).first()
        day = (version.activated_at or version.created_at).date() if version else timezone.localdate()
        try:
            rates[c.id] = rate_of_the_day(day).value
        except ValidationError:
            first = ExchangeRate.objects.order_by("date", "created_at").first()
            if first is None:
                return None
            rates[c.id] = Decimal(first.rate)
    return rates


def consolidated_usd(conventions, scope: Scope, f: Filters) -> dict | None:
    """
    Vue consolidee toutes conventions, toutes devises confondues : les memes formules que la synthese de
    chaque convention (`line_rows` + `summary`), appliquees aux contre-valeurs USD conservees avec chaque
    operation ; le prevu des conventions en CDF est converti au taux de `budget_usd_rates`.
    """
    rates = budget_usd_rates(conventions)
    if rates is None:
        return None
    rows = line_rows(conventions, scope, f, include_unassigned=scope.is_global, field="amount_usd", budget_rates=rates)
    return {"currency": "USD", **summary(rows, received_total(conventions, f, field="amount_usd"))}


def jsonify(value):
    """Decimaux au centime, dates ISO : les memes chaines a l'ecran, dans l'Excel et dans le PDF."""
    if isinstance(value, Decimal):
        return money(value)
    if isinstance(value, datetime.datetime):
        from core.serialization import to_json_value

        return to_json_value(value)
    if isinstance(value, datetime.date):
        return value.isoformat()
    if isinstance(value, dict):
        return {k: jsonify(v) for k, v in value.items()}
    if isinstance(value, list | tuple):
        return [jsonify(v) for v in value]
    return value


def conventions_for(scope: Scope):
    qs = Convention.objects.select_related("partner").order_by("reference")
    if scope.convention_ids is not None:
        qs = qs.filter(id__in=scope.convention_ids)
    if scope.project_ids is not None:
        qs = qs.filter(budget_lines__project_id__in=scope.project_ids).distinct()
    if scope.dispositif_codes is not None:
        qs = qs.filter(budget_lines__dispositif__code__in=scope.dispositif_codes).distinct()
    return qs


__all__ = ["Filters", "cents"]
