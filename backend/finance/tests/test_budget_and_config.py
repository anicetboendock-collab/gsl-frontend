"""Referentiels (E1), budget et reaffectations (E2), parametrage et gestion des acces."""

import datetime
from decimal import Decimal

import pytest
from django.db import DatabaseError, transaction

from core.errors import CodedError, ConflictError, ValidationError
from finance import services
from finance.models import BudgetAmount, BudgetVersion, Convention, Reallocation
from finance.tests.conftest import API, client_for, err, ok

pytestmark = pytest.mark.django_db


def test_budget_versions_are_kept_and_revision_needs_partner_agreement(world, flow, doc_for):
    c = world.conventions[1]
    flow.commit(conv=1, code="L02", amount="10000")
    version = services.create_budget_version(
        world.auth["manager"],
        c.id,
        reason="Avenant 1",
        lines=[
            {"code": "L02", "label": "Analyses", "amount": "5000"},
            {"code": "L05", "label": "Nouvelle", "dispositif": "TRANSVERSAL", "amount": "1"},
        ],
    )
    assert version.number == 2 and version.amounts.count() == 5  # lignes absentes reprises a 0
    with pytest.raises(CodedError) as exc:
        services.activate_budget_version(world.auth["coordinator"], version.id)
    assert exc.value.code == "PARTNER_AGREEMENT_REQUIRED"
    agreement = doc_for(world.users["coordinator"]).id
    with pytest.raises(CodedError) as exc:
        services.activate_budget_version(world.auth["coordinator"], version.id, partner_agreement_document_id=agreement)
    assert exc.value.code == "BUDGET_BELOW_CONSUMPTION"  # L02 a deja engage 10 000
    ok_version = services.create_budget_version(
        world.auth["manager"],
        c.id,
        reason="Avenant 2",
        lines=[
            {"code": "L02", "label": "Analyses", "amount": "40000"},
            {"code": "L01", "label": "B", "amount": "20000"},
            {"code": "L03", "label": "F", "amount": "30000"},
            {"code": "L04", "label": "G", "amount": "7000"},
        ],
    )
    services.activate_budget_version(world.auth["coordinator"], ok_version.id, partner_agreement_document_id=agreement)
    assert list(BudgetVersion.objects.filter(convention=c).order_by("number").values_list("status", flat=True)) == [
        "SUPERSEDED",
        "DRAFT",
        "ACTIVE",
    ]
    assert services.planned_amount(world.line(1, "L02")) == Decimal("40000")
    with pytest.raises(CodedError):
        services.activate_budget_version(world.auth["coordinator"], ok_version.id)
    with pytest.raises(ValidationError):
        services.create_budget_version(world.auth["manager"], c.id, reason="x", lines=[])
    with pytest.raises(ValidationError):
        services.create_budget_version(
            world.auth["manager"],
            c.id,
            reason="x",
            lines=[{"code": "L01", "label": "a", "amount": "1"}, {"code": "L01", "label": "a", "amount": "1"}],
        )
    with pytest.raises(ValidationError):
        services.create_budget_version(
            world.auth["manager"], c.id, reason="x", lines=[{"code": "LX", "label": "a", "dispositif": "INCONNU", "amount": "1"}]
        )
    with pytest.raises(ValidationError):
        services.create_budget_version(world.auth["manager"], c.id, reason="x", lines=[{"code": "L01", "label": "a", "amount": "-1"}])
    for qs in (BudgetAmount.objects.filter(version=ok_version), BudgetVersion.objects.filter(id=ok_version.id)):
        with pytest.raises(DatabaseError), transaction.atomic():
            qs.delete()


def test_small_reallocation_applies_immediately(world):
    c = world.conventions[1]
    realloc = services.request_reallocation(
        world.auth["manager"], c.id, from_line_id=world.line(1, "L02").id, to_line_id=world.line(1, "L01").id, amount="3000", reason="Ajustement"
    )
    assert realloc.status == "APPLIED" and not realloc.requires_partner_agreement  # 3 000 = 10 % de 30 000 : pas au-dela
    assert services.planned_amount(world.line(1, "L01")) == Decimal("23000") and services.planned_amount(world.line(1, "L02")) == Decimal(
        "27000"
    )


def test_reallocation_above_threshold_waits_for_partner_agreement(world):
    c = world.conventions[1]
    realloc = services.request_reallocation(
        world.auth["manager"],
        c.id,
        from_line_id=world.line(1, "L02").id,
        to_line_id=world.line(1, "L01").id,
        amount="3000.01",
        reason="Ajustement",
    )
    assert realloc.status == "PENDING_PARTNER" and services.planned_amount(world.line(1, "L01")) == Decimal(
        "20000"
    )  # pas d'effet avant l'accord
    pending = ok(world.client("partner2").get(f"{API}/partenaire/transparence"))["pendingReallocations"]
    assert pending[0]["id"] == str(realloc.id)
    err(
        world.client("partner1").post(f"{API}/partenaire/transparence/reaffectations/{realloc.id}/accord", {}, format="json"), 404
    )  # autre partenaire
    ok(
        world.client("partner2").post(
            f"{API}/partenaire/transparence/reaffectations/{realloc.id}/accord", {"note": "Accord du comité"}, format="json"
        )
    )
    realloc.refresh_from_db()
    assert realloc.status == "APPLIED" and realloc.partner_agreement_by_id == world.users["partner2"].id
    assert services.planned_amount(world.line(1, "L01")) == Decimal("23000.01")
    with pytest.raises(DatabaseError), transaction.atomic():
        Reallocation.objects.filter(id=realloc.id).update(amount=Decimal("1"))


def test_agreement_recorded_by_finance_needs_written_proof_and_refusal(world, doc_for):
    c = world.conventions[1]
    args = {"from_line_id": world.line(1, "L03").id, "to_line_id": world.line(1, "L04").id, "amount": "5000", "reason": "Réorientation"}
    r1 = services.request_reallocation(world.auth["manager"], c.id, **args)
    with pytest.raises(ValidationError):
        services.record_partner_agreement(world.auth["coordinator"], r1.id)
    services.record_partner_agreement(world.auth["coordinator"], r1.id, document_id=doc_for(world.users["coordinator"]).id)
    assert Reallocation.objects.get(id=r1.id).status == "APPLIED"
    with pytest.raises(CodedError):
        services.record_partner_agreement(world.auth["coordinator"], r1.id, document_id=doc_for(world.users["coordinator"]).id)
    r2 = services.request_reallocation(world.auth["manager"], c.id, **args)
    ok(world.client("partner2").post(f"{API}/partenaire/transparence/reaffectations/{r2.id}/refus", {"reason": "Non conforme"}, format="json"))
    assert Reallocation.objects.get(id=r2.id).status == "REJECTED"
    with pytest.raises(ConflictError):
        services.reject_reallocation(world.auth["manager"], r2.id, reason="x")
    r3 = services.request_reallocation(world.auth["manager"], c.id, **args)
    ok(world.client("manager").post(f"{API}/finances/reaffectations/{r3.id}/abandon", {"reason": "Retirée"}, format="json"))
    with pytest.raises(CodedError) as exc:
        services.request_reallocation(world.auth["manager"], c.id, **{**args, "amount": "999999"})
    assert exc.value.code == "BUDGET_INSUFFICIENT"
    with pytest.raises(ValidationError):
        services.request_reallocation(world.auth["manager"], c.id, **{**args, "to_line_id": args["from_line_id"]})


def test_convention_settings_api_and_provisional_thresholds(world):
    c = world.client("coordinator")
    partner = ok(c.post(f"{API}/finances/partenaires", {"name": "Nouveau partenaire EXEMPLE", "kind": "FONDATION"}, format="json"), 201)
    err(c.post(f"{API}/finances/partenaires", {"name": "Nouveau partenaire EXEMPLE", "kind": "FONDATION"}, format="json"), 409)
    created = ok(
        c.post(
            f"{API}/finances/conventions",
            {
                "partnerId": partner["id"],
                "reference": "T-NEW",
                "title": "Nouvelle",
                "totalAmount": "1000",
                "cashCeilingUsd": "100",
                "instalments": [{"dueDate": "2026-05-01", "amount": "500"}],
            },
            format="json",
        ),
        201,
    )
    assert (
        created["thresholds"]["provisional"] is True
        and created["thresholds"]["cashCeilingUsd"] == "100.00"
        and created["thresholds"]["doubleSignatureUsd"] == "5000.00"
    )
    err(
        c.post(
            f"{API}/finances/conventions", {"partnerId": partner["id"], "reference": "T-NEW", "title": "x", "totalAmount": "1"}, format="json"
        ),
        409,
    )
    detail = ok(
        c.patch(
            f"{API}/finances/conventions/{created['id']}",
            {"doubleSignatureThresholdUsd": "7500", "accessLevel": 2, "thresholdsConfirmed": True, "dispositifs": ["PARCOURS_PME"]},
            format="json",
        )
    )
    assert (
        detail["convention"]["thresholds"] == {**detail["convention"]["thresholds"], "doubleSignatureUsd": "7500.00", "provisional": False}
        and detail["convention"]["accessLevel"] == 2
    )
    assert ok(c.get(f"{API}/finances/conventions/{created['id']}"))["budget"]["activeVersion"] is None
    err(c.get(f"{API}/finances/conventions/{world.conventions[0].id}x"), 404)
    assert len(ok(c.get(f"{API}/finances/conventions"))) == 4
    err(world.client("manager").patch(f"{API}/finances/conventions/{created['id']}", {"accessLevel": 3}, format="json"), 403)
    budget = ok(
        world.client("manager").post(
            f"{API}/finances/conventions/{created['id']}/budgets",
            {"reason": "Initial", "lines": [{"code": "L01", "label": "A", "dispositif": "PARCOURS_PME", "amount": "1000"}]},
            format="json",
        ),
        201,
    )
    version_id = budget["budget"]["versions"][0]["id"]
    activated = ok(c.post(f"{API}/finances/budgets/{version_id}/activation", {}, format="json"))
    assert activated["budget"]["activeVersion"] == 1
    line_id = Convention.objects.get(reference="T-NEW").budget_lines.get().id
    ok(
        c.post(
            f"{API}/finances/routage-paiements",
            {"origin": "FOLLOWUP_TRANCHE", "budgetLineId": str(line_id), "natureCode": "BOURSE"},
            format="json",
        ),
        201,
    )
    assert ok(c.get(f"{API}/finances/routage-paiements"))["rows"][0]["origin"] == "FOLLOWUP_TRANCHE"
    project = ok(c.post(f"{API}/finances/projets", {"code": "T-P3", "name": "P3", "dispositif": "PARCOURS_PME"}, format="json"), 201)
    err(c.post(f"{API}/finances/projets", {"code": "T-P3", "name": "P3", "dispositif": "PARCOURS_PME"}, format="json"), 409)
    err(c.post(f"{API}/finances/projets", {"code": "T-P4", "name": "P4", "dispositif": "X"}, format="json"), 400)
    ok(c.post(f"{API}/finances/comptes", {"code": "T-CASH", "name": "Caisse", "kind": "CASH"}, format="json"), 201)
    err(c.post(f"{API}/finances/comptes", {"code": "T-CASH", "name": "Caisse", "kind": "CASH"}, format="json"), 409)
    assert project["code"] == "T-P3"
    refs = ok(c.get(f"{API}/finances/referentiels"))
    assert {"conventions", "projects", "lines", "natures", "dispositifs", "accounts"} <= set(refs) and refs["accounts"]


def test_access_management_by_admin_without_financial_rights(world, mfa_user):
    admin = world.client("admin")
    data = ok(admin.get(f"{API}/finances/acces"))["rows"]
    assert data["assignments"] and data["auditors"] and len(data["partnerMembers"]) == 3
    pm = mfa_user("PROJECT_MANAGER")
    created = ok(admin.post(f"{API}/finances/acces/projets", {"userId": str(pm.id), "projectId": str(world.projects[1].id)}, format="json"), 201)
    err(admin.post(f"{API}/finances/acces/projets", {"userId": str(pm.id), "projectId": str(world.projects[1].id)}, format="json"), 409)
    err(
        admin.post(
            f"{API}/finances/acces/projets", {"userId": str(world.users["validator"].id), "projectId": str(world.projects[1].id)}, format="json"
        ),
        400,
    )
    ok(admin.delete(f"{API}/finances/acces/projets/{created['id']}"))
    auditor = mfa_user("FINANCE_AUDITOR")
    now = datetime.datetime(2026, 10, 1, tzinfo=datetime.UTC)
    grant = ok(
        admin.post(
            f"{API}/finances/acces/auditeurs",
            {"userId": str(auditor.id), "validFrom": now.isoformat(), "validUntil": (now + datetime.timedelta(days=30)).isoformat()},
            format="json",
        ),
        201,
    )
    err(
        admin.post(
            f"{API}/finances/acces/auditeurs",
            {"userId": str(auditor.id), "validFrom": now.isoformat(), "validUntil": now.isoformat()},
            format="json",
        ),
        400,
    )
    err(
        admin.post(
            f"{API}/finances/acces/auditeurs",
            {"userId": str(auditor.id), "validFrom": now.isoformat(), "validUntil": (now + datetime.timedelta(days=400)).isoformat()},
            format="json",
        ),
        400,
    )
    ok(admin.delete(f"{API}/finances/acces/auditeurs/{grant['id']}"))
    partner_user = mfa_user("PARTNER")
    member = ok(
        admin.post(f"{API}/finances/acces/partenaires", {"partnerId": str(world.partners[0].id), "userId": str(partner_user.id)}, format="json"),
        201,
    )
    err(
        admin.post(f"{API}/finances/acces/partenaires", {"partnerId": str(world.partners[1].id), "userId": str(partner_user.id)}, format="json"),
        409,
    )
    assert ok(client_for(partner_user, "PARTNER").get(f"{API}/partenaire/transparence"))["convention"]["reference"] == "T-CONV-1"
    ok(admin.delete(f"{API}/finances/acces/partenaires/{member['id']}"))
    err(admin.get(f"{API}/finances/acces/partenaires/x"), 405)
    err(world.client("manager").get(f"{API}/finances/acces"), 403)
    err(admin.get(f"{API}/finances/tableau-de-bord"), 403)  # aucune lecture financiere pour l'administrateur technique
    err(
        admin.post(
            f"{API}/finances/acces/projets",
            {"userId": "00000000-0000-0000-0000-000000000000", "projectId": str(world.projects[1].id)},
            format="json",
        ),
        404,
    )
