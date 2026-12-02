"""Suivi-evaluation consolide : cadre de resultats, cibles (`me:configure`), cout par resultat, rapports."""

import sys
import types
from decimal import Decimal

import pytest

from juries import indicators
from juries.models import ActivityReport, ResultTarget
from juries.tests.conftest import API, advance, client_for, ok

pytestmark = pytest.mark.django_db
URL = f"{API}/suivi-jurys/suivi-evaluation"


@pytest.fixture
def no_finance(monkeypatch):
    monkeypatch.setitem(sys.modules, "finance.services", None)  # import impossible


@pytest.fixture
def finance(monkeypatch):
    module = types.ModuleType("finance.services")
    amounts = {"MEMOIRE_PROJET": {"USD": Decimal("8000")}, "PARCOURS_PME": {"USD": Decimal("3000")}, "BOOTCAMP": {}}
    module.dispositif_spending = lambda *, dispositif: amounts[dispositif]
    monkeypatch.setitem(sys.modules, "finance.services", module)


@pytest.fixture
def pme(monkeypatch):
    module = types.ModuleType("pme_followup.indicators")
    module.pme_indicators = lambda: {
        "pme_total": 6,
        "by_step": [],
        "by_class": [],
        "average_class_progression": 0.5,
        "attested": 2,
        "referenced": 1,
        "contracts_signed": 3,
        "jobs_declared": 12,
        "cost_per_pme": None,
    }
    monkeypatch.setitem(sys.modules, "pme_followup.indicators", module)


@pytest.fixture
def no_pme(monkeypatch):
    monkeypatch.setitem(sys.modules, "pme_followup.indicators", None)


def _indicator(data, code):
    return next(i for i in data["indicators"] if i["code"] == code)


def test_targets_editable_only_with_me_configure(jury):
    j = jury()
    body = {"period": "2026", "targets": [{"indicator": "MP_ENTREPRISES_CREEES", "target": "4", "note": "Cible annuelle"}]}
    assert j.officer.put(f"{URL}/cibles", body, format="json").status_code == 403
    assert ok(j.officer.get(URL))["canConfigure"] is False
    data = ok(j.admin.put(f"{URL}/cibles", body, format="json"))
    assert data["canConfigure"] is True
    assert _indicator(data, "MP_ENTREPRISES_CREEES")["target"] == "4"
    ok(j.admin.put(f"{URL}/cibles", {"period": "2026", "targets": [{"indicator": "MP_ENTREPRISES_CREEES", "target": "5"}]}, format="json"))
    assert ResultTarget.objects.get(indicator="MP_ENTREPRISES_CREEES", period="2026").target == Decimal("5")
    assert j.admin.put(f"{URL}/cibles", {"period": "26", "targets": []}, format="json").status_code == 400
    assert (
        j.admin.put(f"{URL}/cibles", {"period": "2026", "targets": [{"indicator": "INCONNU", "target": "1"}]}, format="json").status_code == 400
    )


def test_framework_with_finance_and_pme(jury, finance, pme):
    j = jury()
    advance(j, "published")
    ok(j.admin.put(f"{URL}/cibles", {"period": "2026", "targets": [{"indicator": "MP_ENTREPRISES_CREEES", "target": "2"}]}, format="json"))
    data = ok(j.officer.get(f"{URL}?period=2026"))
    created = _indicator(data, "MP_ENTREPRISES_CREEES")
    assert created["value"] == 1 and created["rate"] == 0.5
    assert _indicator(data, "PME_EMPLOIS")["value"] == 12 and data["pmeAvailable"] is True
    assert _indicator(data, "JURY_SESSIONS_TENUES")["value"] == 1
    memoire = next(r for r in data["costPerResult"] if r["dispositif"] == "MEMOIRE_PROJET")
    assert memoire["available"] is True and memoire["spending"] == [{"currency": "USD", "amount": "8000"}]
    per_issue = next(c for c in memoire["costs"] if c["label"].startswith("par issue"))
    assert per_issue["results"] == 1 and per_issue["amount"] == "8000"
    pme_cost = next(r for r in data["costPerResult"] if r["dispositif"] == "PARCOURS_PME")
    assert next(c for c in pme_cost["costs"] if c["label"] == "par MPME accompagnée")["amount"] == "500"
    bootcamp = next(r for r in data["costPerResult"] if r["dispositif"] == "BOOTCAMP")
    assert bootcamp["available"] is True and bootcamp["costs"] == []


def test_framework_without_finance_nor_pme(jury, no_finance, no_pme):
    j = jury()
    data = ok(j.officer.get(URL))
    assert data["pmeAvailable"] is False and data["pmeMessage"] == indicators.PME_UNAVAILABLE
    assert _indicator(data, "PME_ACCOMPAGNEES")["available"] is False
    assert all(r["available"] is False and r["message"] == "Données financières non encore disponibles" for r in data["costPerResult"])


def test_finance_module_without_function_and_failures(monkeypatch):
    module = types.ModuleType("finance.services")
    monkeypatch.setitem(sys.modules, "finance.services", module)
    assert indicators.finance_spending("BOOTCAMP")["available"] is False

    def boom(*, dispositif):
        raise RuntimeError("panne")

    module.dispositif_spending = boom
    assert indicators.finance_spending("BOOTCAMP") == {"available": False, "message": indicators.FINANCE_UNAVAILABLE}
    failing = types.ModuleType("pme_followup.indicators")
    failing.pme_indicators = lambda: 1 / 0
    monkeypatch.setitem(sys.modules, "pme_followup.indicators", failing)
    assert indicators.pme_data() is None


def test_me_read_is_required(make_user):
    assert client_for(make_user("COMPANY")).get(URL).status_code == 403


def test_activity_report_generation(jury, finance, no_pme):
    j = jury()
    advance(j, "signed")
    body = {"periodStart": "2026-01-01", "periodEnd": "2026-12-31"}
    assert (
        j.officer.post(f"{API}/suivi-jurys/rapports", {"periodStart": "2026-12-31", "periodEnd": "2026-01-01"}, format="json").status_code == 400
    )
    assert (
        j.officer.post(f"{API}/suivi-jurys/rapports", {"periodStart": "2024-01-01", "periodEnd": "2026-01-01"}, format="json").status_code == 400
    )
    report = ok(j.officer.post(f"{API}/suivi-jurys/rapports", body, format="json"), 201)
    assert len(report["fileHash"]) == 64 and len(report["dataHash"]) == 64
    row = ActivityReport.objects.get(id=report["id"])
    assert row.data["sessions"][0]["reference"].startswith("JS-")
    response = j.officer.get(f"{API}/suivi-jurys/rapports/{report['id']}/fichier")
    assert response.status_code == 200 and response.content.startswith(b"%PDF")
    assert j.officer.get(f"{API}/suivi-jurys/rapports/nope/fichier").status_code == 404
    assert ok(j.officer.get(URL))["reports"][0]["id"] == report["id"]
    assert client_for(j.users["INVESTISSEUR"]).post(f"{API}/suivi-jurys/rapports", body, format="json").status_code == 403
