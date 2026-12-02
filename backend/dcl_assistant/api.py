"""
Routes /api/v1 de l'assistant plan d'affaires (Foi et Prospérité).

Fidèle : tout compte connecté rédige SON plan (aucune donnée d'un autre compte n'est jamais servie : 404). Le
rôle « fidèle » relève du module Foi et Prospérité ; l'assistant n'exige donc qu'une session.
Étude GCL : `dcl-assistant:review` ; paramètres et métiers : `dcl-assistant:configure`.
Comme /dcl/* (`DclView`), toutes les routes répondent 404 quand le module est masqué (`DCL_ENABLED=false`).
"""

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.internal_access import enforce_internal_mfa
from core.openapi import api_doc, envelope
from core.permissions import AUTHENTICATED, AuthContext
from core.validators import validate
from dcl.access import DclView
from dcl_assistant import catalog, params, services
from dcl_assistant import schemas as s
from dcl_assistant.models import AccompanistQuality, AttachmentSlot, PlanStatus
from dcl_assistant.questionnaire import ENGAGEMENTS, FINAL_STEP, QUESTION_BY_ID

REVIEW_PERMISSION = "dcl-assistant:review"
CONFIGURE_PERMISSION = "dcl-assistant:configure"
PLAN_ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID du plan d'affaires.")
# Routes du fidele : AUTHENTICATED, controle d'appartenance dans services (`_own`, `_open_draft` : owner_id = appelant).
OWN_HELP = "Tout compte connecté, pour SES plans uniquement (404 pour le plan d'un autre compte)."
PDF_RESPONSE = {
    (200, "application/pdf"): OpenApiResponse(OpenApiTypes.BINARY, description="Plan d'affaires, fiche financière et trésorerie (PDF).")
}


def _pdf(content: bytes, filename: str) -> HttpResponse:
    response = HttpResponse(content, content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    response["Cache-Control"] = "no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


class DraftInput(serializers.Serializer):
    answers = serializers.JSONField(
        required=False,
        help_text="Réponses modifiées, par clé du questionnaire (clés jamais converties) ; null efface. Validation stricte (400).",
    )
    step = serializers.IntegerField(min_value=1, max_value=FINAL_STEP, required=False, allow_null=True, help_text="Étape affichée (reprise).")
    question = serializers.ChoiceField(
        choices=sorted(QUESTION_BY_ID) + ["relecture"], required=False, allow_null=True, help_text="Question affichée (reprise)."
    )
    language = serializers.CharField(max_length=8, required=False, help_text="Langue de l'interface (fr).")


class FinalizeInput(serializers.Serializer):
    engagements = serializers.DictField(
        child=serializers.BooleanField(), help_text="Engagements cochés : " + ", ".join(ENGAGEMENTS) + " (tous obligatoires)."
    )


class AccompanimentInput(serializers.Serializer):
    accompanist_name = serializers.CharField(max_length=200, help_text="Nom de l'accompagnateur (« aide à la rédaction »).")
    quality = serializers.ChoiceField(choices=AccompanistQuality.values, help_text="Ambassadeur GCL ou volontaire formé.")
    contact = serializers.CharField(max_length=200, required=False, allow_blank=True, help_text="Téléphone ou e-mail (facultatif, chiffré).")
    is_relative = serializers.BooleanField(
        required=False, default=False, help_text="L'accompagnateur est un proche du fidèle (conflit d'intérêts)."
    )
    free_help_acknowledged = serializers.BooleanField(
        help_text="L'aide est gratuite : rappel lu par le fidèle et l'accompagnateur (obligatoire)."
    )


class AccompanimentEndInput(serializers.Serializer):
    approved = serializers.BooleanField(help_text="Le fidèle confirme que les réponses de la séance sont les siennes (obligatoire).")


class AttachmentInput(serializers.Serializer):
    document_id = serializers.UUIDField(help_text="Pièce déposée par POST /documents.")
    slot = serializers.ChoiceField(choices=AttachmentSlot.values)


class RewordingInput(serializers.Serializer):
    field = serializers.CharField(max_length=40, help_text="Réponse à reformuler (texte libre).")


class RewordingDecisionInput(serializers.Serializer):
    accepted = serializers.BooleanField()


class ReworkInput(serializers.Serializer):
    remarks = serializers.DictField(
        child=serializers.CharField(allow_blank=True), help_text="Remarques par section : « 1 » à « 10 », « fiche »."
    )


class ParameterInput(serializers.Serializer):
    parameter = serializers.ChoiceField(choices=params.PARAMETER_KEYS)
    value = serializers.JSONField(required=False, allow_null=True)
    reset = serializers.BooleanField(required=False, default=False, help_text="Retour à la valeur par défaut.")


class MetierInput(serializers.Serializer):
    code = serializers.CharField(max_length=12, required=False)
    family = serializers.CharField(max_length=8, required=False)
    label = serializers.CharField(max_length=200, required=False)
    equipment = serializers.ListField(child=serializers.CharField(max_length=200), required=False)
    stock = serializers.ListField(child=serializers.CharField(max_length=200), required=False)
    monthly_costs = serializers.ListField(child=serializers.CharField(max_length=200), required=False)
    sale_units = serializers.ListField(child=serializers.CharField(max_length=200), required=False)
    vigilance = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    offered_to = serializers.ListField(child=serializers.CharField(max_length=10), required=False)
    offered_to_text = serializers.CharField(max_length=120, required=False, allow_blank=True)
    active = serializers.BooleanField(required=False)


class ReviewView(DclView):
    """Revue et parametrage (equipe GCL) : double authentification exigee des roles internes, comme le back-office du module."""

    def check_permissions(self, request):
        super().check_permissions(request)
        enforce_internal_mfa(request.user if isinstance(request.user, AuthContext) else None)


# --- Fidèle ----------------------------------------------------------------------------------------------------


class DefinitionView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG,
        operation_id="businessPlanDefinition",
        summary="Questionnaire, métiers et paramètres de l'assistant",
        description="Huit étapes (textes du document de conception), 27 métiers en 7 familles, bornes du montant, taux du jour.",
        parameters=[OpenApiParameter("langue", OpenApiTypes.STR, description="Langue (fr ; autres langues à venir).")],
        responses={200: envelope(s.Definition)},
    )
    def get(self, request):
        return Response({"data": services.definition(request.query_params.get("langue"))})


class DraftView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG,
        operation_id="businessPlanDraftRetrieve",
        summary="Mon plan d'affaires en cours",
        description=f"{OWN_HELP} Brouillon, position de reprise, progression, calculs, contrôles.",
        responses={200: envelope(s.DraftEnvelope)},
    )
    def get(self, request):
        return Response({"data": services.my_draft(self.auth.user_id)})

    @api_doc(
        tag=s.TAG,
        operation_id="businessPlanDraftSave",
        summary="Enregistrer une réponse (sauvegarde automatique)",
        description=(
            f"{OWN_HELP} Seules les réponses envoyées changent ; crée le brouillon au premier appel ; le choix d'un métier "
            "pré-remplit les listes encore vides. Chaque modification entre dans l'historique (séance d'accompagnement comprise)."
        ),
        request=DraftInput,
        responses={200: envelope(s.DraftEnvelope)},
        errors_=(409,),
    )
    def patch(self, request):
        return Response({"data": services.save_draft(self.auth.user_id, validate(DraftInput, request.data))})


class FinalizeView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG,
        operation_id="businessPlanFinalize",
        summary="Finaliser mon plan d'affaires",
        description=(
            f"{OWN_HELP} 400 `PLAN_INCOMPLETE` (`details.missing`) tant qu'un contrôle bloquant ou un engagement manque ; 409 si une "
            "séance d'accompagnement n'est pas approuvée. Le plan est figé (UUID stable, empreinte) et joignable au dépôt."
        ),
        request=FinalizeInput,
        responses={200: envelope(s.PlanState)},
        errors_=(409,),
    )
    def post(self, request):
        data = validate(FinalizeInput, request.data)
        return Response({"data": services.finalize(self.auth.user_id, data["engagements"])})


class AccompanimentView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG,
        operation_id="businessPlanAccompanimentStart",
        summary="Commencer une séance accompagnée",
        description=(
            f"{OWN_HELP} Mode accompagné (section 7) : le fidèle reste connecté sur son compte ; l'accompagnateur est enregistré "
            "« aide à la rédaction » (dossier, jamais le plan). 409 si une séance est déjà en cours."
        ),
        request=AccompanimentInput,
        responses={200: envelope(s.DraftEnvelope)},
        errors_=(409,),
    )
    def post(self, request):
        return Response({"data": services.start_accompaniment(self.auth.user_id, validate(AccompanimentInput, request.data))})


class AccompanimentEndView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG,
        operation_id="businessPlanAccompanimentEnd",
        summary="Approuver les réponses et clore la séance",
        description=f"{OWN_HELP} Le fidèle approuve les réponses saisies pendant la séance.",
        request=AccompanimentEndInput,
        responses={200: envelope(s.DraftEnvelope)},
        errors_=(409,),
    )
    def post(self, request):
        return Response({"data": services.end_accompaniment(self.auth.user_id, validate(AccompanimentEndInput, request.data)["approved"])})


class AttachmentsView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG,
        operation_id="businessPlanAttach",
        summary="Joindre une pièce (bon de commande, devis, photo)",
        description=f"{OWN_HELP} Pièce déposée par l'appelant (POST /documents).",
        request=AttachmentInput,
        responses={200: envelope(s.DraftEnvelope)},
        errors_=(409,),
    )
    def post(self, request):
        data = validate(AttachmentInput, request.data)
        return Response({"data": services.attach(self.auth.user_id, data["document_id"], data["slot"])})


class AttachmentDetailView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG,
        operation_id="businessPlanDetach",
        summary="Retirer une pièce",
        description=OWN_HELP,
        parameters=[OpenApiParameter("link_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
        request=None,
        responses={200: envelope(s.DraftEnvelope)},
        errors_=(404,),
    )
    def delete(self, request, link_id):
        return Response({"data": services.detach(self.auth.user_id, link_id)})


class RewordingView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG,
        operation_id="businessPlanRewordingPropose",
        summary="Demander une reformulation (aide automatique)",
        description=(
            f"{OWN_HELP} Section 8.1. 409 tant que l'aide n'est pas activée (DCL_ASSISTANT_REWORDING_ENABLED, aucun service "
            "configuré). Une proposition qui ajoute un chiffre est écartée ; le fidèle accepte ou refuse chaque proposition."
        ),
        request=RewordingInput,
        responses={200: envelope(s.DraftEnvelope)},
        errors_=(409,),
    )
    def post(self, request):
        return Response({"data": services.propose_rewording(self.auth.user_id, validate(RewordingInput, request.data)["field"])})


class RewordingDecisionView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG,
        operation_id="businessPlanRewordingDecide",
        summary="Accepter ou refuser une reformulation",
        description=f"{OWN_HELP} Acceptée, elle remplace la réponse dans le plan tant que la réponse ne change pas.",
        parameters=[OpenApiParameter("rewording_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
        request=RewordingDecisionInput,
        responses={200: envelope(s.DraftEnvelope)},
        errors_=(404, 409),
    )
    def post(self, request, rewording_id):
        accepted = validate(RewordingDecisionInput, request.data)["accepted"]
        return Response({"data": services.decide_rewording(self.auth.user_id, rewording_id, accepted)})


class MyPlansView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG,
        operation_id="businessPlanList",
        summary="Mes plans d'affaires",
        description=f"{OWN_HELP} Toutes les versions ; `statut=FINALISE` pour choisir le plan à joindre au dépôt.",
        parameters=[OpenApiParameter("statut", OpenApiTypes.STR, enum=PlanStatus.values)],
        responses={200: envelope(s.PlanSummary, many=True)},
    )
    def get(self, request):
        items = services.my_plans(self.auth.user_id)
        status = request.query_params.get("statut")
        return Response({"data": [i for i in items if not status or i["status"] == status]})


class MyPlanView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG,
        operation_id="businessPlanRetrieve",
        summary="Un de mes plans d'affaires",
        description=OWN_HELP,
        parameters=[PLAN_ID],
        responses={200: envelope(s.PlanState)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.my_plan(self.auth.user_id, id)})


class MyPlanPdfView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG,
        operation_id="businessPlanPdf",
        summary="Télécharger mon plan d'affaires (PDF)",
        description=f"{OWN_HELP} Plan (2 pages), fiche financière, trésorerie sur 24 mois ; un brouillon porte la mention « BROUILLON ».",
        parameters=[PLAN_ID],
        responses=PDF_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        return _pdf(*services.my_pdf(self.auth.user_id, id))


class NewVersionView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG,
        operation_id="businessPlanNewVersion",
        summary="Corriger un plan finalisé (nouvelle version)",
        description=f"{OWN_HELP} Nouveau brouillon reprenant les réponses ; le plan d'origine reste inchangé.",
        parameters=[PLAN_ID],
        request=None,
        responses={200: envelope(s.DraftEnvelope)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        return Response({"data": services.new_version(self.auth.user_id, id)})


# --- Étude GCL et administration -------------------------------------------------------------------------------


class AdminListView(ReviewView):
    required_permission = REVIEW_PERMISSION

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBusinessPlanList",
        summary="Plans d'affaires (étude GCL)",
        description=f"Permission `{REVIEW_PERMISSION}`. Hors brouillons, sauf `statut=DRAFT` ; 500 plans au plus.",
        parameters=[OpenApiParameter("statut", OpenApiTypes.STR, enum=PlanStatus.values)],
        responses={200: envelope(s.AdminSummary, many=True)},
    )
    def get(self, request):
        return Response({"data": services.admin_list(status=request.query_params.get("statut"))})


class AdminDetailView(ReviewView):
    required_permission = REVIEW_PERMISSION

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBusinessPlanRetrieve",
        summary="Plan d'affaires : plan, réponses brutes et historique",
        description=(
            f"Permission `{REVIEW_PERMISSION}`. Section 8.2 : plan généré, réponses brutes, historique des modifications, "
            "accompagnateurs, plans trop semblables, données pour la grille et le modèle financier. Lecture journalisée."
        ),
        parameters=[PLAN_ID],
        responses={200: envelope(s.AdminDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.admin_detail(id, self.auth.user_id)})


class AdminPdfView(ReviewView):
    required_permission = REVIEW_PERMISSION

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBusinessPlanPdf",
        summary="PDF d'un plan d'affaires (étude GCL)",
        description=f"Permission `{REVIEW_PERMISSION}`. Lecture journalisée.",
        parameters=[PLAN_ID],
        responses=PDF_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        return _pdf(*services.admin_pdf(id, self.auth.user_id))


class AdminReworkView(ReviewView):
    required_permission = REVIEW_PERMISSION

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBusinessPlanRework",
        summary="Renvoyer un plan à retravailler",
        description=(
            f"Permission `{REVIEW_PERMISSION}`. Section 8.3 : le plan revient dans l'assistant avec les remarques, section par "
            "section (nouveau brouillon pour le fidèle, notifié). 409 hors plan finalisé."
        ),
        parameters=[PLAN_ID],
        request=ReworkInput,
        responses={200: envelope(s.AdminDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        return Response({"data": services.request_rework(id, validate(ReworkInput, request.data)["remarks"], self.auth.user_id)})


class AdminParametersView(ReviewView):
    required_permission = {"GET": CONFIGURE_PERMISSION, "PUT": CONFIGURE_PERMISSION}

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBusinessPlanParameterList",
        summary="Paramètres de l'assistant",
        description=f"Permission `{CONFIGURE_PERMISSION}`. Bornes du montant, taux du jour CDF/USD, seuils, listes à charger.",
        responses={200: envelope(s.Parameter, many=True)},
    )
    def get(self, request):
        return Response({"data": params.describe()})

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBusinessPlanParameterUpdate",
        summary="Fixer un paramètre de l'assistant",
        description=f"Permission `{CONFIGURE_PERMISSION}`. `reset` : valeur par défaut. Journalisé.",
        request=ParameterInput,
        responses={200: envelope(s.Parameter, many=True)},
        errors_=(404,),
    )
    def put(self, request):
        data = validate(ParameterInput, request.data)
        return Response({"data": params.set_param(data["parameter"], data.get("value"), reset=data["reset"], actor_id=self.auth.user_id)})


class AdminMetiersView(ReviewView):
    required_permission = CONFIGURE_PERMISSION

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBusinessPlanMetierList",
        summary="Métiers et listes types",
        description=f"Permission `{CONFIGURE_PERMISSION}`. Métiers actifs et inactifs.",
        responses={200: envelope(s.Catalogue)},
    )
    def get(self, request):
        return Response({"data": catalog.catalogue(include_inactive=True)})

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBusinessPlanMetierCreate",
        summary="Ajouter un métier",
        description=f"Permission `{CONFIGURE_PERMISSION}`. Code FAM-00, famille existante. Journalisé.",
        request=MetierInput,
        responses={201: envelope(s.MetierItem)},
        errors_=(409,),
    )
    def post(self, request):
        return Response({"data": catalog.create(validate(MetierInput, request.data), self.auth.user_id)}, status=201)


class AdminMetierDetailView(ReviewView):
    required_permission = CONFIGURE_PERMISSION

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBusinessPlanMetierUpdate",
        summary="Modifier un métier",
        description=f"Permission `{CONFIGURE_PERMISSION}`. Listes types (postes, jamais de prix), vigilance, « Proposé aux », actif.",
        parameters=[OpenApiParameter("code", OpenApiTypes.STR, OpenApiParameter.PATH)],
        request=MetierInput,
        responses={200: envelope(s.MetierItem)},
        errors_=(404,),
    )
    def put(self, request, code):
        data = validate(MetierInput, request.data)
        data.pop("code", None)
        data.pop("family", None)
        return Response({"data": catalog.update(code, data, self.auth.user_id)})
