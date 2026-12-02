"""
Machine a etats du sondage USSD *404#.

Protocole de l'agregateur (type Africa's Talking) : a chaque touche, il rappelle
la plateforme avec `sessionId`, `phoneNumber`, `serviceCode` et `text`, ou
`text` cumule les choix separes par « * » (« 1*2 »). La reponse commence par
« CON » (le menu continue) ou « END » (fin de session).

Authenticite : l'agregateur signe `<horodatage>.<corps brut>` en HMAC-SHA256
avec le secret partage ; une requete de plus de 5 minutes est refusee (rejeu).
"""
import hashlib
import hmac
import time

from django.conf import settings
from django.db import IntegrityError, transaction

from collecte.models import Campaign
from core.crypto import hmac_sha256_hex
from core.errors import UnauthorizedError
from ussd.models import UssdSession, UssdVote

MAX_SKEW_SECONDS = 300
MAX_CAMPAIGNS_LISTED = 5
YES_NO = "1. Oui\n2. Non"
QUESTIONS = [
    ("favorable", "Globalement, la presence de {entity} est-elle favorable a votre communaute ?\n" + YES_NO),
    ("eau", "L'acces a l'eau potable s'est-il ameliore depuis 12 mois ?\n" + YES_NO + "\n3. Ne sait pas"),
    ("emploi", "Un membre de votre menage a-t-il ete embauche localement ?\n" + YES_NO),
]
CHOICES = {"favorable": {"1": True, "2": False}, "eau": {"1": "oui", "2": "non", "3": "nsp"}, "emploi": {"1": "oui", "2": "non"}}


def sign(timestamp: str, body: bytes) -> str:
    return hmac.new(settings.USSD_CALLBACK_SECRET.encode(), f"{timestamp}.".encode() + body, hashlib.sha256).hexdigest()


def verify_signature(timestamp: str | None, signature: str | None, body: bytes) -> None:
    if not settings.USSD_CALLBACK_SECRET:
        raise UnauthorizedError("Callback USSD non configure.")
    if not timestamp or not signature or not timestamp.isdigit():
        raise UnauthorizedError("Signature USSD manquante.")
    if abs(time.time() - int(timestamp)) > MAX_SKEW_SECONDS:
        raise UnauthorizedError("Requete USSD expiree.")
    if not hmac.compare_digest(sign(timestamp, body), signature):
        raise UnauthorizedError("Signature USSD invalide.")


def hash_msisdn(msisdn: str) -> str:
    normalized = "".join(ch for ch in msisdn if ch.isdigit())
    return hmac_sha256_hex(settings.USSD_MSISDN_HASH_KEY, normalized)


def _open_campaigns(service_code: str):
    return list(
        Campaign.objects.select_related("entity")
        .filter(status=Campaign.Status.OPEN, ussd_code=service_code)
        .order_by("created_at")[:MAX_CAMPAIGNS_LISTED]
    )


def handle(session_id: str, msisdn: str, service_code: str, text: str) -> str:
    msisdn_hash = hash_msisdn(msisdn)
    inputs = [part for part in (text or "").split("*") if part != ""]
    session, _ = UssdSession.objects.get_or_create(provider_session_id=session_id, defaults={"msisdn_hash": msisdn_hash})
    if session.msisdn_hash != msisdn_hash:
        return "END Session invalide."

    campaigns = _open_campaigns(service_code)
    if not campaigns:
        return "END Aucune consultation citoyenne n'est ouverte pour le moment."

    # Etape 0 : choix de la concession (omise s'il n'y en a qu'une).
    if len(campaigns) > 1:
        if not inputs:
            menu = "\n".join(f"{i + 1}. {c.entity.name} ({c.territory or c.title})" for i, c in enumerate(campaigns))
            return "CON Barometre citoyen GCL\nChoisissez la concession :\n" + menu
        choice = inputs.pop(0)
        if not choice.isdigit() or not 1 <= int(choice) <= len(campaigns):
            return "END Choix invalide. Recomposez " + service_code
        campaign = campaigns[int(choice) - 1]
    else:
        campaign = campaigns[0]

    if UssdVote.objects.filter(campaign=campaign, msisdn_hash=msisdn_hash).exists():
        return "END Vous avez deja participe a cette consultation. Merci."

    answers: dict = {}
    for (key, _), value in zip(QUESTIONS, inputs, strict=False):
        if value not in CHOICES[key]:
            return "END Reponse invalide. Recomposez " + service_code
        answers[key] = CHOICES[key][value]
    session.campaign = campaign
    session.answers = answers
    session.state = f"Q{len(answers)}"

    if len(answers) < len(QUESTIONS):
        session.save()
        key, prompt = QUESTIONS[len(answers)]
        return "CON " + prompt.format(entity=campaign.entity.name)

    session.state = "DONE"
    session.save()
    try:
        with transaction.atomic():
            UssdVote.objects.create(
                campaign=campaign,
                msisdn_hash=msisdn_hash,
                favorable=answers["favorable"],
                answers={k: v for k, v in answers.items() if k != "favorable"},
            )
    except IntegrityError:
        return "END Vous avez deja participe a cette consultation. Merci."
    return "END Merci. Votre avis anonyme est enregistre."
