"""
Routes /api/v1 de la page « Carrières et engagement » (note GCL-SITE-2026-11-CAR).

Public (sans compte) :
  POST   /carrieres/candidatures                               candidature (multipart : cv, lettre, resume facultatif)
Équipe de recrutement (`carriere:review`, rôle ADMIN) :
  GET    /admin/carrieres/candidatures?voie=&offre=&statut=&zone=&q=   liste, filtres et référentiels
  GET    /admin/carrieres/candidatures.csv?…                   export CSV (mêmes filtres), journalisé
  GET    /admin/carrieres/candidatures/<id>                    dossier complet, consultation journalisée
  PATCH  /admin/carrieres/candidatures/<id>                    statut, notes, nouvel accord du candidat (conservation)
  GET    /admin/carrieres/candidatures/<id>/pieces/<cv|lettre|resume>   pièce PDF déchiffrée, journalisée

Les offres en cours ne sont pas servies ici : GET /appels-d-offres?rubrique=CARRIERES&statut=EN_COURS.
"""

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from carrieres import services
from carrieres.models import Disponibilite, Domaine, Statut, Voie, Zone
from contact.api import PROTECTION, PublicSubmitView, _file_response
from contact.catalog import PROVINCES
from contact.inputs import PhoneField, PublicFormInput, StrictSerializer, patch_text, text
from core.errors import PayloadTooLargeError
from core.openapi import api_doc, doc_serializer, envelope
from core.validators import LowerEmailField, validate
from core.views import ApiView

TAG = "Carrières et engagement"
TAG_ADMIN = "Carrières et engagement (équipe de recrutement)"
PERMISSION = services.PERMISSION

ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de la candidature.")
SLOT = OpenApiParameter("piece", OpenApiTypes.STR, OpenApiParameter.PATH, enum=list(services.PIECES), description="Pièce.")
FILTERS = [
    OpenApiParameter("voie", OpenApiTypes.STR, enum=Voie.values),
    OpenApiParameter("offre", OpenApiTypes.UUID, description="Publication CARRIERES (appels_offres)."),
    OpenApiParameter("statut", OpenApiTypes.STR, enum=Statut.values),
    OpenApiParameter("zone", OpenApiTypes.STR, enum=Zone.values),
    OpenApiParameter("q", OpenApiTypes.STR, description="Référence, nom, post-nom, prénom ou adresse électronique."),
]


class CarriereCandidatureInput(PublicFormInput):
    """Champs texte du multipart ; les pièces (`cv`, `lettre`, `resume`) sont lues à part. `consent` obligatoire."""

    voie = serializers.ChoiceField(choices=Voie.values)
    offre = serializers.UUIDField(required=False, allow_null=True)
    nom = text(80)
    post_nom = text(80, required=False)
    prenom = text(80)
    telephone = PhoneField()
    whatsapp = PhoneField(required=False, allow_blank=True, default="")
    email = LowerEmailField()
    ville = text(80)
    province = serializers.ChoiceField(choices=PROVINCES)
    zone = serializers.ChoiceField(choices=Zone.values)
    domaine = serializers.ChoiceField(choices=Domaine.values)
    domaine_precision = text(120, required=False)
    disponibilite = serializers.ChoiceField(choices=Disponibilite.values)

    def to_internal_value(self, data):
        # Multipart : une valeur vide pour `offre` vaut « aucune offre ».
        if hasattr(data, "get") and data.get("offre") == "":
            data = {k: v for k, v in data.items() if k != "offre"}
        return super().to_internal_value(data)


class CarriereCandidatureForm(serializers.Serializer):
    """Documentation du multipart (mêmes règles que `CarriereCandidatureInput`)."""

    voie = serializers.ChoiceField(choices=Voie.values)
    offre = serializers.UUIDField(required=False, help_text="Obligatoire pour EMPLOI_OFFRE ; facultative pour STAGE et PIONNIERS.")
    nom = serializers.CharField()
    postNom = serializers.CharField(required=False)
    prenom = serializers.CharField()
    telephone = serializers.CharField()
    whatsapp = serializers.CharField(required=False)
    email = serializers.EmailField()
    ville = serializers.CharField()
    province = serializers.ChoiceField(choices=PROVINCES)
    zone = serializers.ChoiceField(choices=Zone.values)
    domaine = serializers.ChoiceField(choices=Domaine.values)
    domainePrecision = serializers.CharField(required=False, help_text="Si le domaine est « Autre ».")
    disponibilite = serializers.ChoiceField(choices=Disponibilite.values)
    consent = serializers.BooleanField(help_text="Case de consentement : doit valoir true.")
    altcha = serializers.CharField(help_text="Solution ALTCHA (GET /anti-robot/defi).")
    website = serializers.CharField(required=False, help_text="Champ piège : doit rester vide.")
    cv = serializers.FileField(help_text="CV à jour, PDF, 10 Mo au plus. Obligatoire.")
    lettre = serializers.FileField(help_text="Lettre de motivation, PDF d'une page au plus, 10 Mo au plus. Obligatoire.")
    resume = serializers.FileField(required=False, help_text="Résumé du sujet de recherche, PDF, 10 Mo au plus. Facultatif.")


class CandidatureUpdateInput(StrictSerializer):
    statut = serializers.ChoiceField(choices=Statut.values, required=False)
    notes_internes = patch_text(5000)
    renouveler_accord = serializers.BooleanField(required=False, help_text="Nouvel accord du candidat : conservation de 12 mois de plus.")


Receipt = doc_serializer("CarriereReceipt", {"reference": serializers.CharField()})
Piece = doc_serializer(
    "CarrierePiece",
    {
        "nom": serializers.CharField(),
        "tailleOctets": serializers.IntegerField(),
        "scanStatus": serializers.CharField(),
        "disponible": serializers.BooleanField(),
    },
)


def _summary_fields() -> dict:
    return {
        "id": serializers.UUIDField(),
        "reference": serializers.CharField(),
        "voie": serializers.ChoiceField(choices=Voie.values),
        "voieLabel": serializers.CharField(),
        "offreId": serializers.UUIDField(allow_null=True),
        "offreReference": serializers.CharField(),
        "offreIntitule": serializers.CharField(),
        "nomComplet": serializers.CharField(),
        "province": serializers.CharField(),
        "zone": serializers.CharField(),
        "zoneLabel": serializers.CharField(),
        "domaine": serializers.CharField(),
        "domaineLabel": serializers.CharField(),
        "disponibilite": serializers.CharField(),
        "disponibiliteLabel": serializers.CharField(),
        "statut": serializers.CharField(),
        "statutLabel": serializers.CharField(),
        "pieces": serializers.ListField(child=serializers.CharField()),
        "conservationJusquAu": serializers.DateTimeField(),
        "anonymiseLe": serializers.DateTimeField(allow_null=True),
        "createdAt": serializers.DateTimeField(),
    }


Summary = doc_serializer("CarriereCandidature", _summary_fields())
Detail = doc_serializer(
    "CarriereCandidatureDetail",
    {
        **_summary_fields(),
        "nom": serializers.CharField(),
        "postNom": serializers.CharField(),
        "prenom": serializers.CharField(),
        "telephone": serializers.CharField(),
        "whatsapp": serializers.CharField(),
        "email": serializers.CharField(),
        "ville": serializers.CharField(),
        "domainePrecision": serializers.CharField(),
        "notesInternes": serializers.CharField(),
        "consentementLe": serializers.DateTimeField(),
        "accordRenouveleLe": serializers.DateTimeField(allow_null=True),
        "routedTo": serializers.CharField(),
        "fichiers": serializers.DictField(child=Piece(allow_null=True)),
        "updatedAt": serializers.DateTimeField(),
    },
)
AdminList = doc_serializer(
    "CarriereCandidatureList",
    {
        "items": Summary(many=True),
        "total": serializers.IntegerField(),
        "offres": serializers.JSONField(help_text="Offres CARRIERES en ligne ou ayant reçu des candidatures (filtre)."),
        "referentiels": serializers.JSONField(),
    },
)


# --- Public -------------------------------------------------------------------------------------------------------------


class SubmitView(PublicSubmitView):
    @api_doc(
        tag=TAG,
        operation_id="carrieresCandidatureCreate",
        summary="Déposer une candidature",
        description=(
            "Note GCL-SITE-2026-11-CAR. Multipart, sans compte. Pièces PDF (type réel vérifié, document reconstruit, "
            "chiffré, analysé par l'antivirus), 10 Mo au plus chacune : `cv` et `lettre` obligatoires (lettre d'une page "
            "au plus), `resume` facultatif. `offre` : publication CARRIERES en ligne et non clôturée, du type de la voie "
            "(EMPLOI_OFFRE : emploi, obligatoire ; STAGE : stage ; PIONNIERS : volontariat). Accusé de réception par "
            "courriel au candidat ; la boîte de recrutement (table de routage FORM/CANDIDATURE_CARRIERE) est prévenue sans "
            "les données personnelles. " + PROTECTION
        ),
        request={"multipart/form-data": CarriereCandidatureForm},
        responses={201: OpenApiResponse(envelope(Receipt), description="Candidature enregistrée.")},
        errors_=(409, 413),
    )
    def post(self, request):
        try:
            content_length = int(request.META.get("CONTENT_LENGTH") or 0)
        except ValueError:
            content_length = 0
        if content_length > 3 * services.max_piece_bytes() + 256 * 1024:
            raise PayloadTooLargeError("Pièces trop volumineuses (10 Mo au plus chacune).")
        body = {key: request.data.get(key) for key in request.data if key not in services.PIECES}
        data = validate(CarriereCandidatureInput, body)
        from contact.services import guard_public_submission

        if not guard_public_submission(data):
            return Response({"data": {"reference": services.fake_reference()}}, status=201)
        files = {}
        for slot in services.PIECES:
            upload = request.FILES.get(slot)
            if upload is None:
                continue
            if upload.size > services.max_piece_bytes():
                raise PayloadTooLargeError(f"{services.PIECES[slot][1]} : 10 Mo au plus.")
            files[slot] = (upload.read(), upload.name)
        candidature = services.submit(data, files)
        return Response({"data": {"reference": candidature.reference}}, status=201)


# --- Équipe de recrutement ----------------------------------------------------------------------------------------------


class AdminView(ApiView):
    required_permission = PERMISSION


class AdminListView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="carrieresAdminList",
        summary="Candidatures reçues",
        description=f"`{PERMISSION}`. {services.LIST_LIMIT} candidatures au plus, les plus récentes d'abord ; sans les coordonnées.",
        parameters=FILTERS,
        responses={200: envelope(AdminList)},
        errors_=(400,),
    )
    def get(self, request):
        return Response({"data": services.list_admin(request.query_params)})


class AdminCsvView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="carrieresAdminCsv",
        summary="Exporter les candidatures (CSV)",
        description=f"`{PERMISSION}`. Séparateur « ; », UTF-8 avec BOM, formules neutralisées. Journalisé.",
        parameters=FILTERS,
        responses={(200, "text/csv"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier CSV.")},
        errors_=(400,),
    )
    def get(self, request):
        content = services.export_csv(request.query_params, self.auth.user_id)
        response = HttpResponse(content, content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = 'attachment; filename="candidatures-carrieres.csv"'
        response["Cache-Control"] = "no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response


class AdminDetailView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="carrieresAdminDetail",
        summary="Dossier d'une candidature",
        description=f"`{PERMISSION}`. Coordonnées et pièces ; consultation journalisée.",
        parameters=[ID],
        responses={200: envelope(Detail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.detail(id, self.auth.user_id)})

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="carrieresAdminUpdate",
        summary="Statut, notes ou nouvel accord du candidat",
        description=(
            f"`{PERMISSION}`. `renouvelerAccord` : le candidat a donné un nouvel accord ; ses pièces et données sont "
            "conservées douze mois de plus à compter d'aujourd'hui. 409 si la candidature a été anonymisée."
        ),
        parameters=[ID],
        request=CandidatureUpdateInput,
        responses={200: envelope(Detail)},
        errors_=(400, 404, 409),
    )
    def patch(self, request, id):
        data = validate(CandidatureUpdateInput, request.data)
        return Response({"data": services.update(id, data, self.auth.user_id)})


class AdminPieceView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="carrieresAdminPiece",
        summary="Télécharger une pièce",
        description=f"`{PERMISSION}`. PDF déchiffré ; 409 tant que l'analyse antivirale n'est pas terminée. Journalisé.",
        parameters=[ID, SLOT],
        responses={(200, "application/pdf"): OpenApiResponse(OpenApiTypes.BINARY, description="Pièce PDF.")},
        errors_=(404, 409),
    )
    def get(self, request, id, piece):
        data, document = services.piece(id, piece, self.auth.user_id)
        return _file_response(data, document.mime_type, document.original_name)
