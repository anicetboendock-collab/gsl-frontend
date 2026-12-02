"""Schemas de reponse OpenAPI des routes /health et /anti-robot/defi (documentation uniquement)."""
from rest_framework import serializers

from core.openapi import doc_serializer

TAG_HEALTH = "Sante"
TAG_ALTCHA = "Anti-robot"

HealthChecks = doc_serializer(
    "HealthChecks",
    {"database": serializers.BooleanField(), "redis": serializers.BooleanField()},
)
Health = doc_serializer(
    "Health",
    {
        "status": serializers.ChoiceField(choices=["ok", "degraded"], help_text="`ok` (200) ou `degraded` (503)."),
        "checks": HealthChecks(),
    },
    "Etat des dependances (base de donnees, Redis).",
)

AltchaChallenge = doc_serializer(
    "AltchaChallenge",
    {
        "algorithm": serializers.CharField(help_text="Toujours `SHA-256`."),
        "challenge": serializers.CharField(help_text="Empreinte SHA-256 hexadecimale a retrouver."),
        "maxnumber": serializers.IntegerField(help_text="Borne superieure du nombre a chercher."),
        "salt": serializers.CharField(help_text="Sel, porte aussi l'expiration (`...?expires=<epoch>`)."),
        "signature": serializers.CharField(help_text="Signature HMAC du defi."),
    },
    (
        "Defi ALTCHA (preuve de travail). Le client resout le defi puis envoie la solution encodee en base64 "
        "dans le champ `altcha` des formulaires publics (inscription, demande de reinitialisation)."
    ),
)
