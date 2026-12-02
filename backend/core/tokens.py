"""
Jetons JWT signes RS256 (MoU §14) : la cle privee reste dans l'API Django, le
front Next.js ne detient que la cle publique pour garder ses pages.

- access : 15 min (5 min pour ADMIN, AUTH-12), porte roles et portees de guichet (RBAC sans aller-retour base)
- refresh : 7 jours, rotation a chaque usage (voir accounts/services.py)
- download : 15 min, lie a un document et a un utilisateur (API-08)
"""
import uuid
from datetime import UTC, datetime, timedelta

import jwt
from django.conf import settings

ALGORITHM = "RS256"
AUD_ACCESS = "gcl-platform-api"
AUD_REFRESH = "gcl-platform-refresh"
AUD_DOWNLOAD = "gcl-platform-download"


def _encode(payload: dict, audience: str, ttl: timedelta) -> str:
    now = datetime.now(UTC)
    body = {**payload, "iss": settings.JWT_ISSUER, "aud": audience, "iat": now, "exp": now + ttl}
    return jwt.encode(body, settings.JWT_PRIVATE_KEY, algorithm=ALGORITHM)


def _decode(token: str, audience: str) -> dict:
    return jwt.decode(
        token,
        settings.JWT_PUBLIC_KEY,
        algorithms=[ALGORITHM],
        audience=audience,
        issuer=settings.JWT_ISSUER,
    )


def sign_access_token(
    *, user_id: str, roles: list[str], guichet_scopes: list[str], mfa_verified: bool, session_id: str | None = None
) -> str:
    payload = {
        "sub": user_id,
        "roles": roles,
        "guichetScopes": guichet_scopes,
        "mfaVerified": mfa_verified,
        "clientType": "web",
        # Revocation (audit F3, core.revocation) : identifiant du jeton et instant d'emission a la milliseconde.
        "jti": str(uuid.uuid4()),
        "iatMs": int(datetime.now(UTC).timestamp() * 1000),
    }
    if session_id:
        payload["sid"] = session_id  # famille du jeton de rafraichissement (session)
    # AUTH-12 : session back-office plus courte que la session standard.
    if "ADMIN" in roles:
        ttl = timedelta(minutes=getattr(settings, "JWT_ADMIN_ACCESS_TTL_MINUTES", 5))
    else:
        ttl = timedelta(minutes=settings.JWT_ACCESS_TTL_MINUTES)
    return _encode(payload, AUD_ACCESS, ttl)


def verify_access_token(token: str) -> dict:
    return _decode(token, AUD_ACCESS)


def sign_refresh_token(*, user_id: str, family: str, jti: str) -> str:
    return _encode(
        {"sub": user_id, "family": family, "jti": jti},
        AUD_REFRESH,
        timedelta(days=settings.JWT_REFRESH_TTL_DAYS),
    )


def verify_refresh_token(token: str) -> dict:
    return _decode(token, AUD_REFRESH)


def sign_download_token(document_id: str, user_id: str) -> str:
    return _encode({"sub": user_id, "documentId": document_id, "jti": str(uuid.uuid4())}, AUD_DOWNLOAD, timedelta(minutes=15))


def verify_download_token(token: str) -> dict:
    return _decode(token, AUD_DOWNLOAD)
