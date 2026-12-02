"""Institutions — autorites et acheteurs publics (dossier v7.5, p. 157-158, 164-166)."""

import re

import pytest
from django.core import mail
from rest_framework.test import APIClient

from accounts.models import User
from conftest import TEST_PASSWORD
from core.permissions import AuthContext
from research.models import InstitutionClassification

pytestmark = pytest.mark.django_db


def client_for(user):
    c = APIClient()
    c.force_authenticate(user=AuthContext(user_id=str(user.id), roles=list(user.roles.values_list("role", flat=True))))
    return c


def _invite_and_register(admin, capture, email, institution_type):
    body = {"organizationName": "SNEL", "contactName": "Contact", "email": email, "institutionType": institution_type}
    with capture(execute=True):
        assert admin.post("/api/v1/admin/institutions/invitations", body, format="json").status_code == 201
    token = re.search(r"/inscription\?invitation=([A-Za-z0-9_-]+)", mail.outbox[-1].body).group(1)
    reg = {"email": email, "password": TEST_PASSWORD, "fullName": "Contact", "invitationToken": token, "acceptTerms": True}
    assert APIClient().post("/api/v1/auth/register", reg, format="json").status_code == 201
    return User.objects.get(email=email)


def test_public_buyer_validated_by_incubator_gets_purchase_tools(make_user, django_capture_on_commit_callbacks):
    admin = client_for(make_user("ADMIN"))
    user = _invite_and_register(admin, django_capture_on_commit_callbacks, "achats@snel.cd", "ACHETEUR_PUBLIC")
    state = client_for(user).get("/api/v1/institution/type").json()["data"]
    assert state["institutionType"] == "ACHETEUR_PUBLIC" and state["validated"] is False and state["buyerTools"] is False
    assert not user.roles.filter(role="PUBLIC_BUYER").exists()
    state = admin.post(f"/api/v1/admin/institutions/comptes/{user.id}/type", {"institutionType": "ACHETEUR_PUBLIC"}, format="json").json()[
        "data"
    ]
    assert state["buyerTools"] is True and "Classeur ISF" in state["tools"]
    assert user.roles.filter(role="PUBLIC_BUYER").exists()
    accounts = admin.get("/api/v1/admin/institutions/comptes").json()["data"]
    assert accounts[0]["institutionType"] == "ACHETEUR_PUBLIC" and accounts[0]["institutionTypeValidatedAt"]


def test_authority_never_gets_isf_iiac_tools(make_user, django_capture_on_commit_callbacks):
    admin = client_for(make_user("ADMIN"))
    user = _invite_and_register(admin, django_capture_on_commit_callbacks, "dg@arsp.cd", "AUTORITE")
    assert InstitutionClassification.objects.get(user=user).institution_type == "AUTORITE"
    state = admin.post(f"/api/v1/admin/institutions/comptes/{user.id}/type", {"institutionType": "AUTORITE"}, format="json").json()["data"]
    assert state["buyerTools"] is False and not any("ISF" in t or "IIAC" in t for t in state["tools"])
    assert not user.roles.filter(role="PUBLIC_BUYER").exists()
    assert client_for(user).get("/api/v1/tco/outils").json()["data"] == []
