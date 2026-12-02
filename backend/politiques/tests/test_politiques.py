"""Acceptation en ligne des politiques GCL-POL-COR-2026-05 et GCL-POL-ETH-2026-02 (dossier v7.5, p. 162)."""

import datetime

import pytest
from django.db import DatabaseError, transaction
from rest_framework.test import APIClient

from accounts.models import User
from conftest import TEST_PASSWORD
from core.permissions import AuthContext
from politiques.models import PolicyAcceptance

pytestmark = pytest.mark.django_db
API = "/api/v1/politiques/acceptation"


def client_for(user):
    c = APIClient()
    c.force_authenticate(user=AuthContext(user_id=str(user.id), roles=["COMPANY"]))
    return c


def test_registration_records_timestamped_acceptance_of_both_policies(client):
    body = {
        "email": "nouvelle.entreprise@test.cd", "password": TEST_PASSWORD, "fullName": "Nouvelle Entreprise", "role": "COMPANY",
        "acceptTerms": True, "acceptPolicies": True,
    }  # fmt: skip
    assert client.post("/api/v1/auth/register", body, format="json").status_code == 201
    user = User.objects.get(email="nouvelle.entreprise@test.cd")
    rows = PolicyAcceptance.objects.filter(user=user)
    assert {r.policy_code for r in rows} == {"GCL-POL-COR-2026-05", "GCL-POL-ETH-2026-02"}
    assert all(r.context == "REGISTER" and r.accepted_at for r in rows)
    status = client_for(user).get(API).json()["data"]
    assert status["required"] is False and all(p["acceptedAt"] for p in status["policies"])
    assert status["policies"][0]["href"] == "/telechargements/Politique_Anticorruption_GCL-POL-COR-2026-05.pdf"


def test_existing_user_must_accept_at_next_login(make_user):
    user = make_user("COMPANY")
    User.objects.filter(id=user.id).update(created_at=datetime.datetime(2026, 6, 1, tzinfo=datetime.UTC))
    c = client_for(user)
    assert c.get(API).json()["data"]["required"] is True
    assert c.post(API, {"accept": True, "certifyAdult": False}, format="json").status_code == 400
    data = c.post(API, {"accept": True, "certifyAdult": True}, format="json").json()["data"]
    assert data["required"] is False
    assert PolicyAcceptance.objects.filter(user=user, context="LOGIN", adult_certified=True).count() == 2


def test_acceptances_are_append_only(make_user):
    user = make_user("COMPANY")
    from politiques.services import record

    row = record(user.id, context="LOGIN")[0]
    with pytest.raises(DatabaseError), transaction.atomic():
        PolicyAcceptance.objects.filter(id=row.id).update(context="AUTRE")
