"""
Routes /api/v1/doleances : signalements du Barometre citoyen de l'acceptabilite (note GCL-SITE-2026-11-BAR ; formulaire
public « Faire entendre votre voix »). Depot public, suivi par code, traitement par l'entreprise concernee et par le
Programme. Adresse d'API inchangee (application des brigades).
"""
from django.conf import settings
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.altcha import verify_solution
from core.errors import PayloadTooLargeError, UnauthorizedError
from core.openapi import api_doc, envelope
from core.permissions import PUBLIC, AllowAny, IsAuthenticated
from core.serialization import model_dict
from core.validators import validate
from core.views import ApiView
from doleances import schemas as s
from doleances import services
from doleances.models import LEGACY_CATEGORIES, Grievance, GrievanceCategory, GrievanceStatus

PUBLIC_SUBMIT_LIMIT = (5, 600)
PUBLIC_READ_LIMIT = (60, 60)
# Perimetre de lecture (services.visible_to) : toutes, celles de ses concessions, celles deposees par la brigade.
_READERS = ("grievance:manage-all", "grievance:manage-own", "grievance:submit")


def _carries_token(request) -> bool:
    return bool(request.COOKIES.get(settings.ACCESS_TOKEN_COOKIE_NAME)) or request.META.get("HTTP_AUTHORIZATION", "").startswith("Bearer ")


def grievance_json(g: Grievance) -> dict:
    data = model_dict(g, exclude=("contact_encrypted", "submitted_by", "handled_by", "photo"))
    data["entityName"] = g.entity_label
    data["hasContact"] = bool(g.contact_encrypted)
    data["hasPhoto"] = g.photo_id is not None
    return data


def public_json(g: Grievance) -> dict:
    """Ce que le citoyen voit avec son code : jamais la description ni le contact."""
    return {
        "trackingCode": g.tracking_code,
        "entityName": g.entity_label,
        "category": g.category,
        "status": g.status,
        "response": g.response,
        "createdAt": model_dict(g, only=("created_at",))["created_at"],
        "acknowledgedAt": model_dict(g, only=("acknowledged_at",))["acknowledged_at"],
        "closedAt": model_dict(g, only=("closed_at",))["closed_at"],
    }


class CategoryField(serializers.ChoiceField):
    """Les anciens codes (EAU, NUISANCES, INFRASTRUCTURES) restent acceptes : depots en attente dans l'application."""

    def to_internal_value(self, data):
        return super().to_internal_value(LEGACY_CATEGORIES.get(data, data) if isinstance(data, str) else data)


class SubmitInput(serializers.Serializer):
    entity_id = serializers.UUIDField(
        required=False, allow_null=True, help_text="Entreprise ou site de la liste (GET /doleances/concessions)."
    )
    other_entity = serializers.CharField(
        max_length=200, required=False, allow_blank=True, help_text="« Autre entreprise ou site » : nom libre, si `entityId` est absent."
    )
    chefferie = serializers.CharField(
        min_length=2, max_length=200, help_text="Province, ville ou territoire, commune, quartier, chefferie ou village."
    )
    category = CategoryField(choices=GrievanceCategory.values)
    description = serializers.CharField(min_length=20, max_length=3000)
    contact = serializers.CharField(max_length=120, required=False, allow_blank=True)
    altcha = serializers.CharField(required=False, allow_blank=True)
    client_grievance_id = serializers.UUIDField(required=False)


class SubmitForm(SubmitInput):
    """Documentation du multipart (memes regles que le JSON, plus la photo)."""

    photo = serializers.FileField(required=False, help_text="Photo (JPEG, PNG) ou PDF, 10 Mo au plus.")


class HandleInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=[s for s in GrievanceStatus.values if s != GrievanceStatus.RECEIVED])
    response = serializers.CharField(max_length=3000, required=False, allow_blank=True, default="")


class GrievanceListView(ApiView):
    """GET : liste selon le perimetre (authentifie). POST : depot public, ou depot par une brigade authentifiee."""

    anonymous_rate_limit = PUBLIC_SUBMIT_LIMIT
    required_permission = {"GET": _READERS, "POST": PUBLIC}

    def get_permissions(self):
        if self.request.method == "POST":
            return [AllowAny()]
        return [IsAuthenticated()]

    @api_doc(
        tag=s.TAG_GRIEVANCES,
        operation_id="doleancesList",
        summary="Lister les signalements",
        description=(
            "Perimetre : toutes (`grievance:manage-all`), celles des concessions de l'appelant (`grievance:manage-own`) ou "
            "celles deposees par la brigade (`grievance:submit`) ; 403 sinon. 500 resultats au plus, les plus recents d'abord."
        ),
        parameters=[
            OpenApiParameter("status", str, enum=GrievanceStatus.values, description="Filtre par statut."),
            OpenApiParameter("entityId", OpenApiTypes.UUID, description="Filtre par concession."),
        ],
        responses={200: envelope(s.GrievanceSchema, many=True)},
        errors_=(403,),
    )
    def get(self, request):
        qs = services.visible_to(self.auth)
        if request.query_params.get("status"):
            qs = qs.filter(status=request.query_params["status"])
        if request.query_params.get("entityId"):
            qs = qs.filter(entity_id=services.parse_uuid(request.query_params["entityId"]))
        return Response({"data": [grievance_json(g) for g in qs[:500]]})

    @api_doc(
        tag=s.TAG_GRIEVANCES,
        operation_id="doleancesSubmit",
        summary="Deposer un signalement (Faire entendre votre voix)",
        description=(
            "Depot public et anonyme (canal WEB) : preuve de travail `altcha` exigee lorsque la protection est active "
            "(defi : GET /anti-robot/defi). Une brigade authentifiee (`grievance:submit`) depose sans `altcha` (canal APP). "
            "Entreprise ou site : `entityId` (liste GET /doleances/concessions) ou, a defaut, `otherEntity` (nom libre). "
            "Photo facultative `photo` en multipart : JPEG, PNG ou PDF, 10 Mo au plus, verifiee, neutralisee, chiffree et "
            "analysee par l'antivirus. Les anciens codes de categorie EAU, NUISANCES et INFRASTRUCTURES sont convertis. "
            "Le contact eventuel est chiffre et n'est jamais expose. Public ; 5 depots / 10 min / IP."
        ),
        request={"application/json": SubmitInput, "multipart/form-data": SubmitForm},
        responses={201: OpenApiResponse(envelope(s.GrievanceReceipt), description="Signalement enregistre ; conserver le code de suivi.")},
        errors_=(404, 409, 413),
    )
    def post(self, request):
        try:
            content_length = int(request.META.get("CONTENT_LENGTH") or 0)
        except ValueError:
            content_length = 0
        if content_length > services.photo_max_bytes() + 64 * 1024:
            raise PayloadTooLargeError("Photo trop volumineuse (10 Mo au plus).")
        upload = request.FILES.get("photo")
        body = {key: request.data.get(key) for key in request.data if key != "photo"}
        data = validate(SubmitInput, body)
        if not self.auth and _carries_token(request):
            # Session expiree : 401 pour que le client renouvelle son jeton, plutot qu'un depot anonyme.
            raise UnauthorizedError("Session expiree.")
        surveyor = self.auth if self.auth and self.auth.has("grievance:submit") else None
        if not surveyor:
            verify_solution(data.get("altcha"))
        if upload is not None and upload.size > services.photo_max_bytes():
            raise PayloadTooLargeError("Photo trop volumineuse (10 Mo au plus).")
        grievance = services.submit(
            data, surveyor, upload.read() if upload is not None else None, upload.name if upload is not None else ""
        )
        return Response({"data": {"trackingCode": grievance.tracking_code, "status": grievance.status}}, status=201)


class ConcessionListView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_READ_LIMIT

    @api_doc(
        tag=s.TAG_GRIEVANCES,
        operation_id="doleancesConcessions",
        summary="Lister les entreprises et sites",
        description=(
            "Concessions et donneurs d'ordre enregistres, proposes dans le champ « Entreprise ou site concerne » du formulaire "
            "public (une entreprise hors liste se saisit dans `otherEntity`). Public ; 60 requetes/min/IP."
        ),
        responses={200: envelope(s.Concession, many=True)},
    )
    def get(self, request):
        return Response({"data": [{"id": str(e.id), "name": e.name, "territory": e.territory} for e in services.concessions()]})


class TrackView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_READ_LIMIT

    @api_doc(
        tag=s.TAG_GRIEVANCES,
        operation_id="doleancesTrack",
        summary="Suivre un dossier par son code",
        description="Public ; 60 requetes/min/IP. N'expose ni la description ni le contact.",
        parameters=[
            OpenApiParameter("code", str, OpenApiParameter.PATH, description="Code de suivi, ex. `DOL-ABCD-EFGH` (insensible a la casse).")
        ],
        responses={200: envelope(s.GrievancePublic)},
        errors_=(404,),
    )
    def get(self, request, code):
        return Response({"data": public_json(services.track(code))})


class HandleView(ApiView):
    required_permission = ("grievance:manage-all", "grievance:manage-own")  # perimetre : services.visible_to

    @api_doc(
        tag=s.TAG_GRIEVANCES,
        operation_id="doleancesHandle",
        summary="Traiter un signalement",
        description=(
            "`grievance:manage-all` ou `grievance:manage-own` (concessions de l'appelant). Transitions : RECEIVED -> "
            "ACKNOWLEDGED | RESOLVED | REJECTED ; ACKNOWLEDGED -> IN_PROGRESS | RESOLVED | REJECTED ; IN_PROGRESS -> "
            "RESOLVED | REJECTED (409 sinon). Clore exige une reponse motivee (10 caracteres au moins)."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID du signalement.")],
        request=HandleInput,
        responses={200: envelope(s.GrievanceSchema)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(HandleInput, request.data)
        return Response({"data": grievance_json(services.handle(self.auth, id, data["status"], data["response"]))})


class StatisticsView(ApiView):
    required_permission = _READERS  # perimetre : services.visible_to

    @api_doc(
        tag=s.TAG_GRIEVANCES,
        operation_id="doleancesStatistics",
        summary="Indicateurs de traitement des signalements",
        description="Meme perimetre que la liste. Utile a la notation du critere IAC AC5.1.",
        parameters=[OpenApiParameter("entityId", OpenApiTypes.UUID, description="Restreint a une concession.")],
        responses={200: envelope(s.GrievanceStatistics)},
        errors_=(403,),
    )
    def get(self, request):
        entity_id = request.query_params.get("entityId")
        return Response({"data": services.statistics(self.auth, services.parse_uuid(entity_id) if entity_id else None)})


class PhotoView(ApiView):
    required_permission = "grievance:manage-all"

    @api_doc(
        tag=s.TAG_GRIEVANCES,
        operation_id="doleancesPhoto",
        summary="Telecharger la photo d'un signalement",
        description=(
            "`grievance:manage-all` (Programme) seulement : la photo n'est jamais transmise a l'entreprise visee. Fichier "
            "dechiffre ; 409 tant que l'analyse antivirale n'est pas terminee. Journalise."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID du signalement.")],
        responses={(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Photo jointe.")},
        errors_=(403, 404, 409),
    )
    def get(self, request, id):
        from urllib.parse import quote

        content, document = services.photo(self.auth, id)
        response = HttpResponse(content, content_type=document.mime_type)
        name = document.original_name
        response["Content-Disposition"] = f"attachment; filename=\"{quote(name, safe='-_.!~*()')}\"; filename*=UTF-8''{quote(name, safe='')}"
        response["Cache-Control"] = "no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response
