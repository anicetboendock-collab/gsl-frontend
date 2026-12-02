"""Schemas de reponse OpenAPI des routes /notifications (documentation uniquement, jamais utilises pour rendre)."""
from rest_framework import serializers

from core.openapi import doc_serializer, model_schema
from notifications.models import Notification

TAG_NOTIFICATIONS = "Notifications"

NotificationSchema = model_schema(
    Notification,
    "Notification",
    help_texts={
        "channel": "Canal d'envoi. `PUSH` existe dans le modele mais aucune notification push n'est emise actuellement.",
        "metadata": "Donnees complementaires libres (cles jamais converties en camelCase), ou null.",
    },
    doc="Notification de l'utilisateur connecte.",
)

NotificationPage = doc_serializer(
    "NotificationPage",
    {
        "data": NotificationSchema(many=True),
        "unread_count": serializers.IntegerField(help_text="Nombre total de notifications non lues."),
        "page": serializers.IntegerField(),
        "page_size": serializers.IntegerField(),
        "total": serializers.IntegerField(),
    },
    "Page de notifications, de la plus recente a la plus ancienne.",
)
