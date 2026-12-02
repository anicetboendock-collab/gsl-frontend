"""
Fixtures communes des tests API.

Les tests s'executent contre PostgreSQL (base `test_gcl_platform`, creee par
pytest-django) et Redis (base 15, videe avant chaque test). Celery est
execute en mode synchrone, les emails restent en memoire.
"""
import os

import pytest
from django.test import override_settings
from rest_framework.test import APIClient

from accounts.models import User, UserRoleAssignment
from core.crypto import hash_password
from core.enums import UserStatus
from core.ratelimit import get_redis

TEST_PASSWORD = "MotDePasse!2026#Test"


@pytest.fixture(autouse=True)
def _isolated_services(settings):
    settings.CELERY_TASK_ALWAYS_EAGER = True
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    settings.ALTCHA_ENABLED = False
    settings.ANTIVIRUS_BACKEND = "disabled"
    settings.REDIS_URL = f"redis://localhost:6379/{os.environ.get('TEST_REDIS_DB', '15')}"
    get_redis.cache_clear()
    get_redis().flushdb()
    with override_settings(CELERY_TASK_EAGER_PROPAGATES=True):
        from config.celery import app

        app.conf.task_always_eager = True
        app.conf.task_eager_propagates = True
        yield
    get_redis.cache_clear()


@pytest.fixture
def client() -> APIClient:
    return APIClient()


@pytest.fixture
def make_user(db):
    def _make(role: str = "STUDENT", email: str | None = None, **extra) -> User:
        import uuid

        user = User.objects.create(
            email=email or f"{role.lower()}-{uuid.uuid4().hex[:8]}@test.cd",
            password_hash=hash_password(TEST_PASSWORD),
            full_name=extra.pop("full_name", f"Test {role}"),
            status=extra.pop("status", UserStatus.ACTIVE),
            **extra,
        )
        UserRoleAssignment.objects.create(user=user, role=role)
        return user

    return _make


@pytest.fixture
def login(client):
    """Connecte `user` sur `client` via la vraie route de login (cookies httpOnly)."""

    def _login(user: User, api_client: APIClient | None = None) -> APIClient:
        c = api_client or client
        response = c.post("/api/v1/auth/login", {"email": user.email, "password": TEST_PASSWORD}, format="json")
        assert response.status_code == 200, response.content
        return c

    return _login


@pytest.fixture
def as_role(make_user, login):
    """Client connecte avec un nouvel utilisateur du role donne : `c, user = as_role("ADMIN")`."""

    def _as(role: str):
        user = make_user(role)
        return login(user, APIClient()), user

    return _as
