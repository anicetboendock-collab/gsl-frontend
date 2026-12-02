"""
Matrice d'autorisation role x route (audit de securite du 9 novembre 2026, F1 : « un test par couple role x endpoint »).

Generee depuis la configuration d'URL : pour CHAQUE route de l'API, CHAQUE methode et CHAQUE role de
`core.enums.RoleName` (plus l'anonyme), la reponse doit etre dans l'ensemble autorise par la politique declaree :

- anonyme sur une route non publique : 401 ;
- role que la declaration n'admet pas : 403 (ou 404 d'un module masque), JAMAIS 2xx, quelle que soit la methode.

Methodes d'ecriture (POST, PUT, PATCH, DELETE) : TOUS les roles non admis sont rejoues. Lectures : rejouees pour
un echantillon deterministe de roles non admis (roles exposes du rapport, plus une rotation qui couvre tous les roles sur
l'ensemble des routes) : la matrice complete reste sous la minute.

Les roles admis ne sont pas rejoues ici (le resultat depend des donnees) ; les effets reels des refus critiques
(objet inchange apres l'appel) sont verifies par `test_authorization_effects.py`. Chaque route est un cas pytest ;
les couples role x methode sont boucles a l'interieur (un echec liste tous les couples fautifs de la route).
"""
import re
import uuid

import pytest
from django.conf import settings
from rest_framework.test import APIClient

from core.access_registry import effective_policy, implemented_methods, iter_api_routes
from core.enums import RoleName
from core.permissions import AUTHENTICATED, PUBLIC, roles_allowed
from core.tokens import sign_access_token

pytestmark = pytest.mark.django_db

DENIED = {403, 404}
MUTATING = {"POST", "PUT", "PATCH", "DELETE"}
# Roles cites par le rapport (partenaire, etudiant, entreprise) et roles a privileges larges, toujours rejoues.
ALWAYS_REPLAYED = ("PARTNER", "STUDENT", "COMPANY", "INVESTOR", "FIELD_SURVEYOR")
READ_SAMPLE = 3
_FAKE = {"int": "1", "path": "x/y"}
_CONVERTER = re.compile(r"<(?:(\w+):)?(\w+)>")

ROUTES = sorted(
    (r for r in iter_api_routes() if r.route.startswith("api/") and implemented_methods(r.view_class)), key=lambda r: r.route
)


def _url(route: str) -> str:
    return "/" + _CONVERTER.sub(lambda m: _FAKE.get(m.group(1) or "str", str(uuid.uuid4())), route)


_CLIENTS: dict[str, APIClient] = {}


def _client(role: str) -> APIClient:
    # Un jeton par role pour toute la matrice (la signature RS256 coute plus cher que la requete).
    if role in _CLIENTS:
        return _CLIENTS[role]
    client = _CLIENTS[role] = APIClient()
    client.cookies[settings.ACCESS_TOKEN_COOKIE_NAME] = sign_access_token(
        user_id=str(uuid.uuid4()), roles=[role], guichet_scopes=[], mfa_verified=True, session_id=str(uuid.uuid4())
    )
    return client


def _call(client: APIClient, method: str, url: str):
    return getattr(client, method.lower())(url, {}, format="json") if method != "GET" else client.get(url)


@pytest.fixture(autouse=True)
def _matrix_settings(settings, monkeypatch):
    # Modules derriere un drapeau : ouverts pour exercer leur controle d'acces ; limites de debit neutralisees
    # (des milliers de refus volontaires) : elles sont testees a part (test_throttling.py).
    settings.SUJETS_ENABLED = True
    settings.OWNERSHIP_REGISTRY_ENABLED = True
    settings.ENUMERATION_GUARD_ENABLED = False
    monkeypatch.setattr("core.throttling.check_rate_limit", lambda *a, **k: None)


def _replayed_roles(index: int, method: str, refused: list[str]) -> list[str]:
    if method in MUTATING:
        return refused
    rotating = [r for r in refused if r not in ALWAYS_REPLAYED]
    sample = [rotating[(index + k) % len(rotating)] for k in range(min(READ_SAMPLE, len(rotating)))] if rotating else []
    return [r for r in ALWAYS_REPLAYED if r in refused] + sample


@pytest.mark.parametrize("index,api_route", list(enumerate(ROUTES)), ids=[r.route for r in ROUTES])
def test_role_by_route_matrix(index, api_route):
    url = _url(api_route.route)
    failures = []
    for method in implemented_methods(api_route.view_class):
        policy = effective_policy(api_route.view_class, method)
        assert policy is not None, f"{method} /{api_route.route} : aucune declaration (voir test_access_policy.py)"
        if policy == PUBLIC:
            continue
        status = _call(APIClient(), method, url).status_code
        if status != 401:
            failures.append(f"ANONYME {method} -> {status} (attendu 401)")
        if policy == AUTHENTICATED:
            continue
        allowed = roles_allowed(policy)
        refused = [role for role in RoleName.values if role not in allowed]
        for role in _replayed_roles(index, method, refused):
            status = _call(_client(role), method, url).status_code
            if status not in DENIED:
                failures.append(f"{role} {method} -> {status} (attendu 403/404, politique {policy})")
    assert not failures, f"/{api_route.route} :\n" + "\n".join(failures)
