"""Routes /api/v1/collecte — campagnes IAC et synchronisation de l'application des brigades."""
from decimal import Decimal

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from arbitrage.api import _json, evaluation_json
from arbitrage.schemas import EvaluationDetail
from collecte import schemas as s
from collecte import services
from collecte.models import Campaign
from core.errors import ValidationError
from core.openapi import api_doc, envelope
from core.serialization import model_dict
from core.validators import validate
from core.views import ApiView

SYNC_RATE_LIMIT = (600, 60)
# Lecteurs des campagnes (services.campaigns_for) : gestion, arbitrage, enqueteurs affectes, MPME ou donneur d'ordre
# proprietaire de l'entite evaluee.
_READERS = ("collecte:manage", "arbitrage:read-all", "collecte:submit", "arbitrage:evaluation-own")
MAX_PHOTO_BYTES = 8 * 1024 * 1024


def campaign_json(campaign: Campaign, auth, detail: bool = False) -> dict:
    data = model_dict(campaign)
    data["entityName"] = campaign.entity.name
    if detail:
        data["questions"] = services.survey_questions()
        data["progress"] = _json(services.campaign_progress(campaign))
        if auth.has("collecte:manage"):
            data["surveyors"] = [
                {"id": str(a.surveyor_id), "fullName": a.surveyor.full_name, "email": a.surveyor.email}
                for a in campaign.assignments.select_related("surveyor")
            ]
    return data


class CampaignInput(serializers.Serializer):
    entity_id = serializers.UUIDField()
    title = serializers.CharField(min_length=5, max_length=220)
    period = serializers.CharField(min_length=4, max_length=16)
    territory = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    polygon = serializers.JSONField()
    chefferies = serializers.ListField(child=serializers.CharField(max_length=120), min_length=1, max_length=50)
    min_households = serializers.IntegerField(min_value=1, default=100)
    min_chefferies = serializers.IntegerField(min_value=1, default=3)
    max_gps_accuracy_m = serializers.DecimalField(max_digits=6, decimal_places=2, min_value=Decimal("1"), default=Decimal("10"))
    min_photos = serializers.IntegerField(min_value=0, max_value=10, default=2)
    supervisor_organization = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")


class StatusInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=["OPEN", "CLOSED"])


class AssignInput(serializers.Serializer):
    surveyor_id = serializers.UUIDField()


class SubmissionInput(serializers.Serializer):
    client_submission_id = serializers.UUIDField()
    campaign_id = serializers.UUIDField()
    household_id = serializers.CharField(min_length=1, max_length=80)
    chefferie = serializers.CharField(max_length=120)
    latitude = serializers.DecimalField(max_digits=9, decimal_places=6, min_value=Decimal("-90"), max_value=Decimal("90"))
    longitude = serializers.DecimalField(max_digits=9, decimal_places=6, min_value=Decimal("-180"), max_value=Decimal("180"))
    gps_accuracy_m = serializers.DecimalField(max_digits=7, decimal_places=2, min_value=Decimal("0"))
    device_captured_at = serializers.DateTimeField()
    answers = serializers.DictField(child=serializers.JSONField())
    photo_ids = serializers.ListField(child=serializers.UUIDField(), max_length=10, default=list)
    photo_hashes = serializers.ListField(child=serializers.RegexField(r"^[0-9a-f]{64}$"), max_length=10, default=list)
    informed_consent = serializers.BooleanField(
        default=False, help_text="Le menage a ete informe de l'objet de l'enquete et consent (obligatoire, MoU ch. 26)."
    )
    content_hash = serializers.RegexField(r"^[0-9a-f]{64}$", required=False)


class SyncInput(serializers.Serializer):
    submissions = serializers.ListField(child=SubmissionInput(), min_length=1, max_length=services.MAX_SYNC_BATCH)


class CampaignListView(ApiView):
    required_permission = {"GET": _READERS, "POST": "collecte:manage"}

    @api_doc(
        tag=s.TAG_COLLECTE,
        operation_id="collecteCampaignsList",
        summary="Lister les campagnes IAC",
        description=(
            "Toutes pour `collecte:manage` ou `arbitrage:read-all` ; pour un enqueteur (`collecte:submit`), les campagnes "
            "auxquelles il est affecte."
        ),
        responses={200: envelope(s.CampaignSchema, many=True)},
    )
    def get(self, request):
        return Response({"data": [campaign_json(c, self.auth) for c in services.campaigns_for(self.auth)]})

    @api_doc(
        tag=s.TAG_COLLECTE,
        operation_id="collecteCampaignsCreate",
        summary="Creer une campagne IAC",
        description=(
            "Permission `collecte:manage`. La campagne porte sur la concession d'un donneur d'ordre ; `polygon` doit etre "
            "un polygone GeoJSON valide. Creee au statut DRAFT."
        ),
        request=CampaignInput,
        responses={201: OpenApiResponse(envelope(s.CampaignDetail), description="Campagne creee.")},
        errors_=(404,),
    )
    def post(self, request):
        data = validate(CampaignInput, request.data)
        return Response({"data": campaign_json(services.create_campaign(self.auth, data), self.auth, detail=True)}, status=201)


class CampaignDetailView(ApiView):
    required_permission = _READERS  # filtre objet : services.campaigns_for

    @api_doc(
        tag=s.TAG_COLLECTE,
        operation_id="collecteCampaignsRetrieve",
        summary="Detail d'une campagne",
        description="Questions du formulaire menage, avancement du quorum et du sondage USSD, enqueteurs (gestionnaires).",
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la campagne.")],
        responses={200: envelope(s.CampaignDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": campaign_json(services.get_campaign_for(self.auth, id), self.auth, detail=True)})


class CampaignStatusView(ApiView):
    required_permission = "collecte:manage"

    @api_doc(
        tag=s.TAG_COLLECTE,
        operation_id="collecteCampaignsSetStatus",
        summary="Ouvrir ou clore une campagne",
        description="Permission `collecte:manage`. Transitions DRAFT -> OPEN -> CLOSED ; toute autre transition repond 409.",
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la campagne.")],
        request=StatusInput,
        responses={200: envelope(s.CampaignSchema)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(StatusInput, request.data)
        return Response({"data": campaign_json(services.set_campaign_status(self.auth, id, data["status"]), self.auth)})


class CampaignSurveyorView(ApiView):
    required_permission = "collecte:manage"

    @api_doc(
        tag=s.TAG_COLLECTE,
        operation_id="collecteCampaignsAssignSurveyor",
        summary="Affecter un enqueteur a une campagne",
        description="Permission `collecte:manage`. Le compte doit avoir le role FIELD_SURVEYOR (sinon 400) ; 409 s'il est deja affecte.",
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la campagne.")],
        request=AssignInput,
        responses={201: OpenApiResponse(envelope(s.SurveyorAssignmentSchema), description="Enqueteur affecte.")},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(AssignInput, request.data)
        assignment = services.assign_surveyor(self.auth, id, data["surveyor_id"])
        return Response({"data": model_dict(assignment)}, status=201)


class CampaignIacView(ApiView):
    required_permission = ("collecte:manage", "arbitrage:decide")

    @api_doc(
        tag=s.TAG_COLLECTE,
        operation_id="collecteCampaignsComputeIac",
        summary="Calculer l'evaluation IAC de la campagne",
        description=(
            "`collecte:manage` ou `arbitrage:decide`. Agrege les formulaires acceptes et le sondage USSD en une evaluation "
            "IAC soumise. 409 si la campagne n'est pas close, si le quorum n'est pas atteint ou si l'IAC a deja ete calcule. "
            "Aucun corps."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la campagne.")],
        request=None,
        responses={201: OpenApiResponse(envelope(EvaluationDetail), description="Evaluation IAC creee.")},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        return Response({"data": evaluation_json(services.compute_iac(self.auth, id), detail=True)}, status=201)


class PhotoUploadView(ApiView):
    required_permission = "collecte:submit"
    # Une synchronisation apres une journee hors ligne envoie des centaines de photos.
    authenticated_rate_limit = SYNC_RATE_LIMIT

    @api_doc(
        tag=s.TAG_COLLECTE,
        operation_id="collectePhotosUpload",
        summary="Televerser une photo de terrain",
        description=(
            "Permission `collecte:submit`. Multipart, champ `file` : JPEG ou PNG, 8 Mo au plus. L'image est reencodee "
            "(neutralisation) puis chiffree ; l'empreinte du fichier recu est renvoyee pour etre rattachee au formulaire."
        ),
        request={"multipart/form-data": s.PhotoUploadForm},
        responses={201: OpenApiResponse(envelope(s.PhotoUploadResult), description="Photo enregistree.")},
        errors_=(400,),
    )
    def post(self, request):
        file = request.FILES.get("file")
        if not file:
            raise ValidationError("Fichier manquant (champ « file »).")
        if file.size > MAX_PHOTO_BYTES:
            raise ValidationError("Photo trop volumineuse (8 Mo maximum).")
        photo = services.upload_photo(self.auth, file.read(), file.name)
        return Response({"data": {"id": str(photo.id), "originalSha256": photo.original_sha256}}, status=201)


class SyncView(ApiView):
    required_permission = "collecte:submit"
    authenticated_rate_limit = SYNC_RATE_LIMIT

    @api_doc(
        tag=s.TAG_COLLECTE,
        operation_id="collecteSync",
        summary="Synchroniser des formulaires menages (hors ligne)",
        description=(
            "Permission `collecte:submit`. Lot de formulaires saisis hors ligne par l'application des brigades. Chaque "
            "formulaire est controle (perimetre GPS, precision, horloge, photos, empreintes) et accepte ou rejete avec "
            "motifs ; un renvoi du meme `clientSubmissionId` est idempotent (`alreadyReceived`)."
        ),
        request=SyncInput,
        responses={200: envelope(s.SyncResult, many=True)},
        errors_=(403, 404, 409),
    )
    def post(self, request):
        data = validate(SyncInput, request.data)
        return Response({"data": services.sync_submissions(self.auth, data["submissions"])})
