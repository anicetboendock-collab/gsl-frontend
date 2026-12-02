"""Routes /api/v1 du Guichet Co-Research & Tech Transfer (binomes d'innovation du Guichet international)."""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.openapi import api_doc, envelope
from core.validators import validate
from core.views import ApiView
from technologies import coresearch as services
from technologies import coresearch_schemas as s
from technologies.models import (
    BinomeManagement,
    BinomeStatus,
    BinomeStep,
    CashflowStatus,
    GrantStatus,
    LocalCoOwner,
    MemoirStatus,
    MilestoneStatus,
    PackageStatus,
    TechContribution,
)

MEMBER_PERMISSION = "corech:read-own"
ADMIN_PERMISSION = "technology:review"
ID_PARAM = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID du binôme.")


def _text(max_length: int):
    return serializers.CharField(max_length=max_length, required=False, allow_blank=True, allow_null=True)


def _date():
    return serializers.DateField(required=False, allow_null=True)


def _usd(max_digits: int = 14):
    return serializers.DecimalField(max_digits=max_digits, decimal_places=2, min_value=0, required=False, allow_null=True)


def _share():
    return serializers.DecimalField(max_digits=5, decimal_places=2, min_value=0, max_value=100)


# --- Entrees ---------------------------------------------------------------------------------------


class ConfidentialityInput(serializers.Serializer):
    signature_name = serializers.CharField(min_length=2, max_length=200, help_text="Nom complet saisi, valant signature.")
    accept = serializers.BooleanField(help_text="Doit valoir `true`.")

    def validate_accept(self, value):
        if value is not True:
            raise serializers.ValidationError("L'engagement doit être accepté.")
        return value


class CreateInput(serializers.Serializer):
    technology_id = serializers.UUIDField(help_text="Technologie appariée (rapport d'appariement publié).")
    problem_id = serializers.UUIDField(help_text="L'un des verrous rapprochés de cette technologie.")
    candidate_id = serializers.UUIDField(help_text="Compte étudiant ou chercheur actif (membre congolais).")
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True, help_text="Motifs de la sélection (interne).")


class ImmersionInput(serializers.Serializer):
    immersion_location = _text(150)
    immersion_start_date = _date()
    immersion_end_date = _date()
    memoir_title = _text(300)
    memoir_status = serializers.ChoiceField(choices=MemoirStatus.values, required=False)


class CapitalInput(serializers.Serializer):
    candidate_share = _share()
    local_coowner = serializers.ChoiceField(choices=LocalCoOwner.values)
    local_coowner_share = _share()
    foreign_share = _share()
    management = serializers.ChoiceField(choices=BinomeManagement.values)
    contribution_type = serializers.ChoiceField(choices=TechContribution.values)
    contribution_value_usd = _usd()
    contribution_description = _text(3000)


class PlanInput(serializers.Serializer):
    plan_duration_months = serializers.IntegerField(min_value=12, max_value=24, required=False, allow_null=True)
    plan_start_date = _date()
    plan_objectives = _text(5000)


class PmeInput(serializers.Serializer):
    pme_name = _text(200)
    pme_legal_form = _text(60)
    pme_rccm = _text(80)
    pme_nif = _text(80)
    pme_arsp = _text(80)
    pme_registered_on = _date()


class GrantInput(serializers.Serializer):
    grant_status = serializers.ChoiceField(choices=GrantStatus.values)
    grant_amount_usd = _usd(12)
    grant_reference = _text(120)
    grant_decided_on = _date()
    grant_paid_on = _date()


class ContractInput(serializers.Serializer):
    contract_principal = _text(200)
    contract_reference = _text(120)
    contract_object = _text(3000)
    contract_signed_on = _date()
    contract_amount_usd = _usd()
    cashflow_status = serializers.ChoiceField(choices=CashflowStatus.values, required=False)


class PackageItemInput(serializers.Serializer):
    key = serializers.ChoiceField(choices=list(services.PACKAGE_ITEMS))
    status = serializers.ChoiceField(choices=PackageStatus.values)
    note = _text(1000)


class UpdateInput(serializers.Serializer):
    """Une ou plusieurs rubriques ; chacune est validee entierement et tracee dans l'historique."""

    immersion = ImmersionInput(required=False)
    capital = CapitalInput(required=False, help_text="Rubrique complète ; 51 % congolais au moins, 49 % étranger au plus, total 100 %.")
    plan = PlanInput(required=False)
    pme = PmeInput(required=False)
    grant = GrantInput(required=False, help_text="Montant compris dans les bornes paramétrées.")
    contract = ContractInput(required=False)
    welcome_package = PackageItemInput(many=True, required=False)


class MilestoneInput(serializers.Serializer):
    title = serializers.CharField(min_length=3, max_length=220)
    description = _text(3000)
    month = serializers.IntegerField(min_value=1, max_value=24, help_text="Mois du plan (1 à la durée du plan).")


class MilestoneUpdateInput(serializers.Serializer):
    title = serializers.CharField(min_length=3, max_length=220, required=False)
    description = _text(3000)
    month = serializers.IntegerField(min_value=1, max_value=24, required=False)
    status = serializers.ChoiceField(choices=MilestoneStatus.values, required=False)
    completed_on = _date()


class TransitionInput(serializers.Serializer):
    action = serializers.ChoiceField(choices=["ADVANCE", "ABANDON", "COMMENT"])
    comment = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class ConfigInput(serializers.Serializer):
    bourse_min_usd = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)
    bourse_max_usd = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)
    bourse_bounds_confirmed = serializers.BooleanField(required=False)


# --- Membres ---------------------------------------------------------------------------------------


class MemberView(ApiView):
    required_permission = MEMBER_PERMISSION


class MemberListView(MemberView):
    @api_doc(
        tag=s.TAG_MEMBER,
        operation_id="coResearchMyBinomes",
        summary="Mes binômes Co-Research",
        description=f"Permission `{MEMBER_PERMISSION}`. Binômes dont l'appelant est le détenteur ou le membre congolais.",
        responses={200: envelope(s.BinomeListItem, many=True)},
    )
    def get(self, request):
        return Response({"data": services.member_list(self.auth.user_id)})


class MemberDetailView(MemberView):
    @api_doc(
        tag=s.TAG_MEMBER,
        operation_id="coResearchBinomeRetrieve",
        summary="Détail de mon binôme",
        description=(
            f"Permission `{MEMBER_PERMISSION}` ; membres du binôme uniquement (404 sinon). Le membre congolais ne voit "
            "la technologie et le détenteur qu'après son engagement de confidentialité, et jamais que leur résumé."
        ),
        parameters=[ID_PARAM],
        responses={200: envelope(s.BinomeDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.member_detail(self.auth.user_id, id)})


class MemberConfidentialityView(MemberView):
    @api_doc(
        tag=s.TAG_MEMBER,
        operation_id="coResearchConfidentialityAccept",
        summary="Signer l'engagement de confidentialité du binôme",
        description=f"Permission `{MEMBER_PERMISSION}` ; membre congolais du binôme uniquement. Idempotent.",
        parameters=[ID_PARAM],
        request=ConfidentialityInput,
        responses={200: envelope(s.BinomeDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(ConfidentialityInput, request.data)
        return Response({"data": services.accept_confidentiality(self.auth.user_id, id, data["signature_name"])})


# --- Administration --------------------------------------------------------------------------------


class AdminView(ApiView):
    required_permission = ADMIN_PERMISSION


class AdminListView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBinomesList",
        summary="Binômes Co-Research",
        description=f"Permission `{ADMIN_PERMISSION}`.",
        parameters=[
            OpenApiParameter("status", str, enum=BinomeStatus.values, description="Filtre par état."),
            OpenApiParameter("step", str, enum=BinomeStep.values, description="Filtre par étape."),
        ],
        responses={200: envelope(s.BinomeListItem, many=True, name="AdminBinomeListResponse")},
    )
    def get(self, request):
        return Response({"data": services.admin_list(status=request.query_params.get("status"), step=request.query_params.get("step"))})

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBinomesCreate",
        summary="Constituer un binôme",
        description=(
            f"Permission `{ADMIN_PERMISSION}`. À partir d'une technologie appariée (rapport publié, accord de "
            "confidentialité en vigueur signé par le détenteur), de l'un de ses verrous rapprochés et d'un compte "
            "étudiant ou chercheur actif, sans autre binôme en cours (409 sinon). Le binôme démarre à l'étape 2 ; "
            "les deux membres sont notifiés."
        ),
        request=CreateInput,
        responses={201: OpenApiResponse(envelope(s.BinomeDetail), description="Binôme constitué.")},
        errors_=(404, 409),
    )
    def post(self, request):
        data = validate(CreateInput, request.data)
        return Response(
            {
                "data": services.admin_create(
                    self.auth.user_id,
                    technology_id=data["technology_id"],
                    candidate_id=data["candidate_id"],
                    problem_id=data["problem_id"],
                    note=data.get("note", ""),
                )
            },
            status=201,
        )


class AdminCandidatesView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBinomesCandidates",
        summary="Rechercher un membre congolais",
        description=f"Permission `{ADMIN_PERMISSION}`. Comptes étudiant ou chercheur actifs (25 au plus).",
        parameters=[OpenApiParameter("q", str, description="Nom ou adresse électronique.")],
        responses={200: envelope(s.CandidateSearchItem, many=True)},
    )
    def get(self, request):
        return Response({"data": services.admin_candidates(request.query_params.get("q"))})


class AdminConfigView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBinomesConfigRetrieve",
        summary="Paramètres du guichet Co-Research",
        description=f"Permission `{ADMIN_PERMISSION}`. Bornes de la bourse de R&D.",
        responses={200: envelope(s.Bounds)},
    )
    def get(self, request):
        return Response({"data": services.config_dict()})

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBinomesConfigUpdate",
        summary="Modifier les bornes de la bourse de R&D",
        description=f"Permission `{ADMIN_PERMISSION}`. Journalisé.",
        request=ConfigInput,
        responses={200: envelope(s.Bounds)},
    )
    def put(self, request):
        return Response({"data": services.admin_update_config(self.auth.user_id, validate(ConfigInput, request.data))})


class AdminDetailView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBinomesRetrieve",
        summary="Détail d'un binôme",
        description=f"Permission `{ADMIN_PERMISSION}`. Nom réel de l'entreprise, y compris pour un verrou anonyme.",
        parameters=[ID_PARAM],
        responses={200: envelope(s.BinomeDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.admin_detail(id)})

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBinomesUpdate",
        summary="Mettre à jour les rubriques d'un binôme",
        description=(
            f"Permission `{ADMIN_PERMISSION}`. Rubriques : immersion, capital (règle des 51 % / 49 %), plan de "
            "compagnonnage (12 à 24 mois), MPME, bourse de R&D (bornes paramétrées), contrat de sous-traitance, "
            "Welcoming Package. 409 si le binôme est clos."
        ),
        parameters=[ID_PARAM],
        request=UpdateInput,
        responses={200: envelope(s.BinomeDetail)},
        errors_=(404, 409),
    )
    def patch(self, request, id):
        return Response({"data": services.admin_update(self.auth.user_id, id, validate(UpdateInput, request.data))})


class AdminMilestonesView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBinomesMilestoneAdd",
        summary="Ajouter un jalon au plan de compagnonnage",
        description=f"Permission `{ADMIN_PERMISSION}`. La durée du plan doit être fixée (409 sinon).",
        parameters=[ID_PARAM],
        request=MilestoneInput,
        responses={200: envelope(s.BinomeDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        return Response({"data": services.admin_add_milestone(self.auth.user_id, id, validate(MilestoneInput, request.data))})


class AdminMilestoneDetailView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBinomesMilestoneUpdate",
        summary="Mettre à jour un jalon",
        description=f"Permission `{ADMIN_PERMISSION}`. Un jalon n'est jamais supprimé : il peut être abandonné.",
        parameters=[ID_PARAM, OpenApiParameter("milestone_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Jalon.")],
        request=MilestoneUpdateInput,
        responses={200: envelope(s.BinomeDetail)},
        errors_=(404, 409),
    )
    def patch(self, request, id, milestone_id):
        data = validate(MilestoneUpdateInput, request.data)
        return Response({"data": services.admin_update_milestone(self.auth.user_id, id, milestone_id, data)})


class AdminTransitionView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminBinomesTransition",
        summary="Faire avancer, arrêter ou commenter un binôme",
        description=(
            f"Permission `{ADMIN_PERMISSION}`. ADVANCE : étape suivante (ou achèvement à l'étape 5), 409 avec la liste "
            "des conditions manquantes sinon ; ABANDON : arrêt du parcours (commentaire requis) ; COMMENT : message "
            "aux deux membres. Les membres sont notifiés."
        ),
        parameters=[ID_PARAM],
        request=TransitionInput,
        responses={200: envelope(s.BinomeDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(TransitionInput, request.data)
        return Response({"data": services.admin_transition(self.auth.user_id, id, data["action"], data.get("comment"))})
