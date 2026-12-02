"""Fixtures des tests de l'assistant plan d'affaires."""

import copy
import json
from pathlib import Path

import pytest
from rest_framework.test import APIClient

from core.permissions import AuthContext

FIXTURE = json.loads((Path(__file__).resolve().parent.parent / "data" / "exemple_couture.json").read_text(encoding="utf-8"))


@pytest.fixture(autouse=True)
def _dcl_enabled(settings):
    settings.DCL_ENABLED = True


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


@pytest.fixture
def couture():
    """Réponses de l'exemple fictif « Mama Esther » (section 6), copie modifiable."""
    return copy.deepcopy(FIXTURE["answers"])


@pytest.fixture
def expected():
    return FIXTURE["attendu"]


@pytest.fixture
def actor(make_user):
    """`c, user = actor("PARTICULIER")` : client authentifié par contexte direct."""

    def _actor(*roles: str, **extra):
        user = make_user(roles[0], **extra)
        for role in roles[1:]:
            user.roles.create(role=role)
        client = APIClient()
        client.force_authenticate(user=AuthContext(user_id=str(user.id), roles=list(roles)))
        return client, user

    return _actor


def complete(answers: dict) -> dict:
    """Complète l'exemple (réponses absentes du document) pour pouvoir le finaliser dans les tests."""
    answers = copy.deepcopy(answers)
    answers.setdefault("lieu_commune", "Commune de test")
    answers.setdefault("lieu_ville", "Ville de test")
    return answers


ENGAGED = {"sincerite": True, "nompropre": True, "etude": True, "redevabilite": True}
