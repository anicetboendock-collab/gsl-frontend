"""
Lettre d'interet en ligne (GCL-SPEC-VAL-2026-01 §4.2 et §10) : si la case « signer une lettre d'intérêt » (q. 14) est
cochee, la plateforme genere la lettre, sans engagement d'achat, a partir des reponses ; la personne habilitee la
signe electroniquement : nom, fonction, case de confirmation et code a usage unique recu par courriel ou par SMS.

Code a usage unique : meme principe que `ownership_registry.otp` (6 chiffres, empreinte HMAC dans Redis, 10 minutes,
5 essais, renvoi apres 60 s, 5 envois par heure) avec un texte et des cles propres au module. `SMS_DEMO_ECHO` (jamais en
production) renvoie le code dans la reponse.

La lettre signee est en AJOUT SEUL (`LettreInteret`) : son contenu est fige a la signature, avec son empreinte
SHA-256 imprimee sur le PDF (rendu a la demande par reportlab, comme les proces-verbaux des jurys).
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import secrets

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.db import connection, transaction
from django.utils import timezone

from core.audit import write_audit_log
from core.crypto import hmac_sha256_hex
from core.errors import CodedError, ValidationError
from core.permissions import AuthContext
from core.ratelimit import get_redis
from notifications.tasks import email_layout
from sujets import validation as val
from sujets.models import AVIS_POSITIFS, LettreInteret, TypeValidation, Validation

TTL = 600
MAX_ATTEMPTS = 5
COOLDOWN = 60
MAX_PER_HOUR = 5
logger = logging.getLogger(__name__)

TITRE = "Lettre d'intérêt (sans engagement d'achat)"
MENTION = (
    "Cette lettre ne constitue ni un engagement d'achat ni un engagement financier, sauf mention expresse dans la "
    "convention qui pourrait suivre."
)


def _key(purpose: str) -> str:
    return f"sujets:otp:{purpose}"


def _hash(purpose: str, code: str) -> str:
    return hmac_sha256_hex(settings.AUDIT_LOG_SIGNING_KEY, f"sujets-lettre-otp|{purpose}|{code}")


def _mask(destination: str, channel: str) -> str:
    if channel == "EMAIL" and "@" in destination:
        name, domain = destination.split("@", 1)
        return (name[:2] + "•••@" + domain) if name else destination
    return ("•••" + destination[-3:]) if len(destination) > 3 else "•••"


def eligible(validation: Validation) -> None:
    if validation.type == TypeValidation.INSTITUTIONNELLE or validation.avis not in AVIS_POSITIFS:
        raise CodedError(409, "LETTRE_IMPOSSIBLE", "La lettre d'intérêt accompagne une validation favorable d'un donneur d'ordre.")
    if "LETTRE_INTERET" not in (val.reponses(validation).get("q14") or []):
        raise CodedError(409, "LETTRE_NON_DEMANDEE", "Cochez « signer une lettre d'intérêt » (question 14) pour générer la lettre.")
    if LettreInteret.objects.filter(validation=validation).exists():
        raise CodedError(409, "LETTRE_DEJA_SIGNEE", "La lettre d'intérêt de cette validation est déjà signée.")


def contenu(validation: Validation) -> dict:
    """Contenu de la lettre, tire des reponses (fige a la signature)."""
    answers = val.reponses(validation)
    engagements = [val.Q14[k] for k in answers.get("q14") or [] if k in val.Q14 and k != "LETTRE_INTERET"]
    sujet = validation.sujet
    return {
        "titre": TITRE,
        "organisation": validation.organisation,
        "secteur": validation.secteur,
        "sujet_code": sujet.code,
        "sujet_titre": validation.version.titre,
        "version": validation.version.numero,
        "empreinte": validation.empreinte,
        "validation_numero": validation.numero,
        "validation_date": timezone.localtime(validation.cree_le).strftime("%d/%m/%Y"),
        "besoin": val.Q1.get(answers.get("q1"), ""),
        "engagements": engagements,
        "corps": (
            f"{validation.organisation or 'Notre organisation'} confirme son intérêt pour les résultats du sujet {sujet.code} : "
            f"{validation.version.titre} (cahier des charges, version {validation.version.numero}), tel qu'elle l'a validé le "
            f"{timezone.localtime(validation.cree_le).strftime('%d/%m/%Y')} sous le numéro {validation.numero}."
        ),
        "mention": MENTION,
    }


def _empreinte(data: dict) -> str:
    return hashlib.sha256(json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()


def envoyer_code(auth: AuthContext, validation_id, canal: str) -> dict:
    from accounts.models import User

    validation = val._own_validation(auth, validation_id)
    eligible(validation)
    user = User.objects.get(id=auth.user_id)
    destination = user.phone if canal == "SMS" else user.email
    if not destination:
        raise CodedError(409, "OTP_NO_DESTINATION", "Aucun numéro de téléphone n'est connu pour ce compte : choisissez le courriel.")
    purpose = f"lettre:{validation.id}"
    client = get_redis()
    cooldown = client.ttl(f"{_key(purpose)}:cooldown")
    if cooldown and cooldown > 0:
        raise CodedError(429, "OTP_RESEND_TOO_SOON", f"Patientez {cooldown} s avant de demander un nouveau code.")
    sends_key = f"{_key(purpose)}:sends"
    if int(client.get(sends_key) or 0) >= MAX_PER_HOUR:
        raise CodedError(429, "OTP_RESEND_TOO_SOON", "Trop de codes demandés. Réessayez dans une heure.")
    code = f"{secrets.randbelow(1_000_000):06d}"
    text = f"GCL : votre code de signature de la lettre d'intérêt est {code}. Il expire dans 10 minutes. Ne le communiquez à personne."
    try:
        if canal == "SMS":
            from ussd.sms import send_sms

            send_sms(destination, text)
        else:
            title = "Votre code de signature : lettre d'intérêt GCL"
            message = EmailMultiAlternatives(subject=title, body=text, to=[destination])
            message.attach_alternative(email_layout(title, text), "text/html")
            message.send()
    except Exception as exc:
        logger.warning("Envoi du code de signature de la lettre (%s) impossible : %s", canal, type(exc).__name__)
        raise CodedError(
            503, "OTP_SEND_FAILED", "Le code n'a pas pu être envoyé. Réessayez dans quelques instants ou changez de canal."
        ) from exc
    if client.incr(sends_key) == 1:
        client.expire(sends_key, 3600)
    client.hset(_key(purpose), mapping={"hash": _hash(purpose, code), "channel": canal, "attempts": 0})
    client.expire(_key(purpose), TTL)
    client.set(f"{_key(purpose)}:cooldown", "1", ex=COOLDOWN)
    result = {"canal": canal, "destination": _mask(destination, canal), "expire_dans": TTL, "renvoi_dans": COOLDOWN}
    if settings.SMS_DEMO_ECHO:
        result["code_demo"] = code
    return result


def _verify(purpose: str, code: str) -> str:
    client = get_redis()
    state = client.hgetall(_key(purpose))
    if not state:
        raise CodedError(400, "OTP_EXPIRED", "Code expiré ou inexistant : demandez un nouveau code.")
    attempts = client.hincrby(_key(purpose), "attempts", 1)
    if attempts > MAX_ATTEMPTS:
        client.delete(_key(purpose))
        raise CodedError(429, "OTP_TOO_MANY_ATTEMPTS", "Trop d'essais : demandez un nouveau code.")
    stored = state.get("hash") or state.get(b"hash")
    stored = stored.decode() if isinstance(stored, bytes) else stored
    if not hmac.compare_digest(stored, _hash(purpose, (code or "").strip())):
        raise CodedError(400, "OTP_INVALID", f"Code incorrect ({MAX_ATTEMPTS - attempts} essai(s) restant(s)).")
    client.delete(_key(purpose))
    channel = state.get("channel") or state.get(b"channel")
    return channel.decode() if isinstance(channel, bytes) else channel


@transaction.atomic
def signer(auth: AuthContext, validation_id, data: dict) -> dict:
    validation = val._own_validation(auth, validation_id)
    eligible(validation)
    if not data.get("confirmation"):
        raise ValidationError("Cochez la case de confirmation pour signer la lettre.")
    canal = _verify(f"lettre:{validation.id}", data["code"])
    content = contenu(validation)
    content.update(signataire_nom=data["signataire_nom"], signataire_fonction=data["signataire_fonction"])
    with connection.cursor() as cursor:
        cursor.execute("SELECT nextval('sujets_lettre_numero_seq')")
        n = cursor.fetchone()[0]
    lettre = LettreInteret.objects.create(
        numero=f"LI-{timezone.localdate().year}-{n:06d}",
        validation=validation,
        contenu=content,
        empreinte=_empreinte(content),
        signataire_nom=data["signataire_nom"],
        signataire_fonction=data["signataire_fonction"],
        canal=canal,
    )
    write_audit_log(
        action="sujet.lettre.sign",
        resource_type="sujet_lettre_interet",
        resource_id=lettre.id,
        user_id=auth.user_id,
        after={
            "numero": lettre.numero,
            "validation": validation.numero,
            "sujet": validation.sujet.code,
            "empreinte": lettre.empreinte,
            "canal": canal,
        },
    )
    return {"numero": lettre.numero, "signe_le": lettre.signe_le.isoformat(), "empreinte": lettre.empreinte}


def pdf(validation: Validation) -> tuple[bytes, str]:
    """PDF de la lettre signee, ou projet non signe (mention « Projet ») si elle ne l'est pas encore."""
    from juries.pdf import _Writer

    lettre = LettreInteret.objects.filter(validation=validation).first()
    content = lettre.contenu if lettre else contenu(validation)
    w = _Writer(content["titre"])
    w.heading(content["titre"] if lettre else f"Projet : {content['titre']}")
    w.text("Programme Génération Contenu Local : Incubateur Génération Contenu Local (IGCL-ASBL)", size=9)
    w.gap()
    w.text(f"Sujet {content['sujet_code']} : {content['sujet_titre']}", size=11, bold=True)
    w.text(f"Cahier des charges, version {content['version']} ; empreinte SHA-256 : {content['empreinte']}", size=8)
    w.text(f"Validation n° {content['validation_numero']} du {content['validation_date']}", size=8)
    w.gap()
    w.text(content["corps"], size=10)
    if content["besoin"]:
        w.text(f"Le besoin : {content['besoin']}.", size=10)
    if content["engagements"]:
        w.gap(4)
        w.text("Elle se déclare prête à :", size=10)
        for item in content["engagements"]:
            w.text(f"• {item}", size=10, indent=6)
    w.gap()
    w.text(content["mention"], size=9, bold=True)
    w.gap(10)
    if lettre:
        w.text(f"Signé électroniquement par {lettre.signataire_nom}, {lettre.signataire_fonction}", size=10, bold=True)
        w.text(
            f"le {timezone.localtime(lettre.signe_le).strftime('%d/%m/%Y à %H:%M')}, avec un code à usage unique reçu par "
            f"{'SMS' if lettre.canal == 'SMS' else 'courriel'}.",
            size=9,
        )
        w.text(f"Lettre n° {lettre.numero} ; empreinte du contenu : {lettre.empreinte}", size=8)
    else:
        w.text("Projet non signé : la signature électronique se fait en ligne (nom, fonction, confirmation, code à usage unique).", size=9)
    name = f"{lettre.numero if lettre else 'projet-lettre-' + validation.numero}.pdf"
    return w.bytes(), name
