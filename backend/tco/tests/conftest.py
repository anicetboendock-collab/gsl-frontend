import datetime
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from core.permissions import AuthContext
from tco import engine
from tco.models import ExchangeRate, RateSource

API = "/api/v1/tco"


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


@pytest.fixture
def actor(make_user):
    """
    `c, user = actor("COMPANY")` : client authentifie sur un nouveau compte du role donne.

    Le jeton est remplace par le contexte d'authentification qu'il produirait : les tests de
    droits creent beaucoup de comptes et la route de connexion est limitee par IP.
    """

    def _actor(role: str, **extra):
        user = make_user(role, **extra)
        client = APIClient()
        client.force_authenticate(user=AuthContext(user_id=str(user.id), roles=[role]))
        return client, user

    return _actor


@pytest.fixture
def rate(db):
    return ExchangeRate.objects.create(date=datetime.date(2026, 10, 1), rate=Decimal("2850"), source=RateSource.BCC_MANUAL)


def example_payload(tool: str, tab: str, variant: str | None = None, **finances) -> dict:
    return {
        "hypotheses": engine.example(tool, tab, None, variant),
        "finances": {"r": 12, "g": 4, "pay": "USD", "dep": 15, **finances},
    }


@pytest.fixture
def new_dossier():
    """Cree un dossier (et sa version 1 si `with_version`) pour le client donne ; renvoie le detail."""

    def _make(client, tool="DO", tab="equip", title="Pompe de process", with_version=True, **extra):
        body = {"tool": tool, "tab": tab, "title": title}
        if with_version:
            body.update(example_payload(tool, tab))
        body.update(extra)
        return ok(client.post(f"{API}/dossiers", body, format="json"), 201)

    return _make
