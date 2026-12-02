"""Schemas de reponse OpenAPI des fiches Contributeur santé et Partenaire/Sponsor (documentation uniquement)."""

from rest_framework import serializers

from contact.models import HealthContribution, PartnerApplication
from contact.schemas import TAG_ADMIN, TAG_PUBLIC  # noqa: F401 (memes rubriques que les autres formulaires)
from core.openapi import doc_serializer, model_schema

DossierReceipt = doc_serializer(
    "SupportDossierReceipt",
    {
        "reference": serializers.CharField(help_text="N° de dossier, ex. `FE-SANTE-2026-000045` ou `FE-PART-2026-000012`."),
        "enhancedRequired": serializers.BooleanField(
            required=False, help_text="Contributeur seulement : montant au-dela du seuil (sections 4 et 5 obligatoires)."
        ),
    },
    "Accuse d'enregistrement d'une fiche.",
)

ThresholdRow = doc_serializer(
    "ContributionThreshold",
    {"currency": serializers.CharField(), "amount": serializers.CharField(help_text="Decimal en chaine.")},
    "Seuil d'une devise.",
)

ContributionSettings = doc_serializer(
    "ContributionSettings",
    {
        "thresholds": ThresholdRow(many=True),
        "currencies": serializers.ListField(child=serializers.CharField()),
        "thresholdDefined": serializers.BooleanField(help_text="Faux tant que GCL n'a fixe aucun seuil (« à confirmer »)."),
        "updatedAt": serializers.DateTimeField(allow_null=True),
    },
    "Seuils au-dela desquels les sections 4 et 5 de la fiche Contributeur deviennent obligatoires.",
)

PublicContributor = doc_serializer(
    "PublicHealthContributor",
    {"name": serializers.CharField(), "year": serializers.IntegerField()},
    "Contributeur ayant consenti a figurer nommement (aucun montant).",
)

Attachment = doc_serializer(
    "SupportAttachment",
    {
        "id": serializers.UUIDField(),
        "category": serializers.CharField(),
        "documentId": serializers.UUIDField(),
        "originalName": serializers.CharField(),
        "sizeBytes": serializers.IntegerField(),
        "scanStatus": serializers.CharField(),
        "channel": serializers.CharField(),
        "createdAt": serializers.DateTimeField(),
    },
    "Piece jointe d'un dossier (telechargement : POST /documents/{id}/download-link).",
)

AttestationSummary = doc_serializer(
    "DonationAttestationSummary",
    {"id": serializers.UUIDField(), "number": serializers.CharField(), "verificationCode": serializers.CharField()},
    "Attestation de don emise.",
)

ContributionSchema = model_schema(
    HealthContribution,
    "HealthContribution",
    exclude=("ip_hash", "pieces_nonce"),
    extra={
        "decided_by_name": serializers.CharField(allow_null=True),
        "attestation_summary": AttestationSummary(allow_null=True),
        "attachments": Attachment(many=True, required=False),
    },
    doc="Fiche FE-GCL-CONTRIBUTEUR-SANTE-2026 et cadre reserve a GCL.",
)

PartnerSchema = model_schema(
    PartnerApplication,
    "PartnerApplication",
    exclude=("ip_hash", "pieces_nonce", "payment_details_encrypted"),
    extra={
        "has_payment_details": serializers.BooleanField(),
        "decided_by_name": serializers.CharField(allow_null=True),
        "attachments": Attachment(many=True, required=False),
    },
    doc="Fiche FE-GCL-PARTENAIRE-2026 et cadre reserve a GCL (coordonnees bancaires jamais incluses).",
)

PaymentDetails = doc_serializer(
    "PartnerPaymentDetails",
    {
        "paymentMethod": serializers.CharField(),
        "paymentMethodOther": serializers.CharField(),
        "accountNumber": serializers.CharField(),
        "bankNameCountry": serializers.CharField(),
    },
    "Coordonnees de versement dechiffrees (permission `soutiens:bank-details`).",
)

PieceCategory = doc_serializer("SupportPieceCategory", {"code": serializers.CharField(), "label": serializers.CharField()}, "")
UploadedPiece = doc_serializer(
    "SupportUploadedPiece",
    {"category": serializers.CharField(), "originalName": serializers.CharField(), "createdAt": serializers.DateTimeField()},
    "",
)
PiecesStatus = doc_serializer(
    "SupportPiecesStatus",
    {
        "reference": serializers.CharField(),
        "fiche": serializers.CharField(),
        "kind": serializers.ChoiceField(choices=["CONTRIBUTION", "PARTENAIRE"]),
        "categories": PieceCategory(many=True),
        "uploaded": UploadedPiece(many=True),
        "remaining": serializers.IntegerField(),
        "expiresAt": serializers.DateTimeField(),
    },
    "Etat du depot de pieces par lien signe.",
)
