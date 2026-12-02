"""
Callback de l'agregateur USSD et simulateur local.

Le callback recoit un formulaire (application/x-www-form-urlencoded) et repond
en texte brut « CON … » / « END … », comme l'attendent les agregateurs.
"""
import time
from urllib.parse import parse_qs

from django.conf import settings
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiExample, OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.parsers import FormParser
from rest_framework.response import Response

from core.errors import NotFoundError
from core.openapi import api_doc, envelope
from core.validators import validate
from core.views import ApiView
from ussd import schemas as s
from ussd import services

CALLBACK_LIMIT = (600, 60)


class UssdCallbackView(ApiView):
    public = True
    anonymous_rate_limit = CALLBACK_LIMIT
    parser_classes = [FormParser]

    @api_doc(
        tag=s.TAG_USSD,
        operation_id="ussdCallback",
        summary="Callback de l'agregateur USSD (*404#)",
        description=(
            "Appele par l'agregateur a chaque etape d'une session USSD. Corps `application/x-www-form-urlencoded`, "
            "signe : `X-Ussd-Signature` = HMAC-SHA256 hexadecimal, avec le secret partage, de `<X-Ussd-Timestamp>.<corps brut>` ; "
            "horodatage Unix en secondes, tolerance de derive limitee. Reponse en texte brut : `CON <menu>` pour "
            "continuer la session, `END <message>` pour la terminer. Public (authentifie par signature) ; "
            "600 requetes/min/IP."
        ),
        parameters=[
            OpenApiParameter(
                "X-Ussd-Timestamp", str, OpenApiParameter.HEADER, required=True, description="Horodatage Unix (secondes) de la requete."
            ),
            OpenApiParameter(
                "X-Ussd-Signature",
                str,
                OpenApiParameter.HEADER,
                required=True,
                description="HMAC-SHA256 hexadecimal de `<timestamp>.<corps brut>` avec le secret partage de l'agregateur.",
            ),
        ],
        request={"application/x-www-form-urlencoded": s.UssdCallbackForm},
        responses={
            (200, "text/plain"): OpenApiResponse(
                OpenApiTypes.STR,
                description="Ecran USSD : `CON ...` (attend une saisie) ou `END ...` (fin de session).",
                examples=[OpenApiExample("Menu", value="CON Globalement, la presence de l'entreprise...\n1. Favorable\n2. Defavorable")],
            ),
        },
        errors_=(401,),
    )
    def post(self, request):
        body = request.body
        services.verify_signature(request.headers.get("X-Ussd-Timestamp"), request.headers.get("X-Ussd-Signature"), body)
        form = {k: v[0] for k, v in parse_qs(body.decode("utf-8"), keep_blank_values=True).items()}
        reply = services.handle(form.get("sessionId", ""), form.get("phoneNumber", ""), form.get("serviceCode", ""), form.get("text", ""))
        return HttpResponse(reply, content_type="text/plain; charset=utf-8")


class SimulatorInput(serializers.Serializer):
    session_id = serializers.CharField(max_length=120)
    phone_number = serializers.CharField(max_length=20)
    service_code = serializers.CharField(max_length=16, default="*404#")
    text = serializers.CharField(max_length=200, allow_blank=True, default="")


class UssdSimulatorView(ApiView):
    """Rejoue le parcours d'un menage sans agregateur (demonstration, recette). Desactive en production."""

    required_permission = "collecte:manage"

    @api_doc(
        tag=s.TAG_USSD,
        operation_id="ussdSimulator",
        summary="Simuler une session USSD",
        description=(
            "Rejoue le parcours d'un menage sans agregateur (demonstration, recette). Permission `collecte:manage`. "
            "Repond 404 lorsque le simulateur est desactive (production)."
        ),
        request=SimulatorInput,
        responses={200: envelope(s.UssdSimulatorReply)},
        errors_=(404,),
    )
    def post(self, request):
        if not settings.USSD_SIMULATOR_ENABLED:
            raise NotFoundError("Simulateur desactive.")
        data = validate(SimulatorInput, request.data)
        reply = services.handle(data["session_id"], data["phone_number"], data["service_code"], data["text"])
        return Response({"data": {"reply": reply, "timestamp": int(time.time())}})
