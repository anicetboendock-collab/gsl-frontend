"""Cloisonnement (partenaires, projets, auditeur, suivi), MFA obligatoire et espace partenaire (E6, recette §8)."""

import datetime
import json
from decimal import Decimal

import pytest
from django.utils import timezone

from core.permissions import AuthContext
from finance import services
from finance.models import AuditorAccess, Expense, JournalEntry, Reallocation
from finance.tests.conftest import API, client_for, err, ok

pytestmark = pytest.mark.django_db
PARTNER = f"{API}/partenaire/transparence"


def _money(rows, key="disbursed"):
    return {r["label"]: r[key] for r in rows}


def test_finance_apis_require_mfa(world, make_user):
    for role in ("FINANCE_MANAGER", "PROJECT_MANAGER", "FINANCE_VALIDATOR", "COORDINATOR", "PARTNER"):
        user = make_user(role)  # MFA non activee
        url = PARTNER if role == "PARTNER" else f"{API}/finances/tableau-de-bord"
        err(client_for(user, role).get(url), 403, "MFA_REQUIRED")
    user = make_user("FINANCE_MANAGER")
    ctx = ok(client_for(user, "FINANCE_MANAGER").get(f"{API}/finances/contexte"))  # le contexte reste lisible pour guider l'activation
    assert ctx["mfaEnabled"] is False and "finance:pay" in ctx["permissions"]
    services_auth = AuthContext(user_id=str(user.id), roles=["FINANCE_MANAGER"])
    with pytest.raises(Exception) as exc:
        services.commit_expense(services_auth, budget_line_id=world.line(1, "L02").id, label="x", amount="1", currency="USD")
    assert getattr(exc.value, "code", "") == "MFA_REQUIRED"


def test_users_without_finance_role_are_forbidden(world, make_user):
    err(client_for(make_user("STUDENT"), "STUDENT").get(f"{API}/finances/tableau-de-bord"), 403, "FORBIDDEN")
    err(client_for(make_user("STUDENT"), "STUDENT").get(PARTNER), 403, "FORBIDDEN")


def test_partner_never_sees_another_partners_funds(world, flow):
    flow.receipt(conv=0, amount="11111")
    flow.receipt(conv=1, amount="22222")
    flow.receipt(conv=2, amount="33333000")
    seen = {}
    for index in range(3):
        c = world.client(f"partner{index + 1}")
        data = ok(c.get(PARTNER))
        assert [x["reference"] for x in data["conventions"]] == [world.conventions[index].reference]
        seen[index] = data["summary"]["received"]
        for other in range(3):
            if other != index:
                err(c.get(f"{PARTNER}?convention={world.conventions[other].id}"), 404)
                err(c.get(f"{PARTNER}/export?convention={world.conventions[other].id}"), 404)
                assert world.conventions[other].reference not in json.dumps(data)
    assert seen == {0: "11111.00", 1: "22222.00", 2: "33333000.00"}


def test_partner_without_membership_or_revoked_is_refused(world, mfa_user):
    lone = mfa_user("PARTNER")
    err(client_for(lone, "PARTNER").get(PARTNER), 403)
    member = world.users["partner1"].finance_partner_memberships.get()
    services.revoke_partner_member(world.auth["coordinator"], member.id)
    err(world.client("partner1").get(PARTNER), 403)  # revocation immediate


def test_level_1_and_level_2_visibility(world, flow):
    flow.paid(conv=0, code="L02", amount="700")
    flow.paid(conv=1, code="L02", amount="700")
    level1 = ok(world.client("partner1").get(PARTNER))
    level2 = ok(world.client("partner2").get(PARTNER))
    assert level1["level"] == 1 and set(level1) >= {"summary", "rubriques", "progress", "lastUpdate", "sync"}
    assert not {"lines", "operations", "monthly", "projects", "filterOptions"} & set(level1)
    assert level2["level"] == 2 and {"lines", "operations", "monthly", "projects", "filterOptions"} <= set(level2)
    assert level2["operations"]["rows"][0]["reference"].startswith("DEP-")
    level3 = ok(world.client("partner3").get(PARTNER))
    assert level3["level"] == 3 and "lines" in level3 and level3["levelNote"]
    # Les filtres projet / ligne / nature ne s'appliquent qu'a partir du niveau 2.
    filtered1 = ok(world.client("partner1").get(f"{PARTNER}?line={world.line(0, 'L01').id}"))
    assert filtered1["filters"]["line"] is None and filtered1["summary"]["disbursed"] == "700.00"
    filtered2 = ok(world.client("partner2").get(f"{PARTNER}?line={world.line(1, 'L01').id}"))
    assert filtered2["summary"]["disbursed"] == "0.00" and [r["code"] for r in filtered2["lines"]] == ["L01"]


def test_validated_expense_is_visible_to_the_partner_immediately(world, flow):
    c = world.client("partner2")
    before = ok(c.get(PARTNER))
    assert before["summary"]["committed"] == "0.00"
    e = flow.commit(conv=1, code="L02", amount="1500")
    assert ok(c.get(PARTNER))["summary"]["committed"] == "0.00"  # engagee mais non validee : invisible
    flow.attach(e)
    flow.approve(e)
    after = ok(c.get(PARTNER))  # meme requete, sans aucune synchronisation differee
    assert after["summary"]["committed"] == "1500.00" and after["lastUpdate"]
    assert "pending" not in after["summary"]


def test_partner_views_contain_no_personal_data(world, flow, mfa_user):
    scholar = mfa_user("STUDENT", full_name="Chantal Ilunga Boursière", email="chantal.secret@etu.test.cd")
    for amount in ("300", "450"):
        e = services.commit_expense(
            world.auth["manager"],
            budget_line_id=world.line(1, "L01").id,
            label=f"Bourse {scholar.full_name}",
            amount=amount,
            currency="USD",
            beneficiary_label=scholar.full_name,
            beneficiary_user_id=scholar.id,
        )
        flow.attach(e)
        flow.approve(e)
        flow.pay(e)
    data = ok(world.client("partner2").get(PARTNER))
    dumped = json.dumps(data)
    for secret in ("Chantal", "Ilunga", "chantal.secret", str(scholar.id), world.users["manager"].full_name, world.users["validator"].full_name):
        assert secret not in dumped
    bourses = [r for r in data["operations"]["rows"] if r["nature"] == "Bourse d'amorçage"]
    assert len(bourses) == 1 and bourses[0]["count"] == 2 and bourses[0]["amountConvention"] == "750.00" and bourses[0]["reference"] is None
    for fmt in ("xlsx", "pdf"):
        response = world.client("partner2").get(f"{PARTNER}/export?fichier={fmt}")
        assert response.status_code == 200 and b"Chantal" not in response.content
    assert JournalEntry.objects.filter(action="transparency.exported").count() == 2


def test_partner_and_internal_totals_match_to_the_cent(world, flow):
    flow.receipt(conv=1, amount="12345.67")
    flow.paid(conv=1, code="L02", amount="1000.01")
    flow.paid(conv=1, code="L03", amount="333.33")
    e = flow.commit(conv=1, code="L01", amount="99.99")
    flow.attach(e)
    flow.approve(e)
    partner = ok(world.client("partner2").get(PARTNER))["summary"]
    for key in ("manager", "coordinator", "auditor", "validator"):
        internal = ok(world.client(key).get(f"{API}/finances/tableau-de-bord?convention={world.conventions[1].id}"))["conventions"][0]["summary"]
        for metric in ("received", "committed", "disbursed", "balance", "budget"):
            assert internal[metric] == partner[metric], (key, metric)
    assert partner == {
        **partner,
        "received": "12345.67",
        "committed": "1433.33",
        "disbursed": "1333.34",
        "balance": "11012.33",
        "budget": "87000.00",
    }
    from finance.sync import platform_totals

    totals = platform_totals(world.conventions[1])
    assert str(totals["received"]) == "12345.67" and str(totals["disbursed"]) == "1333.34"


def test_consolidated_usd_totals_are_the_sum_of_conventions_to_the_cent(world, flow):
    """
    Carte « Consolidé toutes conventions » : chaque chiffre (budget prevu compris, jadis affiche a 0,00 USD)
    est la somme des conventions en contre-valeur USD conservee avec chaque operation ; le budget de la
    convention en CDF est converti au taux BCC du jour de son entree en vigueur (2 800 CDF pour 1 USD).
    """
    flow.receipt(conv=0, amount="1000.55")
    flow.receipt(conv=2, amount="2801400")  # 1 000,50 USD
    flow.paid(conv=1, code="L02", amount="1000.01")
    flow.paid(conv=2, code="L02", amount="1234567")  # 440,92 USD (440,9168 arrondi a la saisie)
    flow.commit(conv=0, code="L03", amount="99.99")  # en attente de validation
    board = ok(world.client("coordinator").get(f"{API}/finances/tableau-de-bord"))
    per = {c["convention"]["reference"]: c["summary"] for c in board["conventions"]}
    assert per["T-CONV-3"]["budget"] == "243600000.00" and per["T-CONV-3"]["disbursed"] == "1234567.00"
    assert board["consolidatedUsd"] == {
        "currency": "USD",
        "received": "2001.05",
        "committed": "1440.93",
        "pending": "99.99",
        "disbursed": "1440.93",
        "balance": "560.12",
        "budget": "261000.00",
        "budgetAvailable": "259459.08",
        "executionRate": "0.6",
    }
    usd = [per["T-CONV-1"], per["T-CONV-2"]]
    for metric, cdf_in_usd in (("received", "1000.50"), ("disbursed", "440.92"), ("budget", "87000.00")):
        total = sum((Decimal(s[metric]) for s in usd), Decimal(cdf_in_usd))
        assert board["consolidatedUsd"][metric] == f"{total:.2f}", metric
    # Les filtres de periode s'appliquent a la carte consolidee comme a chaque convention.
    after = ok(world.client("coordinator").get(f"{API}/finances/tableau-de-bord?from=2026-02-15"))["consolidatedUsd"]
    assert after["received"] == "0.00" and after["disbursed"] == "1440.93" and after["budget"] == "261000.00"


def test_project_manager_sees_only_his_project(world, flow):
    e1 = flow.commit(key="pm1", conv=1, code="L02", amount="100")
    e2 = flow.commit(key="pm2", conv=1, code="L03", amount="200")
    c1 = world.client("pm1")
    board = ok(c1.get(f"{API}/finances/tableau-de-bord"))
    assert board["scope"] == "PROJECTS" and {r["project"]["code"] for r in board["lines"]} == {"T-PRJ-1"}
    assert all(c["summary"]["received"] is None for c in board["conventions"]) and "treasury" not in board
    assert [x["reference"] for x in board["myExpenses"]] == [e1.reference]
    assert [x["reference"] for x in ok(c1.get(f"{API}/finances/depenses"))] == [e1.reference]
    err(c1.get(f"{API}/finances/depenses/{e2.id}"), 404)
    err(
        c1.post(
            f"{API}/finances/depenses",
            {"budgetLineId": str(world.line(1, "L03").id), "label": "x", "amount": "10", "currency": "USD"},
            format="json",
        ),
        404,
    )
    ok(
        c1.post(
            f"{API}/finances/depenses",
            {"budgetLineId": str(world.line(1, "L01").id), "label": "x", "amount": "10", "currency": "USD"},
            format="json",
        ),
        201,
    )
    refs = ok(c1.get(f"{API}/finances/referentiels"))
    assert {line["code"] for line in refs["lines"]} == {"L01", "L02"} and refs["accounts"] == []
    # Revocation immediate de l'affectation.
    assignment = world.users["pm1"].finance_project_assignments.get()
    services.revoke_project(world.auth["admin"], assignment.id)
    assert ok(c1.get(f"{API}/finances/tableau-de-bord"))["lines"] == []


def test_auditor_reads_everything_only_during_his_window(world, flow):
    flow.paid()
    c = world.client("auditor")
    assert ok(c.get(f"{API}/finances/tableau-de-bord"))["scope"] == "ALL"
    assert ok(c.get(f"{API}/finances/journal"))["count"] > 0
    assert ok(c.post(f"{API}/finances/journal/verification"))["intact"] is True
    err(
        c.post(
            f"{API}/finances/depenses",
            {"budgetLineId": str(world.line(1, "L02").id), "label": "x", "amount": "1", "currency": "USD"},
            format="json",
        ),
        403,
    )
    AuditorAccess.objects.update(valid_until=timezone.now() - datetime.timedelta(minutes=1))
    err(c.get(f"{API}/finances/tableau-de-bord"), 403, "AUDIT_ACCESS_EXPIRED")
    err(c.get(f"{API}/finances/journal"), 403, "AUDIT_ACCESS_EXPIRED")


def test_followup_officers_read_their_dispositif_only(world, flow, mfa_user):
    flow.paid(conv=1, code="L02")
    flow.paid(conv=1, code="L03")
    officer = mfa_user("FOLLOWUP_OFFICER")
    data = ok(client_for(officer, "FOLLOWUP_OFFICER").get(f"{API}/finances/execution"))
    assert data["scope"] == "DISPOSITIFS" and {r["dispositif"] for r in data["lines"]} == {"MEMOIRE_PROJET"}
    assert "indicators" in data and data["indicators"]["research"]["available"] is True
    pme = ok(client_for(mfa_user("PME_OFFICER"), "PME_OFFICER").get(f"{API}/finances/execution"))
    assert {r["dispositif"] for r in pme["lines"]} == {"PARCOURS_PME"}
    jury = ok(client_for(mfa_user("JURY_OFFICER"), "JURY_OFFICER").get(f"{API}/finances/execution"))
    assert {r["dispositif"] for r in jury["lines"]} == {"MEMOIRE_PROJET", "PARCOURS_PME", "TRANSVERSAL"}
    err(
        client_for(officer, "FOLLOWUP_OFFICER").post(
            f"{API}/finances/depenses",
            {"budgetLineId": str(world.line(1, "L02").id), "label": "x", "amount": "1", "currency": "USD"},
            format="json",
        ),
        403,
    )


def test_internal_dashboards_content(world, flow):
    flow.receipt(conv=1)
    flow.paid(conv=1)
    pending = flow.commit(conv=1, code="L03", amount="6000")
    board = ok(world.client("coordinator").get(f"{API}/finances/tableau-de-bord"))
    assert {"treasury", "mobilisation", "consolidatedUsd", "awaitingDirection", "alerts", "missingDocuments", "sync", "lastUpdate"} <= set(board)
    assert any(a["code"] == "PROVISIONAL_THRESHOLDS" for a in board["alerts"]) and any(a["code"] == "SYNC_STALE" for a in board["alerts"])
    assert [m["reference"] for m in board["missingDocuments"]] == [pending.reference]
    usd = next(a for a in board["treasury"] if a["code"] == "T-BQ-USD")
    assert usd["balance"] == "49000.00"
    mob = next(m for m in board["mobilisation"] if m["reference"] == "T-CONV-2")
    assert mob["received"] == "50000.00" and mob["overdue"] is False
    assert next(m for m in board["mobilisation"] if m["reference"] == "T-CONV-1")["overdue"] is True
    ctx = ok(world.client("pm1").get(f"{API}/finances/contexte"))
    assert ctx["scope"] == "PROJECTS" and ctx["projects"][0]["code"] == "T-PRJ-1"
    assert ok(world.client("partner1").get(f"{API}/finances/contexte"))["scope"] == "PARTNER"


def test_partner_is_confined_to_its_own_transparency_space(world, flow, make_user):
    """Audit F1 : le partenaire n'atteint que son espace « Réseau de transparence », pour les seuls objets de SON organisation."""
    c = world.conventions[1]
    args = {"from_line_id": world.line(1, "L03").id, "to_line_id": world.line(1, "L04").id, "amount": "5000", "reason": "Réorientation"}
    realloc = services.request_reallocation(world.auth["manager"], c.id, **args)
    partner1 = world.client("partner1")
    # Reaffectation d'un autre partenaire : introuvable, sans effet.
    err(partner1.post(f"{PARTNER}/reaffectations/{realloc.id}/refus", {"reason": "Pas chez nous"}, format="json"), 404)
    err(partner1.post(f"{PARTNER}/reaffectations/{realloc.id}/accord", {}, format="json"), 404)
    # Routes internes, y compris pour SA propre organisation : refusees avant toute logique.
    partner2 = world.client("partner2")
    err(partner2.post(f"{API}/finances/reaffectations/{realloc.id}/accord", {}, format="json"), 403, "FORBIDDEN")
    err(partner2.post(f"{API}/finances/reaffectations/{realloc.id}/abandon", {"reason": "Refus"}, format="json"), 403, "FORBIDDEN")
    pending = flow.commit(conv=1, code="L03", amount="100")
    internal = [
        ("get", f"{API}/finances/tableau-de-bord", None),
        ("get", f"{API}/finances/depenses", None),
        ("get", f"{API}/finances/depenses/{pending.id}", None),
        ("post", f"{API}/finances/depenses/{pending.id}/validation", {"decision": "APPROVE"}),
        ("post", f"{API}/finances/depenses/{pending.id}/paiement", {}),
        ("post", f"{API}/finances/recettes", {}),
        ("post", f"{API}/finances/conventions", {}),
        ("post", f"{API}/finances/acces/partenaires", {}),
        ("get", f"{API}/finances/journal", None),
    ]
    for method, url, body in internal:
        response = getattr(partner2, method)(url, body, format="json") if body is not None else partner2.get(url)
        err(response, 403, "FORBIDDEN")
    assert Reallocation.objects.get(id=realloc.id).status == "PENDING_PARTNER"
    assert Expense.objects.get(id=pending.id).status == "ENGAGEE"
    # Le contexte financier n'est pas servi a un compte sans fonction financiere.
    err(client_for(make_user("STUDENT"), "STUDENT").get(f"{API}/finances/contexte"), 403, "FORBIDDEN")
