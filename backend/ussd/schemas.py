"""Schemas OpenAPI des routes /ussd/* (documentation uniquement, jamais utilises pour valider ou rendre)."""
from rest_framework import serializers

from core.openapi import doc_serializer

TAG_USSD = "USSD"

UssdCallbackForm = doc_serializer(
    "UssdCallbackForm",
    {
        "session_id": serializers.CharField(required=False, help_text="Champ `sessionId` : identifiant de session de l'agregateur."),
        "phone_number": serializers.CharField(required=False, help_text="Champ `phoneNumber` : numero de l'abonne (jamais stocke en clair)."),
        "service_code": serializers.CharField(required=False, help_text="Champ `serviceCode`, ex. `*404#`."),
        "text": serializers.CharField(
            required=False, allow_blank=True, help_text="Champ `text` : saisies successives separees par `*` (vide au premier appel)."
        ),
    },
    "Formulaire envoye par l'agregateur USSD (application/x-www-form-urlencoded), champs en camelCase.",
)

UssdSimulatorReply = doc_serializer(
    "UssdSimulatorReply",
    {
        "reply": serializers.CharField(help_text="Reponse USSD : `CON <texte>` (session continue) ou `END <texte>` (fin)."),
        "timestamp": serializers.IntegerField(help_text="Horodatage Unix (secondes) du serveur."),
    },
)
