"""Routes /api/v1/signalements : rubrique « Signaler » (RUP) et registre de l'organe competent."""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter
from rest_framework import serializers
from rest_framework.response import Response

from core.internal_access import InternalApiView
from core.openapi import api_doc, doc_serializer, envelope
from core.validators import validate
from doleances import rup
from doleances.models import IdentityMode, ReportCategory, ReportOrgan, ReportStatus

TAG = "Signalements (RUP)"
S = serializers
ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")
# Organes competents (rup.PERMISSION_BY_ORGAN).
_ORGANS = ("rup:ethics", "rup:anticorruption", "rup:incubator")
CODE = OpenApiParameter("code", str, OpenApiParameter.PATH, description="Code de suivi (RUP-XXXX-XXXX).")

Tracking = doc_serializer(
    "RupTracking",
    {
        "tracking_code": S.CharField(),
        "category": S.ChoiceField(choices=ReportCategory.values),
        "organ": S.ChoiceField(choices=ReportOrgan.values),
        "identity_mode": S.ChoiceField(choices=IdentityMode.values),
        "status": S.ChoiceField(choices=ReportStatus.values),
        "created_at": S.DateTimeField(),
        "acknowledge_due_at": S.DateTimeField(help_text="Accuse de reception attendu (48 heures)."),
        "acknowledged_at": S.DateTimeField(allow_null=True),
        "closed_at": S.DateTimeField(allow_null=True),
        "response": S.CharField(help_text="Reponse de l'organe competent a l'auteur."),
    },
)
Line = doc_serializer("RupListeningLine", {"phone": S.CharField(), "phone_href": S.CharField(), "email": S.CharField()})
Submitted = doc_serializer(
    "RupSubmitted",
    {**dict(Tracking._declared_fields), "organ_label": S.CharField(), "listening_line": Line()},
)
RegisterRow = doc_serializer(
    "RupRegisterRow",
    {
        "id": S.UUIDField(),
        **dict(Tracking._declared_fields),
        "origin": S.CharField(),
        "concerns_minor": S.BooleanField(),
        "acknowledgement_overdue": S.BooleanField(),
    },
)
Reporter = doc_serializer(
    "RupReporter",
    {"full_name": S.CharField(allow_null=True), "email": S.CharField(allow_null=True), "pseudonym": S.CharField(allow_null=True)},
)
Detail = doc_serializer(
    "RupReportDetail",
    {
        **dict(RegisterRow._declared_fields),
        "reporter": Reporter(),
        "description": S.CharField(),
        "contact": S.CharField(),
        "notes": S.ListField(child=S.JSONField()),
    },
)
Count = doc_serializer("RupCount", {"value": S.CharField(), "label": S.CharField(required=False), "count": S.IntegerField(allow_null=True)})
Bilan = doc_serializer(
    "RupBilan",
    {
        "year": S.IntegerField(),
        "masked_below": S.IntegerField(),
        "total": S.IntegerField(allow_null=True),
        "by_category": Count(many=True),
        "community_grievances": S.IntegerField(allow_null=True),
        "by_origin": Count(many=True),
        "acknowledged_within_48h": S.IntegerField(allow_null=True),
        "median_acknowledgement_hours": S.FloatField(allow_null=True),
        "median_closing_days": S.FloatField(allow_null=True),
        "closed": S.IntegerField(allow_null=True),
    },
)


class RupSubmitInput(serializers.Serializer):
    category = serializers.ChoiceField(choices=ReportCategory.values)
    identity_mode = serializers.ChoiceField(choices=IdentityMode.values)
    pseudonym = serializers.CharField(max_length=80, required=False, allow_blank=True)
    description = serializers.CharField(min_length=10, max_length=5000)
    contact = serializers.CharField(
        max_length=200, required=False, allow_blank=True, help_text="Facultatif : moyen de vous repondre (pseudonyme ou anonyme)."
    )
    concerns_minor = serializers.BooleanField(required=False, help_text="Un mineur est concerne : les faits sont signales aux autorites.")


class RupHandleInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=[s for s in ReportStatus.values if s != ReportStatus.RECEIVED], required=False)
    response = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    note = serializers.CharField(max_length=10000, required=False, allow_blank=True)


class SubmitView(InternalApiView):
    required_permission = "rup:report"

    @api_doc(
        tag=TAG,
        operation_id="rupSubmit",
        summary="Signaler",
        description=(
            "`rup:report` (tout tableau de bord). Signalement nominatif, sous pseudonyme ou anonyme, transmis au seul organe "
            "competent : harcelement -> Cellule Ethique et Equite ; corruption, prete-nom ou fraude -> Cellule anticorruption ; "
            "retard de paiement, nuisance, qualite, donnees -> Incubateur. Accuse de reception sous 48 heures. Aucun nom dans "
            "le registre (identite et contenu chiffres) ; aucune trace dans le journal general."
        ),
        request=RupSubmitInput,
        responses={201: envelope(Submitted)},
    )
    def post(self, request):
        data = validate(RupSubmitInput, request.data)
        return Response({"data": rup.submit(self.auth, data)}, status=201)


class MineView(InternalApiView):
    required_permission = "rup:report"

    @api_doc(
        tag=TAG,
        operation_id="rupMine",
        summary="Mes signalements",
        description="`rup:report`. Signalements nominatifs ou sous pseudonyme du compte (un signalement anonyme se suit par son code).",
        responses={200: envelope(Tracking, many=True)},
    )
    def get(self, request):
        return Response({"data": rup.mine(self.auth)})


class TrackView(InternalApiView):
    required_permission = "rup:report"

    @api_doc(
        tag=TAG,
        operation_id="rupTrack",
        summary="Suivre un signalement par son code",
        description="`rup:report`. Statut, accuse de reception et reponse ; jamais l'identite ni les notes internes.",
        parameters=[CODE],
        responses={200: envelope(Tracking)},
        errors_=(404,),
    )
    def get(self, request, code):
        return Response({"data": rup.track(code)})


class BilanView(InternalApiView):
    required_permission = "rup:bilan"

    @api_doc(
        tag=TAG,
        operation_id="rupBilan",
        summary="Bilan anonymisé du RUP",
        description=(
            "`rup:bilan` (tous les profils). Bilan annuel par categorie et par origine (doleances citoyennes comprises, origine "
            "« COMMUNAUTES »), delais d'accuse de reception et de traitement ; aucun dossier individuel ; cases de moins de 5 masquees."
        ),
        parameters=[OpenApiParameter("year", int, description="Annee (defaut : annee en cours).")],
        responses={200: envelope(Bilan)},
    )
    def get(self, request):
        year = request.query_params.get("year")
        return Response({"data": rup.bilan(int(year) if year and year.isdigit() else None)})


class RegisterView(InternalApiView):
    required_permission = _ORGANS  # chaque organe ne voit que ses signalements (rup._scope)

    @api_doc(
        tag=TAG,
        operation_id="rupRegister",
        summary="Registre de l'organe compétent",
        description=(
            "`rup:ethics` (ETHICS_CELL), `rup:anticorruption` (ANTICORRUPTION_CELL) ou `rup:incubator` (ADMIN) : chaque organe "
            "ne voit que ses signalements. Double authentification obligatoire pour les cellules. Acces journalise."
        ),
        parameters=[OpenApiParameter("status", str, enum=ReportStatus.values, description="Statut.")],
        responses={200: envelope(RegisterRow, many=True)},
        errors_=(403,),
    )
    def get(self, request):
        return Response({"data": rup.register(self.auth, status=request.query_params.get("status"))})


class RegisterDetailView(InternalApiView):
    required_permission = _ORGANS  # chaque organe ne voit que ses signalements (rup._scope)

    @api_doc(
        tag=TAG,
        operation_id="rupReportRetrieve",
        summary="Signalement (organe compétent)",
        description="Organe competent seulement (404 sinon). Consultation journalisee (qui, quand), sans contenu.",
        parameters=[ID],
        responses={200: envelope(Detail)},
        errors_=(403, 404),
    )
    def get(self, request, id):
        return Response({"data": rup.detail(self.auth, id)})


class HandleView(InternalApiView):
    required_permission = _ORGANS  # chaque organe ne voit que ses signalements (rup._scope)

    @api_doc(
        tag=TAG,
        operation_id="rupReportHandle",
        summary="Traiter un signalement",
        description="Organe competent seulement. Accuse de reception, traitement, cloture motivee, reponse a l'auteur, note interne.",
        parameters=[ID],
        request=RupHandleInput,
        responses={200: envelope(Detail)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(RupHandleInput, request.data)
        return Response({"data": rup.handle(self.auth, id, data)})
