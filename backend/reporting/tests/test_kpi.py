from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from accounts.models import UserRoleAssignment
from guichets.tests.factories import make_application, make_dsec, make_guichet, make_problem, make_project
from projects.models import SME, FundingRequest

pytestmark = pytest.mark.django_db

def _scoped_partner(make_user, login, *guichets):
    """Partenaire dont le role est porte par des guichets (`guichetScopes` du jeton)."""
    user = make_user("PARTNER")
    for g in guichets:
        UserRoleAssignment.objects.create(user=user, role="PARTNER", guichet=g)
    return login(user, APIClient())


EMPTY_GLOBAL = {
    "pipeline": {"applicationsReceived": 0, "applicationsValidated": 0, "projectsSubmitted": 0, "projectsValidated": 0},
    "entrepreneurship": {"smesCreated": 0, "jobsCreated": 0},
    "finance": {"fundingApproved": 0},
    "impact": {"projectsFunded": 0},
    "byGuichet": [],
}


def test_kpi_requires_authentication(client):
    response = client.get("/api/v1/reporting/kpi")
    assert response.status_code == 401
    assert response.json()["error"] == {"code": "UNAUTHORIZED", "message": "Authentification requise."}


@pytest.mark.parametrize("role", ["STUDENT", "COMPANY", "INVESTOR", "PROFESSOR", "REGULATOR"])
def test_kpi_forbidden_without_reporting_permission(as_role, role):
    c, _ = as_role(role)
    response = c.get("/api/v1/reporting/kpi")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "FORBIDDEN"


@pytest.mark.parametrize("role", ["ADMIN", "PARTNER"])
def test_kpi_empty_shape_for_read_all_and_read_scoped(as_role, role):
    c, _ = as_role(role)
    response = c.get("/api/v1/reporting/kpi")
    assert response.status_code == 200
    assert response.json()["data"] == EMPTY_GLOBAL


def test_global_kpis_values(as_role, make_user):
    student = make_user("STUDENT")
    a = make_guichet("GCL-AAA")
    b = make_guichet("GCL-BBB")
    make_application(student, a, "VALIDATED")
    make_application(student, a, "SUBMITTED")
    p1 = make_project(student, a, "IN_INCUBATION")
    make_project(student, a, "FUNDED")
    make_project(student, b, "DRAFT")
    sme = SME.objects.create(project=p1, name="PME", employees_count=4)
    FundingRequest.objects.create(sme=sme, amount=Decimal("70000.00"), purpose="Equipement", status="APPROVED")
    FundingRequest.objects.create(sme=sme, amount=Decimal("5000.50"), purpose="Stock", status="APPROVED")
    FundingRequest.objects.create(sme=sme, amount=Decimal("999"), purpose="Refuse", status="REJECTED")

    c, _ = as_role("ADMIN")
    data = c.get("/api/v1/reporting/kpi").json()["data"]
    assert data["pipeline"] == {"applicationsReceived": 2, "applicationsValidated": 1, "projectsSubmitted": 3, "projectsValidated": 1}
    assert data["entrepreneurship"] == {"smesCreated": 1, "jobsCreated": 4}
    assert data["finance"] == {"fundingApproved": "75000.5"}
    assert data["impact"] == {"projectsFunded": 1}
    expected = sorted(
        [
            {"guichet": {"id": str(a.id), "name": a.name, "code": "GCL-AAA"}, "projectsCount": 2},
            {"guichet": {"id": str(b.id), "name": b.name, "code": "GCL-BBB"}, "projectsCount": 1},
        ],
        key=lambda r: r["guichet"]["id"],
    )
    assert data["byGuichet"] == expected


def test_dsec_breakdown_visible_to_admin_only(as_role, make_user, login):
    student = make_user("STUDENT")
    dsec = make_dsec()
    make_project(student, dsec)
    make_application(student, dsec)

    admin, _ = as_role("ADMIN")
    assert [r["guichet"]["code"] for r in admin.get("/api/v1/reporting/kpi").json()["data"]["byGuichet"]] == ["GCL-DSEC"]
    by_id = admin.get(f"/api/v1/reporting/kpi?guichetId={dsec.id}").json()["data"]
    assert by_id["applications"] == [{"_count": 1, "status": "DRAFT"}]

    partner = _scoped_partner(make_user, login, dsec)
    assert partner.get("/api/v1/reporting/kpi").json()["data"]["byGuichet"] == []
    assert partner.get(f"/api/v1/reporting/kpi?guichetId={dsec.id}").json()["data"] == {
        "applications": [],
        "projects": [],
        "problems": [],
    }


def test_guichet_kpis_grouped_by_status_in_enum_order(make_user, login):
    student = make_user("STUDENT")
    company = make_user("COMPANY")
    g = make_guichet("GCL-AAA")
    other = make_guichet("GCL-BBB")
    for status in ["REJECTED", "VALIDATED", "SUBMITTED", "DRAFT", "DRAFT"]:
        make_application(student, g, status)
    make_application(student, other, "DRAFT")
    make_problem(company, g, "PUBLISHED")
    make_problem(company, g, "PUBLISHED")

    c = _scoped_partner(make_user, login, g)
    response = c.get(f"/api/v1/reporting/kpi?guichetId={g.id}")
    assert response.status_code == 200
    assert response.json()["data"] == {
        "applications": [
            {"_count": 2, "status": "DRAFT"},
            {"_count": 1, "status": "SUBMITTED"},
            {"_count": 1, "status": "VALIDATED"},
            {"_count": 1, "status": "REJECTED"},
        ],
        "projects": [],
        "problems": [{"_count": 2, "status": "PUBLISHED"}],
    }


def test_guichet_kpis_unknown_or_malformed_id_returns_empty_groups(as_role):
    c, _ = as_role("ADMIN")
    for ref in ("zzz", "00000000-0000-0000-0000-000000000000"):
        response = c.get(f"/api/v1/reporting/kpi?guichetId={ref}")
        assert response.status_code == 200
        assert response.json()["data"] == {"applications": [], "projects": [], "problems": []}


def test_scoped_partner_cannot_read_a_guichet_outside_its_scopes(as_role, make_user, login):
    """Audit F1 : `reporting:read-scoped` est recoupe avec `guichetScopes` (403 hors perimetre)."""
    mine, other = make_guichet("GCL-MINE"), make_guichet("GCL-OTHER")
    c = _scoped_partner(make_user, login, mine)
    assert c.get(f"/api/v1/reporting/kpi?guichetId={mine.id}").status_code == 200
    assert c.get(f"/api/v1/reporting/kpi?guichetId={other.id}").status_code == 403
    unscoped, _ = as_role("PARTNER")
    assert unscoped.get(f"/api/v1/reporting/kpi?guichetId={mine.id}").status_code == 403
