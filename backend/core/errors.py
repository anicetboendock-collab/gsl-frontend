"""
Erreurs metier et enveloppe d'erreur uniforme de l'API.

Toute erreur renvoie `{"error": {"code", "message"}, "correlationId"}` avec le
statut HTTP approprie, sans jamais exposer de trace (INFRA-08). Meme contrat
que l'ancien `src/lib/api-guard.ts` : le front et les tests E2E en dependent.
"""
import logging

from django.http import Http404
from rest_framework import exceptions as drf_exceptions
from rest_framework.response import Response

from core.request_context import get_correlation_id

logger = logging.getLogger("api")


class ApiError(Exception):
    status = 500
    code = "INTERNAL_ERROR"
    default_message = "Erreur interne."

    def __init__(self, message: str | None = None):
        self.message = message or self.default_message
        super().__init__(self.message)

    # Detail structure expose au client (liste de champs manquants...), jamais de trace.
    details = None


class UnauthorizedError(ApiError):
    status, code, default_message = 401, "UNAUTHORIZED", "Authentification requise."


class ForbiddenError(ApiError):
    status, code, default_message = 403, "FORBIDDEN", "Acces refuse."


class ValidationError(ApiError):
    status, code, default_message = 400, "VALIDATION_ERROR", "Donnees invalides."

    def __init__(self, message: str | None = None, issues=None):
        super().__init__(message)
        self.issues = issues


class NotFoundError(ApiError):
    status, code, default_message = 404, "NOT_FOUND", "Ressource introuvable."


class ConflictError(ApiError):
    status, code, default_message = 409, "CONFLICT", "Conflit avec l'etat actuel de la ressource."


class PayloadTooLargeError(ApiError):
    status, code, default_message = 413, "PAYLOAD_TOO_LARGE", "Contenu trop volumineux."


class CodedError(ApiError):
    """Erreur metier a code dedie (ex. `KYU_PENDING`), avec un detail facultatif expose sous `error.details`."""

    def __init__(self, status: int, code: str, message: str, details=None):
        super().__init__(message)
        self.status, self.code, self.details = status, code, details


class AccountLockedError(ApiError):
    status, code = 423, "ACCOUNT_LOCKED"


class RateLimitedError(ApiError):
    status, code, default_message = 429, "RATE_LIMITED", "Trop de requetes, veuillez reessayer plus tard."


class MfaRequiredError(ApiError):
    status, code, default_message = 401, "MFA_REQUIRED", "Code d'authentification a deux facteurs requis."


def error_response(status: int, code: str, message: str, details=None) -> Response:
    body = {"code": code, "message": message}
    if details is not None:
        body["details"] = details
    return Response({"error": body, "correlationId": get_correlation_id()}, status=status)


def _log_parrain_denial(exc, context) -> None:
    """Charte du College des Parrains (dossier v7.5) : toute tentative d'acces hors perimetre est journalisee."""
    request = context.get("request") if context else None
    auth = getattr(request, "user", None) if request is not None else None
    roles = getattr(auth, "roles", None) or []
    if "PARRAIN" not in roles or getattr(exc, "status", None) != 403:
        return
    if getattr(exc, "_parrain_logged", False):
        return
    from core.audit import write_audit_log

    write_audit_log(
        user_id=auth.user_id,
        action="parrain.access_blocked",
        resource_type="Route",
        after={"method": request.method, "path": request.path[:300]},
    )


def api_exception_handler(exc, context):
    if isinstance(exc, ApiError):
        _log_parrain_denial(exc, context)
        return error_response(exc.status, exc.code, exc.message, exc.details)
    if isinstance(exc, drf_exceptions.ValidationError | drf_exceptions.ParseError):
        return error_response(400, "VALIDATION_ERROR", "Donnees invalides.")
    if isinstance(exc, drf_exceptions.NotAuthenticated | drf_exceptions.AuthenticationFailed):
        return error_response(401, "UNAUTHORIZED", "Authentification requise.")
    if isinstance(exc, drf_exceptions.PermissionDenied):
        return error_response(403, "FORBIDDEN", "Acces refuse.")
    if isinstance(exc, Http404 | drf_exceptions.NotFound):
        return error_response(404, "NOT_FOUND", "Ressource introuvable.")
    if isinstance(exc, drf_exceptions.MethodNotAllowed):
        return error_response(405, "METHOD_NOT_ALLOWED", "Methode non autorisee.")
    if isinstance(exc, drf_exceptions.NotAcceptable):
        return error_response(406, "NOT_ACCEPTABLE", "Format de reponse non supporte.")
    if isinstance(exc, drf_exceptions.UnsupportedMediaType):
        return error_response(415, "UNSUPPORTED_MEDIA_TYPE", "Type de contenu non supporte.")
    if isinstance(exc, drf_exceptions.Throttled):
        return error_response(429, "RATE_LIMITED", RateLimitedError.default_message)
    logger.exception("Erreur interne non geree", extra={"correlation_id": get_correlation_id()})
    return error_response(500, "INTERNAL_ERROR", "Erreur interne.")
