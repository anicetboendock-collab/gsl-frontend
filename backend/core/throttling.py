"""
Limitation de debit transversale (audit de securite du 9 novembre 2026, F4).

Classes de `REST_FRAMEWORK["DEFAULT_THROTTLE_CLASSES"]`, sur le compteur Redis a fenetre fixe de
`core.ratelimit` (memes cles qu'auparavant). `ApiView` les evalue juste apres l'authentification et
AVANT le controle d'acces : les refus (401, 403) consomment aussi le quota, ce qui freine
l'enumeration de routes et d'objets.

- `UserRateThrottle` : par utilisateur authentifie, `DEFAULT_THROTTLE_RATES["user"]`
  (RATE_LIMIT_USER_PER_MINUTE), ou la limite propre a la vue (`authenticated_rate_limit`) ;
  refuse aussi un compte mis en quarantaine par la detection d'enumeration.
- `AnonRateThrottle` : tout le trafic anonyme d'une adresse IP, `DEFAULT_THROTTLE_RATES["anon"]`,
  plus la limite stricte propre a la route (`anonymous_rate_limit`, ex. connexion 5/min).

Detection d'enumeration : `EnumerationGuardMiddleware` compte les 401/403/404 de l'API par IP et
par compte sur une fenetre glissante courte ; au-dela du seuil, evenement de securite journalise
et blocage temporaire (429).
"""
import logging

from django.conf import settings
from django.http import JsonResponse
from rest_framework.throttling import BaseThrottle

from core.errors import RateLimitedError
from core.ratelimit import check_rate_limit, get_redis
from core.request_context import get_context

security_logger = logging.getLogger("security")

_PERIODS = {"s": 1, "m": 60, "h": 3600, "d": 86400}


def parse_rate(rate: str) -> tuple[int, int]:
    """'50/min' -> (50, 60) ; '1000/hour' -> (1000, 3600)."""
    count, period = rate.split("/")
    return int(count), _PERIODS[period.strip()[0]]


def configured_rate(scope: str) -> tuple[int, int] | None:
    rate = settings.REST_FRAMEWORK.get("DEFAULT_THROTTLE_RATES", {}).get(scope)
    return parse_rate(rate) if rate else None


def client_ip() -> str:
    ctx = get_context()
    return (ctx.ip_address if ctx else None) or "unknown"


def _auth(request):
    from core.permissions import AuthContext

    user = getattr(request, "user", None)
    return user if isinstance(user, AuthContext) else None


class UserRateThrottle(BaseThrottle):
    def allow_request(self, request, view):
        auth = _auth(request)
        if auth is None:
            return True
        if settings.ENUMERATION_GUARD_ENABLED and get_redis().exists(f"{ENUM_PREFIX}:block:user:{auth.user_id}"):
            raise RateLimitedError()
        default = configured_rate("user")
        limit = getattr(view, "authenticated_rate_limit", None) or default
        if limit is None:
            return True
        bucket = "" if limit == default else f":{type(view).__name__}"
        check_rate_limit(f"user:{auth.user_id}{bucket}", *limit)
        return True


class AnonRateThrottle(BaseThrottle):
    def allow_request(self, request, view):
        if _auth(request) is not None:
            return True
        ip = client_ip()
        route_limit = getattr(view, "anonymous_rate_limit", None)
        if route_limit:
            check_rate_limit(f"anon:{ip}:{request.path}", *route_limit)
        global_limit = configured_rate("anon")
        if global_limit:
            check_rate_limit(f"anon:{ip}:__all__", *global_limit)
        return True


# --- Detection d'enumeration (401/403/404 en rafale) ----------------------------------------------------------------
ENUM_PREFIX = "enum"
ENUM_STATUSES = frozenset({401, 403, 404})
# Module ferme par son drapeau : la meme reponse pour tous, sans rien reveler d'un objet. Non comptee, sinon les
# tableaux de bord qui sondent le module bloqueraient une IP partagee (campus, entreprise).
MODULE_CLOSED_CODES = (b'"SUJETS_DISABLED"', b'"CLASSEURS_DISABLED"', b'"REGISTRY_DISABLED"')


def _module_closed(response) -> bool:
    if response.status_code != 404 or not getattr(response, "is_rendered", True):
        return False
    content = getattr(response, "content", b"")[:300]
    return any(code in content for code in MODULE_CLOSED_CODES)


def _record_denial(kind: str, ident: str) -> None:
    client = get_redis()
    key = f"{ENUM_PREFIX}:count:{kind}:{ident}"
    pipe = client.pipeline()
    pipe.incr(key)
    pipe.expire(key, settings.ENUMERATION_WINDOW_SECONDS, nx=True)
    count, _ = pipe.execute()
    threshold = settings.ENUMERATION_IP_THRESHOLD if kind == "ip" else settings.ENUMERATION_USER_THRESHOLD
    if count == threshold + 1:
        client.set(f"{ENUM_PREFIX}:block:{kind}:{ident}", "1", ex=settings.ENUMERATION_BLOCK_SECONDS)
        ctx = get_context()
        security_logger.warning(
            "security.enumeration_suspected kind=%s id=%s denials=%s window_s=%s block_s=%s correlation_id=%s",
            kind,
            ident,
            count,
            settings.ENUMERATION_WINDOW_SECONDS,
            settings.ENUMERATION_BLOCK_SECONDS,
            ctx.correlation_id if ctx else None,
        )


def _denied_user_id(request) -> str | None:
    """Compte a l'origine d'un refus : pose par l'authentification DRF, sinon lu dans le jeton (route inexistante)."""
    ctx = get_context()
    if ctx and ctx.user_id:
        return ctx.user_id
    from core.authentication import read_auth_context

    token = request.COOKIES.get(settings.ACCESS_TOKEN_COOKIE_NAME)
    if not token:
        header = request.META.get("HTTP_AUTHORIZATION", "")
        token = header[7:] if header.startswith("Bearer ") else None
    auth = read_auth_context(token) if token else None
    return auth.user_id if auth else None


class EnumerationGuardMiddleware:
    """Compte les refus de l'API (401/403/404) par IP et par compte ; bloque temporairement au-dela du seuil."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if not settings.ENUMERATION_GUARD_ENABLED or not request.path.startswith("/api/"):
            return self.get_response(request)
        ip = client_ip()
        if get_redis().exists(f"{ENUM_PREFIX}:block:ip:{ip}"):
            return JsonResponse(
                {"error": {"code": RateLimitedError.code, "message": RateLimitedError.default_message}}, status=429
            )
        response = self.get_response(request)
        if response.status_code in ENUM_STATUSES and not _module_closed(response):
            _record_denial("ip", ip)
            user_id = _denied_user_id(request)
            if user_id:
                _record_denial("user", user_id)
        return response
