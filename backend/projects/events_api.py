"""
Routes /api/v1/evenements (agenda public, fiche B10) et /api/v1/admin/evenements (event:manage).
"""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.openapi import api_doc, doc_serializer, envelope, model_schema
from core.validators import validate
from core.views import ApiView
from projects import events as services
from projects.models import Event

TAG_EVENTS = "Agenda des evenements"
PUBLIC_READ_LIMIT = (120, 60)

PublicSpeaker = doc_serializer(
    "PublicEventSpeaker",
    {"name": serializers.CharField(), "role": serializers.CharField()},
    "Intervenant confirme (les intervenants non confirmes ne sont jamais publies).",
)
PublicEvent = doc_serializer(
    "PublicEvent",
    {
        "id": serializers.UUIDField(),
        "name": serializers.CharField(),
        "type": serializers.ChoiceField(choices=list(services.EVENT_TYPES)),
        "location": serializers.CharField(allow_null=True),
        "city": serializers.CharField(),
        "start_date": serializers.DateTimeField(),
        "end_date": serializers.DateTimeField(allow_null=True),
        "description": serializers.CharField(allow_null=True),
        "programme": serializers.CharField(),
        "audiences": serializers.ListField(child=serializers.ChoiceField(choices=list(services.AUDIENCES))),
        "audience_label": serializers.CharField(help_text="Colonne « Public » de l'agenda."),
        "speakers": PublicSpeaker(many=True),
        "report": serializers.CharField(help_text="Compte rendu, publie uniquement une fois l'evenement passe."),
        "is_past": serializers.BooleanField(),
    },
    "Evenement publie de l'agenda (aucun chiffre de participation).",
)
PublicEventList = doc_serializer(
    "PublicEventList",
    {
        "events": PublicEvent(many=True),
        "cities": serializers.ListField(child=serializers.CharField(), help_text="Villes proposees au filtre."),
    },
    "Agenda public : evenements de la periode demandee et villes disponibles pour le filtre.",
)
EventSchema = model_schema(Event, "Event", doc="Evenement du Programme (vue d'administration).")


class SpeakerInput(serializers.Serializer):
    name = serializers.CharField(min_length=2, max_length=200)
    role = serializers.CharField(max_length=200, required=False, allow_blank=True)
    confirmed = serializers.BooleanField(default=False)


class EventInput(serializers.Serializer):
    name = serializers.CharField(min_length=3, max_length=200)
    type = serializers.ChoiceField(choices=list(services.EVENT_TYPES))
    location = serializers.CharField(max_length=255, required=False, allow_blank=True, allow_null=True)
    city = serializers.CharField(max_length=120, required=False, allow_blank=True)
    start_date = serializers.DateTimeField(required=False, allow_null=True)
    end_date = serializers.DateTimeField(required=False, allow_null=True)
    description = serializers.CharField(max_length=5000, required=False, allow_blank=True, allow_null=True)
    programme = serializers.CharField(max_length=10000, required=False, allow_blank=True)
    audiences = serializers.ListField(child=serializers.ChoiceField(choices=list(services.AUDIENCES)), required=False)
    audience_label = serializers.CharField(max_length=200, required=False, allow_blank=True)
    speakers = SpeakerInput(many=True, required=False)
    report = serializers.CharField(max_length=10000, required=False, allow_blank=True)
    status = serializers.ChoiceField(choices=["PLANNED", "ONGOING", "COMPLETED", "CANCELLED"], required=False)
    is_published = serializers.BooleanField(required=False)


class EventUpdateInput(EventInput):
    """Seuls les champs fournis sont modifies."""

    name = serializers.CharField(min_length=3, max_length=200, required=False)
    type = serializers.ChoiceField(choices=list(services.EVENT_TYPES), required=False)


def _plain(data) -> dict:
    result = dict(data)
    if "speakers" in result:
        result["speakers"] = [dict(s) for s in result["speakers"]]
    return result


class PublicEventListView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_READ_LIMIT

    @api_doc(
        tag=TAG_EVENTS,
        operation_id="evenementsList",
        summary="Agenda public des evenements",
        description=(
            "Public, 120 requetes/min/IP. Evenements publies, dates et non annules. `periode=a-venir` (defaut) ou "
            "`passes` (archives : bascule automatique a la fin de l'evenement). Filtres `public` (ETUDIANTS, PME, "
            "ENTREPRISES) et `ville`. Seuls les intervenants confirmes sont publies ; aucun chiffre de participation."
        ),
        parameters=[
            OpenApiParameter("periode", str, enum=list(services.PERIODS), description="Defaut : a-venir."),
            OpenApiParameter("public", str, enum=list(services.AUDIENCES), description="Public vise."),
            OpenApiParameter("ville", str, description="Ville (insensible a la casse)."),
        ],
        responses={200: envelope(PublicEventList)},
    )
    def get(self, request):
        params = request.query_params
        period = params.get("periode") if params.get("periode") in services.PERIODS else "a-venir"
        data = services.list_public_events(period, params.get("public") or None, params.get("ville") or None)
        return Response({"data": data})


class PublicEventDetailView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_READ_LIMIT

    @api_doc(
        tag=TAG_EVENTS,
        operation_id="evenementsRetrieve",
        summary="Fiche publique d'un evenement",
        description="Public, 120 requetes/min/IP. 404 pour un evenement non publie, non date ou annule.",
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'evenement.")],
        responses={200: envelope(PublicEvent)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.get_public_event(id)})


class AdminEventListView(ApiView):
    required_permission = "event:manage"

    @api_doc(
        tag=TAG_EVENTS,
        operation_id="adminEvenementsList",
        summary="Lister tous les evenements (administration)",
        description="Permission `event:manage`. Tous les evenements, publies ou non.",
        responses={200: envelope(EventSchema, many=True)},
    )
    def get(self, request):
        return Response({"data": services.list_all_events()})

    @api_doc(
        tag=TAG_EVENTS,
        operation_id="adminEvenementsCreate",
        summary="Creer un evenement",
        description=(
            "Permission `event:manage`. Un evenement ne peut etre publie (`isPublished`) que s'il a une date "
            "confirmee (`startDate`). Audit `event.create`."
        ),
        request=EventInput,
        responses={201: OpenApiResponse(envelope(EventSchema), description="Evenement cree.")},
    )
    def post(self, request):
        data = validate(EventInput, request.data)
        return Response({"data": services.create_event(_plain(data), self.auth.user_id)}, status=201)


class AdminEventDetailView(ApiView):
    required_permission = "event:manage"

    @api_doc(
        tag=TAG_EVENTS,
        operation_id="adminEvenementsUpdate",
        summary="Modifier un evenement",
        description="Permission `event:manage`. Seuls les champs fournis sont modifies. Audit `event.update`.",
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'evenement.")],
        request=EventUpdateInput,
        responses={200: envelope(EventSchema)},
        errors_=(404,),
    )
    def patch(self, request, id):
        data = validate(EventUpdateInput, request.data)
        return Response({"data": services.update_event(id, _plain(data), self.auth.user_id)})
