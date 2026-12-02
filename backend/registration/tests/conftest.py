"""Fixtures des tests des fiches d'enregistrement."""

import io

import pytest
from rest_framework.test import APIClient

from core.permissions import AuthContext
from documents.tests.conftest import make_pdf, object_storage  # noqa: F401 (fixture partagee)


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


@pytest.fixture
def actor(make_user):
    """`c, user = actor("RESEARCHER")` : client authentifie par contexte direct (sans la route de connexion limitee par IP)."""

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
    def _upload(client, name: str = "piece.pdf") -> dict:
        file = io.BytesIO(make_pdf(name))
        file.name = name
        with django_capture_on_commit_callbacks(execute=True):
            response = client.post("/api/v1/documents", {"file": file}, format="multipart")
        return ok(response, 201)

    return _upload
