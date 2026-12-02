"""Validation stricte du formulaire public « Signer le Manifeste » et des decisions de l'Incubateur."""

from rest_framework import serializers

from contact.catalog import PROVINCES
from contact.inputs import ConsentField, PhoneField, StrictSerializer, text
from core.validators import LowerEmailField
from manifeste.models import SignatureCategory


class ManifestoSignatureInput(StrictSerializer):
    full_name = text(160)
    quality = text(160)
    organisation = text(200, required=False)
    category = serializers.ChoiceField(choices=SignatureCategory.values)
    province = serializers.ChoiceField(choices=PROVINCES)
    email = LowerEmailField()
    phone = PhoneField()
    accept_oaths = ConsentField(help_text="« J'accepte de tenir les quatre serments du Manifeste ».")
    accept_publication = ConsentField(help_text="« J'accepte que mon nom et ma qualité soient publiés ».")
    accept_privacy = ConsentField(help_text="« J'accepte la Politique de confidentialité ».")
    altcha = serializers.CharField(required=False, allow_blank=True, max_length=2000, help_text="Solution ALTCHA (GET /anti-robot/defi).")
    website = serializers.CharField(required=False, allow_blank=True, max_length=200, help_text="Champ piege, invisible : doit rester vide.")

    def validate(self, attrs):
        if attrs["category"] != SignatureCategory.CITOYEN and len((attrs.get("organisation") or "").strip()) < 2:
            raise serializers.ValidationError({"organisation": "Indiquez votre organisation (facultative pour un citoyen)."})
        return attrs


class ManifestoTokenInput(StrictSerializer):
    token = serializers.CharField(min_length=20, max_length=200)


class ManifestoValidateInput(StrictSerializer):
    identity_verified = serializers.BooleanField(required=False, default=False)
    note = serializers.CharField(required=False, allow_blank=True, default="", max_length=2000)


class ManifestoRejectInput(StrictSerializer):
    reason = serializers.CharField(min_length=5, max_length=2000)

