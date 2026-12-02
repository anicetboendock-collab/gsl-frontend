"""Contrat avec le suivi des boursiers : `create_payment_request` et le signal `payment_executed`."""

import uuid
from decimal import Decimal

import pytest

from core.errors import CodedError, ConflictError, ValidationError
from finance import services
from finance.signals import payment_executed
from finance.tests.conftest import API, ok

pytestmark = pytest.mark.django_db
ORIGIN = "FOLLOWUP_TRANCHE"


@pytest.fixture
def officer(mfa_user):
    return mfa_user("FOLLOWUP_OFFICER")


@pytest.fixture
def route(world):
    return services.set_payment_route(
        world.auth["coordinator"], origin=ORIGIN, project_ref="", budget_line_id=world.line(1, "L01").id, nature_code="BOURSE"
    )


def request(officer, world, origin_id=None, amount="1000", **kw):
    return services.create_payment_request(
        origin=kw.pop("origin", ORIGIN),
        origin_id=origin_id or uuid.uuid4(),
        amount=Decimal(amount),
        currency=kw.pop("currency", "USD"),
        beneficiary_user_id=world.users["partner1"].id,
        project_ref=kw.pop("project_ref", "dossier-1"),
        label="Bourse — Plan de recherche — Nom Prénom",
        requested_by=kw.pop("requested_by", officer),
    )


def test_request_enters_the_circuit_at_engaged_step_and_is_idempotent(world, officer, route):
    origin_id = uuid.uuid4()
    pr = request(officer, world, origin_id)
    assert pr.status == "ENGAGEE" and pr.id and pr.budget_line_id == world.line(1, "L01").id and pr.nature.code == "BOURSE"
    assert pr.committed_by_id == officer.id and pr.origin == ORIGIN and pr.origin_id == origin_id
    assert request(officer, world, origin_id).id == pr.id  # idempotente
    with pytest.raises(ConflictError):
        request(officer, world, origin_id, amount="999")
    # Le demandeur ne valide pas sa propre demande ; un validateur, oui.
    from core.permissions import AuthContext

    with pytest.raises(CodedError):
        services.validate_expense(
            AuthContext(user_id=str(officer.id), roles=["FOLLOWUP_OFFICER", "FINANCE_VALIDATOR"], mfa_verified=True),
            pr.id,
            decision="APPROVE",
            no_conflict_declared=True,
        )


def test_project_specific_route_wins_and_missing_route_is_explicit(world, officer, route):
    services.set_payment_route(
        world.auth["coordinator"], origin=ORIGIN, project_ref="dossier-2", budget_line_id=world.line(0, "L01").id, nature_code="BOURSE"
    )
    assert request(officer, world, project_ref="dossier-2").convention_id == world.conventions[0].id
    assert request(officer, world, project_ref="dossier-9").convention_id == world.conventions[1].id
    with pytest.raises(CodedError) as exc:
        request(officer, world, origin="AUTRE_MODULE")
    assert exc.value.code == "PAYMENT_ROUTE_MISSING" and "Routage" in exc.value.message
    with pytest.raises(ValidationError):
        request(officer, world, requested_by=uuid.uuid4())
    with pytest.raises(ValidationError):
        services.create_payment_request(
            origin="",
            origin_id=uuid.uuid4(),
            amount=Decimal(1),
            currency="USD",
            beneficiary_user_id=None,
            project_ref="",
            label="x",
            requested_by=officer,
        )


def test_route_must_target_memoire_projet_for_scholarships(world, officer):
    services.set_payment_route(
        world.auth["coordinator"], origin=ORIGIN, project_ref="", budget_line_id=world.line(1, "L03").id, nature_code="BOURSE"
    )
    with pytest.raises(ValidationError):
        request(officer, world)


def test_budget_refusal_is_propagated(world, officer, route):
    with pytest.raises(CodedError) as exc:
        request(officer, world, amount="20000.01")
    assert exc.value.code == "BUDGET_INSUFFICIENT"


def test_payment_executed_signal(world, officer, route, flow, capture):
    received = []
    payment_executed.connect(lambda sender, **kw: received.append(kw), weak=False, dispatch_uid="test-contract")
    try:
        pr = request(officer, world, requested_by=str(officer.id))
        flow.attach(pr, kind="ETAT_PAIEMENT")
        flow.approve(pr)
        with capture():
            flow.pay(pr)
    finally:
        payment_executed.disconnect(dispatch_uid="test-contract")
    assert len(received) == 1
    kw = received[0]
    assert set(kw) == {"origin", "origin_id", "amount", "currency", "paid_at", "reference", "payment_request_id", "signal"}
    assert kw["origin"] == ORIGIN and kw["origin_id"] == pr.origin_id and kw["amount"] == Decimal("1000.00") and kw["currency"] == "USD"
    assert kw["payment_request_id"] == pr.id and kw["reference"] == "PAY-1" and kw["paid_at"]
    # Le partenaire voit une bourse agregee, sans le nom du boursier ni le libelle nominatif.
    data = ok(world.client("partner2").get(f"{API}/partenaire/transparence"))
    assert "Nom Prénom" not in str(data) and data["summary"]["disbursed"] == "1000.00"
