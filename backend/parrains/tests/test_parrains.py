"""
Profil Parrains (College des Parrains institutionnels) : compte ouvert uniquement par invitation de
l'administration, donnees agregees et documents du College seulement, toute tentative d'acces hors perimetre
bloquee et journalisee, lecture seule puis archivage en fin de mandat.
"""

import datetime
import re

import pytest
from django.core import mail
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from conftest import TEST_PASSWORD
from core.models import AuditLog
from core.permissions import AuthContext
from parrains.models import ParrainMandate

pytestmark = pytest.mark.django_db
INVITE = {
    "title": "Professeur", "fullName": "Albert Kalonji", "email": "Albert.Kalonji@test.cd", "designationDate": "2026-09-30",
    "startDate": "2026-10-01", "endDate": "2029-09-30", "fronts": ["Universités", "Diaspora"],
}  # fmt: skip


def client_for(user):
    c = APIClient()
    c.force_authenticate(user=AuthContext(user_id=str(user.id), roles=list(user.roles.values_list("role", flat=True))))
    return c


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


@pytest.fixture
def parrain(make_user, django_capture_on_commit_callbacks):
    admin = client_for(make_user("ADMIN"))
    with django_capture_on_commit_callbacks(execute=True):
        ok(admin.post("/api/v1/admin/parrains", INVITE, format="json"), 201)
    token = re.search(r"/inscription\?invitation=([A-Za-z0-9_-]+)", mail.outbox[-1].body).group(1)
    body = {
        "email": "albert.kalonji@test.cd",
        "password": TEST_PASSWORD,
        "fullName": "Albert Kalonji",
        "invitationToken": token,
        "acceptTerms": True,
    }
    assert APIClient().post("/api/v1/auth/register", body, format="json").status_code == 201
    user = User.objects.get(email="albert.kalonji@test.cd")
    return {"admin": admin, "user": user, "client": client_for(user)}


def test_no_self_registration_as_parrain(client):
    body = {"email": "p@test.cd", "password": TEST_PASSWORD, "fullName": "P", "role": "PARRAIN", "acceptTerms": True}
    assert client.post("/api/v1/auth/register", body, format="json").status_code == 400


def test_invited_parrain_gets_aggregated_dashboard_and_own_dossier(parrain):
    assert list(parrain["user"].roles.values_list("role", flat=True)) == ["PARRAIN"]
    c = parrain["client"]
    dash = ok(c.get("/api/v1/parrain/tableau-de-bord"))
    assert dash["mandate"]["title"] == "Professeur" and dash["mandate"]["fronts"] == ["Universités", "Diaspora"]
    assert "guichets" in dash["indicators"] and dash["declarationDueOn"] == "2026-10-01"
    ok(c.post("/api/v1/parrain/acte-acceptation"))
    ok(c.post("/api/v1/parrain/declarations", {"interests": "Professeur à l'UNIKIN ; aucun lien avec une MPME."}, format="json"), 201)
    assert ok(c.get("/api/v1/parrain/declarations"))["dueOn"] > "2027-01-01"
    ok(
        c.post(
            "/api/v1/parrain/engagement", {"front": "Universités", "period": "T4 2026", "actions": "Rencontre de trois recteurs."}, format="json"
        ),
        201,
    )
    expense = ok(
        c.post("/api/v1/parrain/frais", {"spentOn": "2026-10-20", "nature": "Transport", "amount": "45.00", "currency": "USD"}, format="json"),
        201,
    )
    decided = ok(parrain["admin"].post(f"/api/v1/admin/parrains/frais/{expense['id']}/decision", {"status": "REIMBURSED"}, format="json"))
    assert decided["status"] == "REIMBURSED"
    meeting = ok(
        parrain["admin"].post(
            "/api/v1/admin/parrains/college/reunions",
            {"title": "Session ordinaire", "startsAt": (timezone.now() + datetime.timedelta(days=10)).isoformat(), "location": "Kinshasa"},
            format="json",
        ),
        201,
    )
    assert ok(c.get("/api/v1/parrain/tableau-de-bord"))["nextMeeting"]["id"] == meeting["id"]
    assert ok(c.get("/api/v1/parrain/college"))["meetings"][0]["title"] == "Session ordinaire"


@pytest.mark.parametrize(
    "method,url",
    [
        ("get", "/api/v1/admin/users"),
        ("get", "/api/v1/suivi-memoire/projets"),
        ("get", "/api/v1/suivi-pme/pme"),
        ("get", "/api/v1/problems"),
        ("get", "/api/v1/tableau-de-bord/institution/indicateurs"),
        ("get", "/api/v1/signalements/registre"),
        ("get", "/api/v1/ecoute/equipe/demandes"),
        ("get", "/api/v1/admin/parrains"),
    ],
)
def test_any_attempt_outside_scope_is_blocked_and_logged(parrain, method, url):
    response = getattr(parrain["client"], method)(url)
    assert response.status_code in (403, 404), (url, response.status_code)
    if response.status_code == 403:
        assert AuditLog.objects.filter(user_id=parrain["user"].id, action="parrain.access_blocked").exists()


def test_end_of_mandate_read_only_then_archived(parrain):
    c = parrain["client"]
    ParrainMandate.objects.filter(user=parrain["user"]).update(end_date=datetime.date(2026, 10, 31), start_date=datetime.date(2026, 1, 1))
    assert ok(c.get("/api/v1/parrain/tableau-de-bord"))["readOnly"] is True
    assert c.post("/api/v1/parrain/declarations", {"interests": "Nouvelle déclaration."}, format="json").status_code == 403
    assert AuditLog.objects.filter(user_id=parrain["user"].id, action="parrain.access_blocked").exists()
    ok(c.get("/api/v1/parrain/college"))  # lecture toujours possible
    mandate = ParrainMandate.objects.get(user=parrain["user"])
    ok(parrain["admin"].post(f"/api/v1/admin/parrains/{mandate.id}/statut", {"status": "ARCHIVED"}, format="json"))
    assert User.objects.get(id=parrain["user"].id).status == "DISABLED"
    assert c.get("/api/v1/parrain/college").status_code == 403
