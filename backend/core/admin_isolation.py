"""
Isolation reseau du back-office (audit de securite du 9 novembre 2026, F1, second rempart).

Decision du client : sous-domaine dedie et liste d'adresses autorisees. INACTIVE tant que
`ADMIN_HOSTS` est vide (valeur par defaut). Une fois active :

- les routes d'administration (`ADMIN_API_PREFIXES`, par defaut /api/v1/admin/) ne repondent que
  sur un hote de `ADMIN_HOSTS` et, si `ADMIN_ALLOWED_IPS` est renseignee, depuis l'une de ces
  adresses ou de ces reseaux (CIDR) ; ailleurs : 404, comme une route inexistante ;
- le role ADMIN porte par un jeton n'a d'effet que depuis cette meme origine : hors de celle-ci,
  `core.authentication` le retire du contexte (un jeton ADMIN vole ne donne rien sur le site public).

L'adresse du client est celle retenue par `core.middleware.extract_client_ip` (X-Forwarded-For lu
seulement depuis un proxy de confiance). Nginx applique en plus la meme liste (`allow`/`deny`) sur le
bloc server du sous-domaine (infra/vps-mono/nginx-admin.conf.template).
"""
import ipaddress
from functools import lru_cache

from django.conf import settings
from django.http import JsonResponse

from core.middleware import extract_client_ip

ISOLATED_ROLES = ("ADMIN",)


def isolation_enabled() -> bool:
    return bool(settings.ADMIN_HOSTS)


@lru_cache(maxsize=8)
def _networks(raw: tuple[str, ...]):
    return tuple(ipaddress.ip_network(entry.strip(), strict=False) for entry in raw if entry.strip())


def ip_allowed(ip: str | None) -> bool:
    networks = _networks(tuple(settings.ADMIN_ALLOWED_IPS))
    if not networks:
        return True
    try:
        address = ipaddress.ip_address(ip or "")
    except ValueError:
        return False
    return any(address in network for network in networks)


def _host(request) -> str:
    try:
        return request.get_host().rsplit(":", 1)[0].lower()
    except Exception:  # noqa: BLE001 - hote refuse par ALLOWED_HOSTS : jamais une origine d'administration
        return ""


def is_admin_origin(request) -> bool:
    if not isolation_enabled():
        return True
    hosts = {h.strip().lower() for h in settings.ADMIN_HOSTS if h.strip()}
    return _host(request) in hosts and ip_allowed(extract_client_ip(request))


def is_admin_path(path: str) -> bool:
    return any(path.startswith(prefix) for prefix in settings.ADMIN_API_PREFIXES)


class AdminIsolationMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request.gcl_admin_origin = is_admin_origin(request)
        if not request.gcl_admin_origin and is_admin_path(request.path):
            return JsonResponse({"error": {"code": "NOT_FOUND", "message": "Ressource introuvable."}}, status=404)
        return self.get_response(request)


def strip_isolated_roles(request, roles: list[str]) -> list[str]:
    """Roles du jeton utilisables pour cette requete (isolation active et origine publique : sans ADMIN)."""
    if getattr(request, "gcl_admin_origin", True):
        return roles
    return [r for r in roles if r not in ISOLATED_ROLES]
