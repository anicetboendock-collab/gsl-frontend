"""Indicateurs agreges, garde financiere (Partie E), alertes calculees et tache periodique idempotente."""

import datetime
import sys
import types
from decimal import Decimal

import pytest
from django.utils import timezone

from documents import official
from notifications.models import Notification
from pme_followup import indicators, tasks
from pme_followup.models import AlertLog, PmeJourney
from pme_followup.tests.conftest import API, ok

pytestmark = pytest.mark.django_db


def _finance_module(monkeypatch):
    """Module financier reel s'il est installe (sinon un module vide), sans sa fonction de depenses."""
    try:
        import finance.services as module
    except ImportError:
        module = types.ModuleType("finance.services")
        monkeypatch.setitem(sys.modules, "finance.services", module)
    monkeypatch.delattr(module, "dispositif_spending", raising=False)
    return module


@pytest.fixture
def no_finance(monkeypatch):
    """Module financier absent ou sans la fonction attendue."""
    _finance_module(monkeypatch)


@pytest.fixture
def finance(monkeypatch):
    calls = []
    module = _finance_module(monkeypatch)

    def dispositif_spending(dispositif):
        calls.append(dispositif)
        return {"USD": Decimal("3000"), "CDF": Decimal("1000000")}

    monkeypatch.setattr(module, "dispositif_spending", dispositif_spending, raising=False)
    return calls


def test_finance_guard_when_finance_data_is_unavailable(world, no_finance):
    world()
    cost = indicators.pme_indicators()["cost_per_pme"]
    assert cost == {"available": False, "message": "Données financières non encore disponibles"}


def test_finance_guard_when_spending_raises_attribute_error(world, monkeypatch):
    world()
    module = _finance_module(monkeypatch)

    def broken(dispositif):
        raise AttributeError("champ absent")

    monkeypatch.setattr(module, "dispositif_spending", broken, raising=False)
    assert indicators.pme_indicators()["cost_per_pme"]["available"] is False


def test_cost_per_pme_divides_spending_by_accompanied_pme(world, finance, make_user):
    from arbitrage.models import EvaluatedEntity

    world()
    EvaluatedEntity.objects.create(kind="SME", name="Deuxième PME SARL", owner=make_user("SME"))
    cost = indicators.pme_indicators()["cost_per_pme"]
    assert finance == ["PARCOURS_PME"]
    assert cost["available"] is True and cost["accompanied"] == 2
    assert cost["amounts"] == [
        {"currency": "CDF", "total": "1000000", "per_pme": "500000"},
        {"currency": "USD", "total": "3000", "per_pme": "1500"},
    ]
    assert indicators.cost_per_pme(0)["amounts"][0]["per_pme"] is None


def test_indicators_aggregation(submitted, capture, make_user, no_finance):
    from arbitrage.models import EvaluatedEntity

    w, dossier = submitted()
    EvaluatedEntity.objects.create(kind="SME", name="PME non diagnostiquée", sector="BTP", owner=make_user("SME"))
    with capture():
        ok(w.admin.post(f"{API}/attestations/{dossier['id']}/decision", {"outcome": "ACCORDEE", "motivation": "Conforme"}, format="json"))
    j = f"{API}/pme/{w.journey_id}"
    ok(w.officer.post(f"{j}/referencements", {"principalId": str(w.principal.id)}, format="json"), 201)
    ok(
        w.officer.post(
            f"{j}/contrats", {"title": "C1", "signedOn": "2026-10-01", "principalName": "P", "amount": "1000", "currency": "USD"}, format="json"
        ),
        201,
    )
    ok(
        w.officer.post(
            f"{j}/contrats", {"title": "C2", "signedOn": "2026-10-02", "principalName": "P", "amount": "500", "currency": "USD"}, format="json"
        ),
        201,
    )
    ok(w.officer.put(f"{j}/emplois", {"year": 2025, "jobsCount": 4}, format="json"))
    ok(w.officer.put(f"{j}/emplois", {"year": 2026, "jobsCount": 6}, format="json"))
    data = indicators.pme_indicators()
    assert data["pme_total"] == 2
    steps = {row["step"]: row["count"] for row in data["by_step"]}
    assert steps["CONTRATS"] == 1 and steps["INSCRIPTION"] == 1 and sum(steps.values()) == 2
    assert {row["class"]: row["count"] for row in data["by_class"]} == {"A": 0, "B": 1, "C": 0, "D": 0}
    assert data["not_diagnosed"] == 1
    assert data["average_class_progression"] == 1.0 and data["class_progression_sample"] == 1  # C -> B
    assert data["attested"] == 1 and data["attestations_issued"] == 1 and data["referenced"] == 1
    assert data["contracts_signed"] == 2 and data["contract_amounts"] == [{"currency": "USD", "total": "1500"}]
    assert data["jobs_declared"] == 10
    delays = {row["step"]: row for row in data["average_delays"]}
    assert delays["DIAGNOSTIC"]["count"] == 1 and delays["DIAGNOSTIC"]["average_days"] is not None
    assert delays["SUIVI_ANNUEL"]["count"] == 0 and delays["SUIVI_ANNUEL"]["average_days"] is None
    # Route : memes indicateurs, alertes par type et facettes.
    api = ok(w.officer.get(f"{API}/indicateurs"))
    assert api["pmeTotal"] == 2 and api["costPerPme"]["available"] is False
    assert {f["value"] for f in api["facets"]["sectors"]} == {"Maintenance", "BTP"}
    assert [a["kind"] for a in api["alerts"]] == ["ATTESTATION_A_RENOUVELER", "PME_INACTIVE", "PLAN_EN_RETARD"]
    assert "Dirigeant" not in str(data) and w.owner_user.email not in str(data)


def test_list_filters(ready, make_user):
    from arbitrage.models import EvaluatedEntity

    w = ready()
    EvaluatedEntity.objects.create(kind="SME", name="Bâtir RDC", sector="BTP", territory="Lubumbashi", owner=make_user("SME"))
    names = lambda q: [i["entity"]["name"] for i in ok(w.officer.get(f"{API}/pme{q}"))]  # noqa: E731
    assert names("") == ["Atelier Test SARL", "Bâtir RDC"]
    assert names("?step=FORMATION") == ["Atelier Test SARL"]
    assert names("?classification=B") == ["Atelier Test SARL"]
    assert names("?classification=NON_DIAGNOSTIQUEE") == ["Bâtir RDC"]
    assert names("?sector=BTP") == ["Bâtir RDC"]
    assert names("?territory=Kolwezi") == ["Atelier Test SARL"]
    assert names("?search=atelier") == ["Atelier Test SARL"]
    assert names("?alert=PME_INACTIVE") == []


def _age(journey_id, days):
    when = timezone.now() - datetime.timedelta(days=days)
    PmeJourney.objects.filter(id=journey_id).update(last_activity_at=when, registered_at=when)


def test_inactive_and_late_plan_alerts_are_sent_once(world, ivp, capture):
    w = world()
    evaluation = ivp(w, "40", "C", days_ago=400)
    _age(w.journey_id, 400)
    assert evaluation
    alerts = ok(w.officer.get(f"{API}/alertes"))
    assert [a["kind"] for a in alerts] == ["PME_INACTIVE"] and alerts[0]["entityName"] == "Atelier Test SARL"
    with capture():
        assert tasks.run_alerts()["PME_INACTIVE"] == 1
    assert Notification.objects.filter(user=w.officer_user, type="DEADLINE_REMINDER").count() == 1
    assert not Notification.objects.filter(user=w.owner_user, type="DEADLINE_REMINDER").exists()  # inactivite : interne seulement
    with capture():
        assert tasks.run_alerts()["PME_INACTIVE"] == 0  # idempotente
    assert Notification.objects.filter(user=w.officer_user, type="DEADLINE_REMINDER").count() == 1
    # Plan en retard : une action echue ; l'action du suivi met fin a l'inactivite.
    j = f"{API}/pme/{w.journey_id}"
    ok(w.officer.put(f"{j}/plan", {}, format="json"))
    past = (timezone.localdate() - datetime.timedelta(days=5)).isoformat()
    detail = ok(w.officer.post(f"{j}/plan/actions", {"title": "Statuts", "dueDate": past}, format="json"), 201)
    assert detail["upgrade"]["overdue"] == 1 and detail["plan"]["actions"][0]["isLate"] is True
    assert [a["kind"] for a in detail["alerts"]] == ["PLAN_EN_RETARD"]
    assert ok(w.officer.get(f"{API}/alertes?kind=PLAN_EN_RETARD"))[0]["kind"] == "PLAN_EN_RETARD"
    with capture():
        assert tasks.run_alerts() == {"ATTESTATION_A_RENOUVELER": 0, "PME_INACTIVE": 0, "PLAN_EN_RETARD": 1}
    assert Notification.objects.filter(user=w.owner_user, title="Plan de mise à niveau en retard").count() == 1
    with capture():
        assert tasks.run_alerts()["PLAN_EN_RETARD"] == 0
    # Nouvelle echeance (report motive) depassee : nouvelle alerte.
    action = detail["plan"]["actions"][0]["id"]
    later = (timezone.localdate() - datetime.timedelta(days=1)).isoformat()
    ok(w.officer.patch(f"{API}/actions/{action}", {"dueDate": later, "note": "Report accordé"}, format="json"))
    with capture():
        assert tasks.run_alerts()["PLAN_EN_RETARD"] == 1
    assert AlertLog.objects.count() == 3


def test_attestation_renewal_alert_and_renewal_dossier(submitted, capture, doc, settings):
    w, dossier = submitted()
    with capture():
        ok(w.admin.post(f"{API}/attestations/{dossier['id']}/decision", {"outcome": "ACCORDEE", "motivation": "Conforme"}, format="json"))
    assert ok(w.officer.get(f"{API}/alertes?kind=ATTESTATION_A_RENOUVELER")) == []
    # Echeance dans 60 jours (on simule la date du jour) : alerte et notification a la PME.
    from documents.models import OfficialDocument

    attestation = OfficialDocument.objects.get(kind="ATTESTATION_GCL")
    day = attestation.valid_until - datetime.timedelta(days=60)
    with capture():
        assert tasks.run_alerts(day)["ATTESTATION_A_RENOUVELER"] == 1
        assert tasks.run_alerts(day)["ATTESTATION_A_RENOUVELER"] == 0
    assert Notification.objects.filter(user=w.owner_user, title="Attestation GCL à renouveler").count() == 1
    from pme_followup import services

    journey = services.journeys_queryset().get(id=w.journey_id)
    state = services.journey_state(journey, attestation.valid_until + datetime.timedelta(days=3))
    assert state.attestation_status == official.STATUS_EXPIRED and "a expiré" in state.alerts()[0]["message"]
    # Fenetre de renouvellement elargie par reglage : un dossier de renouvellement est possible.
    settings.PME_FOLLOWUP_RENEWAL_WINDOW_DAYS = 800
    renewal = ok(w.officer.post(f"{API}/pme/{w.journey_id}/attestations", {}, format="json"), 201)
    assert renewal["isRenewal"] is True
    assert len(ok(w.officer.get(f"{API}/alertes?kind=ATTESTATION_A_RENOUVELER"))) == 1


def test_send_alerts_task_and_detached_journey(world):
    w = world()
    _age(w.journey_id, 400)
    assert tasks.send_alerts.delay().get()["PME_INACTIVE"] == 1
    # Une entite supprimee detache son parcours : il disparait de la liste sans perdre son historique.
    w.entity.delete()
    assert PmeJourney.objects.get(id=w.journey_id).entity_id is None
    assert ok(w.officer.get(f"{API}/pme")) == []
    assert w.officer.get(f"{API}/pme/{w.journey_id}").status_code == 404
