"""Schemas de reponse OpenAPI des routes /doleances (documentation uniquement, jamais utilises pour rendre)."""
from rest_framework import serializers

from core.openapi import doc_serializer, model_schema
from doleances.models import Grievance, GrievanceCategory, GrievanceStatus

TAG_GRIEVANCES = "Doleances"

GrievanceSchema = model_schema(
    Grievance,
    "Grievance",
    exclude=("contact_encrypted", "submitted_by", "handled_by", "photo"),
    extra={
        "entity_name": serializers.CharField(help_text="Entreprise ou site vise (concession enregistree ou nom libre)."),
        "has_contact": serializers.BooleanField(help_text="Vrai si le citoyen a laisse un contact (jamais expose)."),
        "has_photo": serializers.BooleanField(help_text="Vrai si une photo est jointe (GET /doleances/{id}/photo, Programme seulement)."),
    },
    doc="Signalement du Barometre citoyen (vue de l'entreprise concernee, du Programme ou de la brigade qui l'a depose).",
)

GrievanceReceipt = doc_serializer(
    "GrievanceReceipt",
    {
        "trackingCode": serializers.CharField(help_text="Code de suivi a conserver, ex. `DOL-ABCD-EFGH`."),
        "status": serializers.ChoiceField(choices=GrievanceStatus.values),
    },
    "Accuse de depot.",
)

GrievancePublic = doc_serializer(
    "GrievancePublic",
    {
        "trackingCode": serializers.CharField(),
        "entityName": serializers.CharField(),
        "category": serializers.ChoiceField(choices=GrievanceCategory.values),
        "status": serializers.ChoiceField(choices=GrievanceStatus.values),
        "response": serializers.CharField(allow_blank=True, help_text="Reponse de l'entreprise, vide tant qu'il n'y en a pas."),
        "createdAt": serializers.DateTimeField(),
        "acknowledgedAt": serializers.DateTimeField(allow_null=True),
        "closedAt": serializers.DateTimeField(allow_null=True),
    },
    "Ce que le citoyen voit avec son code : jamais la description ni le contact.",
)

Concession = doc_serializer(
    "GrievanceConcession",
    {"id": serializers.UUIDField(), "name": serializers.CharField(), "territory": serializers.CharField(allow_blank=True)},
    "Entreprise ou site enregistre (concession, donneur d'ordre) visable par un signalement.",
)

GrievanceStatistics = doc_serializer(
    "GrievanceStatistics",
    {
        "total": serializers.IntegerField(),
        "open": serializers.IntegerField(help_text="Signalements non clos."),
        "resolved": serializers.IntegerField(),
        "resolutionRate": serializers.FloatField(allow_null=True, help_text="% de signalements resolus parmi les closes, null si aucune close."),
        "overdueAcknowledgements": serializers.IntegerField(help_text="Signalements recus sans accuse de reception depuis plus de 72 h."),
        "medianAcknowledgementHours": serializers.FloatField(allow_null=True),
        "medianClosingDays": serializers.FloatField(allow_null=True),
        "byCategory": serializers.DictField(child=serializers.IntegerField(), help_text="Categorie -> nombre de signalements."),
    },
    "Indicateurs de traitement (critere AC5.1 : accessibilite et efficacite du mecanisme de signalements).",
)
