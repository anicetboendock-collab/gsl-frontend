"""
Connecteur de demonstration : simule le logiciel comptable avec des donnees FICTIVES marquees
« EXEMPLE » (Partie E, note pour l'integration web : aucune donnee reelle en environnement de test).

- `push` accepte toute operation (identifiant externe `DEMO-<reference>`) ;
- `pull` renvoie l'echo comptable de chaque operation transmise (`platform_ref` renseigne) et, pour
  les conventions d'exemple, quelques ecritures nees dans le logiciel (frais bancaires, produits
  financiers) ; identifiants deterministes, donc synchronisation idempotente ;
- `fetch_totals` : totaux du « logiciel », c'est-a-dire de toutes les ecritures qu'il a renvoyees.
"""

import datetime
from decimal import Decimal

from finance.accounting.base import AccountingConnector, EntryDTO, Health, OperationDTO, PullResult, PushResult
from finance.accounting.file_import import LedgerTotalsMixin

EXAMPLE = "EXEMPLE"


class DemoConnector(LedgerTotalsMixin, AccountingConnector):
    code = "demo"
    label = "Connecteur de démonstration (données EXEMPLE)"
    supports_realtime_push = True

    def push(self, operation: OperationDTO) -> PushResult:
        return PushResult("SENT", external_id=f"DEMO-{operation.reference}-{operation.object_id[:8]}")

    def _own_entries(self) -> list[EntryDTO]:
        from finance.models import Convention

        entries = []
        for convention in Convention.objects.filter(is_example=True).select_related("dedicated_account").order_by("reference"):
            line = convention.budget_lines.filter(nature__code="FRAIS_GESTION").first()
            account = convention.dedicated_account.syscohada_account if convention.dedicated_account else "5211"
            start = convention.start_date or datetime.date(2026, 1, 1)
            common = {"currency": convention.currency, "source_code": convention.analytic_code, "account_code": account}
            factor = Decimal("1") if convention.currency == "USD" else Decimal("2800")
            entries.append(
                EntryDTO(
                    external_id=f"DEMO-OWN-{convention.analytic_code}-FRAIS",
                    entry_date=start + datetime.timedelta(days=45),
                    journal_code="BQ",
                    counterpart_account_code="6311",
                    label=f"Frais de tenue de compte bancaire ({EXAMPLE})",
                    direction="DECAISSEMENT",
                    amount=Decimal("35.00") * factor,
                    budget_line_code=line.code if line else "",
                    nature_code="FRAIS_GESTION",
                    piece_reference="RELEVE-BANCAIRE",
                    status_label="VALIDEE",
                    **common,
                )
            )
            entries.append(
                EntryDTO(
                    external_id=f"DEMO-OWN-{convention.analytic_code}-PRODUITS",
                    entry_date=start + datetime.timedelta(days=60),
                    journal_code="BQ",
                    counterpart_account_code="771",
                    label=f"Produits financiers affectés à la convention ({EXAMPLE})",
                    direction="ENCAISSEMENT",
                    amount=Decimal("12.50") * factor,
                    piece_reference="RELEVE-BANCAIRE",
                    status_label="VALIDEE",
                    **common,
                )
            )
        return entries

    def pull(self, cursor: str) -> PullResult:
        from finance.models import AccountingPush, PushStatus

        entries = self._own_entries()
        pushes = AccountingPush.objects.filter(connector=self.code, status=PushStatus.SENT).order_by("attempted_at")
        for push in pushes:
            op = push.payload
            if op.get("direction") not in ("ENCAISSEMENT", "DECAISSEMENT"):
                continue
            entries.append(
                EntryDTO(
                    external_id=push.external_id or f"DEMO-{push.reference}-{str(push.object_id)[:8]}",
                    entry_date=datetime.date.fromisoformat(op["operation_date"]),
                    journal_code="BQ",
                    account_code=op.get("account_code") or "5211",
                    label=op.get("label", "")[:240],
                    direction=op["direction"],
                    amount=Decimal(op["amount"]),
                    currency=op["currency"],
                    rate_value=Decimal(op["rate_value"]) if op.get("rate_value") else None,
                    source_code=op.get("source_code", ""),
                    project_code=op.get("project_code", ""),
                    budget_line_code=op.get("budget_line_code", ""),
                    nature_code=op.get("nature_code", ""),
                    piece_reference=op.get("reference", ""),
                    status_label="VALIDEE",
                    platform_ref=push.reference,
                )
            )
        last = pushes.last()
        return PullResult(entries=entries, next_cursor=last.attempted_at.isoformat() if last else cursor)

    def health(self) -> Health:
        return Health(True, "Connecteur de démonstration : données fictives marquées « EXEMPLE ».", {})
