"""Schemas OpenAPI des routes de l'espace « Mes documents » (documentation uniquement)."""

from rest_framework import serializers

from core.openapi import doc_serializer
from documents.models import OfficialDocumentKind

TAG = "Mes documents"

STATUS_VALUES = ["VALID", "EXPIRED", "REVOKED"]

LibraryFile = doc_serializer(
    "LibraryFile",
    {
        "id": serializers.UUIDField(),
        "originalName": serializers.CharField(),
        "sizeBytes": serializers.IntegerField(),
        "scanStatus": serializers.CharField(),
    },
)
LibraryEntry = doc_serializer(
    "LibraryEntry",
    {
        "id": serializers.UUIDField(),
        "code": serializers.CharField(allow_null=True, help_text="Ligne du catalogue « A consulter » ; null pour un document supplementaire."),
        "catalogTitle": serializers.CharField(allow_null=True),
        "title": serializers.CharField(),
        "description": serializers.CharField(allow_null=True),
        "audiences": serializers.ListField(child=serializers.CharField(), help_text="Espaces concernes ; vide = tous."),
        "version": serializers.CharField(allow_null=True),
        "isPublished": serializers.BooleanField(),
        "document": LibraryFile(allow_null=True),
        "updatedAt": serializers.DateTimeField(),
    },
    "Document de la bibliotheque du Programme (rubrique « A consulter »).",
)
LibraryExpected = doc_serializer(
    "LibraryExpected",
    {"code": serializers.CharField(), "title": serializers.CharField(), "available": serializers.BooleanField()},
    "Document attendu par le catalogue des tableaux de bord.",
)
LibraryAdminList = doc_serializer("LibraryAdminList", {"items": LibraryEntry(many=True), "expected": LibraryExpected(many=True)})

PublicVerification = doc_serializer(
    "OfficialDocumentVerification",
    {
        "code": serializers.CharField(),
        "holder": serializers.CharField(help_text="Titulaire."),
        "title": serializers.CharField(),
        "object": serializers.CharField(),
        "issuedAt": serializers.DateField(),
        "validUntil": serializers.DateField(allow_null=True, help_text="Null : sans limite de duree."),
        "status": serializers.ChoiceField(choices=STATUS_VALUES),
        "statusLabel": serializers.CharField(),
    },
    "Seules donnees exposees publiquement : titulaire, objet, delivrance, validite, statut.",
)

OfficialDocumentFields = {
    "id": serializers.UUIDField(),
    "number": serializers.CharField(help_text="GCL-<prefixe>-<annee>-<sequence>."),
    "verificationCode": serializers.CharField(),
    "kind": serializers.ChoiceField(choices=OfficialDocumentKind.values),
    "kindLabel": serializers.CharField(),
    "title": serializers.CharField(),
    "object": serializers.CharField(),
    "holderName": serializers.CharField(),
    "issuedAt": serializers.DateTimeField(),
    "validUntil": serializers.DateField(allow_null=True),
    "status": serializers.ChoiceField(choices=STATUS_VALUES),
    "statusLabel": serializers.CharField(),
    "revokedAt": serializers.DateTimeField(allow_null=True),
    "revocationReason": serializers.CharField(allow_null=True),
    "hasAttachment": serializers.BooleanField(),
    "sourceType": serializers.CharField(allow_null=True),
}
OfficialDocument = doc_serializer("OfficialDocument", OfficialDocumentFields, "Document officiel delivre par l'Incubateur.")
OfficialDocumentAdmin = doc_serializer(
    "OfficialDocumentAdmin",
    {
        **OfficialDocumentFields,
        "holderId": serializers.UUIDField(),
        "holderEmail": serializers.CharField(),
        "contentHash": serializers.CharField(),
        "issuedByName": serializers.CharField(allow_null=True, help_text="Null : delivrance automatique."),
    },
)
OfficialKind = doc_serializer(
    "OfficialDocumentKindInfo",
    {
        "kind": serializers.ChoiceField(choices=OfficialDocumentKind.values),
        "label": serializers.CharField(),
        "prefix": serializers.CharField(),
        "defaultValidityYears": serializers.IntegerField(allow_null=True),
    },
)
