"""
Limitation de debit par fenetre fixe dans Redis (API-03, AUTH-08).

Cle `ratelimit:<portee>` : compteur incremente puis expire a la fin de la
fenetre. Par utilisateur sur les routes authentifiees (50/min), par IP et par
chemin sur les routes anonymes (valeur fixee route par route).
"""
import time
from functools import lru_cache

import redis
from django.conf import settings

from core.errors import RateLimitedError

# 50 requetes/min par utilisateur (API-03) ; reglable pour les recettes automatisees.
AUTHENTICATED_USER_LIMIT = (settings.RATE_LIMIT_USER_PER_MINUTE, 60)


@lru_cache(maxsize=1)
def get_redis() -> redis.Redis:
    return redis.Redis.from_url(settings.REDIS_URL, decode_responses=True)


def check_rate_limit(key: str, limit: int, window_seconds: int) -> None:
    client = get_redis()
    redis_key = f"ratelimit:{key}"
    pipe = client.pipeline()
    pipe.incr(redis_key)
    pipe.ttl(redis_key)
    count, ttl = pipe.execute()
    if count == 1 or ttl < 0:
        client.expire(redis_key, window_seconds)
    if count > limit:
        raise RateLimitedError()


def now_epoch() -> int:
    return int(time.time())
