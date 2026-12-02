import uuid

from django.conf import settings

from core.client_info import normalize_ip, normalize_user_agent
from core.request_context import RequestContext, reset_context, set_context


def extract_client_ip(request) -> str | None:
    # Derriere Nginx, seule la premiere adresse de X-Forwarded-For est retenue ; Nginx la reecrit
    # (proxy_set_header), le client ne peut donc pas l'usurper. Audit F1/F4 : ces en-tetes ne sont lus
    # que si la connexion vient d'un proxy de confiance (TRUSTED_PROXY_IPS : Nginx, rendu serveur Next).
    remote = request.META.get("REMOTE_ADDR")
    if remote not in settings.TRUSTED_PROXY_IPS:
        return remote
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("HTTP_X_REAL_IP") or remote


class RequestContextMiddleware:
    """Pose un identifiant de correlation par requete et le renvoie en en-tete."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        incoming = request.META.get("HTTP_X_CORRELATION_ID", "")
        try:
            correlation_id = str(uuid.UUID(incoming))
        except ValueError:
            correlation_id = str(uuid.uuid4())
        token = set_context(
            RequestContext(
                correlation_id=correlation_id,
                # Valeurs controlees par le client, normalisees a la source (audit F7) : IP invalide -> None,
                # agent utilisateur sans controle ni balisage, borne a 255 caracteres.
                ip_address=normalize_ip(extract_client_ip(request)),
                user_agent=normalize_user_agent(request.META.get("HTTP_USER_AGENT")),
            )
        )
        try:
            response = self.get_response(request)
        finally:
            reset_context(token)
        response["x-correlation-id"] = correlation_id
        return response
