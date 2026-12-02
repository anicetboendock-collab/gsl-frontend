"""
Consentement aux Conditions d'utilisation et a la Politique de confidentialite
(dossier des contenus v1.8, mode d'emploi §4 et note p. 62) : case non pre-cochee
obligatoire sur tout formulaire d'inscription, verifiee cote serveur, et journal
en ajout seul (`accounts.UserConsent`) portant la version des textes acceptes.

Les versions sont fixees par la configuration (`LEGAL_TERMS_VERSION`,
`LEGAL_PRIVACY_VERSION`) : publier une nouvelle version des pages legales revient
a changer ces valeurs.
"""
from django.conf import settings
from django.utils import timezone
from rest_framework import serializers

from accounts.models import UserConsent
from core.crypto import hmac_sha256_hex
from core.request_context import get_context

DEFAULT_TERMS_VERSION = "1.0"
DEFAULT_PRIVACY_VERSION = "1.0"
CONSENT_REQUIRED_MESSAGE = (
    "Vous devez accepter les Conditions d'utilisation et la Politique de confidentialité pour créer un compte."
)
ACCEPT_TERMS_HELP = (
    "Obligatoire et vrai : « J'accepte les Conditions d'utilisation et la Politique de confidentialité » "
    "(case non pré-cochée). La version des textes acceptés est enregistrée avec la date."
)


def terms_version() -> str:
    return getattr(settings, "LEGAL_TERMS_VERSION", None) or DEFAULT_TERMS_VERSION


def privacy_version() -> str:
    return getattr(settings, "LEGAL_PRIVACY_VERSION", None) or DEFAULT_PRIVACY_VERSION


def ip_hash(ip: str | None = None) -> str | None:
    """Empreinte HMAC de l'adresse IP de la requete : rapprochable, jamais reversible."""
    if ip is None:
        ctx = get_context()
        ip = ctx.ip_address if ctx else None
    if not ip:
        return None
    return hmac_sha256_hex(settings.AUDIT_LOG_SIGNING_KEY, f"ip:{ip}")


class AcceptTermsField(serializers.BooleanField):
    """Case « J'accepte... » : seule la valeur `true` est acceptee."""

    def __init__(self, **kwargs):
        kwargs.setdefault("help_text", ACCEPT_TERMS_HELP)
        super().__init__(**kwargs)

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if value is not True:
            raise serializers.ValidationError(CONSENT_REQUIRED_MESSAGE)
        return value


def record_consent(user_id, *, context: str) -> UserConsent:
    ctx = get_context()
    return UserConsent.objects.create(
        user_id=user_id,
        terms_version=terms_version(),
        privacy_version=privacy_version(),
        context=context,
        accepted_at=timezone.now(),
        ip_hash=ip_hash(),
        user_agent=((ctx.user_agent or "")[:255] or None) if ctx else None,
    )


def latest_consent(user_id) -> UserConsent | None:
    return UserConsent.objects.filter(user_id=user_id).order_by("-accepted_at").first()
