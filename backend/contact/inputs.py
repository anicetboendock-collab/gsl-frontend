"""
Validation stricte des formulaires publics (GEN-02).

- toute cle inconnue est refusee (serializer strict par formulaire) ;
- longueurs bornees, texte brut uniquement : aucune balise HTML n'est acceptee
  (rien n'est donc jamais stocke ni rendu en HTML) ;
- `website` est un champ piege (honeypot) invisible pour un humain ;
- `consent` doit valoir vrai (case non pre-cochee cote front).
"""

import re

from rest_framework import serializers

from contact.catalog import (
    CFD_INVESTOR_TYPES,
    COMPANY_STATUSES,
    INVESTOR_TYPES,
    NMVF_ZONES,
    ORGANIZATION_TYPES,
    PARTNERSHIP_TYPES,
    PROVINCES,
    Audience,
    FormKind,
    InvitationStatus,
    MessageStatus,
    NewsletterList,
    Subject,
)
from core.validators import LowerEmailField

_HTML_TAG = re.compile(r"<\s*/?\s*[a-zA-Z!?]|&#?[a-zA-Z0-9]+;")
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_PHONE = re.compile(r"^\+?[0-9 ().-]{6,30}$")


class PlainTextField(serializers.CharField):
    """Texte brut : espaces de bord retires, caracteres de controle et balises HTML refuses."""

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if _CONTROL.search(value):
            raise serializers.ValidationError("Caracteres non autorises.")
        if _HTML_TAG.search(value):
            raise serializers.ValidationError("Le texte ne doit contenir aucune balise HTML.")
        return value


def text(max_length: int, *, min_length: int = 2, required: bool = True) -> PlainTextField:
    """Champ texte borne ; facultatif : chaine vide par defaut."""
    if required:
        return PlainTextField(max_length=max_length, min_length=min_length)
    return PlainTextField(max_length=max_length, required=False, allow_blank=True, default="")


def patch_text(max_length: int) -> PlainTextField:
    """Champ facultatif d'une mise a jour partielle : absent, il ne modifie rien."""
    return PlainTextField(max_length=max_length, required=False, allow_blank=True)


class PhoneField(serializers.CharField):
    def __init__(self, **kwargs):
        kwargs.setdefault("max_length", 30)
        super().__init__(**kwargs)

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if value and not _PHONE.match(value):
            raise serializers.ValidationError("Numero de telephone invalide.")
        return value


def optional_phone() -> PhoneField:
    return PhoneField(required=False, allow_blank=True, default="")


class ConsentField(serializers.BooleanField):
    def to_internal_value(self, data):
        if super().to_internal_value(data) is not True:
            raise serializers.ValidationError("Le consentement est requis.")
        return True


class StrictSerializer(serializers.Serializer):
    """Refuse toute cle non declaree (protection contre l'injection de champs)."""

    def to_internal_value(self, data):
        if not isinstance(data, dict):
            raise serializers.ValidationError("Objet JSON attendu.")
        unknown = set(data) - set(self.fields)
        if unknown:
            raise serializers.ValidationError({key: "Champ inconnu." for key in sorted(unknown)})
        return super().to_internal_value(data)


class PublicFormInput(StrictSerializer):
    """Champs communs a tout formulaire public."""

    consent = ConsentField(help_text="Case « J'accepte… » cochee par l'utilisateur (jamais pre-cochee).")
    altcha = serializers.CharField(required=False, allow_blank=True, max_length=2000, help_text="Solution ALTCHA (GET /anti-robot/defi).")
    website = serializers.CharField(required=False, allow_blank=True, max_length=200, help_text="Champ piege, invisible : doit rester vide.")


# --- Contact (B12) ---------------------------------------------------------------------------------------


class ContactMessageInput(PublicFormInput):
    full_name = text(120)
    organization = text(200, required=False)
    function = text(120, required=False)
    email = LowerEmailField()
    phone = optional_phone()
    audience = serializers.ChoiceField(choices=Audience.values)
    subject = serializers.ChoiceField(choices=Subject.values)
    message = text(5000, min_length=10)


# --- Formulaires par type -----------------------------------------------------------------------------------


class PackMaturityInput(PublicFormInput):
    """B7 : « Télécharger le Pack Maturité 2027 » remet le PDF après saisie du nom, de l'entreprise et du courriel."""

    full_name = text(120)
    company = text(200)
    email = LowerEmailField()


class PresentationRequestInput(PublicFormInput):
    """B7 : « Demander une présentation » (entreprise donneuse d'ordre)."""

    full_name = text(120)
    company = text(200)
    function = text(120)
    email = LowerEmailField()
    phone = optional_phone()
    message = text(2000, required=False)


class DiagnosticRequestInput(PublicFormInput):
    """B7 : « Demander un diagnostic »."""

    full_name = text(120)
    company = text(200)
    function = text(120)
    email = LowerEmailField()
    phone = optional_phone()
    sector = text(200, required=False)
    message = text(2000, required=False)


class InvestorMeetingInput(PublicFormInput):
    """B8 : « Prendre rendez-vous »."""

    full_name = text(120)
    organization = text(200)
    investor_type = serializers.ChoiceField(choices=INVESTOR_TYPES)
    email = LowerEmailField()
    phone = optional_phone()
    preferred_period = text(120, required=False)
    message = text(2000, required=False)


class ProgrammePresentationInput(PublicFormInput):
    """B8 : « Recevoir la présentation du Programme » (nom, organisation, type d'investisseur, courriel)."""

    full_name = text(120)
    organization = text(200)
    investor_type = serializers.ChoiceField(choices=INVESTOR_TYPES)
    email = LowerEmailField()


class CampusTourHostInput(PublicFormInput):
    """B9 : établissement, province, contact, effectif étudiant, période souhaitée."""

    institution_name = text(200)
    province = serializers.ChoiceField(choices=PROVINCES)
    full_name = text(120)
    function = text(120, required=False)
    email = LowerEmailField()
    phone = optional_phone()
    student_count = serializers.IntegerField(min_value=1, max_value=500_000)
    preferred_period = text(120)


class AmbassadorInput(PublicFormInput):
    """B9 : « Devenir ambassadeur » (candidature étudiant)."""

    full_name = text(120)
    email = LowerEmailField()
    phone = optional_phone()
    university = text(200)
    faculty = text(200)
    study_level = text(80)
    province = serializers.ChoiceField(choices=PROVINCES)
    motivation = text(2000, min_length=20)


class NmvfApplicationInput(PublicFormInput):
    """B4 : candidature au Bootcamp industriel NMVF (gratuit)."""

    PROFILES = [
        "Porteur de projet issu du Programme",
        "MPME produisant sous licence une technologie transférée",
        "Entrepreneur congolais, y compris de la diaspora",
    ]

    full_name = text(120)
    email = LowerEmailField()
    phone = optional_phone()
    profile = serializers.ChoiceField(choices=PROFILES)
    project_name = text(200)
    project_description = text(3000, min_length=20)
    technology_validation = text(3000, min_length=20)
    strategic_pole = text(200)
    zone = serializers.ChoiceField(choices=NMVF_ZONES)
    team = text(2000, min_length=10)
    company_status = serializers.ChoiceField(choices=COMPANY_STATUSES)


class PartnershipInput(PublicFormInput):
    """B10 : « Proposer un partenariat » (organiser un événement avec le Programme)."""

    full_name = text(120)
    organization = text(200)
    organization_type = serializers.ChoiceField(choices=ORGANIZATION_TYPES)
    function = text(120)
    email = LowerEmailField()
    phone = optional_phone()
    partnership_type = serializers.ChoiceField(choices=PARTNERSHIP_TYPES)
    city = text(120, required=False)
    message = text(3000, min_length=10)


class CashFlowInvestorInput(PublicFormInput):
    """
    B8 (v7.5) : « Être informé de l'ouverture aux investisseurs de Cash-Flow Direct » — nom, courriel,
    téléphone, type d'investisseur, montant envisagé facultatif. N'engage personne ; aucune collecte d'argent.
    """

    full_name = text(120)
    email = LowerEmailField()
    phone = PhoneField()
    investor_type = serializers.ChoiceField(choices=CFD_INVESTOR_TYPES)
    intended_amount = text(120, required=False)


FORM_INPUTS: dict[str, type[PublicFormInput]] = {
    FormKind.PACK_MATURITE: PackMaturityInput,
    FormKind.DEMANDE_PRESENTATION: PresentationRequestInput,
    FormKind.DIAGNOSTIC: DiagnosticRequestInput,
    FormKind.RENDEZ_VOUS_INVESTISSEUR: InvestorMeetingInput,
    FormKind.PRESENTATION_PROGRAMME: ProgrammePresentationInput,
    FormKind.CAMPUS_TOUR: CampusTourHostInput,
    FormKind.AMBASSADEUR: AmbassadorInput,
    FormKind.NMVF: NmvfApplicationInput,
    FormKind.PARTENARIAT: PartnershipInput,
    FormKind.CFD_INVESTISSEUR: CashFlowInvestorInput,
}

# Champs techniques jamais conserves dans `payload`.
TECHNICAL_FIELDS = ("consent", "altcha", "website")


# --- Abonnements (B1, B10) ------------------------------------------------------------------------------------


class NewsletterSubscribeInput(PublicFormInput):
    list = serializers.ChoiceField(choices=NewsletterList.values)
    email = LowerEmailField()
    # Liste INDEX_LSO : nom et organisation facultatifs (ignores pour les autres listes).
    full_name = text(120, required=False)
    organization = text(200, required=False)


class NewsletterTokenInput(StrictSerializer):
    token = serializers.CharField(min_length=10, max_length=500)


# --- Demande d'invitation (B10) ---------------------------------------------------------------------------------


class InvitationRequestInput(PublicFormInput):
    full_name = text(120)
    institution = text(200)
    function = text(120)
    email = LowerEmailField()
    motive = text(2000, min_length=10)


# --- Administration ---------------------------------------------------------------------------------------------


class MessageUpdateInput(StrictSerializer):
    status = serializers.ChoiceField(choices=MessageStatus.values, required=False)
    assigned_to_id = serializers.UUIDField(required=False, allow_null=True)
    routed_to = LowerEmailField(required=False)
    admin_notes = patch_text(5000)


class SubmissionUpdateInput(StrictSerializer):
    status = serializers.ChoiceField(choices=MessageStatus.values, required=False)
    admin_notes = patch_text(5000)


class InvitationDecisionInput(StrictSerializer):
    decision = serializers.ChoiceField(choices=[InvitationStatus.ACCEPTED, InvitationStatus.REFUSED])
    admin_notes = patch_text(2000)


class RoutingRuleInput(StrictSerializer):
    scope = serializers.ChoiceField(choices=["SUBJECT", "FORM"])
    code = serializers.CharField(max_length=32)
    email = LowerEmailField()


class RoutingUpdateInput(StrictSerializer):
    rules = RoutingRuleInput(many=True, allow_empty=False)


# --- Signaler une sollicitation suspecte (note GCL-SITE-2026-11-TRA) --------------------------------------------


class SolicitationReportInput(PublicFormInput):
    """
    Envoi multipart (piece jointe facultative `file`). Nom et coordonnees facultatifs : le signalement peut etre
    anonyme. Pas de case de consentement exigee pour un signalement anonyme ; elle l'est des que l'auteur laisse son
    nom ou ses coordonnees.
    """

    consent = serializers.BooleanField(required=False, default=False)
    full_name = text(120, required=False)
    contact = text(200, required=False)
    place = text(200)
    incident_date = serializers.DateField()
    description = text(5000, min_length=10)
    impersonator = text(200)

    def validate_incident_date(self, value):
        from django.utils import timezone

        if value > timezone.localdate():
            raise serializers.ValidationError("La date ne peut pas etre dans le futur.")
        return value

    def validate(self, attrs):
        if (attrs.get("full_name") or attrs.get("contact")) and not attrs.get("consent"):
            raise serializers.ValidationError({"consent": "Le consentement est requis pour enregistrer vos coordonnees."})
        return attrs


class SolicitationUpdateInput(StrictSerializer):
    status = serializers.ChoiceField(choices=MessageStatus.values, required=False)
    admin_notes = patch_text(5000)
