"""
Synchronisation avec le logiciel comptable et controle de concordance (Partie E §5).

- `push_operation` : transmet une operation validee des sa validation (tache Celery au commit) ;
  toute operation non transmise est reprise par la synchronisation quotidienne (file de reprise).
- `run_sync` : reprise des transmissions en echec, puis lecture des ecritures, budgets et comptes
  depuis le curseur ; met a jour « derniere synchronisation » (affichee sur tous les tableaux de bord).
- `run_concordance` : rapport quotidien, convention par convention, des totaux de la plateforme
  face a ceux du logiciel ; tout ecart (meme d'un centime) est signale.
"""

import datetime
import hashlib
import logging
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from finance import journal
from finance.accounting import ConnectorError, get_connector
from finance.accounting.base import EntryDTO, OperationDTO
from finance.models import (
    AccountingEntry,
    AccountingImportFile,
    AccountingPush,
    BudgetLine,
    ConcordanceReport,
    ConcordanceStatus,
    ConnectorState,
    Convention,
    EntryDirection,
    Expense,
    ExpenseNature,
    ExpensePayment,
    ExpenseStatus,
    FinanceProject,
    PushStatus,
    Receipt,
    SyncRun,
    SyncStatus,
    TreasuryAccount,
)
from finance.money import ZERO, cents, convert

logger = logging.getLogger("finance")


# --- Plateforme -> logiciel -------------------------------------------------------------------------------


def operation_for(object_type: str, object_id) -> OperationDTO:
    if object_type == "RECEIPT":
        r = Receipt.objects.select_related("convention", "account").get(id=object_id)
        return OperationDTO(
            object_type=object_type,
            object_id=str(r.id),
            reference=r.reference,
            operation_date=r.received_on,
            label=r.label,
            amount=r.amount,
            currency=r.currency,
            rate_value=r.rate_value,
            amount_convention=r.amount_convention,
            direction=EntryDirection.ENCAISSEMENT,
            source_code=r.convention.analytic_code,
            dispositif_code="",
            project_code="",
            budget_line_code="",
            nature_code="",
            account_code=r.account.syscohada_account,
            pieces=[{"sha256": r.proof.checksum_sha256, "name": r.proof.original_name}] if r.proof_id else [],
        )
    if object_type == "EXPENSE_PAYMENT":
        p = ExpensePayment.objects.select_related(
            "expense__convention", "expense__budget_line__dispositif", "expense__project", "expense__nature", "account"
        ).get(id=object_id)
        e = p.expense
        amount, date, account = p.amount, p.paid_on, p.account.syscohada_account
        direction = EntryDirection.DECAISSEMENT
        conv_amount = p.amount_convention
    else:
        e = Expense.objects.select_related("convention", "budget_line__dispositif", "project", "nature").get(id=object_id)
        amount, date, account = e.amount, e.committed_at.date(), ""
        direction = EntryDirection.AUTRE
        conv_amount = e.amount_convention
    return OperationDTO(
        object_type=object_type,
        object_id=str(object_id),
        reference=e.reference,
        operation_date=date,
        label=e.label,
        amount=amount,
        currency=e.currency,
        rate_value=e.rate_value,
        amount_convention=conv_amount,
        direction=direction,
        source_code=e.convention.analytic_code,
        dispositif_code=e.budget_line.dispositif.code,
        project_code=e.project.code if e.project_id else "",
        budget_line_code=e.budget_line.code,
        nature_code=e.nature.code,
        account_code=account,
        pieces=[{"sha256": d.sha256, "kind": d.kind, "name": d.original_name} for d in e.documents.all()],
    )


def push_operation(object_type: str, object_id, connector=None) -> AccountingPush:
    connector = connector or get_connector()
    op = operation_for(object_type, object_id)
    try:
        result = connector.push(op)
    except ConnectorError as exc:
        result_status, external_id, error = PushStatus.FAILED, "", str(exc)
    else:
        result_status, external_id, error = result.status, result.external_id, result.error
    return AccountingPush.objects.create(
        connector=connector.code,
        object_type=object_type,
        object_id=object_id,
        reference=op.reference,
        payload=op.as_payload(),
        status=result_status,
        external_id=external_id,
        error=error,
    )


def pending_operations(connector_code: str) -> list[tuple[str, object]]:
    """Operations validees jamais transmises avec succes (file de reprise)."""
    done = set(
        AccountingPush.objects.filter(connector=connector_code, status__in=(PushStatus.SENT, PushStatus.QUEUED)).values_list(
            "object_type", "object_id"
        )
    )
    ops = [("RECEIPT", r) for r in Receipt.objects.values_list("id", flat=True)]
    ops += [("EXPENSE_PAYMENT", p) for p in ExpensePayment.objects.values_list("id", flat=True)]
    ops += [
        ("EXPENSE_COMMITMENT", e)
        for e in Expense.objects.filter(status__in=(ExpenseStatus.VALIDEE, ExpenseStatus.PAYEE, ExpenseStatus.CONTREPASSEE)).values_list(
            "id", flat=True
        )
    ]
    return [(t, i) for t, i in ops if (t, i) not in done]


# --- Logiciel -> plateforme -------------------------------------------------------------------------------


def _resolve(dto: EntryDTO, conventions: dict, connector_code: str, run) -> AccountingEntry:
    from finance.money import rate_of_the_day

    convention = conventions.get(dto.source_code)
    line = BudgetLine.objects.filter(convention=convention, code=dto.budget_line_code).first() if convention and dto.budget_line_code else None
    project = FinanceProject.objects.filter(code=dto.project_code).first() if dto.project_code else None
    nature = ExpenseNature.objects.filter(code=dto.nature_code).first() if dto.nature_code else None
    rate = dto.rate_value
    if rate is None:
        try:
            rate = rate_of_the_day(dto.entry_date).value
        except Exception:  # aucun taux : montants en devise de la convention indisponibles, signales en alerte
            rate = None
    amount_convention = (
        convert(dto.amount, dto.currency, convention.currency, rate)
        if (convention and rate) or (convention and dto.currency == convention.currency)
        else None
    )
    amount_usd = convert(dto.amount, dto.currency, "USD", rate) if rate or dto.currency == "USD" else None
    amount_cdf = convert(dto.amount, dto.currency, "CDF", rate) if rate or dto.currency == "CDF" else None
    return AccountingEntry(
        connector=connector_code,
        external_id=dto.external_id[:80],
        entry_date=dto.entry_date,
        journal_code=dto.journal_code[:12],
        account_code=dto.account_code[:12],
        counterpart_account_code=dto.counterpart_account_code[:12],
        label=dto.label[:240],
        direction=dto.direction,
        amount=cents(dto.amount),
        currency=dto.currency,
        rate_value=rate,
        amount_convention=amount_convention,
        amount_usd=amount_usd,
        amount_cdf=amount_cdf,
        source_code=dto.source_code[:24],
        project_code=dto.project_code[:32],
        budget_line_code=dto.budget_line_code[:24],
        nature_code=dto.nature_code[:24],
        piece_reference=dto.piece_reference[:120],
        status_label=dto.status_label[:40],
        platform_ref=dto.platform_ref[:24],
        convention=convention,
        budget_line=line,
        project=project or (line.project if line else None),
        nature=nature,
        sync_run=run,
        raw=dto.raw,
        is_example=connector_code == "demo",
    )


def store_entries(entries: list[EntryDTO], connector_code: str, run: SyncRun | None) -> int:
    conventions = {c.analytic_code: c for c in Convention.objects.all()}
    conventions.update({c.reference: c for c in conventions.values()})
    known = set(AccountingEntry.objects.filter(connector=connector_code).values_list("external_id", flat=True))
    new = []
    for dto in entries:
        if dto.external_id in known:
            continue
        known.add(dto.external_id)
        new.append(_resolve(dto, conventions, connector_code, run))
    AccountingEntry.objects.bulk_create(new)
    return len(new)


def _store_accounts(accounts) -> None:
    for dto in accounts:
        TreasuryAccount.objects.get_or_create(
            code=dto.code[:24],
            defaults={
                "name": dto.name[:160],
                "kind": dto.kind,
                "currency": dto.currency,
                "syscohada_account": dto.syscohada_account[:12],
                "institution": dto.institution[:120],
            },
        )


def run_sync(*, trigger: str = "SCHEDULED", user_id=None, roles=None, connector=None) -> SyncRun:
    connector = connector or get_connector()
    state, _ = ConnectorState.objects.get_or_create(connector=connector.code)
    run = SyncRun.objects.create(connector=connector.code, trigger=trigger, cursor_before=state.cursor, triggered_by_id=user_id)
    errors: list[str] = []
    pushed = 0
    try:
        for object_type, object_id in pending_operations(connector.code):
            push = push_operation(object_type, object_id, connector)
            if push.status == PushStatus.FAILED:
                errors.append(f"Transmission {push.reference} : {push.error}")
            else:
                pushed += 1
        result = connector.pull(state.cursor)
        with transaction.atomic():
            pulled = store_entries(result.entries, connector.code, run)
            _store_accounts(result.accounts)
            for f in result.files:
                AccountingImportFile.objects.get_or_create(
                    connector=connector.code,
                    sha256=f["sha256"],
                    defaults={"filename": f["filename"][:255], "row_count": f["row_count"], "errors": f["errors"]},
                )
        errors += result.errors
        status = SyncStatus.PARTIAL if errors else SyncStatus.SUCCESS
        state.cursor = result.next_cursor or state.cursor
    except ConnectorError as exc:
        status, pulled = SyncStatus.FAILED, 0
        errors.append(str(exc))
    now = timezone.now()
    run.status, run.finished_at, run.pulled, run.pushed, run.errors, run.cursor_after = status, now, pulled, pushed, errors[:50], state.cursor
    run.save()
    state.last_run_at, state.last_status, state.last_error = now, status, "\n".join(errors[:5])
    if status != SyncStatus.FAILED:
        state.last_success_at = now
    state.save()
    journal.record(
        action="sync.completed",
        object_type="SyncRun",
        object_id=run.id,
        actor_id=user_id,
        actor_roles=roles,
        payload={"connector": connector.code, "status": status, "pulled": pulled, "pushed": pushed, "errors": len(errors)},
    )
    return run


def import_accounting_file(*, data: bytes, filename: str, user_id, roles=None) -> AccountingImportFile:
    """Fichier d'ecritures televerse par le gestionnaire financier (connecteur d'echange de fichiers)."""
    from core.errors import ConflictError, ValidationError
    from core.storage import put_encrypted_object
    from finance.accounting.file_import import FileImportConnector, parse_entries
    from finance.services import _check_import_file

    _check_import_file(data, filename)
    digest = hashlib.sha256(data).hexdigest()
    code = FileImportConnector.code
    if AccountingImportFile.objects.filter(connector=code, sha256=digest).exists():
        raise ConflictError("Ce fichier d'écritures a déjà été importé.")
    entries, errors = parse_entries(data, filename)
    if errors and not entries:
        raise ValidationError("Fichier d'écritures illisible : " + " ".join(errors[:5]))
    stored = put_encrypted_object(data, f"finance/{user_id}", filename)
    run = SyncRun.objects.create(connector=code, trigger="MANUAL", triggered_by_id=user_id)
    with transaction.atomic():
        pulled = store_entries(entries, code, run)
        record = AccountingImportFile.objects.create(
            connector=code,
            sha256=digest,
            filename=filename[:255],
            storage_key=stored["storage_key"],
            row_count=pulled,
            errors=errors[:50],
            imported_by_id=user_id,
        )
    now = timezone.now()
    run.status, run.finished_at, run.pulled, run.errors = (SyncStatus.PARTIAL if errors else SyncStatus.SUCCESS), now, pulled, errors[:50]
    run.save()
    state, _ = ConnectorState.objects.get_or_create(connector=code)
    state.last_run_at, state.last_success_at, state.last_status = now, now, run.status
    state.save()
    journal.record(
        action="accounting.file_imported",
        object_type="AccountingImportFile",
        object_id=record.id,
        actor_id=user_id,
        actor_roles=roles,
        payload={"file": filename, "sha256": digest, "rows": pulled, "errors": len(errors)},
    )
    return record


# --- Concordance --------------------------------------------------------------------------------------------


def platform_totals(convention: Convention, as_of: datetime.date | None = None) -> dict:
    """Totaux de la plateforme : operations du circuit + ecritures nees dans le logiciel (jamais les echos)."""
    receipts = Receipt.objects.filter(convention=convention)
    payments = ExpensePayment.objects.filter(expense__convention=convention)
    own = AccountingEntry.objects.filter(convention=convention, platform_ref="")
    if as_of:
        receipts, payments, own = receipts.filter(received_on__lte=as_of), payments.filter(paid_on__lte=as_of), own.filter(entry_date__lte=as_of)
    own_in = own.filter(direction=EntryDirection.ENCAISSEMENT).aggregate(t=Sum("amount_convention"))["t"] or ZERO
    own_out = own.filter(direction=EntryDirection.DECAISSEMENT).aggregate(t=Sum("amount_convention"))["t"] or ZERO
    return {
        "received": (receipts.aggregate(t=Sum("amount_convention"))["t"] or ZERO) + own_in,
        "disbursed": (payments.aggregate(t=Sum("amount_convention"))["t"] or ZERO) + own_out,
    }


def run_concordance(*, user_id=None, roles=None, connector=None, as_of: datetime.date | None = None) -> ConcordanceReport:
    connector = connector or get_connector()
    as_of = as_of or timezone.localdate()
    try:
        remote = {t.source_code: t for t in connector.fetch_totals(as_of)}
    except ConnectorError as exc:
        report = ConcordanceReport.objects.create(
            connector=connector.code,
            report_date=as_of,
            status=ConcordanceStatus.INDISPONIBLE,
            lines=[],
            message=str(exc),
            triggered_by_id=user_id,
        )
    else:
        lines, max_gap = [], Decimal("0")
        for convention in Convention.objects.order_by("reference"):
            mine = platform_totals(convention, as_of)
            theirs = remote.get(convention.analytic_code)
            for metric in ("received", "disbursed"):
                connector_value = getattr(theirs, metric) if theirs else ZERO
                gap = cents(mine[metric] - connector_value)
                max_gap = max(max_gap, abs(gap))
                lines.append(
                    {
                        "convention_id": str(convention.id),
                        "reference": convention.reference,
                        "currency": convention.currency,
                        "metric": metric,
                        "platform": str(cents(mine[metric])),
                        "connector": str(cents(connector_value)),
                        "gap": str(gap),
                    }
                )
        status = ConcordanceStatus.ECART if max_gap > 0 else ConcordanceStatus.CONCORDANT
        message = "Les totaux concordent au centime." if status == ConcordanceStatus.CONCORDANT else f"Écart maximal : {cents(max_gap)}."
        report = ConcordanceReport.objects.create(
            connector=connector.code,
            report_date=as_of,
            status=status,
            lines=lines,
            max_gap=cents(max_gap),
            message=message,
            triggered_by_id=user_id,
        )
    journal.record(
        action="concordance.reported",
        object_type="ConcordanceReport",
        object_id=report.id,
        actor_id=user_id,
        actor_roles=roles,
        payload={"connector": connector.code, "status": report.status, "maxGap": str(report.max_gap)},
    )
    return report


def sync_status() -> dict:
    """« Derniere synchronisation » du connecteur actif, affichee sur tous les tableaux de bord."""
    connector = get_connector()
    state = ConnectorState.objects.filter(connector=connector.code).first()
    report = ConcordanceReport.objects.filter(connector=connector.code).first()
    return {
        "connector": connector.code,
        "connector_label": connector.label,
        "last_run_at": state.last_run_at if state else None,
        "last_success_at": state.last_success_at if state else None,
        "last_status": state.last_status if state else "",
        "last_error": state.last_error if state else "",
        "concordance": {"status": report.status, "report_date": report.report_date, "max_gap": report.max_gap, "run_at": report.run_at}
        if report
        else None,
    }
