"""Mise en forme des objets et assemblage des tableaux de bord (cles snake_case, camelCase a la sortie)."""

from django.utils import timezone

from core.serialization import to_json_value
from finance import access, figures, progress
from finance.access import Scope
from finance.models import (
    PENDING_STATUSES,
    SUPPORTING_KINDS,
    AccessLevel,
    BudgetVersionStatus,
    Convention,
    Expense,
    ExpenseNature,
    ExpenseStatus,
    FinanceProject,
    Receipt,
    SignatureDecision,
)
from finance.money import money
from finance.services import active_version, available_amount
from finance.sync import sync_status

LEVEL_NOTE = "Niveau 3 (opérations, pièces et rapprochement) : ouvert au lot 2 ; affiché ici comme le niveau 2."


def user_brief(user) -> dict | None:
    return {"id": str(user.id), "full_name": user.full_name} if user else None


def convention_brief(c: Convention) -> dict:
    return {
        "id": str(c.id),
        "reference": c.reference,
        "title": c.title,
        "partner": {"id": str(c.partner_id), "name": c.partner.name, "kind": c.partner.kind, "is_example": c.partner.is_example},
        "currency": c.currency,
        "total_amount": money(c.total_amount),
        "access_level": c.access_level,
        "access_level_label": AccessLevel(c.access_level).label,
        "status": c.status,
        "is_example": c.is_example,
    }


def convention_settings(c: Convention) -> dict:
    data = convention_brief(c)
    data.update(
        {
            "analytic_code": c.analytic_code,
            "signed_on": to_json_value(c.signed_on) if c.signed_on else None,
            "start_date": to_json_value(c.start_date) if c.start_date else None,
            "end_date": to_json_value(c.end_date) if c.end_date else None,
            "dispositifs": list(c.dispositifs.values_list("code", flat=True)),
            "dedicated_account_id": str(c.dedicated_account_id) if c.dedicated_account_id else None,
            "thresholds": {
                "double_signature_usd": money(c.double_signature_threshold_usd),
                "competition_usd": money(c.competition_threshold_usd),
                "cash_ceiling_usd": money(c.cash_ceiling_usd),
                "alert_pct": money(c.alert_threshold_pct),
                "reallocation_pct": money(c.reallocation_threshold_pct),
                "management_fee_pct": money(c.management_fee_rate_pct),
                "provisional": c.thresholds_provisional,
            },
            "committee_frequency": c.committee_frequency,
            "financial_contact": c.financial_contact,
            "instalments": [
                {"id": str(i.id), "due_date": i.due_date.isoformat(), "amount": money(i.amount), "label": i.label} for i in c.instalments.all()
            ],
        }
    )
    return data


def budget_detail(c: Convention) -> dict:
    versions = []
    for v in c.budget_versions.order_by("-number").prefetch_related("amounts__line"):
        versions.append(
            {
                "id": str(v.id),
                "number": v.number,
                "status": v.status,
                "reason": v.reason,
                "created_at": to_json_value(v.created_at),
                "activated_at": to_json_value(v.activated_at) if v.activated_at else None,
                "total": money(sum((a.amount for a in v.amounts.all()), 0)),
                "amounts": [
                    {"line_id": str(a.line_id), "code": a.line.code, "amount": money(a.amount)}
                    for a in sorted(v.amounts.all(), key=lambda a: a.line.order)
                ],
            }
        )
    reallocations = [
        {
            "id": str(r.id),
            "from_line": r.from_line.code,
            "to_line": r.to_line.code,
            "amount": money(r.amount),
            "reason": r.reason,
            "status": r.status,
            "requires_partner_agreement": r.requires_partner_agreement,
            "requested_at": to_json_value(r.requested_at),
            "partner_agreement_at": to_json_value(r.partner_agreement_at) if r.partner_agreement_at else None,
            "partner_agreement_note": r.partner_agreement_note,
        }
        for r in c.reallocations.select_related("from_line", "to_line")
    ]
    return {"versions": versions, "reallocations": reallocations, "active_version": active_version(c).number if active_version(c) else None}


def expense_json(e: Expense, auth=None, *, detail: bool = False) -> dict:
    data = {
        "id": str(e.id),
        "reference": e.reference,
        "convention": {"id": str(e.convention_id), "reference": e.convention.reference, "currency": e.convention.currency},
        "line": {"id": str(e.budget_line_id), "code": e.budget_line.code, "label": e.budget_line.label},
        "project": {"id": str(e.project_id), "code": e.project.code, "name": e.project.name} if e.project_id else None,
        "nature": {"code": e.nature.code, "label": e.nature.label},
        "label": e.label,
        "beneficiary_label": e.beneficiary_label,
        "amount": money(e.amount),
        "currency": e.currency,
        "rate": {"value": str(e.rate_value), "date": e.rate_date.isoformat()},
        "amount_usd": money(e.amount_usd),
        "amount_cdf": money(e.amount_cdf),
        "amount_convention": money(e.amount_convention),
        "payment_means": e.payment_means,
        "competition_offers": e.competition_offers,
        "status": e.status,
        "status_label": ExpenseStatus(e.status).label,
        "origin": e.origin or None,
        "committed_by": user_brief(e.committed_by),
        "committed_at": to_json_value(e.committed_at),
        "rejection_reason": e.rejection_reason or None,
        "is_example": e.is_example,
        "has_supporting_document": any(d.kind in SUPPORTING_KINDS for d in e.documents.all()),
        "needs_second_signature": e.amount_usd > e.convention.double_signature_threshold_usd,
        "needs_competition_proof": e.amount_usd > e.convention.competition_threshold_usd,
    }
    if detail:
        data["signatures"] = [
            {
                "step": s.step,
                "decision": s.decision,
                "user": user_brief(s.user),
                "roles": s.roles,
                "no_conflict_declared": s.no_conflict_declared,
                "comment": s.comment,
                "created_at": to_json_value(s.created_at),
            }
            for s in e.signatures.select_related("user")
        ]
        data["documents"] = [
            {
                "id": str(d.id),
                "document_id": str(d.document_id),
                "kind": d.kind,
                "name": d.original_name,
                "sha256": d.sha256,
                "mime_type": d.mime_type,
                "attached_at": to_json_value(d.attached_at),
            }
            for d in e.documents.all()
        ]
        data["payments"] = [
            {
                "id": str(p.id),
                "kind": p.kind,
                "amount": money(p.amount),
                "paid_on": p.paid_on.isoformat(),
                "means": p.means,
                "account": p.account.code,
                "reference": p.reference,
                "paid_by": user_brief(p.paid_by),
                "reason": p.reason,
            }
            for p in e.payments.select_related("account", "paid_by")
        ]
        data["line_available"] = money(available_amount(e.budget_line))
        data["thresholds"] = {
            "double_signature_usd": money(e.convention.double_signature_threshold_usd),
            "competition_usd": money(e.convention.competition_threshold_usd),
            "cash_ceiling_usd": money(e.convention.cash_ceiling_usd),
            "provisional": e.convention.thresholds_provisional,
        }
        if auth is not None:
            data["actions"] = expense_actions(e, auth)
    return data


def expense_actions(e: Expense, auth) -> dict:
    """Indications pour l'ecran (le serveur reverifie tout a l'execution)."""
    involved = {str(e.committed_by_id)} | {str(s.user_id) for s in e.signatures.all()}
    me = str(auth.user_id)
    approvals = [s for s in e.signatures.all() if s.decision == SignatureDecision.APPROVE]
    can_validate = e.status in PENDING_STATUSES and access.has(auth, "finance:validate") and me not in involved
    if e.status == ExpenseStatus.A_CONTRESIGNER and not any("COORDINATOR" in (s.roles or []) for s in approvals):
        can_validate = can_validate and access.has(auth, "finance:validate-final")
    return {
        "can_edit": e.status == ExpenseStatus.ENGAGEE and str(e.committed_by_id) == me,
        "can_validate": can_validate,
        "can_pay": e.status == ExpenseStatus.VALIDEE and access.has(auth, "finance:pay") and me not in involved,
        "can_reverse": e.status == ExpenseStatus.PAYEE and access.has(auth, "finance:pay"),
        "can_attach": e.status not in (ExpenseStatus.REJETEE, ExpenseStatus.CONTREPASSEE)
        and not auth.is_admin()
        and (str(e.committed_by_id) == me or access.has(auth, "finance:entry") or e.project_id in access.assigned_project_ids(auth.user_id)),
        "separation_blocked": me in involved,
    }


def receipt_json(r: Receipt) -> dict:
    return {
        "id": str(r.id),
        "reference": r.reference,
        "convention": {"id": str(r.convention_id), "reference": r.convention.reference},
        "account": {"id": str(r.account_id), "code": r.account.code, "name": r.account.name},
        "received_on": r.received_on.isoformat(),
        "label": r.label,
        "payer_reference": r.payer_reference,
        "amount": money(r.amount),
        "currency": r.currency,
        "rate": {"value": str(r.rate_value), "date": r.rate_date.isoformat()},
        "amount_usd": money(r.amount_usd),
        "amount_convention": money(r.amount_convention),
        "origin": r.origin,
        "has_proof": bool(r.proof_id) or r.origin == "STATEMENT",
        "reverses": str(r.reverses_id) if r.reverses_id else None,
        "is_reversed": Receipt.objects.filter(reverses=r).exists(),
        "recorded_by": user_brief(r.recorded_by),
        "created_at": to_json_value(r.created_at),
        "is_example": r.is_example,
    }


def referentials(scope: Scope) -> dict:
    conventions = figures.conventions_for(scope)
    projects = FinanceProject.objects.select_related("dispositif").order_by("code")
    if scope.project_ids is not None:
        projects = projects.filter(id__in=scope.project_ids)
    lines = figures.scoped_lines(conventions, scope, figures.Filters())
    from finance.models import Dispositif, TreasuryAccount

    return {
        "conventions": [convention_brief(c) for c in conventions],
        "projects": [
            {"id": str(p.id), "code": p.code, "name": p.name, "dispositif": p.dispositif.code, "kind": p.kind, "is_example": p.is_example}
            for p in projects
        ],
        "lines": [
            {
                "id": str(line.id),
                "convention_id": str(line.convention_id),
                "code": line.code,
                "label": line.label,
                "rubrique": line.rubrique,
                "project_id": str(line.project_id) if line.project_id else None,
                "nature": line.nature.code if line.nature_id else None,
                "currency": line.convention.currency,
            }
            for line in lines
        ],
        "natures": [
            {"id": str(n.id), "code": n.code, "label": n.label, "aggregated_for_partner": n.aggregated_for_partner}
            for n in ExpenseNature.objects.all()
        ],
        "dispositifs": [{"code": d.code, "name": d.name} for d in Dispositif.objects.all()],
        "accounts": [
            {"id": str(a.id), "code": a.code, "name": a.name, "kind": a.kind, "currency": a.currency, "number_masked": a.number_masked}
            for a in TreasuryAccount.objects.filter(active=True)
        ]
        if scope.is_global
        else [],
    }


def internal_dashboard(auth, scope: Scope, f: figures.Filters, convention_id=None) -> dict:
    """Tableaux de bord internes (gestion, chef de projet, coordination, audit, suivi-evaluation)."""
    conventions = list(figures.conventions_for(scope))
    if convention_id:
        conventions = [c for c in conventions if str(c.id) == str(convention_id)]
    sync = sync_status()
    per_convention = []
    all_rows = []
    for c in conventions:
        rows = figures.line_rows([c], scope, f, include_unassigned=scope.is_global)
        all_rows += rows
        per_convention.append(
            {
                "convention": convention_brief(c),
                "summary": figures.summary(rows, figures.received_total([c], f) if scope.is_global else None),
                "rubriques": figures.by_rubrique(rows),
                "thresholds_provisional": c.thresholds_provisional,
            }
        )
    expenses = (
        Expense.objects.filter(convention__in=conventions)
        .select_related("convention", "budget_line", "project", "nature", "committed_by")
        .prefetch_related("documents", "signatures")
    )
    if scope.project_ids is not None:
        expenses = expenses.filter(budget_line__project_id__in=scope.project_ids)
    if scope.dispositif_codes is not None:
        expenses = expenses.filter(budget_line__dispositif__code__in=scope.dispositif_codes)
    pending = [expense_json(e) for e in expenses.filter(status__in=PENDING_STATUSES).order_by("committed_at")[:100]]
    data = {
        "scope": scope.kind,
        "generated_at": timezone.now(),
        "last_update": figures.last_update(conventions),
        "sync": sync,
        "filters": f.as_json(),
        "conventions": per_convention,
        "lines": all_rows,
        "projects": figures.by_project(all_rows),
        "monthly": figures.monthly(conventions, scope, f, with_receipts=scope.is_global),
        "pending": pending,
        "missing_documents": figures.missing_documents(expenses),
        "alerts": figures.alerts(conventions, all_rows, sync if scope.is_global else None, scope=scope),
    }
    if scope.is_global:
        data["treasury"] = figures.treasury()
        data["mobilisation"] = figures.mobilisation(conventions)
        data["consolidated_usd"] = figures.consolidated_usd(conventions, scope, f)
        data["awaiting_direction"] = [expense_json(e) for e in expenses.filter(status=ExpenseStatus.A_CONTRESIGNER).order_by("committed_at")]
    if scope.project_ids is not None:
        data["my_expenses"] = [expense_json(e) for e in expenses.order_by("-committed_at")[:200]]
    if scope.kind == "DISPOSITIFS":
        data["indicators"] = progress.for_conventions(conventions)
    return figures.jsonify(data)


def _without_pending(row: dict) -> dict:
    """Le partenaire ne voit que les operations validees (protocole, article 8)."""
    return {k: v for k, v in row.items() if k != "pending"}


def partner_dashboard(member, convention: Convention, conventions, f: figures.Filters) -> dict:
    """Espace partenaire « Reseau de transparence » (E6), niveaux 1 et 2 ; le niveau 3 viendra au lot 2."""
    scope = Scope("ALL", convention_ids={convention.id})
    level = convention.access_level
    detailed = level >= AccessLevel.DETAIL
    if not detailed:
        f = figures.Filters(date_from=f.date_from, date_to=f.date_to)
    rows = figures.line_rows([convention], scope, f, include_unassigned=True)
    data = {
        "partner": {"name": member.partner.name, "is_example": member.partner.is_example},
        "conventions": [convention_brief(c) for c in conventions],
        "convention": convention_brief(convention),
        "level": level,
        "level_note": LEVEL_NOTE if level >= AccessLevel.OPERATIONS else None,
        "generated_at": timezone.now(),
        "last_update": figures.last_update([convention]),
        "sync": {k: v for k, v in sync_status().items() if k in ("last_success_at", "connector_label")},
        "filters": f.as_json(),
        "summary": _without_pending(figures.summary(rows, figures.received_total([convention], f))),
        "rubriques": [_without_pending(r) for r in figures.by_rubrique(rows)],
        "progress": progress.for_conventions([convention]),
        "pending_reallocations": [
            {
                "id": str(r.id),
                "from_line": r.from_line.code,
                "to_line": r.to_line.code,
                "amount": r.amount,
                "reason": r.reason,
                "requested_at": r.requested_at,
            }
            for r in convention.reallocations.filter(status="PENDING_PARTNER").select_related("from_line", "to_line")
        ],
    }
    if detailed:
        data["lines"] = [{k: v for k, v in r.items() if k != "pending"} for r in rows]
        data["projects"] = [_without_pending(r) for r in figures.by_project(rows)]
        data["monthly"] = figures.monthly([convention], scope, f, with_receipts=True)
        data["operations"] = figures.operations([convention], scope, f, for_partner=True)
        data["filter_options"] = {
            "projects": [
                {"id": str(p.id), "code": p.code, "name": p.name}
                for p in FinanceProject.objects.filter(budget_lines__convention=convention).distinct().order_by("code")
            ],
            "lines": [
                {"id": str(line.id), "code": line.code, "label": line.label} for line in convention.budget_lines.order_by("order", "code")
            ],
            "natures": [
                {"id": str(n.id), "label": n.label} for n in ExpenseNature.objects.filter(budget_lines__convention=convention).distinct()
            ],
        }
    if convention.budget_versions.filter(status=BudgetVersionStatus.ACTIVE).exists() is False:
        data["notice"] = "Aucun budget n'est encore en vigueur pour cette convention."
    return figures.jsonify(data)
