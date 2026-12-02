import itertools

import pytest
from rest_framework.test import APIClient

from accounts.models import UserRoleAssignment
from conftest import TEST_PASSWORD
from documents.tests.conftest import object_storage  # noqa: F401 (fixture partagee : MinIO ou double en memoire)
from kyu.models import KyuRoleApproval
from kyu.testing import ready_applicant, totp_now

_seq = itertools.count(1)


@pytest.fixture(autouse=True)
def _kyu_settings(settings, monkeypatch):
    from accounts.api import LoginView

    # Ces scenarios connectent plusieurs agents et demandeurs depuis la meme IP de test.
    monkeypatch.setattr(LoginView, "anonymous_rate_limit", (1000, 60))
    # La cle WebAuthn est testee a part (test_webauthn.py) ; ici, les routes de revue ne l'exigent pas.
    settings.KYU_WEBAUTHN_REQUIRED = False
    settings.SMS_DEMO_ECHO = True


@pytest.fixture
def applicant(db):
    """Dossier brouillon complet, pret a etre soumis : `user, dossier, secret = applicant()`."""

    def _make(**kwargs):
        n = kwargs.pop("seed", None) or next(_seq)
        defaults = {
            "password": TEST_PASSWORD,
            "seed": n,
            "phone": f"+2438100{n:05d}",
            "id_number": f"ID{n:08d}",
        }
        email = kwargs.pop("email", f"etudiant{n}@test.cd")
        return ready_applicant(email, **{**defaults, **kwargs})

    return _make


@pytest.fixture
def submitted(applicant, django_capture_on_commit_callbacks):
    """Dossier soumis (T1) par le vrai service : `user, dossier, secret = submitted()`."""
    from kyu import services

    def _make(**kwargs):
        user, d, secret = applicant(**kwargs)
        with django_capture_on_commit_callbacks(execute=True):
            services.submit(user.id, totp_code=totp_now(secret), declaration_version=services.DECLARATION_VERSION, device_id=None)
        d.refresh_from_db()
        return user, d, secret

    return _make


@pytest.fixture
def agent(make_user, login):
    """Agent KYU approuve et connecte : `client, user = agent("KYU_VERIFIER")`."""

    def _make(role: str = "KYU_VERIFIER", approved: bool = True):
        user = make_user(role)
        if approved:
            KyuRoleApproval.objects.create(assignment=UserRoleAssignment.objects.get(user=user, role=role), bootstrap=True)
        return login(user, APIClient()), user

    return _make


@pytest.fixture
def student_client(login):
    """Client connecte pour un demandeur (TOTP enrole : code fourni a la connexion)."""

    def _make(user, secret):
        c = APIClient()
        response = c.post("/api/v1/auth/login", {"email": user.email, "password": TEST_PASSWORD, "mfaCode": totp_now(secret)}, format="json")
        assert response.status_code == 200, response.content
        return c

    return _make
