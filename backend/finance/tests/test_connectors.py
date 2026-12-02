"""Integration du logiciel comptable : connecteurs, synchronisation, concordance, releves et echange de fichiers."""

import datetime
import io
from decimal import Decimal

import pytest
from openpyxl import Workbook

from finance import sync
from finance.accounting import ConnectorError, get_connector
from finance.accounting.base import AccountingConnector, ConventionTotals, Health, PullResult, PushResult
from finance.accounting.demo import DemoConnector
from finance.accounting.file_import import FileImportConnector, parse_date, parse_decimal, parse_entries
from finance.models import AccountingEntry, AccountingPush, ConnectorState, Receipt, StatementLine, SyncRun
from finance.tests.conftest import API, err, ok

pytestmark = pytest.mark.django_db

HEADER = (
    "id_ecriture;date;journal;compte;compte_contrepartie;libelle;sens;montant;devise;taux_bcc;source;"
    "dispositif_projet;ligne_budgetaire;nature;piece;statut;ref_plateforme\n"
)


def csv_file(*rows: str) -> bytes:
    return ("﻿" + HEADER + "".join(r + "\n" for r in rows)).encode()


def xlsx_file(rows) -> bytes:
    wb = Workbook()
    ws = wb.active
    for row in rows:
        ws.append(row)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def upload(client, url, data: bytes, name: str, **extra):
    f = io.BytesIO(data)
    f.name = name
    return client.post(url, {"file": f, **extra}, format="multipart")


def test_parsers():
    assert parse_decimal("1 250,50") == Decimal("1250.50") and parse_decimal("1.250,50") == Decimal("1250.50") and parse_decimal(3) == 3
    assert parse_date("31/12/2026") == datetime.date(2026, 12, 31) and parse_date(datetime.datetime(2026, 1, 2, 3)) == datetime.date(2026, 1, 2)
    with pytest.raises(ValueError):
        parse_decimal("abc")
    with pytest.raises(ValueError):
        parse_date("hier")
    entries, errors = parse_entries(
        csv_file(
            "E1;2026-03-01;BQ;5211;6311;Frais;D;35,00;USD;;T-CONV-2;;L04;FRAIS_GESTION;R1;VALIDEE;",
            "E2;2026-03-01;BQ;5211;;X;Z;1;USD;;;;;;;;",
            ";2026-03-01;BQ;5211;;X;D;1;USD;;;;;;;;",
            "E4;2026-03-01;BQ;5211;;X;D;1;EUR;;;;;;;;",
        ),
        "j.csv",
    )
    assert [e.external_id for e in entries] == ["E1"] and len(errors) == 3
    assert parse_entries(b"a;b\n1;2\n", "x.csv")[1] == [
        "Colonnes obligatoires absentes : id_ecriture, date, compte, libelle, sens, montant, devise."
    ]
    entries, errors = parse_entries(
        xlsx_file(
            [
                HEADER.strip().split(";"),
                ["X1", datetime.date(2026, 4, 1), "BQ", "5211", "", "Intérêts", "E", 12.5, "USD", 2800, "T-CONV-2", "", "", "", "", "", ""],
            ]
        ),
        "j.xlsx",
    )
    assert not errors and entries[0].amount == Decimal("12.5") and entries[0].rate_value == Decimal("2800")


def test_demo_connector_echoes_platform_operations_and_concordance_is_exact(world, flow, capture, settings):
    settings.FINANCE_ACCOUNTING_CONNECTOR = "demo"
    with capture():
        flow.receipt(conv=1, amount="1000")
        flow.paid(conv=1, amount="250.55")
    assert AccountingPush.objects.filter(status="SENT").count() == 3  # recette, engagement valide, paiement
    run = sync.run_sync(trigger="MANUAL")
    assert run.status == "SUCCESS" and run.pulled == 2 and run.pushed == 0
    echoes = AccountingEntry.objects.exclude(platform_ref="")
    assert echoes.count() == 2 and set(echoes.values_list("direction", flat=True)) == {"ENCAISSEMENT", "DECAISSEMENT"}
    assert sync.run_sync().pulled == 0  # idempotente
    report = sync.run_concordance()
    assert report.status == "CONCORDANT" and report.max_gap == 0
    line = next(x for x in report.lines if x["reference"] == "T-CONV-2" and x["metric"] == "disbursed")
    assert line == {**line, "platform": "250.55", "connector": "250.55", "gap": "0.00"}
    state = ConnectorState.objects.get(connector="demo")
    assert state.last_success_at and state.last_status == "SUCCESS"
    # Le partenaire voit les memes chiffres que le logiciel.
    assert ok(world.client("partner2").get(f"{API}/partenaire/transparence"))["summary"]["disbursed"] == "250.55"


def test_concordance_flags_any_gap(world, flow, settings):
    settings.FINANCE_ACCOUNTING_CONNECTOR = "demo"
    flow.paid(conv=1, amount="100")  # transmission au commit non executee : le logiciel ne le connait pas
    report = sync.run_concordance()
    assert report.status == "ECART" and report.max_gap == Decimal("100.00")
    board = ok(world.client("manager").get(f"{API}/finances/tableau-de-bord"))
    assert any(a["code"] == "CONCORDANCE_GAP" for a in board["alerts"])
    run = sync.run_sync()  # la file de reprise transmet l'operation, l'echo revient
    assert run.pushed == 2
    assert sync.run_concordance().status == "CONCORDANT"


def test_own_software_entries_count_once_and_echoes_never_twice(world, flow):
    connector = FileImportConnector()
    e = flow.paid(conv=1, code="L04", amount="40")
    data = csv_file(
        "F1;2026-03-02;BQ;5211;6311;Frais bancaires;D;35;USD;;T-CONV-2;;L04;FRAIS_GESTION;RB;VALIDEE;",
        f"F2;2026-03-01;BQ;5211;;Echo paiement;D;40;USD;;T-CONV-2;;L04;FRAIS_GESTION;;VALIDEE;{e.reference}",
        "F3;2026-03-03;BQ;5211;771;Produits financiers;E;10;USD;;T-CONV-2;;;;;VALIDEE;",
        "F4;2026-03-03;BQ;5211;;Sans convention;D;5;USD;;INCONNUE;;;;;VALIDEE;",
    )
    record = sync.import_accounting_file(data=data, filename="journal.csv", user_id=world.users["manager"].id)
    assert record.row_count == 4
    totals = sync.platform_totals(world.conventions[1])
    assert totals == {"received": Decimal("10.00"), "disbursed": Decimal("75.00")}  # 40 (plateforme) + 35 (logiciel), echo ignore
    remote = {t.source_code: t for t in connector.fetch_totals(datetime.date(2026, 12, 31))}
    assert remote["T-CONV-2"].disbursed == Decimal("75.00") and remote["T-CONV-2"].received == Decimal("10.00")
    line = next(
        r
        for r in ok(world.client("manager").get(f"{API}/finances/tableau-de-bord?convention={world.conventions[1].id}"))["lines"]
        if r["code"] == "L04"
    )
    assert line["disbursed"] == "75.00"
    board = ok(world.client("manager").get(f"{API}/finances/tableau-de-bord"))
    assert any(a["code"] == "UNASSIGNED_ENTRIES" for a in board["alerts"])
    from django.core.exceptions import ValidationError as DjangoValidationError  # noqa: F401

    with pytest.raises(Exception) as exc:
        sync.import_accounting_file(data=data, filename="journal.csv", user_id=world.users["manager"].id)
    assert getattr(exc.value, "status", None) == 409


def test_accounting_file_api_and_export(world, flow, capture):
    c = world.client("manager")
    data = ok(upload(c, f"{API}/finances/comptabilite/import", csv_file("A1;2026-03-02;BQ;5211;;Frais;D;3;USD;;T-CONV-1;;;;;;"), "a.csv"), 201)
    assert data["rows"] == 1
    err(upload(c, f"{API}/finances/comptabilite/import", b"x", "a.pdf"), 400)
    err(c.post(f"{API}/finances/comptabilite/import", {}, format="multipart"), 400)
    err(upload(c, f"{API}/finances/comptabilite/import", csv_file("bad;;;;;;;;;;;;;;;;"), "bad.csv"), 400)
    with capture():
        flow.receipt(conv=0, amount="10")
    response = c.get(f"{API}/finances/comptabilite/export?since=2026-01-01")
    assert response.status_code == 200 and b"REC-" in response.content and response.content.startswith("﻿".encode())
    assert c.get(f"{API}/finances/comptabilite/export?since=bad").status_code == 200


def test_file_connector_pull_from_directory_and_push_to_outbox(world, flow, tmp_path, settings):
    inbox, outbox = tmp_path / "in", tmp_path / "out"
    inbox.mkdir()
    (inbox / "j1.csv").write_bytes(csv_file("D1;2026-03-02;BQ;5211;;Frais;D;3;USD;;T-CONV-1;;;;;;"))
    (inbox / "notes.txt").write_text("ignore")
    settings.FINANCE_ACCOUNTING_CONNECTOR, settings.FINANCE_IMPORT_DIR, settings.FINANCE_EXPORT_DIR = "file", str(inbox), str(outbox)
    run = sync.run_sync()
    assert run.status == "SUCCESS" and run.pulled == 1
    assert sync.run_sync().pulled == 0  # fichier deja importe (empreinte)
    e = flow.paid(conv=0, amount="12")
    push = sync.push_operation("EXPENSE_PAYMENT", e.payments.get().id)
    assert push.status == "QUEUED" and any(outbox.iterdir())
    assert get_connector().health().ok is True
    settings.FINANCE_IMPORT_DIR = str(tmp_path / "absent")
    assert get_connector().health().ok is False
    assert sync.run_sync().status == "PARTIAL"
    settings.FINANCE_EXPORT_DIR = "/dev/null/impossible"
    assert sync.push_operation("RECEIPT", flow.receipt(conv=0, amount="1").id).status == "FAILED"


class BrokenConnector(AccountingConnector):
    code = "demo"
    label = "En panne"

    def pull(self, cursor):
        raise ConnectorError("Logiciel injoignable")

    def push(self, operation):
        raise ConnectorError("Logiciel injoignable")

    def fetch_totals(self, as_of):
        raise ConnectorError("Logiciel injoignable")

    def health(self):
        return Health(False, "En panne")


def test_connector_outage_is_reported_never_silent(world, flow):
    flow.receipt(conv=0, amount="5")
    run = sync.run_sync(connector=BrokenConnector())
    assert run.status == "FAILED" and "injoignable" in run.errors[-1]
    assert AccountingPush.objects.filter(status="FAILED").exists()
    assert sync.run_concordance(connector=BrokenConnector()).status == "INDISPONIBLE"
    board = ok(world.client("manager").get(f"{API}/finances/tableau-de-bord"))
    assert {"SYNC_FAILED", "SYNC_STALE"} <= {a["code"] for a in board["alerts"]}
    with pytest.raises(ConnectorError):
        get_connector("inconnu")


class AccountsConnector(DemoConnector):
    def pull(self, cursor):
        from finance.accounting.base import AccountDTO, EntryDTO

        return PullResult(
            entries=[
                EntryDTO("Z1", datetime.date(2026, 3, 1), "5211", "Frais CDF", "DECAISSEMENT", Decimal("2800"), "CDF", source_code="T-CONV-2")
            ],
            accounts=[AccountDTO("ACH-01", "Compte vu dans le logiciel", "BANK", "USD", "5219")],
            next_cursor="c2",
        )

    def push(self, operation):
        return PushResult("SENT", "X")

    def fetch_totals(self, as_of):
        return [ConventionTotals("T-CONV-2", "USD", Decimal("0"), Decimal("1.00"))]


def test_pulled_accounts_and_currency_conversion(world):
    run = sync.run_sync(connector=AccountsConnector())
    assert run.cursor_after == "c2"
    entry = AccountingEntry.objects.get(external_id="Z1")
    assert entry.amount_convention == Decimal("1.00") and entry.amount_usd == Decimal("1.00")  # 2 800 CDF au taux de 2 800
    from finance.models import TreasuryAccount

    assert TreasuryAccount.objects.filter(code="ACH-01").exists()
    assert sync.run_concordance(connector=AccountsConnector()).status == "CONCORDANT"


def test_sync_api(world, flow, settings):
    settings.FINANCE_ACCOUNTING_CONNECTOR = "demo"
    c = world.client("manager")
    data = ok(c.post(f"{API}/finances/synchronisation"))
    assert data["status"] == "SUCCESS"
    ok(c.post(f"{API}/finances/concordance"))
    status = ok(c.get(f"{API}/finances/synchronisation"))
    assert status["health"]["ok"] and status["runs"] and status["reports"]
    err(world.client("validator").post(f"{API}/finances/synchronisation"), 403)
    assert SyncRun.objects.filter(trigger="MANUAL").count() == 1
    from finance import tasks

    assert tasks.daily_sync() == "SUCCESS" and tasks.daily_concordance() in ("CONCORDANT", "ECART")


def test_statement_import_and_assignment(world):
    c = world.client("manager")
    csv = b"date;libelle;credit;debit;reference\n2026-03-01;Versement partenaire;1000;;VIR1\n2026-03-02;Frais;;12;F1\n"
    data = ok(upload(c, f"{API}/finances/releves", csv, "releve.csv", accountId=str(world.accounts["usd"].id)), 201)
    assert data["rows"] == 2
    err(upload(c, f"{API}/finances/releves", csv, "releve.csv", accountId=str(world.accounts["usd"].id)), 409)
    err(upload(c, f"{API}/finances/releves", b"date;libelle\n2026-01-01;x\n", "r2.csv", accountId=str(world.accounts["usd"].id)), 400)
    err(c.post(f"{API}/finances/releves", {}, format="multipart"), 400)
    lines = ok(c.get(f"{API}/finances/releves/lignes"))["rows"]
    assert [x["amount"] for x in lines] == ["1000.00"]
    receipt = ok(
        c.post(f"{API}/finances/releves/lignes/{lines[0]['id']}/affectation", {"conventionId": str(world.conventions[1].id)}, format="json"), 201
    )
    assert receipt["origin"] == "STATEMENT" and receipt["hasProof"] is True and Receipt.objects.count() == 1
    err(
        c.post(f"{API}/finances/releves/lignes/{lines[0]['id']}/affectation", {"conventionId": str(world.conventions[1].id)}, format="json"), 409
    )
    debit = StatementLine.objects.get(amount__lt=0)
    err(c.post(f"{API}/finances/releves/lignes/{debit.id}/affectation", {"conventionId": str(world.conventions[1].id)}, format="json"), 400)
    xlsx = xlsx_file([["Date", "Libellé", "Montant", "Devise"], [datetime.date(2026, 3, 5), "Mobile Money", 50, "USD"]])
    assert ok(upload(c, f"{API}/finances/releves", xlsx, "mm.xlsx", accountId=str(world.accounts["mm"].id)), 201)["rows"] == 1
