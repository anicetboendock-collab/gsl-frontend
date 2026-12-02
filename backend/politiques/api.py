"""Routes /api/v1/politiques : acceptation des politiques anticorruption et de tolerance zero."""

from rest_framework import serializers
from rest_framework.response import Response

from core.errors import ValidationError
from core.openapi import api_doc, doc_serializer, envelope
from core.permissions import AUTHENTICATED
from core.validators import validate
from core.views import ApiView
from politiques import services

TAG = "Politiques"
S = serializers
Policy = doc_serializer(
    "PolicyItem",
    {
        "code": S.CharField(),
        "version": S.CharField(),
        "title": S.CharField(),
        "href": S.CharField(help_text="PDF public de la politique."),
        "accepted_at": S.DateTimeField(allow_null=True),
    },
)
Status = doc_serializer(
    "PolicyAcceptanceStatus",
    {
        "required": S.BooleanField(help_text="Vrai : l'ecran d'acceptation doit etre presente avant tout tableau de bord."),
        "engagement_text": S.CharField(),
        "policies": Policy(many=True),
    },
)


class PolicyAcceptInput(serializers.Serializer):
    accept = serializers.BooleanField(help_text="Vrai : acceptation des deux politiques et signature de l'acte d'engagement.")
    certify_adult = serializers.BooleanField(help_text="Vrai : l'utilisateur certifie avoir 18 ans revolus.")


class AcceptanceView(ApiView):
    required_permission = AUTHENTICATED  # tout compte accepte les politiques pour lui-meme
    kyu_gate_exempt = True

    @api_doc(
        tag=TAG,
        operation_id="policiesStatus",
        summary="Politiques à accepter",
        description="Authentifie. Etat de l'acceptation des politiques GCL-POL-COR-2026-05 et GCL-POL-ETH-2026-02 par le compte.",
        responses={200: envelope(Status)},
    )
    def get(self, request):
        return Response({"data": services.status(self.auth.user_id)})

    @api_doc(
        tag=TAG,
        operation_id="policiesAccept",
        summary="Accepter les politiques",
        description=(
            "Authentifie. Acceptation horodatee (journal en ajout seul), une ligne par politique. 400 si `accept` ou `certifyAdult` est faux."
        ),
        request=PolicyAcceptInput,
        responses={200: envelope(Status)},
    )
    def post(self, request):
        data = validate(PolicyAcceptInput, request.data)
        if not (data["accept"] and data["certify_adult"]):
            raise ValidationError("Cochez les deux cases pour continuer.")
        services.record(self.auth.user_id, context="LOGIN")
        return Response({"data": services.status(self.auth.user_id)})
