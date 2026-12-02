"""Schemas OpenAPI des routes /documents/* (documentation uniquement, jamais utilises pour rendre)."""
from rest_framework import serializers

from core.enums import DocumentConfidentiality, ScanStatus
from core.openapi import doc_serializer, model_schema
from documents.models import Document
from documents.services import ALLOWED_CONFIDENTIALITY

TAG_DOCUMENTS = "Documents"

SCAN_HELP = (
    "Etat de l'analyse antivirale (MoU tableau 15) : le telechargement n'est possible qu'une fois le document "
    "declare sain (`CLEAN`) ou non analyse (`NOT_SCANNED`, antivirus desactive)."
)

DocumentFull = model_schema(
    Document,
    "DocumentFull",
    doc=(
        "Enregistrement `Document` complet, tel qu'inclus dans les pieces jointes des candidatures et "
        "problematiques (champs de stockage interne compris, comme l'ancienne API)."
    ),
)

DocumentUploadResult = doc_serializer(
    "DocumentUploadResult",
    {
        "id": serializers.UUIDField(),
        "original_name": serializers.CharField(),
        "mime_type": serializers.CharField(help_text="Type MIME reel, detecte a partir du contenu."),
        "size_bytes": serializers.IntegerField(),
        "scan_status": serializers.ChoiceField(choices=ScanStatus.values, help_text=SCAN_HELP),
    },
)

DocumentMetadata = doc_serializer(
    "DocumentMetadata",
    {
        "id": serializers.UUIDField(),
        "original_name": serializers.CharField(),
        "mime_type": serializers.CharField(),
        "size_bytes": serializers.IntegerField(),
        "confidentiality": serializers.ChoiceField(choices=DocumentConfidentiality.values),
        "created_at": serializers.DateTimeField(
            help_text="Horodatage ISO 8601 en UTC ; precision a la microseconde ici (et non a la milliseconde)."
        ),
        "scan_status": serializers.ChoiceField(choices=ScanStatus.values, help_text=SCAN_HELP),
    },
    "Metadonnees d'un document (jamais son contenu).",
)

DownloadLink = doc_serializer(
    "DownloadLink",
    {
        "url": serializers.CharField(help_text="Chemin relatif, ex. `/api/v1/documents/download?token=...`."),
        "expires_in_seconds": serializers.IntegerField(help_text="Duree de validite du jeton (900 s)."),
    },
    "Lien de telechargement signe, valable 15 minutes (API-08).",
)

DocumentUploadForm = doc_serializer(
    "DocumentUploadForm",
    {
        "file": serializers.FileField(help_text="Fichier a televerser (50 Mo au plus ; type MIME verifie sur le contenu)."),
        "confidentiality": serializers.ChoiceField(
            choices=list(ALLOWED_CONFIDENTIALITY),
            required=False,
            help_text="Defaut : INTERNAL (toute autre valeur est ramenee a INTERNAL).",
        ),
    },
)
