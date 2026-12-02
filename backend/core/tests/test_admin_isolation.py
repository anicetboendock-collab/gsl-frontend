"""Audit de securite du 9 novembre 2026, F1 (second rempart) : isolation du back-office, desactivee par defaut."""
import uuid

import pytest
from django.conf import settings
from rest_framework.test import APIClient

from core.tokens import sign_access_token

pytestmark = pytest.mark.django_db

ADMIN_HOST = "admin.gcl.test"


def _admin_client() -> APIClient:
    client = APIClient()
    client.cookies[settings.ACCESS_TOKEN_COOKIE_NAME] = sign_access_token(
        user_id=str(uuid.uuid4()), roles=["ADMIN"], guichet_scopes=[], mfa_verified=True
    )
    return client


def test_disabled_by_default():
    assert settings.ADMIN_HOSTS == [] or not settings.ADMIN_HOSTS
    assert _admin_client().get("/api/v1/admin/users").status_code == 200


@pytest.fixture
def isolation(settings):
    settings.ADMIN_HOSTS = [ADMIN_HOST]
    settings.ADMIN_ALLOWED_IPS = ["203.0.113.0/24", "198.51.100.7"]
    settings.ALLOWED_HOSTS = [*settings.ALLOWED_HOSTS, ADMIN_HOST, "public.gcl.test", "testserver"]


def test_admin_routes_answer_only_on_the_admin_host_from_allowed_ips(isolation):
    client = _admin_client()
    assert client.get("/api/v1/admin/users", HTTP_HOST="public.gcl.test", HTTP_X_FORWARDED_FOR="203.0.113.5").status_code == 404
    assert client.get("/api/v1/admin/users", HTTP_HOST=ADMIN_HOST, HTTP_X_FORWARDED_FOR="192.0.2.1").status_code == 404
    assert client.get("/api/v1/admin/users", HTTP_HOST=ADMIN_HOST, HTTP_X_FORWARDED_FOR="203.0.113.5").status_code == 200
    assert client.get("/api/v1/admin/users", HTTP_HOST=ADMIN_HOST, HTTP_X_FORWARDED_FOR="198.51.100.7").status_code == 200


def test_admin_role_has_no_effect_outside_the_admin_origin(isolation):
    """Un jeton ADMIN utilise depuis le site public perd son role : les autres fonctions d'administration tombent aussi."""
    client = _admin_client()
    body = {"code": "GCL-X", "name": "Guichet X", "slug": "gcl-x", "description": "d" * 30, "sector": "Test"}
    public = client.post("/api/v1/guichets", body, format="json", HTTP_HOST="public.gcl.test", HTTP_X_FORWARDED_FOR="203.0.113.5")
    assert public.status_code == 403


def test_forged_forwarded_for_from_an_untrusted_peer_is_ignored(isolation):
    client = _admin_client()
    response = client.get(
        "/api/v1/admin/users", HTTP_HOST=ADMIN_HOST, REMOTE_ADDR="192.0.2.50", HTTP_X_FORWARDED_FOR="203.0.113.5"
    )
    assert response.status_code == 404
