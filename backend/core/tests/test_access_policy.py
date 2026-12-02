"""
Audit de securite du 9 novembre 2026, F1 : politique d'acces declarative en refus par defaut.

Ce test bloque la fusion de toute vue de l'API qui ne declare pas son acces (voir l'en-tete de
core/permissions.py pour la syntaxe). Il parcourt la configuration d'URL complete.
"""
from types import SimpleNamespace

import pytest
from django.core.exceptions import ImproperlyConfigured
from django.test import override_settings
from django.urls import path
from rest_framework.response import Response
from rest_framework.test import APIClient

from core.access_registry import effective_policy, implemented_methods, iter_api_routes, undeclared_routes
from core.errors import ForbiddenError, UnauthorizedError
from core.permissions import AUTHENTICATED, PUBLIC, AuthContext, DeclaredAccess, declared_policy, roles_allowed
from core.views import ApiView


def test_every_api_route_declares_its_access_policy():
    missing = undeclared_routes()
    assert not missing, "Routes sans politique d'acces declaree (refusees a tous) :\n" + "\n".join(
        f"  {m} /{r}  ({v})" for m, r, v in missing
    )


def test_the_inventory_covers_the_whole_api():
    routes = [r for r in iter_api_routes() if r.route.startswith("api/")]
    assert len(routes) > 500
    assert all(implemented_methods(r.view_class) for r in routes)


def test_default_permission_class_is_declared_access():
    from django.conf import settings

    assert settings.REST_FRAMEWORK["DEFAULT_PERMISSION_CLASSES"] == ["core.permissions.DeclaredAccess"]


def test_no_declared_permission_is_unknown():
    """Une permission mal orthographiee refuserait tout le monde sans bruit : chacune doit exister dans ROLE_PERMISSIONS."""
    from core.permissions import ALL_ROLES, ROLE_PERMISSIONS, UNIVERSAL_PERMISSIONS

    # Permissions de portee reservees : verifiees par le code (guichetScopes) mais attribuees a aucun role a ce jour.
    reserved = {"application:review-scoped", "problem:review-scoped"}
    known = {p for perms in ROLE_PERMISSIONS.values() for p in perms} | set(UNIVERSAL_PERMISSIONS) | reserved
    unknown = []
    for api_route in iter_api_routes():
        for method in implemented_methods(api_route.view_class):
            policy = effective_policy(api_route.view_class, method)
            if isinstance(policy, tuple):
                for p in policy:
                    if p.startswith("role:") and p[5:] not in ALL_ROLES or not p.startswith("role:") and p not in known:
                        unknown.append((method, api_route.route, p))
    assert not unknown, unknown


# --- Semantique de DeclaredAccess -------------------------------------------------------------------------------


def _check(view, method, auth):
    return DeclaredAccess().has_permission(SimpleNamespace(method=method, user=auth), view)


STUDENT = AuthContext(user_id="u", roles=["STUDENT"])
ADMIN = AuthContext(user_id="a", roles=["ADMIN"])


def test_undeclared_view_is_refused_even_to_admin():
    view = ApiView()
    with pytest.raises(UnauthorizedError):
        _check(view, "GET", None)
    with pytest.raises(ForbiddenError):
        _check(view, "GET", ADMIN)


def test_method_absent_from_a_dict_declaration_is_refused():
    view = SimpleNamespace(required_permission={"GET": PUBLIC})
    assert _check(view, "GET", None)
    assert _check(view, "HEAD", None)
    with pytest.raises(ForbiddenError):
        _check(view, "POST", ADMIN)


def test_any_of_permissions_and_roles():
    view = SimpleNamespace(required_permission=("guichet:manage", "role:STUDENT"))
    assert _check(view, "POST", ADMIN)
    assert _check(view, "POST", STUDENT)
    with pytest.raises(ForbiddenError):
        _check(view, "POST", AuthContext(user_id="p", roles=["PARTNER"]))


def test_authenticated_declaration():
    view = SimpleNamespace(required_permission=AUTHENTICATED)
    assert _check(view, "GET", STUDENT)
    with pytest.raises(UnauthorizedError):
        _check(view, "GET", None)


def test_invalid_declarations_fail_loudly():
    with pytest.raises(ImproperlyConfigured):
        declared_policy(SimpleNamespace(required_permission=42), "GET")
    with pytest.raises(ImproperlyConfigured):
        declared_policy(SimpleNamespace(required_permission=(PUBLIC, "x:y")), "GET")


def test_roles_allowed():
    assert roles_allowed(("guichet:manage",)) == {"ADMIN"}
    assert "PARTNER" not in roles_allowed(("problem:create-own",))


class _Undeclared(ApiView):
    def post(self, request):
        return Response({"ok": True})


urlpatterns = [path("probe", _Undeclared.as_view())]


@override_settings(ROOT_URLCONF=__name__)
@pytest.mark.django_db
def test_an_undeclared_view_is_refused_over_http():
    from django.conf import settings

    from core.tokens import sign_access_token

    assert APIClient().post("/probe").status_code == 401
    admin = APIClient()
    admin.cookies[settings.ACCESS_TOKEN_COOKIE_NAME] = sign_access_token(
        user_id="00000000-0000-0000-0000-000000000001", roles=["ADMIN"], guichet_scopes=[], mfa_verified=True
    )
    response = admin.post("/probe")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "FORBIDDEN"
