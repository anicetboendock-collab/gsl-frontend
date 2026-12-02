"""
Inventaire des routes de l'API et de leur politique d'acces declaree (audit de securite du 9 novembre 2026, F1).

Utilise par le controle de demarrage (`core.checks`, avertissement gcl.W010), par le test de couverture
(`core/tests/test_access_policy.py`, bloquant) et par la matrice d'autorisation role x route.
"""
from dataclasses import dataclass
from types import SimpleNamespace

from django.urls import URLPattern, URLResolver, get_resolver

from core.permissions import PUBLIC, AllowAny, declared_policy

HTTP_METHODS = ("get", "post", "put", "patch", "delete")


@dataclass(frozen=True)
class ApiRoute:
    route: str  # motif Django, ex. "api/v1/finances/depenses/<str:id>/paiement"
    view_class: type
    pattern: URLPattern


def _walk(patterns, prefix=""):
    for p in patterns:
        if isinstance(p, URLResolver):
            yield from _walk(p.url_patterns, prefix + str(p.pattern))
        elif isinstance(p, URLPattern):
            yield prefix + str(p.pattern), p


def iter_api_routes():
    for route, pattern in _walk(get_resolver().url_patterns):
        callback = pattern.callback
        view_class = getattr(callback, "view_class", None) or getattr(callback, "cls", None)
        yield ApiRoute(route, view_class or callback, pattern)


def implemented_methods(view_class) -> list[str]:
    return [m.upper() for m in HTTP_METHODS if hasattr(view_class, m)]


def effective_policy(view_class, method: str):
    """
    Politique effective d'une methode : PUBLIC, AUTHENTICATED, tuple de permissions, ou None (non declaree).
    Les surcharges de `get_permissions` qui renvoient `AllowAny` valent declaration publique.
    """
    if not isinstance(view_class, type):
        return None  # vue fonction : aucune declaration possible, refusee par le test
    view = view_class()
    view.request = SimpleNamespace(method=method.upper())
    view.args, view.kwargs = (), {}
    try:
        permissions = view.get_permissions()
    except Exception:  # noqa: BLE001 - une surcharge qui lit autre chose que la methode : declaration seule
        permissions = []
    if permissions and all(isinstance(p, AllowAny) for p in permissions):
        return PUBLIC
    return declared_policy(view, method)


def undeclared_routes() -> list[tuple[str, str, str]]:
    missing = []
    for api_route in iter_api_routes():
        for method in implemented_methods(api_route.view_class):
            if effective_policy(api_route.view_class, method) is None:
                name = f"{api_route.view_class.__module__}.{getattr(api_route.view_class, '__name__', '?')}"
                missing.append((method, api_route.route, name))
    return missing
