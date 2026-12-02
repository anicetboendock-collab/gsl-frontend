"""
Protection anti-robot auto-hebergee (MoU tableau 15) par preuve de travail ALTCHA.

Le serveur emet un defi signe (sel, hash cible, nombre maximal) ; le navigateur
cherche le nombre n tel que sha256(sel + n) = cible, puis renvoie la solution
encodee en base64 avec la signature. Aucun service tiers, aucun cookie, aucune
donnee personnelle : compatible avec l'exigence de souverainete.

Un defi resolu ne peut servir qu'une fois (empreinte gardee dans Redis jusqu'a
son expiration).
"""
import base64
import hashlib
import hmac
import json
import secrets
import time

from django.conf import settings

from core.errors import ValidationError
from core.ratelimit import get_redis

MAX_NUMBER = 50_000
TTL_SECONDS = 600


def _sign(challenge: str) -> str:
    return hmac.new(settings.ALTCHA_HMAC_KEY.encode(), challenge.encode(), hashlib.sha256).hexdigest()


def create_challenge() -> dict:
    expires = int(time.time()) + TTL_SECONDS
    salt = f"{secrets.token_hex(12)}?expires={expires}"
    number = secrets.randbelow(MAX_NUMBER)
    challenge = hashlib.sha256(f"{salt}{number}".encode()).hexdigest()
    return {
        "algorithm": "SHA-256",
        "challenge": challenge,
        "maxnumber": MAX_NUMBER,
        "salt": salt,
        "signature": _sign(challenge),
    }


def verify_solution(payload_b64: str | None) -> None:
    if not settings.ALTCHA_ENABLED:
        return
    if not payload_b64:
        raise ValidationError("Verification anti-robot requise.")
    try:
        payload = json.loads(base64.b64decode(payload_b64))
        salt, number = payload["salt"], int(payload["number"])
        challenge, signature = payload["challenge"], payload["signature"]
    except (ValueError, KeyError, TypeError) as exc:
        raise ValidationError("Verification anti-robot invalide.") from exc

    expires = int(salt.split("expires=")[-1]) if "expires=" in salt else 0
    if expires < time.time():
        raise ValidationError("Verification anti-robot expiree, veuillez reessayer.")
    if not hmac.compare_digest(_sign(challenge), signature):
        raise ValidationError("Verification anti-robot invalide.")
    if hashlib.sha256(f"{salt}{number}".encode()).hexdigest() != challenge:
        raise ValidationError("Verification anti-robot invalide.")
    if not get_redis().set(f"altcha:used:{challenge}", "1", nx=True, ex=TTL_SECONDS):
        raise ValidationError("Verification anti-robot deja utilisee.")
