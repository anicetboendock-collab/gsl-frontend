"""Validation d'entree stricte cote serveur (GEN-02), reprise des schemas Zod du front."""
import gzip
import re
from functools import lru_cache
from pathlib import Path

from rest_framework import serializers

from core.errors import ValidationError

PASSWORD_RULES = [
    (re.compile(r"[a-z]"), "Le mot de passe doit contenir une minuscule."),
    (re.compile(r"[A-Z]"), "Le mot de passe doit contenir une majuscule."),
    (re.compile(r"[0-9]"), "Le mot de passe doit contenir un chiffre."),
    (re.compile(r"[^a-zA-Z0-9]"), "Le mot de passe doit contenir un caractere special."),
]


_COMPROMISED_FILE = Path(__file__).resolve().parent / "data" / "compromised_passwords.txt.gz"


@lru_cache(maxsize=1)
def _compromised_passwords() -> frozenset[str]:
    """KYU-SEC-02 : liste locale (aucun appel a un service tiers), chargee une fois par processus."""
    with gzip.open(_COMPROMISED_FILE, "rt", encoding="utf-8", errors="replace") as handle:
        return frozenset(line.strip().lower() for line in handle if line.strip() and not line.startswith("#"))


def is_compromised_password(value: str) -> bool:
    return value.lower() in _compromised_passwords()


class PasswordField(serializers.CharField):
    def __init__(self, **kwargs):
        super().__init__(min_length=12, max_length=128, trim_whitespace=False, **kwargs)

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        for pattern, message in PASSWORD_RULES:
            if not pattern.search(value):
                raise serializers.ValidationError(message)
        if is_compromised_password(value):
            raise serializers.ValidationError("Ce mot de passe figure dans une liste de mots de passe compromis.")
        return value


class LowerEmailField(serializers.EmailField):
    def __init__(self, **kwargs):
        super().__init__(max_length=255, **kwargs)

    def to_internal_value(self, data):
        return super().to_internal_value(data).lower()


def validate(serializer_class, data) -> dict:
    """Valide ou leve ValidationError (400 « Donnees invalides. »), sans jamais exposer le detail."""
    serializer = serializer_class(data=data)
    if not serializer.is_valid():
        raise ValidationError("Donnees invalides.", serializer.errors)
    return serializer.validated_data
