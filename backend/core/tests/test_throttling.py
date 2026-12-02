"""Audit de securite du 9 novembre 2026, F4 : limitation de debit transversale et detection d'enumeration."""
import uuid

import pytest
from django.conf import settings
from rest_framework.test import APIClient

from core.ratelimit import get_redis
from core.tokens import sign_access_token

pytestmark = pytest.mark.django_db


def _token_client(role: str = "PARTNER") -> APIClient:
    client = APIClient()
    client.cookies[settings.ACCESS_TOKEN_COOKIE_NAME] = sign_access_token(
        user_id=str(uuid.uuid4()), roles=[role], guichet_scopes=[], mfa_verified=False
    )
    return client


def test_default_throttles_are_configured():
    rf = settings.REST_FRAMEWORK
    assert rf["DEFAULT_THROTTLE_CLASSES"] == ["core.throttling.UserRateThrottle", "core.throttling.AnonRateThrottle"]
    assert rf["DEFAULT_THROTTLE_RATES"]["user"] == f"{settings.RATE_LIMIT_USER_PER_MINUTE}/min"
    assert set(rf["DEFAULT_THROTTLE_RATES"]) == {"user", "anon"}


def test_refused_calls_consume_the_user_quota(settings):
    """Les 403 comptent : un compte ne peut plus sonder les routes d'autres roles sans limite."""
    client = _token_client("PARTNER")
    url = "/api/v1/finances/conventions"
    statuses = [client.post(url, {}, format="json").status_code for _ in range(settings.RATE_LIMIT_USER_PER_MINUTE + 1)]
    assert set(statuses[:-1]) == {403}
    assert statuses[-1] == 429


def test_anonymous_traffic_is_limited_per_ip_on_every_route(settings):
    settings.REST_FRAMEWORK = {**settings.REST_FRAMEWORK, "DEFAULT_THROTTLE_RATES": {"user": "50/min", "anon": "5/min"}}
    settings.ENUMERATION_GUARD_ENABLED = False
    client = APIClient()
    statuses = [client.get("/api/v1/finances/conventions").status_code for _ in range(6)]
    assert statuses == [401] * 5 + [429]
    # Une route publique partage le meme quota par IP.
    assert client.get("/api/v1/health").status_code == 429


def test_login_keeps_its_strict_limit(make_user):
    user = make_user("COMPANY")
    client = APIClient()
    statuses = [
        client.post("/api/v1/auth/login", {"email": user.email, "password": "faux"}, format="json").status_code for _ in range(6)
    ]
    assert statuses[-1] == 429


def test_enumeration_is_detected_logged_and_blocked(settings, caplog):
    settings.ENUMERATION_USER_THRESHOLD = 5
    settings.ENUMERATION_IP_THRESHOLD = 1000
    client = _token_client("STUDENT")
    with caplog.at_level("WARNING", logger="security"):
        for _ in range(6):
            assert client.get(f"/api/v1/inexistant/{uuid.uuid4()}").status_code == 404
    assert any("security.enumeration_suspected" in r.getMessage() for r in caplog.records)
    # Compte bloque temporairement, meme sur une route qui lui est ouverte.
    assert client.get("/api/v1/notifications").status_code == 429
    assert get_redis().ttl(next(get_redis().scan_iter("enum:block:user:*"))) > 0


def test_enumeration_from_one_ip_blocks_that_ip(settings):
    settings.ENUMERATION_IP_THRESHOLD = 3
    client = APIClient()
    for _ in range(4):
        client.get("/api/v1/finances/conventions", REMOTE_ADDR="127.0.0.1", HTTP_X_FORWARDED_FOR="203.0.113.7")
    blocked = client.get("/api/v1/health", HTTP_X_FORWARDED_FOR="203.0.113.7")
    assert blocked.status_code == 429
    assert client.get("/api/v1/health", HTTP_X_FORWARDED_FOR="203.0.113.8").status_code == 200


def test_forwarded_for_is_ignored_from_an_untrusted_peer():
    from django.test import RequestFactory

    from core.middleware import extract_client_ip

    request = RequestFactory().get("/", REMOTE_ADDR="198.51.100.4", HTTP_X_FORWARDED_FOR="10.0.0.1")
    assert extract_client_ip(request) == "198.51.100.4"
    trusted = RequestFactory().get("/", REMOTE_ADDR="127.0.0.1", HTTP_X_FORWARDED_FOR="203.0.113.9")
    assert extract_client_ip(trusted) == "203.0.113.9"


def test_a_closed_module_is_not_counted_as_enumeration(settings):
    """Tableaux de bord qui sondent un module ferme (404 SUJETS_DISABLED) : une IP partagee n'est jamais bloquee."""
    settings.ENUMERATION_IP_THRESHOLD = 3
    settings.SUJETS_ENABLED = False
    client = APIClient()
    for _ in range(6):
        assert client.get("/api/v1/sujets/referentiels", HTTP_X_FORWARDED_FOR="203.0.113.9").status_code == 404
    assert client.get("/api/v1/health", HTTP_X_FORWARDED_FOR="203.0.113.9").status_code == 200
