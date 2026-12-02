import io

import pytest
from rest_framework.test import APIClient

from core.enums import GuichetStatus
from core.permissions import AuthContext
from documents.tests.conftest import make_document, make_pdf, object_storage  # noqa: F401 (fixtures partagees)
from guichets.models import Guichet


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


@pytest.fixture
def actor(make_user):
    """`c, user = actor("SME")` : client authentifie (contexte d'authentification direct, sans la route de connexion limitee par IP)."""

    def _actor(*roles: str, **extra):
        user = make_user(roles[0], **extra)
        for role in roles[1:]:
            user.roles.create(role=role)
        client = APIClient()
        client.force_authenticate(user=AuthContext(user_id=str(user.id), roles=list(roles)))
        return client, user

    return _actor


@pytest.fixture
def pdf_upload(django_capture_on_commit_callbacks):
    """Televerse un vrai PDF par POST /documents et renvoie ses metadonnees."""

    def _upload(client, name: str = "piece.pdf", content: bytes | None = None) -> dict:
        file = io.BytesIO(content if content is not None else make_pdf())
        file.name = name
        with django_capture_on_commit_callbacks(execute=True):
            response = client.post("/api/v1/documents", {"file": file}, format="multipart")
        return ok(response, 201)

    return _upload


@pytest.fixture
def make_guichet(db):
    def _make(code: str = "GCL-MVCS") -> Guichet:
        return Guichet.objects.create(
            code=code, name=f"Guichet {code}", slug=code.lower(), description="Guichet de test", sector="Mines", status=GuichetStatus.ACTIVE
        )

    return _make
