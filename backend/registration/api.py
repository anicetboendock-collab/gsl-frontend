"""Routes /api/v1 des fiches d'enregistrement : « Ma fiche d'enregistrement » et Cadre réservé à GCL."""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter
from rest_framework import serializers
from rest_framework.response import Response

from core.openapi import api_doc, envelope
from core.validators import validate
from core.views import ApiView
from registration import params, services
from registration import schemas as s
from registration.definitions import BY_SLUG
from registration.models import ApplicationType, Decision, FicheKind, FicheStatus

FILL_PERMISSION = "registration:fill-own"
REVIEW_PERMISSION = "registration:review"
SLUG_PARAM = OpenApiParameter(
    "fiche",
    OpenApiTypes.STR,
    OpenApiParameter.PATH,
    enum=sorted(BY_SLUG),
    description="Type de fiche : etudiant, encadreur, laboratoire, donneur-ordres.",
)
ID_PARAM = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la fiche.")
ROLES_HELP = (
    "Fiche selon le rôle : `etudiant` (STUDENT, RESEARCHER), `encadreur` (PROFESSOR), `laboratoire` (RESEARCH_CENTER), "
    "`donneur-ordres` (COMPANY, PRINCIPAL, INSTITUTION) ; 403 pour un autre rôle. Étudiant : après validation du KYU uniquement."
)


class RegistrationDraftInput(serializers.Serializer):
    answers = serializers.JSONField(
        required=False,
        help_text=(
            'Réponses modifiées, par nom de champ de la définition (clés jamais converties) ; null ou "" efface une réponse. '
            "Validées par le serializer strict de la version de la fiche (champ inconnu ou valeur hors liste : 400)."
        ),
    )
    source = serializers.CharField(required=False, allow_blank=True, allow_null=True, help_text="« Source de la candidature ».")
    source_precision = serializers.CharField(max_length=200, required=False, allow_blank=True, allow_null=True)
    application_type = serializers.ChoiceField(choices=ApplicationType.values, required=False, help_text="« Type de candidature ».")
    previous_reference = serializers.CharField(max_length=40, required=False, allow_blank=True, allow_null=True)
    signatory_name = serializers.CharField(max_length=200, required=False, allow_blank=True, help_text="Nom saisi, valant signature.")
    signatory_function = serializers.CharField(max_length=200, required=False, allow_blank=True)


class RegistrationDocumentInput(serializers.Serializer):
    document_id = serializers.UUIDField(help_text="Pièce déposée par POST /documents (type réel vérifié, chiffrement, antivirus).")
    slot = serializers.CharField(max_length=40, help_text="Rubrique de la section « Documents à joindre » (`code` de la définition).")


class RegistrationDecisionInput(serializers.Serializer):
    decision = serializers.CharField(max_length=12, help_text="Recevabilité : " + ", ".join(Decision.values) + ".")
    review_answers = serializers.JSONField(required=False, help_text="Champs du Cadre réservé propres à la fiche (`reviewDefinition.fields`).")
    follow_up = serializers.CharField(max_length=5000, required=False, allow_blank=True, help_text="« Suite donnée » (interne).")
    applicant_message = serializers.CharField(
        max_length=3000, required=False, allow_blank=True, help_text="Message transmis au candidat avec la décision (facultatif)."
    )
    source = serializers.CharField(required=False, allow_blank=True, allow_null=True, help_text="Source de la candidature confirmée.")
    source_precision = serializers.CharField(max_length=200, required=False, allow_blank=True, allow_null=True)


class RegistrationParameterInput(serializers.Serializer):
    parameter = serializers.ChoiceField(choices=params.PARAMETER_KEYS, help_text="Paramètre à fixer (`key` de la liste).")
    value = serializers.CharField(max_length=3000, required=False, allow_blank=True, help_text="Vide : retour à la valeur par défaut.")


class ApplicantView(ApiView):
    required_permission = FILL_PERMISSION


class OverviewView(ApplicantView):
    @api_doc(
        tag=s.TAG_APPLICANT,
        operation_id="registrationFicheOverview",
        summary="Mes fiches d'enregistrement",
        description=f"Permission `{FILL_PERMISSION}`. Fiches attendues selon les rôles de l'appelant et leur état.",
        responses={200: envelope(s.OverviewItem, many=True)},
    )
    def get(self, request):
        return Response({"data": services.overview(self.auth.user_id)})


class MyFicheView(ApplicantView):
    @api_doc(
        tag=s.TAG_APPLICANT,
        operation_id="registrationFicheRetrieve",
        summary="Ma fiche d'enregistrement",
        description=f"Permission `{FILL_PERMISSION}`. {ROLES_HELP} Définition de la fiche et état (brouillon, soumise, décision).",
        parameters=[SLUG_PARAM],
        responses={200: envelope(s.MyFiche)},
        errors_=(404,),
    )
    def get(self, request, fiche):
        return Response({"data": services.my_fiche(self.auth.user_id, fiche)})

    @api_doc(
        tag=s.TAG_APPLICANT,
        operation_id="registrationFicheSaveDraft",
        summary="Enregistrer le brouillon",
        description=(
            f"Permission `{FILL_PERMISSION}`. Enregistrement automatique : seuls les champs envoyés changent ; crée le brouillon "
            "au premier appel. Les champs portés par le compte, le profil ou le centre y sont écrits ; ceux du KYU sont en "
            "lecture seule (400). 409 une fois la fiche soumise. Journalisé à la création."
        ),
        parameters=[SLUG_PARAM],
        request=RegistrationDraftInput,
        responses={200: envelope(s.MyFiche)},
        errors_=(404, 409),
    )
    def patch(self, request, fiche):
        data = validate(RegistrationDraftInput, request.data)
        return Response({"data": services.save_draft(self.auth.user_id, fiche, data)})


class SubmitView(ApplicantView):
    @api_doc(
        tag=s.TAG_APPLICANT,
        operation_id="registrationFicheSubmit",
        summary="Soumettre ma fiche d'enregistrement",
        description=(
            f"Permission `{FILL_PERMISSION}`. 400 tant qu'une rubrique obligatoire manque (liste `missing`), pièces et "
            "déclarations comprises ; attribue le N° de dossier ; la fiche n'est plus modifiable. Journalisé, notifié."
        ),
        parameters=[SLUG_PARAM],
        request=None,
        responses={200: envelope(s.MyFiche)},
        errors_=(404, 409),
    )
    def post(self, request, fiche):
        return Response({"data": services.submit(self.auth.user_id, fiche)})


class ResubmitView(ApplicantView):
    @api_doc(
        tag=s.TAG_APPLICANT,
        operation_id="registrationFicheResubmit",
        summary="Reprendre une fiche ajournée",
        description=(
            f"Permission `{FILL_PERMISSION}`. Fiche ajournée uniquement (409 sinon) : nouvelle fiche « Resoumission après "
            "ajournement » citant le dossier précédent, réponses et pièces reprises, déclarations à renouveler."
        ),
        parameters=[SLUG_PARAM],
        request=None,
        responses={200: envelope(s.MyFiche)},
        errors_=(404, 409),
    )
    def post(self, request, fiche):
        return Response({"data": services.resubmit(self.auth.user_id, fiche)})


class DocumentsView(ApplicantView):
    @api_doc(
        tag=s.TAG_APPLICANT,
        operation_id="registrationFicheAttachDocument",
        summary="Joindre une pièce à ma fiche",
        description=f"Permission `{FILL_PERMISSION}`. Pièce déposée par l'appelant, rangée dans une rubrique de la fiche ; journalisé.",
        parameters=[SLUG_PARAM],
        request=RegistrationDocumentInput,
        responses={200: envelope(s.MyFiche)},
        errors_=(404, 409),
    )
    def post(self, request, fiche):
        data = validate(RegistrationDocumentInput, request.data)
        return Response({"data": services.attach_document(self.auth.user_id, fiche, data["document_id"], data["slot"])})


class DocumentDetailView(ApplicantView):
    @api_doc(
        tag=s.TAG_APPLICANT,
        operation_id="registrationFicheDetachDocument",
        summary="Retirer une pièce de ma fiche",
        description=f"Permission `{FILL_PERMISSION}`. Brouillon uniquement (409 sinon) ; journalisé.",
        parameters=[SLUG_PARAM, OpenApiParameter("link_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
        request=None,
        responses={200: envelope(s.MyFiche)},
        errors_=(404, 409),
    )
    def delete(self, request, fiche, link_id):
        return Response({"data": services.detach_document(self.auth.user_id, fiche, link_id)})


# --- Administration -------------------------------------------------------------------------------------


class AdminView(ApiView):
    required_permission = REVIEW_PERMISSION


class AdminListView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminRegistrationFicheList",
        summary="Fiches d'enregistrement",
        description=f"Permission `{REVIEW_PERMISSION}`. Hors brouillons, sauf `statut=DRAFT` ; 500 fiches au plus.",
        parameters=[
            OpenApiParameter("fiche", OpenApiTypes.STR, enum=FicheKind.values, description="Type de fiche."),
            OpenApiParameter("statut", OpenApiTypes.STR, enum=FicheStatus.values),
            OpenApiParameter("q", OpenApiTypes.STR, description="N° de dossier, nom, structure ou e-mail."),
        ],
        responses={200: envelope(s.AdminListItem, many=True)},
    )
    def get(self, request):
        return Response(
            {
                "data": services.admin_list(
                    kind=request.query_params.get("fiche"), status=request.query_params.get("statut"), query=request.query_params.get("q")
                )
            }
        )


class AdminParametersView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminRegistrationParameterList",
        summary="Paramètres des fiches (valeurs à confirmer)",
        description=f"Permission `{REVIEW_PERMISSION}`. Textes « à confirmer » des fiches et leur valeur par défaut.",
        responses={200: envelope(s.ParameterItem, many=True)},
    )
    def get(self, request):
        return Response({"data": params.describe()})

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminRegistrationParameterUpdate",
        summary="Fixer un paramètre des fiches",
        description=f"Permission `{REVIEW_PERMISSION}`. Valeur arrêtée par la direction ; vide : valeur par défaut. Journalisé.",
        request=RegistrationParameterInput,
        responses={200: envelope(s.ParameterItem, many=True)},
        errors_=(404,),
    )
    def put(self, request):
        data = validate(RegistrationParameterInput, request.data)
        return Response({"data": params.set_param(data["parameter"], data.get("value"), self.auth.user_id)})


class AdminDetailView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminRegistrationFicheRetrieve",
        summary="Fiche d'enregistrement (examen)",
        description=f"Permission `{REVIEW_PERMISSION}`. Toutes les réponses, pièces, Cadre réservé et historique des décisions.",
        parameters=[ID_PARAM],
        responses={200: envelope(s.AdminDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.admin_detail(id)})


class AdminDecisionView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminRegistrationFicheDecide",
        summary="Cadre réservé à GCL : décision",
        description=(
            f"Permission `{REVIEW_PERMISSION}`. Recevabilité, champs du Cadre réservé de la fiche, suite donnée, source confirmée. "
            "Journalisé ; le candidat est notifié (application et e-mail) d'une nouvelle décision ou d'un nouveau message. 409 "
            "pour un brouillon ou une fiche déjà reprise."
        ),
        parameters=[ID_PARAM],
        request=RegistrationDecisionInput,
        responses={200: envelope(s.AdminDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(RegistrationDecisionInput, request.data)
        return Response({"data": services.admin_decide(id, data, self.auth.user_id)})
