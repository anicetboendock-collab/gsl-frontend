"""
Validation stricte des fiches Contributeur santé et Partenaire/Sponsor (memes regles que
`contact.inputs` : cles inconnues refusees, texte brut borne, champ piege, consentement).

Les regles conditionnelles des fiches (« Autre : … », periodicite d'un engagement recurrent,
sections obligatoires « si applicable ») sont verifiees dans `validate()` ; le seuil des sections
4 et 5 du Contributeur depend d'un parametre en base et est donc applique par le service.
"""

import re
from decimal import Decimal

from rest_framework import serializers

from contact.inputs import PlainTextField, PublicFormInput, StrictSerializer, optional_phone, patch_text, text
from contact.soutiens_catalog import (
    COMBINABLE_SUPPORTS,
    CONTRIBUTION_DECLARATIONS,
    CONTRIBUTION_PIECES,
    CURRENCIES,
    PARTNER_DECLARATIONS,
    PARTNER_PIECES,
    Admissibility,
    Allocation,
    AttestationIssued,
    ContributionNature,
    ContributionSource,
    ContributorType,
    EngagementConfirmed,
    EngagementLevel,
    ExpectedReturn,
    FundsCheck,
    FundsOrigin,
    PartnerSource,
    PartnerType,
    PaymentMethod,
    ReputationCheck,
    ReviewTier,
    SupportFrequency,
    SupportNature,
)
from core.validators import LowerEmailField

_ACCOUNT = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 .\-/]{3,49}$")
MAX_AMOUNT = Decimal("999999999999.99")


def amount_field(**kwargs) -> serializers.DecimalField:
    return serializers.DecimalField(max_digits=16, decimal_places=2, min_value=Decimal("0.01"), max_value=MAX_AMOUNT, **kwargs)


def _require_other(attrs: dict, choice_key: str, other_key: str, errors: dict, trigger: str = "AUTRE") -> None:
    """« Autre : ______ » : la precision est obligatoire quand « Autre » est choisi, ignoree sinon."""
    if attrs.get(choice_key) == trigger:
        if not (attrs.get(other_key) or "").strip():
            errors[other_key] = "Précisez votre réponse."
    else:
        attrs[other_key] = ""


def _check_declarations(value: list[str], expected: dict[str, str]) -> list[str]:
    missing = [code for code in expected if code not in value]
    if missing or len(set(value)) != len(value):
        raise serializers.ValidationError("Toutes les déclarations doivent être cochées.")
    return list(expected)


class DeclarationsField(serializers.ListField):
    def __init__(self, expected: dict[str, str], **kwargs):
        self.expected = expected
        super().__init__(child=serializers.ChoiceField(choices=list(expected)), max_length=len(expected), **kwargs)

    def to_internal_value(self, data):
        return _check_declarations(super().to_internal_value(data), self.expected)


# --- FE-GCL-CONTRIBUTEUR-SANTE-2026 ----------------------------------------------------------------------


class HealthContributionInput(PublicFormInput):
    """Fiche Contributeur sans section 8 (« Mode de versement ») : aucune donnee de paiement (decision du client)."""

    source = serializers.ChoiceField(choices=ContributionSource.values, default=ContributionSource.PORTAIL)
    source_other = text(200, required=False)
    # 1. Type de contributeur
    contributor_type = serializers.ChoiceField(choices=ContributorType.values)
    contributor_type_other = text(200, required=False)
    # 2. Identification
    full_name = text(200)  # Nom et prénom, ou raison sociale
    country = text(120)
    city = text(120)
    email = LowerEmailField()
    phone = optional_phone()
    # 3. Montant et modalite
    amount = amount_field()
    currency = serializers.ChoiceField(choices=CURRENCIES)
    nature = serializers.ChoiceField(choices=ContributionNature.values)
    periodicity = text(120, required=False)
    # 4. Origine des fonds (obligatoire au-dela du seuil, sinon facultative)
    funds_origin = serializers.ChoiceField(choices=FundsOrigin.values, required=False, allow_blank=True, default="")
    funds_origin_other = text(200, required=False)
    company_sector = text(200, required=False)
    company_registration = text(120, required=False)
    # 6. Affectation souhaitee
    allocation = serializers.ChoiceField(choices=Allocation.values)
    allocation_other = text(200, required=False)
    # 7. Transparence et reconnaissance (reponse explicite exigee : aucune valeur par defaut)
    wants_report = serializers.BooleanField()
    wants_attestation = serializers.BooleanField()
    public_listing = serializers.BooleanField()
    # 9. Declaration et engagement
    declarations = DeclarationsField(CONTRIBUTION_DECLARATIONS, help_text="Codes des trois déclarations, toutes obligatoires.")
    signature_name = text(200)  # validation électronique de la contribution en ligne

    def validate(self, attrs):
        errors: dict = {}
        _require_other(attrs, "source", "source_other", errors)
        _require_other(attrs, "contributor_type", "contributor_type_other", errors)
        _require_other(attrs, "funds_origin", "funds_origin_other", errors)
        _require_other(attrs, "allocation", "allocation_other", errors)
        _require_other(attrs, "nature", "periodicity", errors, trigger=ContributionNature.RECURRENT)
        if errors:
            raise serializers.ValidationError(errors)
        return attrs


# --- FE-GCL-PARTENAIRE-2026 -------------------------------------------------------------------------------


class PartnerApplicationInput(PublicFormInput):
    source = serializers.ChoiceField(choices=PartnerSource.values)
    source_other = text(200, required=False)
    # 1. Type de partenaire
    partner_type = serializers.ChoiceField(choices=PartnerType.values)
    partner_type_other = text(200, required=False)
    # 2. Identification
    full_name = text(200)  # Nom et prénom, ou raison sociale
    current_function = text(200, required=False)
    institution = text(200, required=False)
    email = LowerEmailField()
    phone = optional_phone()
    # 3. Nature du soutien
    support_nature = serializers.ChoiceField(choices=SupportNature.values)
    support_combination = serializers.ListField(
        child=serializers.ChoiceField(choices=[s.value for s in COMBINABLE_SUPPORTS]), required=False, default=list, max_length=4
    )
    support_combination_details = text(500, required=False)
    # 4. Niveau d'engagement
    engagement_level = serializers.ChoiceField(choices=EngagementLevel.values)
    engagement_duration = text(200)
    # 5. Valeur du soutien (obligatoire si financier ou en nature)
    support_amount = amount_field(required=False, allow_null=True, default=None)
    support_currency = serializers.ChoiceField(choices=CURRENCIES, required=False, allow_blank=True, default="")
    support_frequency = serializers.ChoiceField(choices=SupportFrequency.values, required=False, allow_blank=True, default="")
    support_periodicity = text(120, required=False)
    support_value_details = text(500, required=False)
    # 6. Contrepartie attendue (facultatif)
    expected_returns = serializers.ListField(
        child=serializers.ChoiceField(choices=ExpectedReturn.values), required=False, default=list, max_length=4
    )
    expected_return_other = text(300, required=False)
    # 7. Reputation et integrite
    integrity_certified = serializers.BooleanField()
    integrity_details = text(3000, required=False)
    # 8. Conflits d'interets
    has_financial_interest = serializers.BooleanField()
    financial_interest_details = text(1000, required=False)
    has_public_function = serializers.BooleanField()
    public_function_details = text(1000, required=False)
    # 9. Coordonnees de versement (soutien financier seulement)
    payment_method = serializers.ChoiceField(choices=PaymentMethod.values, required=False, allow_blank=True, default="")
    payment_method_other = text(200, required=False)
    account_number = PlainTextField(max_length=50, required=False, allow_blank=True, default="")
    bank_name_country = text(200, required=False)
    # 11. Declaration et engagement
    declarations = DeclarationsField(PARTNER_DECLARATIONS, help_text="Codes des quatre déclarations, toutes obligatoires.")
    signature_name = text(200)

    def validate(self, attrs):
        errors: dict = {}
        _require_other(attrs, "source", "source_other", errors)
        _require_other(attrs, "partner_type", "partner_type_other", errors)

        nature = attrs["support_nature"]
        if nature == SupportNature.COMBINAISON:
            combination = list(dict.fromkeys(attrs.get("support_combination") or []))
            if len(combination) < 2:
                errors["support_combination"] = "Cochez au moins deux formes de soutien."
            attrs["support_combination"] = combination
            forms = set(combination)
        else:
            attrs["support_combination"] = []
            attrs["support_combination_details"] = ""
            forms = {nature}
        attrs["is_financial"] = SupportNature.FINANCIER in forms

        # Section 5 : « Obligatoire si applicable » (soutien financier ou en nature).
        if forms & {SupportNature.FINANCIER, SupportNature.NATURE}:
            if attrs.get("support_amount") is None:
                errors["support_amount"] = "Indiquez le montant ou la valeur estimée du soutien."
            if not attrs.get("support_currency"):
                errors["support_currency"] = "Précisez la devise."
            if not attrs.get("support_frequency"):
                errors["support_frequency"] = "Précisez la nature de la contribution."
        _require_other(attrs, "support_frequency", "support_periodicity", errors, trigger=SupportFrequency.RECURRENTE)

        returns = list(dict.fromkeys(attrs.get("expected_returns") or []))
        if ExpectedReturn.AUCUNE in returns and len(returns) > 1:
            errors["expected_returns"] = "« Aucune contrepartie attendue » ne se combine pas avec une autre réponse."
        attrs["expected_returns"] = returns
        if ExpectedReturn.AUTRE in returns:
            if not (attrs.get("expected_return_other") or "").strip():
                errors["expected_return_other"] = "Précisez votre réponse."
        else:
            attrs["expected_return_other"] = ""

        if attrs.get("integrity_certified") is not True:
            errors["integrity_certified"] = "Cette déclaration est obligatoire."
        _require_other(attrs, "has_financial_interest", "financial_interest_details", errors, trigger=True)
        _require_other(attrs, "has_public_function", "public_function_details", errors, trigger=True)

        # Section 9 : collectee uniquement pour un soutien financier ; jamais conservee sinon.
        if attrs["is_financial"]:
            if not attrs.get("payment_method"):
                errors["payment_method"] = "Précisez le mode de versement."
            _require_other(attrs, "payment_method", "payment_method_other", errors)
            account = (attrs.get("account_number") or "").strip()
            if not _ACCOUNT.match(account):
                errors["account_number"] = "Numéro de compte invalide (4 à 50 caractères : lettres, chiffres, espaces, tirets)."
            attrs["account_number"] = account
            if not (attrs.get("bank_name_country") or "").strip():
                errors["bank_name_country"] = "Indiquez le nom de la banque et le pays."
        else:
            for key in ("payment_method", "payment_method_other", "account_number", "bank_name_country"):
                attrs[key] = ""
        if errors:
            raise serializers.ValidationError(errors)
        return attrs


# --- Pieces jointes (lien signe) -------------------------------------------------------------------------


class PiecesTokenInput(StrictSerializer):
    jeton = serializers.CharField(min_length=10, max_length=600)


class PiecesUploadForm(serializers.Serializer):
    """Documentation du multipart : `jeton`, `categorie` et `file` (le fichier)."""

    jeton = serializers.CharField(help_text="Jeton du lien recu par courriel (14 jours).")
    categorie = serializers.ChoiceField(choices=[*CONTRIBUTION_PIECES, *PARTNER_PIECES])
    file = serializers.FileField(help_text="PDF, image ou document bureautique, 50 Mo au plus.")


class AdminPiecesUploadForm(serializers.Serializer):
    categorie = serializers.ChoiceField(choices=[*CONTRIBUTION_PIECES, *PARTNER_PIECES])
    file = serializers.FileField()


# --- Administration ------------------------------------------------------------------------------------


class ContributionDecisionInput(StrictSerializer):
    """Cadre réservé à GCL (usage interne) de la fiche Contributeur."""

    admissibility = serializers.ChoiceField(choices=Admissibility.values)
    review_tier = serializers.ChoiceField(choices=ReviewTier.values, required=False, allow_blank=True)
    funds_check = serializers.ChoiceField(choices=FundsCheck.values, required=False, allow_blank=True)
    attestation_issued = serializers.ChoiceField(choices=AttestationIssued.values, required=False, allow_blank=True)
    allocation_confirmed = patch_text(300)
    follow_up = patch_text(3000)
    admin_notes = patch_text(5000)
    notify = serializers.BooleanField(default=True, help_text="Prevenir le contributeur par courriel si la recevabilite change.")


class PartnerDecisionInput(StrictSerializer):
    """Cadre réservé à GCL (usage interne) de la fiche Partenaire."""

    admissibility = serializers.ChoiceField(choices=Admissibility.values)
    engagement_confirmed = serializers.ChoiceField(choices=EngagementConfirmed.values, required=False, allow_blank=True)
    reputation_check = serializers.ChoiceField(choices=ReputationCheck.values, required=False, allow_blank=True)
    reputation_reserves = patch_text(3000)
    conflict_blocking = serializers.BooleanField(required=False, allow_null=True)
    follow_up = patch_text(3000)
    admin_notes = patch_text(5000)
    notify = serializers.BooleanField(default=True, help_text="Prevenir le candidat par courriel si la recevabilite change.")

    def validate(self, attrs):
        if attrs.get("reputation_check") == ReputationCheck.RESERVES and not (attrs.get("reputation_reserves") or "").strip():
            raise serializers.ValidationError({"reputation_reserves": "Précisez les réserves."})
        return attrs


class ThresholdRowInput(StrictSerializer):
    currency = serializers.ChoiceField(choices=CURRENCIES)
    amount = amount_field()


class ThresholdsInput(StrictSerializer):
    """Seuil par devise ; une devise absente n'a pas de seuil (sections 4 et 5 facultatives). Liste vide : aucun seuil."""

    thresholds = ThresholdRowInput(many=True, allow_empty=True, max_length=len(CURRENCIES))

    def validate_thresholds(self, value):
        currencies = [row["currency"] for row in value]
        if len(set(currencies)) != len(currencies):
            raise serializers.ValidationError("Une seule ligne par devise.")
        return value
