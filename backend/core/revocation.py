"""
Liste de revocation des jetons d'acces (audit de securite du 9 novembre 2026, F3).

Un jeton d'acces est sans etat (RS256, 15 min) : sans liste de revocation, il survivait a la
deconnexion jusqu'a son expiration. Redis garde des cles courtes, chacune expirant avec le
dernier jeton qu'elle peut viser :

- `revoked:sid:<session>` : une session (famille de jetons de rafraichissement) fermee par la
  deconnexion ou par la detection de reutilisation d'un jeton de rafraichissement ;
- `revoked:jti:<jti>` : un jeton isole sans session (jetons emis hors connexion web) ;
- `revoked:user:<id>` : horodatage (ms) avant lequel TOUS les jetons du compte sont refuses
  (changement ou reinitialisation du mot de passe, compte desactive ou verrouille).

`core.authentication.CookieJWTAuthentication` consulte ces cles a chaque requete (une lecture
MGET). Seuls les jetons revoques sont materialises.
"""
import time

from django.conf import settings

from core.ratelimit import get_redis

PREFIX = "revoked"


def _max_ttl() -> int:
    return int(settings.JWT_ACCESS_TTL_MINUTES) * 60 + 60


def _ttl_until(expires_at: int | None) -> int:
    """Duree de vie restante du jeton (secondes), bornee a la duree maximale d'un jeton d'acces."""
    if not expires_at:
        return _max_ttl()
    return max(1, min(_max_ttl(), int(expires_at - time.time()) + 1))


def revoke_session(session_id: str | None, *, expires_at: int | None = None) -> None:
    if session_id:
        get_redis().set(f"{PREFIX}:sid:{session_id}", "1", ex=_ttl_until(expires_at))


def revoke_token(jti: str | None, *, expires_at: int | None = None) -> None:
    if jti:
        get_redis().set(f"{PREFIX}:jti:{jti}", "1", ex=_ttl_until(expires_at))


def revoke_user_tokens(user_id) -> None:
    """Refuse tous les jetons d'acces deja emis pour le compte (les jetons emis ensuite restent valides)."""
    get_redis().set(f"{PREFIX}:user:{user_id}", str(int(time.time() * 1000)), ex=_max_ttl())


def is_revoked(claims: dict) -> bool:
    keys = [f"{PREFIX}:user:{claims.get('sub')}"]
    keys.append(f"{PREFIX}:sid:{claims['sid']}" if claims.get("sid") else f"{PREFIX}:none")
    keys.append(f"{PREFIX}:jti:{claims['jti']}" if claims.get("jti") else f"{PREFIX}:none")
    user_cutoff, sid, jti = get_redis().mget(keys)
    if sid or jti:
        return True
    if user_cutoff:
        issued_ms = claims.get("iatMs") or int(claims.get("iat", 0)) * 1000
        return int(issued_ms) < int(user_cutoff)
    return False
