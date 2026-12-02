"""
Authentification par cookie httpOnly (jamais d'en-tete Authorization pour le
navigateur). L'application mobile des brigades utilise le meme jeton, transmis
en en-tete Bearer, car elle n'a pas de magasin de cookies partage avec le web.
"""
import jwt
from django.conf import settings
from rest_framework.authentication import BaseAuthentication

from core.permissions import AuthContext
from core.request_context import get_context
from core.revocation import is_revoked
from core.tokens import verify_access_token


def read_auth_context(token: str | None) -> AuthContext | None:
    if not token:
        return None
    try:
        claims = verify_access_token(token)
    except jwt.PyJWTError:
        return None
    # Audit F3 : jeton d'une session fermee (deconnexion, mot de passe change, compte desactive) refuse.
    if is_revoked(claims):
        return None
    return AuthContext(
        user_id=claims["sub"],
        roles=list(claims.get("roles", [])),
        guichet_scopes=list(claims.get("guichetScopes", [])),
        mfa_verified=bool(claims.get("mfaVerified", False)),
        session_id=claims.get("sid"),
        token_id=claims.get("jti"),
        expires_at=claims.get("exp"),
    )


class CookieJWTAuthentication(BaseAuthentication):
    def authenticate(self, request):
        token = request.COOKIES.get(settings.ACCESS_TOKEN_COOKIE_NAME)
        if not token:
            header = request.META.get("HTTP_AUTHORIZATION", "")
            if header.startswith("Bearer "):
                token = header[7:]
        auth = read_auth_context(token)
        if auth is None:
            return None
        # Audit F1 : isolation du back-office active et requete hors de son origine : le role ADMIN est ignore.
        from core.admin_isolation import strip_isolated_roles

        auth.roles = strip_isolated_roles(request, auth.roles)
        if "STUDENT" in auth.roles:
            # KYU-ETA-02 : un compte revoque perd immediatement toute session, jeton d'acces compris
            # (une lecture Redis, ou une requete indexee en cas d'absence du cache).
            from kyu.gate import REVOKED, gate_state

            if gate_state(auth.user_id) == REVOKED:
                return None
        ctx = get_context()
        if ctx:
            ctx.user_id = auth.user_id
        return (auth, token)
