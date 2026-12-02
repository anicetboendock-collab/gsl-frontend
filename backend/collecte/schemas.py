"""Schemas OpenAPI des routes /collecte (documentation uniquement, jamais utilises pour valider ou rendre)."""
from rest_framework import serializers

from collecte.models import Campaign, SurveyorAssignment, SurveySubmission
from core.openapi import DECIMAL_HELP, doc_serializer, model_schema

TAG_COLLECTE = "Collecte citoyenne"

CAMPAIGN_HELP = {
    "polygon": "Perimetre de la campagne : geometrie GeoJSON `Polygon` (coordonnees [longitude, latitude]).",
    "chefferies": "Chefferies couvertes (liste de chaines).",
    "duplicate_radius_m": (
        "Rayon (m) sous lequel deux formulaires sont suspects de doublon : decimal en chaine. Attention : la reponse "
        "de creation renvoie actuellement la valeur par defaut sous forme de nombre (3)."
    ),
}

CampaignSchema = model_schema(
    Campaign,
    "Campaign",
    help_texts=CAMPAIGN_HELP,
    extra={"entity_name": serializers.CharField(help_text="Nom de la concession evaluee.")},
    doc="Campagne IAC (barometre citoyen).",
)

SurveyQuestion = doc_serializer(
    "SurveyQuestion",
    {
        "ref": serializers.CharField(help_text="Reference du critere IAC, ex. `AC1.1`."),
        "pillar": serializers.CharField(help_text="Code du pilier."),
        "label": serializers.CharField(),
        "scale": serializers.CharField(help_text="Bareme de notation."),
    },
    "Question du formulaire menage (critere IAC note sur le terrain ; AC1.3 vient du sondage USSD).",
)
UssdProgress = doc_serializer(
    "CampaignUssdProgress",
    {
        "votes": serializers.IntegerField(),
        "favorable": serializers.IntegerField(),
        "favorablePercent": serializers.CharField(help_text=DECIMAL_HELP),
        "ac13Points": serializers.CharField(help_text="Points attribues au critere AC1.3 (decimal en chaine)."),
    },
)
CampaignProgress = doc_serializer(
    "CampaignProgress",
    {
        "households": serializers.IntegerField(help_text="Menages distincts retenus."),
        "chefferies": serializers.IntegerField(help_text="Chefferies distinctes couvertes."),
        "quorumReached": serializers.BooleanField(),
        "missing": serializers.ListField(child=serializers.CharField(), help_text="Ce qui manque pour atteindre le quorum."),
        "rejected": serializers.IntegerField(help_text="Formulaires rejetes."),
        "ussd": UssdProgress(),
    },
    "Avancement de la collecte.",
)
CampaignSurveyor = doc_serializer(
    "CampaignSurveyor",
    {"id": serializers.UUIDField(), "fullName": serializers.CharField(), "email": serializers.EmailField()},
)
CampaignDetail = model_schema(
    Campaign,
    "CampaignDetail",
    help_texts=CAMPAIGN_HELP,
    extra={
        "entity_name": serializers.CharField(help_text="Nom de la concession evaluee."),
        "questions": SurveyQuestion(many=True),
        "progress": CampaignProgress(),
        "surveyors": CampaignSurveyor(many=True, required=False, help_text="Enqueteurs affectes ; present seulement avec `collecte:manage`."),
    },
    doc="Campagne detaillee : questions, avancement, enqueteurs.",
)

SurveyorAssignmentSchema = model_schema(SurveyorAssignment, "SurveyorAssignment", doc="Affectation d'un enqueteur.")

PhotoUploadForm = doc_serializer(
    "SurveyPhotoUploadForm",
    {"file": serializers.FileField(help_text="Photo JPEG ou PNG, 8 Mo au plus.")},
)
PhotoUploadResult = doc_serializer(
    "SurveyPhotoUploadResult",
    {
        "id": serializers.UUIDField(help_text="Identifiant a reporter dans `photoIds` lors de la synchronisation."),
        "originalSha256": serializers.CharField(help_text="Empreinte SHA-256 du fichier recu, a reporter dans `photoHashes`."),
    },
)

SyncResult = doc_serializer(
    "SurveySyncResult",
    {
        "clientSubmissionId": serializers.UUIDField(),
        "id": serializers.UUIDField(help_text="Identifiant serveur du formulaire."),
        "status": serializers.ChoiceField(choices=SurveySubmission.Status.values),
        "reasons": serializers.ListField(child=serializers.CharField(), help_text="Motifs de rejet, vide si accepte."),
        "alreadyReceived": serializers.BooleanField(help_text="Vrai si ce formulaire avait deja ete recu (renvoi idempotent)."),
    },
    "Resultat de la synchronisation d'un formulaire, dans l'ordre du lot envoye.",
)
