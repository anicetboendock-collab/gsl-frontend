"""
Routes /api/v1 de la page « Appels d'offres » (note GCL-SITE-2026-11-AO).

Public (sans compte) :
  GET    /appels-d-offres?rubrique=&type=&statut=        publications en ligne, statut calculé (clôture automatique)
  GET    /appels-d-offres/<id>/dossier                   dossier PDF, téléchargeable gratuitement
Administration (`appel-offre:manage`, rôle ADMIN) :
  GET    /admin/appels-d-offres                          toutes les publications (brouillons compris) et référentiels
  POST   /admin/appels-d-offres                          créer (brouillon, ou publiée tout de suite)
  PATCH  /admin/appels-d-offres/<id>                     modifier, publier ou retirer, résultat d'attribution
  DELETE /admin/appels-d-offres/<id>                     supprimer une publication jamais mise en ligne
  POST   /admin/appels-d-offres/<id>/dossier             joindre ou remplacer le dossier (multipart : file, PDF)
  POST   /admin/appels-d-offres/<id>/questions           publier une question et sa réponse
  DELETE /admin/appels-d-offres/<id>/questions/<qid>     retirer une question
"""

from urllib.parse import quote

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from appels_offres import services
from appels_offres.models import Entite, Rubrique, TypePublication, Zone
from core.openapi import api_doc, doc_serializer, envelope
from core.permissions import PUBLIC
from core.validators import validate
from core.views import ApiView
from problems.api import PUBLIC_READ_LIMIT, StrictCharField

TAG = "Appels d'offres"
TAG_ADMIN = "Appels d'offres (administration)"
MANAGE = "appel-offre:manage"

ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de la publication.")
QUESTION_ID = OpenApiParameter("question_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de la question.")

# --- Documentation des réponses ------------------------------------------------------------------------------------

Dossier = doc_serializer(
    "AppelOffreDossier",
    {
        "url": serializers.CharField(help_text="Adresse de téléchargement, sans compte."),
        "libelle": serializers.CharField(),
        "tailleOctets": serializers.IntegerField(),
    },
)
Question = doc_serializer(
    "AppelOffreQuestion",
    {
        "id": serializers.UUIDField(),
        "question": serializers.CharField(),
        "reponse": serializers.CharField(),
        "createdAt": serializers.DateTimeField(),
    },
)


def _public_fields() -> dict:
    return {
        "id": serializers.UUIDField(),
        "reference": serializers.CharField(),
        "objet": serializers.CharField(),
        "rubrique": serializers.ChoiceField(choices=Rubrique.values),
        "rubriqueLabel": serializers.CharField(),
        "typePublication": serializers.ChoiceField(choices=TypePublication.values),
        "typeLabel": serializers.CharField(),
        "description": serializers.CharField(),
        "entite": serializers.CharField(help_text="Rubrique CARRIERES : IGCL_ASBL ou GCL_GROUP_SAS ; vide sinon."),
        "entiteLabel": serializers.CharField(),
        "service": serializers.CharField(help_text="Rubrique CARRIERES : service de rattachement du poste."),
        "zone": serializers.CharField(help_text="Rubrique CARRIERES : zone du Programme, ou NATIONALE (toutes les zones)."),
        "zoneLabel": serializers.CharField(),
        "datePublication": serializers.DateField(),
        "dateLimiteQuestions": serializers.DateTimeField(allow_null=True),
        "dateLimiteDepot": serializers.DateTimeField(allow_null=True),
        "statut": serializers.CharField(help_text="EN_COURS, CLOTURE (automatique dès la date limite de dépôt passée) ou ATTRIBUE."),
        "statutLabel": serializers.CharField(),
        "dossier": Dossier(allow_null=True),
        "questions": Question(many=True),
        "resultatAttribution": serializers.CharField(),
        "attribueLe": serializers.DateTimeField(allow_null=True),
    }


PublicPublication = doc_serializer("AppelOffrePublication", _public_fields())
DossierFichier = doc_serializer(
    "AppelOffreDossierFichier",
    {
        "id": serializers.UUIDField(),
        "originalName": serializers.CharField(),
        "sizeBytes": serializers.IntegerField(),
        "scanStatus": serializers.CharField(),
    },
)
AdminPublication = doc_serializer(
    "AppelOffreAdminPublication",
    {
        **_public_fields(),
        "estPublie": serializers.BooleanField(),
        "publieLe": serializers.DateTimeField(allow_null=True),
        "domaines": serializers.ListField(child=serializers.CharField()),
        "dossierLibelle": serializers.CharField(),
        "dossierFichier": DossierFichier(allow_null=True),
        "alerteEnvoyeeLe": serializers.DateTimeField(allow_null=True),
        "alerteDestinataires": serializers.IntegerField(),
        "updatedAt": serializers.DateTimeField(),
    },
)
AdminList = doc_serializer(
    "AppelOffreAdminList",
    {
        "items": AdminPublication(many=True),
        "referentiels": serializers.JSONField(help_text="Rubriques, types par rubrique, statuts, domaines du référentiel."),
    },
)


class PublicationInput(serializers.Serializer):
    reference = StrictCharField(min_length=3, max_length=80)
    objet = StrictCharField(min_length=5, max_length=600)
    rubrique = serializers.ChoiceField(choices=Rubrique.values)
    type_publication = serializers.ChoiceField(choices=TypePublication.values)
    description = StrictCharField(max_length=5000, required=False, allow_blank=True)
    entite = serializers.ChoiceField(choices=Entite.values, required=False, allow_blank=True)
    service = StrictCharField(max_length=160, required=False, allow_blank=True)
    zone = serializers.ChoiceField(choices=Zone.values, required=False, allow_blank=True)
    date_publication = serializers.DateField(required=False)
    date_limite_questions = serializers.DateTimeField(required=False, allow_null=True)
    date_limite_depot = serializers.DateTimeField(required=False, allow_null=True)
    dossier_libelle = StrictCharField(max_length=160, required=False, allow_blank=True)
    domaines = serializers.ListField(child=StrictCharField(max_length=60), max_length=40, required=False)


class PublicationUpdateInput(PublicationInput):
    resultat_attribution = StrictCharField(max_length=5000, required=False, allow_blank=True)
    est_publie = serializers.BooleanField(required=False)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in self.fields.values():
            field.required = False


class QuestionInput(serializers.Serializer):
    question = StrictCharField(min_length=5, max_length=3000)
    reponse = StrictCharField(min_length=2, max_length=5000)


DossierForm = doc_serializer(
    "AppelOffreDossierForm",
    {"file": serializers.FileField(help_text="PDF ; type réel vérifié, document reconstruit, chiffré, analysé par l'antivirus.")},
)


def _check_dates(data: dict) -> None:
    from core.errors import ValidationError

    questions, depot = data.get("date_limite_questions"), data.get("date_limite_depot")
    if questions and depot and questions > depot:
        raise ValidationError("La date limite des questions doit précéder la date limite de dépôt.")


# --- Public ---------------------------------------------------------------------------------------------------------


class PublicListView(ApiView):
    required_permission = {"GET": PUBLIC}
    anonymous_rate_limit = PUBLIC_READ_LIMIT

    @api_doc(
        tag=TAG,
        operation_id="appelsOffresList",
        summary="Publications en ligne",
        description=(
            "Public, 120 requêtes/min/IP. Publications en ligne d'une rubrique (CARRIERES : emplois, stages, volontariat ; "
            "ACHATS : achats du Programme), filtrables par type et par statut (EN_COURS, CLOTURE, ATTRIBUE). Le statut est "
            "calculé : « Clôturé » dès la date et l'heure limites de dépôt passées, « Attribué » dès le résultat publié. "
            "En cours d'abord (date limite la plus proche en tête)."
        ),
        parameters=[
            OpenApiParameter("rubrique", OpenApiTypes.STR, enum=Rubrique.values),
            OpenApiParameter("type", OpenApiTypes.STR, enum=TypePublication.values),
            OpenApiParameter("statut", OpenApiTypes.STR, enum=list(services.STATUTS)),
        ],
        responses={200: envelope(PublicPublication, many=True)},
        errors_=(400,),
    )
    def get(self, request):
        params = request.query_params
        return Response(
            {"data": services.list_public(params.get("rubrique") or None, params.get("type") or None, params.get("statut") or None)}
        )


class PublicDossierView(ApiView):
    public = True
    anonymous_rate_limit = (30, 60)

    @api_doc(
        tag=TAG,
        operation_id="appelsOffresDossier",
        summary="Télécharger le dossier d'une publication",
        description=(
            "Public, gratuit, sans compte ; 30 requêtes/min/IP. Publication en ligne et dossier sain (analyse antivirale passée) "
            "uniquement ; 404 dans tous les autres cas. `Content-Disposition: attachment` avec le nom d'origine."
        ),
        parameters=[ID],
        responses={(200, "application/pdf"): OpenApiResponse(OpenApiTypes.BINARY, description="Dossier PDF.")},
        errors_=(404,),
    )
    def get(self, request, id):
        data, document = services.public_file(id)
        response = HttpResponse(data, status=200, content_type=document.mime_type)
        response["Content-Disposition"] = (
            f"attachment; filename=\"{quote(document.original_name, safe='-_.!~*()')}\"; "
            f"filename*=UTF-8''{quote(document.original_name, safe='')}"
        )
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "public, max-age=300"
        return response


# --- Administration ---------------------------------------------------------------------------------------------------


class AdminView(ApiView):
    required_permission = MANAGE


class AdminListView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="appelsOffresAdminList",
        summary="Toutes les publications",
        description=f"`{MANAGE}`. Brouillons, publications en ligne et retirées, avec les référentiels du formulaire.",
        responses={200: envelope(AdminList)},
    )
    def get(self, request):
        return Response({"data": services.list_admin()})

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="appelsOffresAdminCreate",
        summary="Créer une publication",
        description=(
            f"`{MANAGE}`. Créée hors ligne (brouillon) ; la mettre en ligne par PATCH `estPublie`. Référence unique (409). "
            "Le type doit appartenir à la rubrique ; `domaines` (rubrique ACHATS) : codes du référentiel, vide = tous les secteurs."
        ),
        request=PublicationInput,
        responses={201: envelope(AdminPublication)},
        errors_=(400, 409),
    )
    def post(self, request):
        data = validate(PublicationInput, request.data)
        _check_dates(data)
        return Response({"data": services.create(self.auth.user_id, data)}, status=201)


class AdminDetailView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="appelsOffresAdminUpdate",
        summary="Modifier, publier ou retirer une publication",
        description=(
            f"`{MANAGE}`. Seuls les champs envoyés changent. `estPublie` met en ligne ou retire ; la première mise en ligne d'un "
            "appel de la rubrique ACHATS (hors résultats d'attribution) alerte une fois les MPME inscrites de son secteur. "
            "`resultatAttribution` non vide : statut « Attribué »."
        ),
        parameters=[ID],
        request=PublicationUpdateInput,
        responses={200: envelope(AdminPublication)},
        errors_=(400, 404, 409),
    )
    def patch(self, request, id):
        data = validate(PublicationUpdateInput, request.data)
        _check_dates(data)
        return Response({"data": services.update(self.auth.user_id, id, data)})

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="appelsOffresAdminDelete",
        summary="Supprimer une publication jamais mise en ligne",
        description=f"`{MANAGE}`. 409 si la publication a déjà été en ligne (la retirer plutôt).",
        parameters=[ID],
        request=None,
        responses={204: None},
        errors_=(404, 409),
    )
    def delete(self, request, id):
        services.delete(self.auth.user_id, id)
        return Response(status=204)


class AdminDossierView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="appelsOffresAdminDossier",
        summary="Joindre ou remplacer le dossier",
        description=f"`{MANAGE}`. Multipart, champ `file` : PDF uniquement (50 Mo au plus), pièce PUBLIC du pipeline des documents.",
        parameters=[ID],
        request={"multipart/form-data": DossierForm},
        responses={200: envelope(AdminPublication)},
        errors_=(400, 404, 413),
    )
    def post(self, request, id):
        return Response({"data": services.attach_dossier(self.auth.user_id, id, request.FILES.get("file"))})


class AdminQuestionsView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="appelsOffresAdminAddQuestion",
        summary="Publier une question et sa réponse",
        description=f"`{MANAGE}`. Publiées pour tous les candidats sur la fiche de la publication.",
        parameters=[ID],
        request=QuestionInput,
        responses={200: envelope(AdminPublication)},
        errors_=(400, 404),
    )
    def post(self, request, id):
        data = validate(QuestionInput, request.data)
        return Response({"data": services.add_question(self.auth.user_id, id, data["question"], data["reponse"])})


class AdminQuestionDetailView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="appelsOffresAdminRemoveQuestion",
        summary="Retirer une question",
        description=f"`{MANAGE}`. Journalisé.",
        parameters=[ID, QUESTION_ID],
        request=None,
        responses={200: envelope(AdminPublication)},
        errors_=(404,),
    )
    def delete(self, request, id, question_id):
        return Response({"data": services.remove_question(self.auth.user_id, id, question_id)})
