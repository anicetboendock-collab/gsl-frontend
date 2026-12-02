"""
Code a usage unique de la signature electronique simple (Partie F §3, « Signature électronique »).

Meme principe que le code de verification du KYU (`kyu.otp`) : 6 chiffres, conserve seulement en empreinte HMAC
dans Redis, valable 10 minutes, 5 essais, renvoi espace de 60 s et limite a 5 envois par heure. Envoye par SMS
(adaptateur `ussd.sms`) ou par courriel depuis l'adresse du Registre ; jamais enregistre comme notification.
`SMS_DEMO_ECHO=true` (demonstration, JAMAIS en production) renvoie le code dans la reponse de l'API.
"""

import hmac
import logging
import secrets

from django.conf import settings
from django.core.mail import EmailMultiAlternatives

from core.crypto import hmac_sha256_hex
from core.errors import CodedError
from core.ratelimit import get_redis
from notifications.tasks import email_layout

TTL = 600
MAX_ATTEMPTS = 5
COOLDOWN = 60
MAX_PER_HOUR = 5

logger = logging.getLogger(__name__)


def _hash(purpose: str, code: str) -> str:
    return hmac_sha256_hex(settings.AUDIT_LOG_SIGNING_KEY, f"rpr-otp|{purpose}|{code}")


def mask(destination: str, channel: str) -> str:
    if channel == "EMAIL" and "@" in destination:
        name, domain = destination.split("@", 1)
        return (name[:2] + "•••@" + domain) if name else destination
    return ("•••" + destination[-3:]) if len(destination) > 3 else "•••"


def _deliver(channel: str, destination: str, text: str) -> None:
    if channel == "SMS":
        from ussd.sms import send_sms

        send_sms(destination, text)
    else:
        title = "Votre code de signature : Registre GCL de la propriété réelle"
        message = EmailMultiAlternatives(subject=title, body=text, from_email=settings.OWNERSHIP_REGISTRY_FROM_EMAIL, to=[destination])
        message.attach_alternative(email_layout(title, text), "text/html")
        message.send()


def send(purpose: str, channel: str, destination: str) -> dict:
    """Envoie un code. Le delai de renvoi et le quota horaire ne sont consommes qu'apres un envoi reussi : un echec
    (relais SMTP ou agregateur SMS indisponible) leve OTP_SEND_FAILED (503) et laisse le code precedent valable."""
    if not destination:
        raise CodedError(409, "OTP_NO_DESTINATION", "Aucune adresse de réception n'est connue pour ce canal : choisissez l'autre canal.")
    client = get_redis()
    cooldown = client.ttl(f"rpr:otp:cooldown:{purpose}")
    if cooldown and cooldown > 0:
        raise CodedError(429, "OTP_RESEND_TOO_SOON", f"Patientez {cooldown} s avant de demander un nouveau code.")
    sends_key = f"rpr:otp:sends:{purpose}"
    if int(client.get(sends_key) or 0) >= MAX_PER_HOUR:
        raise CodedError(429, "OTP_RESEND_TOO_SOON", "Trop de codes demandés. Réessayez dans une heure.")
    code = f"{secrets.randbelow(1_000_000):06d}"
    text = f"Registre GCL : votre code de signature est {code}. Il expire dans 10 minutes. Ne le communiquez à personne."
    try:
        _deliver(channel, destination, text)
    except Exception as exc:
        logger.warning("Envoi du code de signature (%s) impossible : %s", channel, type(exc).__name__)
        other = "le courriel" if channel == "SMS" else "le SMS"
        raise CodedError(
            503,
            "OTP_SEND_FAILED",
            f"Le code n'a pas pu être envoyé ({'SMS' if channel == 'SMS' else 'courriel'}). "
            f"Réessayez dans quelques instants ou choisissez {other}.",
        ) from exc
    sends = client.incr(sends_key)
    if sends == 1:
        client.expire(sends_key, 3600)
    client.hset(f"rpr:otp:{purpose}", mapping={"hash": _hash(purpose, code), "channel": channel, "attempts": 0})
    client.expire(f"rpr:otp:{purpose}", TTL)
    client.set(f"rpr:otp:cooldown:{purpose}", "1", ex=COOLDOWN)
    result = {"channel": channel, "destination": mask(destination, channel), "expires_in_seconds": TTL, "resend_after_seconds": COOLDOWN}
    if settings.SMS_DEMO_ECHO:
        result["demo_code"] = code
    return result


def verify(purpose: str, code: str) -> str:
    """Retourne le canal utilise ; leve une erreur codee sinon. Le code est detruit apres usage."""
    client = get_redis()
    key = f"rpr:otp:{purpose}"
    state = client.hgetall(key)
    if not state:
        raise CodedError(400, "OTP_EXPIRED", "Code expiré ou inexistant : demandez un nouveau code.")
    attempts = client.hincrby(key, "attempts", 1)
    if attempts > MAX_ATTEMPTS:
        client.delete(key)
        raise CodedError(429, "OTP_TOO_MANY_ATTEMPTS", "Trop d'essais : demandez un nouveau code.")
    if not hmac.compare_digest(state["hash"], _hash(purpose, (code or "").strip())):
        raise CodedError(400, "OTP_INVALID", f"Code incorrect ({MAX_ATTEMPTS - attempts} essai(s) restant(s)).")
    client.delete(key)
    return state["channel"]
