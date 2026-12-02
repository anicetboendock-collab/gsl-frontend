"""
Routes /api/v1 des pages publiques Elle Fournit (note GCL-SITE-2026-11-EF, chapitres 1 et 6).

Public :
  POST /elle-fournit/demandes             « Je deviens partenaire » (kind PARTENAIRE) ou « Je suis acheteur » (ACHETEUR)
  POST /elle-fournit/canal/visite         compteur agrege d'une visite arrivee par ?canal= (QR code de l'affiche : AFF)
Session :
  POST /elle-fournit/canal/rattacher      canal d'arrivee rattache au compte de la candidate (premier canal conserve)
Administration (`elle-fournit:partners`, ADMIN) :
  GET   /admin/elle-fournit/demandes[.csv]      liste filtree (type, statut) et export CSV (formules neutralisees)
  PATCH /admin/elle-fournit/demandes/<id>       statut (annexe C.5), notes, convention signee, supports valides
  GET   /admin/elle-fournit/canaux              statistiques par canal
"""

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from contact.inputs import ConsentField, PhoneField, PlainTextField, StrictSerializer, optional_phone, text
from contact.services import guard_public_submission
from core.internal_access import InternalApiView
from core.openapi import api_doc, doc_serializer, envelope
from core.permissions import AUTHENTICATED
from core.validators import LowerEmailField, validate
from core.views import ApiView
from elle_fournit import partenariats_services as services
from elle_fournit.partenariats import ElleFournitCanalPage, PartnerRequestKind, PartnerRequestStatus

TAG_PUBLIC = "Elle Fournit (pages publiques)"
TAG_ADMIN = "Elle Fournit (partenaires et acheteurs)"
PARTNERS_PERMISSION = "elle-fournit:partners"

PROTECTION = (
    "Public. Preuve de travail `altcha` exigee (defi : GET /anti-robot/defi) ; 5 envois / 10 min / IP sur la route et "
    "20 envois / heure / IP tous formulaires publics confondus. `consent` doit valoir `true`. Champ piege `website` : "
    "s'il est rempli, la reponse est identique mais rien n'est enregistre ni envoye. Texte brut uniquement."
)

# --- Entrees ------------------------------------------------------------------------------------------------------------------


class PartnerRequestInput(StrictSerializer):
    kind = serializers.ChoiceField(choices=PartnerRequestKind.values)
    organization = text(200)
    sector = text(120)
    organization_type = serializers.ChoiceField(choices=list(services.ORGANIZATION_TYPES))
    contact_name = text(120)
    contact_function = text(120)
    phone = PhoneField()
    whatsapp = optional_phone()
    email = LowerEmailField()
    formula = serializers.ChoiceField(choices=list(services.FORMULAS), required=False, allow_blank=True, default="")
    activity = serializers.ChoiceField(choices=list(services.ACTIVITIES), required=False, allow_blank=True, default="")
    message = text(3000, required=False)
    lang = serializers.ChoiceField(choices=list(services.LANGS), required=False, default="fr")
    canal = serializers.CharField(required=False, allow_blank=True, max_length=16, default="")
    consent = ConsentField()
    altcha = serializers.CharField(required=False, allow_blank=True, max_length=2000)
    website = serializers.CharField(required=False, allow_blank=True, max_length=200)


class CanalVisitInput(StrictSerializer):
    canal = serializers.CharField(max_length=16)
    page = serializers.ChoiceField(choices=ElleFournitCanalPage.values)


class CanalAttachInput(StrictSerializer):
    canal = serializers.CharField(max_length=16)


class PartnerRequestUpdateInput(StrictSerializer):
    status = serializers.ChoiceField(choices=PartnerRequestStatus.values, required=False)
    admin_notes = PlainTextField(max_length=5000, required=False, allow_blank=True)
    convention_signed_on = serializers.DateField(required=False, allow_null=True)
    convention_reference = PlainTextField(max_length=120, required=False, allow_blank=True)
    supports_validated = serializers.BooleanField(required=False)
    public_name = PlainTextField(max_length=200, required=False, allow_blank=True)


# --- Documentation des reponses -----------------------------------------------------------------------------------------------

Receipt = doc_serializer("ElleFournitPartnerReceipt", {"reference": serializers.CharField()})
CanalAck = doc_serializer("ElleFournitCanalAck", {"canal": serializers.CharField(), "known": serializers.BooleanField(required=False)})
PartnerRequestSchema = doc_serializer(
    "ElleFournitPartnerRequest",
    {
        "id": serializers.UUIDField(),
        "reference": serializers.CharField(),
        "kind": serializers.ChoiceField(choices=PartnerRequestKind.values),
        "status": serializers.ChoiceField(choices=PartnerRequestStatus.values),
        "organization": serializers.CharField(),
        "sector": serializers.CharField(),
        "organizationType": serializers.CharField(),
        "contactName": serializers.CharField(),
        "contactFunction": serializers.CharField(),
        "phone": serializers.CharField(),
        "whatsapp": serializers.CharField(),
        "email": serializers.CharField(),
        "formula": serializers.CharField(),
        "activity": serializers.CharField(),
        "message": serializers.CharField(),
        "lang": serializers.CharField(),
        "canal": serializers.CharField(),
        "adminNotes": serializers.CharField(),
        "conventionSignedOn": serializers.DateField(allow_null=True),
        "conventionReference": serializers.CharField(),
        "supportsValidated": serializers.BooleanField(),
        "supportsValidatedAt": serializers.DateTimeField(allow_null=True),
        "publicName": serializers.CharField(),
        "hasLogo": serializers.BooleanField(),
        "logoPublishable": serializers.BooleanField(help_text="Convention signée (statut et date), supports validés et logo joint."),
        "createdAt": serializers.DateTimeField(),
        "statusChangedAt": serializers.DateTimeField(allow_null=True),
    },
)
CanalStat = doc_serializer(
    "ElleFournitCanalStat",
    {
        "canal": serializers.CharField(),
        "label": serializers.CharField(),
        "known": serializers.BooleanField(),
        "visits": serializers.IntegerField(),
        "visitsByPage": serializers.DictField(child=serializers.IntegerField()),
        "candidates": serializers.IntegerField(help_text="Comptes rattachés au canal à l'ouverture du formulaire de candidature."),
        "submittedApplications": serializers.IntegerField(),
        "partnerRequests": serializers.IntegerField(),
        "buyerRequests": serializers.IntegerField(),
    },
)
FILTERS = [
    OpenApiParameter("kind", OpenApiTypes.STR, enum=PartnerRequestKind.values, description="PARTENAIRE ou ACHETEUR."),
    OpenApiParameter("status", OpenApiTypes.STR, enum=PartnerRequestStatus.values, description="Statut (annexe C.5)."),
]
ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de la demande.")

# --- Public ---------------------------------------------------------------------------------------------------------------------


class PartnerRequestCreateView(ApiView):
    public = True
    anonymous_rate_limit = (5, 600)

    @api_doc(
        tag=TAG_PUBLIC,
        operation_id="elleFournitPartnerRequestCreate",
        summary="Envoyer une demande partenaire ou acheteur",
        description=(
            "Formulaire « Je deviens partenaire » (`kind` PARTENAIRE : `formula` obligatoire, `activity` si ACTIVITE) ou "
            "« Je suis acheteur, je veux participer » (ACHETEUR : entreprise privée ou publique, sans formule). Alerte à "
            "l'équipe Elle Fournit et accusé de réception dans la langue `lang`. " + PROTECTION
        ),
        request=PartnerRequestInput,
        responses={201: OpenApiResponse(envelope(Receipt), description="Demande enregistrée.")},
    )
    def post(self, request):
        data = validate(PartnerRequestInput, request.data)
        if not guard_public_submission(data):
            return Response({"data": {"reference": services.fake_reference()}}, status=201)
        created = services.submit_request(data)
        return Response({"data": {"reference": created.reference}}, status=201)


class CanalVisitView(ApiView):
    public = True
    anonymous_rate_limit = (30, 600)

    @api_doc(
        tag=TAG_PUBLIC,
        operation_id="elleFournitCanalVisit",
        summary="Compter une visite arrivée par un canal",
        description=(
            "Public, 30 appels / 10 min / IP. Compteur agrégé par canal, page et jour (heure de Kinshasa), sans donnée "
            "personnelle. Canal : 1 à 16 lettres, chiffres, « - » ou « _ » (mis en majuscules)."
        ),
        request=CanalVisitInput,
        responses={201: envelope(CanalAck)},
    )
    def post(self, request):
        data = validate(CanalVisitInput, request.data)
        return Response({"data": services.record_visit(data["canal"], data["page"])}, status=201)


class CanalAttachView(ApiView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=TAG_PUBLIC,
        operation_id="elleFournitCanalAttach",
        summary="Rattacher le canal d'arrivée à mon compte",
        description="Session. Campagne 2027 ; le premier canal enregistré est conservé (réponse : canal retenu).",
        request=CanalAttachInput,
        responses={200: envelope(CanalAck)},
    )
    def post(self, request):
        data = validate(CanalAttachInput, request.data)
        return Response({"data": services.attach_canal(self.auth.user_id, data["canal"])})


# --- Administration -----------------------------------------------------------------------------------------------------------


class AdminView(InternalApiView):
    required_permission = PARTNERS_PERMISSION


class AdminRequestListView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="elleFournitPartnerRequestsList",
        summary="Lister les demandes partenaires et acheteurs",
        description=f"`{PARTNERS_PERMISSION}`. 500 demandes au plus, les plus récentes d'abord.",
        parameters=FILTERS,
        responses={200: envelope(PartnerRequestSchema, many=True)},
    )
    def get(self, request):
        q = request.query_params
        return Response({"data": [services.request_json(r) for r in services.list_requests(q.get("kind"), q.get("status"))[:500]]})


class AdminRequestExportView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="elleFournitPartnerRequestsExport",
        summary="Exporter les demandes (CSV)",
        description=f"`{PARTNERS_PERMISSION}`. Mêmes filtres ; « ; », UTF-8 avec BOM, formules neutralisées. Journalisé.",
        parameters=FILTERS,
        responses={(200, "text/csv"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier CSV.")},
    )
    def get(self, request):
        q = request.query_params
        content = services.requests_csv(q.get("kind"), q.get("status"), self.auth.user_id)
        response = HttpResponse(content, content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = 'attachment; filename="elle-fournit-demandes.csv"'
        response["Cache-Control"] = "no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response


class AdminRequestDetailView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="elleFournitPartnerRequestUpdate",
        summary="Mettre à jour le suivi d'une demande",
        description=(
            f"`{PARTNERS_PERMISSION}`. Statut (annexe C.5), notes internes, date et référence de la convention, case « supports "
            "validés », nom public. « Convention signée » exige la date de signature ; « supports validés » exige une "
            "convention signée. Journalisé."
        ),
        parameters=[ID],
        request=PartnerRequestUpdateInput,
        responses={200: envelope(PartnerRequestSchema)},
        errors_=(404,),
    )
    def patch(self, request, id):
        data = validate(PartnerRequestUpdateInput, request.data)
        return Response({"data": services.request_json(services.update_request(id, data, self.auth.user_id))})


class AdminCanalStatsView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="elleFournitCanalStats",
        summary="Statistiques par canal d'accès",
        description=(
            f"`{PARTNERS_PERMISSION}`. Par canal (AFF : affiche) : visites par page, candidates rattachées, candidatures "
            "validées, demandes partenaires et acheteurs."
        ),
        responses={200: envelope(CanalStat, many=True)},
    )
    def get(self, request):
        return Response({"data": services.canal_stats()})
