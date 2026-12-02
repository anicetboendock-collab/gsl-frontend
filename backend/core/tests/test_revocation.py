"""Audit de securite du 9 novembre 2026, F3 : le jeton d'acces ne survit plus a la deconnexion."""
import pytest
from django.conf import settings
from rest_framework.test import APIClient

from conftest import TEST_PASSWORD
from core.ratelimit import get_redis

pytestmark = pytest.mark.django_db


def _replay(token: str):
    replay = APIClient()
    replay.cookies[settings.ACCESS_TOKEN_COOKIE_NAME] = token
    return replay.get("/api/v1/auth/me")


def test_access_token_is_refused_after_logout(make_user, login):
    client = login(make_user("COMPANY"))
    token = client.cookies[settings.ACCESS_TOKEN_COOKIE_NAME].value
    assert _replay(token).status_code == 200

    assert client.post("/api/v1/auth/logout").status_code == 200
    assert _replay(token).status_code == 401
    # La cle expire avec le jeton (duree de vie restante, au plus celle d'un jeton d'acces).
    keys = list(get_redis().scan_iter("revoked:sid:*"))
    assert len(keys) == 1
    assert 0 < get_redis().ttl(keys[0]) <= settings.JWT_ACCESS_TTL_MINUTES * 60 + 60


def test_logout_closes_only_its_own_session(make_user, login):
    user = make_user("COMPANY")
    first, second = login(user, APIClient()), login(user, APIClient())
    first.post("/api/v1/auth/logout")
    assert second.get("/api/v1/auth/me").status_code == 200


def test_password_change_revokes_every_open_session_but_not_the_next_login(make_user, login):
    user = make_user("COMPANY")
    other_device = login(user, APIClient())
    client = login(user, APIClient())
    response = client.post(
        "/api/v1/auth/change-password",
        {"currentPassword": TEST_PASSWORD, "newPassword": "NouveauMotDePasse!2026#"},
        format="json",
    )
    assert response.status_code == 200, response.content
    assert other_device.get("/api/v1/auth/me").status_code == 401

    fresh = APIClient()
    assert fresh.post("/api/v1/auth/login", {"email": user.email, "password": "NouveauMotDePasse!2026#"}, format="json").status_code == 200
    assert fresh.get("/api/v1/auth/me").status_code == 200


def test_disabling_an_account_revokes_its_access_tokens(make_user, login, as_role):
    target = make_user("PARTNER")
    victim = login(target, APIClient())
    admin, _ = as_role("ADMIN")
    response = admin.post(f"/api/v1/admin/users/{target.id}/status", {"status": "DISABLED"}, format="json")
    assert response.status_code == 200, response.content
    assert victim.get("/api/v1/auth/me").status_code == 401


def test_removing_a_role_refuses_tokens_carrying_it_without_logging_out(make_user, login, as_role, django_capture_on_commit_callbacks):
    from accounts.models import UserRoleAssignment

    target = make_user("PARTNER")
    victim = login(target, APIClient())
    token = victim.cookies[settings.ACCESS_TOKEN_COOKIE_NAME].value
    extra = UserRoleAssignment.objects.create(user=target, role="EXPERT")
    admin, _ = as_role("ADMIN")
    with django_capture_on_commit_callbacks(execute=True):
        assert admin.delete(f"/api/v1/admin/roles/{extra.id}").status_code == 200
    assert _replay(token).status_code == 401
    # La session reste ouverte : le rafraichissement emet un jeton aux roles relus en base.
    assert victim.post("/api/v1/auth/refresh").status_code == 200
    me = victim.get("/api/v1/auth/me")
    assert me.status_code == 200 and "EXPERT" not in me.json()["data"]["roles"]
