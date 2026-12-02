"""
Verification du telephone par code OTP SMS (KYU-INS-04). Le SMS ne sert jamais
de second facteur (KYU-SEC-01).

Code a 6 chiffres, conserve uniquement en empreinte HMAC dans Redis, valable
10 minutes, 5 essais ; renvoi espace de 60 s et limite a 5 envois par heure.
Le SMS part directement par l'adaptateur `ussd.sms` : il n'est jamais enregistre
comme notification (le code n'apparait ni en base ni dans la cloche).

`SMS_DEMO_ECHO=true` (serveurs de demonstration sans agregateur, JAMAIS en
production) renvoie le code dans la reponse de l'API.
"""

import hmac
import secrets
import time

from django.conf import settings

from core.crypto import hmac_sha256_hex
from core.ratelimit import get_redis
from kyu import errors

OTP_TTL_SECONDS = 600
OTP_MAX_ATTEMPTS = 5
RESEND_COOLDOWN_SECONDS = 60
MAX_SENDS_PER_HOUR = 5


def _hash(user_id, phone: str, code: str) -> str:
    return hmac_sha256_hex(settings.AUDIT_LOG_SIGNING_KEY, f"kyu-otp|{user_id}|{phone}|{code}")


def _key(user_id) -> str:
    return f"kyu:otp:{user_id}"


def send_code(user_id, phone: str) -> dict:
    from ussd.sms import send_sms

    client = get_redis()
    cooldown = client.ttl(f"kyu:otp:cooldown:{user_id}")
    if cooldown and cooldown > 0:
        raise errors.otp_error("OTP_RESEND_TOO_SOON", f"Patientez {cooldown} s avant de demander un nouveau code.", 429)
    sends_key = f"kyu:otp:sends:{user_id}"
    sends = client.incr(sends_key)
    if sends == 1:
        client.expire(sends_key, 3600)
    if sends > MAX_SENDS_PER_HOUR:
        raise errors.otp_error("OTP_RESEND_TOO_SOON", "Trop de codes demandés. Réessayez dans une heure.", 429)
    code = f"{secrets.randbelow(1_000_000):06d}"
    client.hset(_key(user_id), mapping={"hash": _hash(user_id, phone, code), "phone": phone, "attempts": 0, "issued": int(time.time())})
    client.expire(_key(user_id), OTP_TTL_SECONDS)
    client.set(f"kyu:otp:cooldown:{user_id}", "1", ex=RESEND_COOLDOWN_SECONDS)
    send_sms(phone, f"GCL : votre code de vérification est {code}. Il expire dans 10 minutes. Ne le communiquez à personne.")
    result = {"expires_in_seconds": OTP_TTL_SECONDS, "resend_after_seconds": RESEND_COOLDOWN_SECONDS}
    if settings.SMS_DEMO_ECHO:
        result["demo_code"] = code
    return result


def verify_code(user_id, code: str) -> str:
    """Retourne le numero verifie ; leve une erreur codee sinon."""
    client = get_redis()
    state = client.hgetall(_key(user_id))
    if not state:
        raise errors.otp_error("OTP_EXPIRED", "Code expiré ou inexistant : demandez un nouveau code.")
    attempts = client.hincrby(_key(user_id), "attempts", 1)
    if attempts > OTP_MAX_ATTEMPTS:
        client.delete(_key(user_id))
        raise errors.otp_error("OTP_TOO_MANY_ATTEMPTS", "Trop d'essais : demandez un nouveau code.", 429)
    if not hmac.compare_digest(state["hash"], _hash(user_id, state["phone"], code)):
        raise errors.otp_error("OTP_INVALID", f"Code incorrect ({OTP_MAX_ATTEMPTS - attempts} essai(s) restant(s)).")
    client.delete(_key(user_id))
    return state["phone"]
