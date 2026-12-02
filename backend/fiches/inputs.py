"""Validation stricte du formulaire « Signaler une fiche obsolète ou erronée » (memes regles que `contact.inputs`)."""

import re

from rest_framework import serializers

from contact.inputs import PlainTextField, StrictSerializer, text
from core.validators import LowerEmailField
from fiches.catalog import ReportReason, ReportStatus

# Chemin interne du site uniquement : jamais d'adresse externe ni de schema.
_PATH = re.compile(r"^/(?!/)[A-Za-z0-9\-._~/%?=&#:+@]{0,299}$")


class SitePathField(PlainTextField):
    def __init__(self, **kwargs):
        super().__init__(max_length=300, min_length=1, **kwargs)

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if not _PATH.match(value):
            raise serializers.ValidationError("Adresse de page invalide.")
        return value


class FicheReportInput(StrictSerializer):
    page = SitePathField(help_text="Chemin de la page signalee, ex. « /guichets/gcl-mvcs » ou « /sujets/MPE-BOI-02 ».")
    problem_id = serializers.UUIDField(required=False, allow_null=True, help_text="Problematique (verrou) signalee, le cas echeant.")
    reason = serializers.ChoiceField(choices=ReportReason.values, help_text="Nature du signalement.")
    description = text(3000, min_length=10)
    contact_name = text(120, required=False)
    contact_email = LowerEmailField(required=False, allow_blank=True, default="")
    consent = serializers.BooleanField(
        required=False, default=False, help_text="Obligatoire (vrai) seulement si un courriel de contact est laisse."
    )
    altcha = serializers.CharField(required=False, allow_blank=True, max_length=2000, help_text="Solution ALTCHA (GET /anti-robot/defi).")
    website = serializers.CharField(required=False, allow_blank=True, max_length=200, help_text="Champ piege, invisible : doit rester vide.")

    def validate(self, attrs):
        if attrs.get("contact_email") and attrs.get("consent") is not True:
            raise serializers.ValidationError({"consent": "Le consentement est requis pour laisser un courriel."})
        return attrs


class FicheReportUpdateInput(StrictSerializer):
    status = serializers.ChoiceField(choices=ReportStatus.values, required=False)
    admin_notes = PlainTextField(max_length=5000, required=False, allow_blank=True)
