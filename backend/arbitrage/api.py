"""
Routes /api/v1/arbitrage — moteur d'evaluation et d'arbitrage (MoU Partie III).

Autorisation en deux temps : la permission RBAC de la route, puis le perimetre
dans le service (proprietaire de l'entite, invitation d'auditeur active,
Comite d'evaluation LSO ou lecture globale). Une ressource hors perimetre repond 404, jamais 403, pour ne pas
reveler son existence.
"""
from decimal import Decimal

from django.http import HttpResponse
from djangorestframework_camel_case.util import underscoreize
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from arbitrage import lso, services
from arbitrage import schemas as s
from arbitrage.models import (
    AttestationStatus,
    AuditorInvitation,
    Decision,
    EvaluatedEntity,
    Evaluation,
    EvaluationStatus,
    GridCode,
    GridTemplate,
    IndexAction,
    IndexActionStatus,
    IndexActivation,
    LsoSector,
    LsoStage,
    ThresholdSet,
)
from contact.catalog import PROVINCES
from core.errors import NotFoundError
from core.internal_access import InternalApiView
from core.openapi import api_doc, envelope
from core.serialization import model_dict, to_json_value
from core.validators import validate
from core.views import ApiView
from documents.schemas import DownloadLink
from documents.services import generate_download_link

PUBLIC_LIMIT = (60, 60)
PERIOD_FIELD = {"max_length": 16, "min_length": 4}


# --- Serialisation ----------------------------------------------------------------------


def grid_json(grid: GridTemplate) -> dict:
    data = model_dict(grid, exclude=("created_by",))
    data["pillars"] = [
        {
            **model_dict(p, exclude=("grid",)),
            "criteria": [model_dict(c, exclude=("grid", "pillar")) for c in p.criteria.all()],
        }
        for p in grid.pillars.prefetch_related("criteria")
    ]
    return data


def entity_json(entity: EvaluatedEntity, detail: bool = False) -> dict:
    data = model_dict(entity)
    if detail:
        data["beneficialOwners"] = [model_dict(b, exclude=("entity",)) for b in entity.beneficial_owners.all()]
        data["rseDotations"] = [model_dict(r, exclude=("entity",)) for r in entity.rse_dotations.order_by("-due_date")]
        data["evaluations"] = [evaluation_json(e) for e in entity.evaluations.select_related("grid").order_by("-created_at")]
        data["decisions"] = [decision_json(d) for d in entity.decisions.all()]
    return data


def evaluation_json(evaluation: Evaluation, detail: bool = False) -> dict:
    data = model_dict(evaluation)
    data["gridCode"] = evaluation.grid.code
    data["gridVersion"] = evaluation.grid.version
    if detail:
        data["scores"] = [
            {
                "ref": s.criterion.ref,
                "score": to_json_value(s.score),
                "comment": s.comment,
                "evidence": [{"id": str(d.id), "originalName": d.original_name, "scanStatus": d.scan_status} for d in s.evidence.all()],
            }
            for s in evaluation.scores.select_related("criterion").prefetch_related("evidence").order_by("criterion__order")
        ]
        data["contestations"] = [model_dict(c, exclude=("evaluation",)) for c in evaluation.contestations.order_by("created_at")]
        data["certifications"] = [model_dict(c, exclude=("evaluation",)) for c in evaluation.certifications.order_by("signed_at")]
    return data


def decision_json(decision: Decision) -> dict:
    data = model_dict(decision)
    data["entityName"] = decision.entity.name
    data["thresholdVersion"] = decision.threshold_set.version
    return data


# Plafonds d'acces des vues (refus par defaut, audit du 9 novembre 2026, F1). Le perimetre objet reste dans
# `arbitrage.services` (`can_read_entity` : lecture globale, entite possedee, invitation d'audit active ; `_can_score`).
ARB_READ = ("arbitrage:read-all", "arbitrage:evaluation-own", "arbitrage:audit-scoped")
ARB_ANY = (*ARB_READ, "arbitrage:configure")
ARB_SCORE = ("arbitrage:evaluation-own", "arbitrage:decide", "arbitrage:audit-scoped")
ARB_OWNER_OR_DECIDE = ("arbitrage:evaluation-own", "arbitrage:decide")


# --- Schemas d'entree ---------------------------------------------------------------------


class EntityInput(serializers.Serializer):
    kind = serializers.ChoiceField(choices=["SME", "PRINCIPAL"], required=False)
    name = serializers.CharField(min_length=2, max_length=200)
    rccm = serializers.CharField(max_length=60, required=False, allow_blank=True)
    nif = serializers.CharField(max_length=60, required=False, allow_blank=True)
    arsp_number = serializers.CharField(max_length=60, required=False, allow_blank=True)
    sector = serializers.CharField(max_length=200, required=False, allow_blank=True)
    territory = serializers.CharField(max_length=200, required=False, allow_blank=True)
    owner_id = serializers.UUIDField(required=False)


class BeneficialOwnerInput(serializers.Serializer):
    full_name = serializers.CharField(max_length=200)
    nationality = serializers.CharField(max_length=80)
    share_percent = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=Decimal("0.01"), max_value=Decimal("100"))
    is_pep = serializers.BooleanField(default=False)


class RseInput(serializers.Serializer):
    period = serializers.CharField(**PERIOD_FIELD)
    amount_due = serializers.DecimalField(max_digits=16, decimal_places=2, min_value=Decimal("0"))
    due_date = serializers.DateField()
    amount_paid = serializers.DecimalField(max_digits=16, decimal_places=2, min_value=Decimal("0"), default=Decimal("0"))
    paid_at = serializers.DateField(required=False, allow_null=True)
    proof_id = serializers.UUIDField(required=False, allow_null=True)


class CreateEvaluationInput(serializers.Serializer):
    entity_id = serializers.UUIDField()
    grid_code = serializers.ChoiceField(choices=GridCode.values)
    period = serializers.CharField(**PERIOD_FIELD)


class ScoreEntry(serializers.Serializer):
    score = serializers.DecimalField(max_digits=6, decimal_places=2)
    comment = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")
    evidence = serializers.ListField(child=serializers.UUIDField(), max_length=10, required=False, default=list)


class SaveScoresInput(serializers.Serializer):
    scores = serializers.DictField(child=ScoreEntry(), allow_empty=False)


class ReasonInput(serializers.Serializer):
    reason = serializers.CharField(min_length=10, max_length=3000)


class ResolveInput(serializers.Serializer):
    accepted = serializers.BooleanField()
    resolution = serializers.CharField(min_length=5, max_length=3000)


class CertifyInput(serializers.Serializer):
    opinion = serializers.ChoiceField(choices=["CONFORME", "CONFORME_AVEC_RESERVES", "NON_CONFORME"])
    report = serializers.CharField(min_length=20, max_length=20000)


class DecisionInput(serializers.Serializer):
    period = serializers.CharField(**PERIOD_FIELD)


class InvitationInput(serializers.Serializer):
    auditor_id = serializers.UUIDField()
    entity_id = serializers.UUIDField()
    mission = serializers.CharField(min_length=10, max_length=3000)
    days = serializers.IntegerField(min_value=1, max_value=180, default=30)


class ThresholdInput(serializers.Serializer):
    class_a_min = serializers.DecimalField(max_digits=5, decimal_places=2)
    class_b_min = serializers.DecimalField(max_digits=5, decimal_places=2)
    class_c_min = serializers.DecimalField(max_digits=5, decimal_places=2)
    iiac_reject_below = serializers.DecimalField(max_digits=5, decimal_places=2)
    iiac_clear_from = serializers.DecimalField(max_digits=5, decimal_places=2)
    iac_veto_below = serializers.DecimalField(max_digits=5, decimal_places=2)
    discordance_min_gap = serializers.DecimalField(max_digits=5, decimal_places=2)
    lso_weight_pcl = serializers.DecimalField(max_digits=4, decimal_places=3)
    lso_weight_iac = serializers.DecimalField(max_digits=4, decimal_places=3)
    rse_max_delay_months = serializers.IntegerField(min_value=1, max_value=36)
    rse_zeroed_pcl_pillar = serializers.CharField(max_length=8)
    note = serializers.CharField(min_length=10, max_length=2000)

    def validate(self, attrs):
        if not attrs["class_c_min"] < attrs["class_b_min"] < attrs["class_a_min"] <= 100:
            raise serializers.ValidationError("Les paliers doivent verifier C < B < A <= 100.")
        if not attrs["iiac_reject_below"] <= attrs["iiac_clear_from"]:
            raise serializers.ValidationError("Le seuil de deblocage IIAC doit etre superieur ou egal au seuil de rejet.")
        if attrs["lso_weight_pcl"] + attrs["lso_weight_iac"] != 1:
            raise serializers.ValidationError("Les ponderations LSO doivent totaliser 1.")
        return attrs


class GridRevisionInput(serializers.Serializer):
    changes = serializers.DictField(child=serializers.DictField(), allow_empty=False)
    note = serializers.CharField(min_length=10, max_length=2000)


# --- Referentiels ------------------------------------------------------------------------


class GridListView(ApiView):
    required_permission = ARB_ANY
    @api_doc(
        tag=s.TAG_REFERENTIALS,
        operation_id="arbitrageGridsList",
        summary="Lister les grilles publiees",
        description=(
            "Version publiee de chaque grille (IIAC, PCL, IAC, IVP, SIC), avec piliers et criteres."
        ),
        responses={200: envelope(s.GridSchema, many=True)},
    )
    def get(self, request):
        grids = GridTemplate.objects.filter(status="PUBLISHED").order_by("code")
        return Response({"data": [grid_json(g) for g in grids]})


class GridDetailView(ApiView):
    required_permission = ARB_ANY
    @api_doc(
        tag=s.TAG_REFERENTIALS,
        operation_id="arbitrageGridsRetrieve",
        summary="Detail d'une grille et historique des versions",
        description=(
            "Version publiee de la grille et liste de toutes ses versions."
        ),
        parameters=[
            OpenApiParameter("code", str, OpenApiParameter.PATH, enum=GridCode.values, description="Code de la grille."),
            OpenApiParameter("version", int, description="Version demandee (par defaut la version publiee)."),
        ],
        responses={200: envelope(s.GridDetail)},
        errors_=(404,),
    )
    def get(self, request, code):
        if code not in GridCode.values:
            raise NotFoundError("Grille introuvable.")
        fields = ("id", "version", "status", "change_note", "published_at")
        history = [model_dict(g, only=fields) for g in GridTemplate.objects.filter(code=code)]
        version = request.query_params.get("version")
        if version:
            grid = GridTemplate.objects.filter(code=code, version=int(version) if version.isdigit() else -1).first()
            if not grid:
                raise NotFoundError("Version de grille introuvable.")
        else:
            grid = services.published_grid(code)
        return Response({"data": {**grid_json(grid), "history": history}})


class GridRevisionView(ApiView):
    required_permission = "arbitrage:configure"

    @api_doc(
        tag=s.TAG_REFERENTIALS,
        operation_id="arbitrageGridsPublishRevision",
        summary="Publier une revision de grille",
        description=(
            "Permission `arbitrage:configure`. Cree et publie une nouvelle version a partir de la version publiee, en appliquant "
            "`changes` (reference de critere -> champs modifies, cles internes en camelCase). Le total de la grille doit "
            "rester inchange ; la version precedente passe au statut RETIRED."
        ),
        parameters=[OpenApiParameter("code", str, OpenApiParameter.PATH, enum=GridCode.values, description="Code de la grille.")],
        request=GridRevisionInput,
        responses={201: OpenApiResponse(envelope(s.GridSchema), description="Nouvelle version publiee.")},
        errors_=(404,),
    )
    def post(self, request, code):
        if code not in GridCode.values:
            raise NotFoundError("Grille introuvable.")
        data = validate(GridRevisionInput, request.data)
        # `changes` echappe a la conversion camelCase (cles = references de criteres) : on convertit les champs internes.
        changes = {ref: underscoreize(fields) for ref, fields in data["changes"].items()}
        grid = services.publish_grid_revision(self.auth.user_id, code, changes, data["note"])
        return Response({"data": grid_json(grid)}, status=201)


class ThresholdView(ApiView):
    required_permission = {"GET": ARB_ANY, "POST": "arbitrage:configure"}

    @api_doc(
        tag=s.TAG_REFERENTIALS,
        operation_id="arbitrageThresholdsRetrieve",
        summary="Consulter les seuils de decision",
        description=(
            "Jeu de seuils actif et historique des versions."
        ),
        responses={200: envelope(s.ThresholdOverview)},
        errors_=(409,),
    )
    def get(self, request):
        return Response(
            {
                "data": {
                    "active": model_dict(services.active_thresholds()),
                    "history": [model_dict(t) for t in ThresholdSet.objects.all()],
                }
            }
        )

    @api_doc(
        tag=s.TAG_REFERENTIALS,
        operation_id="arbitrageThresholdsCreate",
        summary="Publier une nouvelle version des seuils",
        description=(
            "Permission `arbitrage:configure`. Contraintes : C < B < A <= 100, seuil de deblocage IIAC >= seuil de rejet, "
            "ponderations LSO de somme 1. La nouvelle version devient active."
        ),
        request=ThresholdInput,
        responses={201: OpenApiResponse(envelope(s.ThresholdSetSchema), description="Seuils publies.")},
    )
    def post(self, request):
        data = validate(ThresholdInput, request.data)
        note = data.pop("note")
        return Response({"data": model_dict(services.create_threshold_version(self.auth.user_id, data, note))}, status=201)


# --- Entites --------------------------------------------------------------------------------


class EntityListView(ApiView):
    required_permission = {"GET": ARB_READ, "POST": ("arbitrage:evaluation-own", "role:ADMIN")}
    @api_doc(
        tag=s.TAG_ENTITIES,
        operation_id="arbitrageEntitiesList",
        summary="Lister les entites evaluees",
        description=(
            "Entites visibles par l'appelant : toutes pour les comptes a lecture globale, sinon les siennes ou celles couvertes par "
            "une invitation d'auditeur active."
        ),
        responses={200: envelope(s.EntitySchema, many=True)},
    )
    def get(self, request):
        return Response({"data": [entity_json(e) for e in services.entities_for(self.auth).order_by("name")]})

    @api_doc(
        tag=s.TAG_ENTITIES,
        operation_id="arbitrageEntitiesCreate",
        summary="Enregistrer une entite",
        description=(
            "Une MPME ou un donneur d'ordre declare sa propre entite (type deduit de son role) ; un ADMIN peut choisir le type."
        ),
        request=EntityInput,
        responses={201: OpenApiResponse(envelope(s.EntitySchema), description="Entite creee.")},
        errors_=(403,),
    )
    def post(self, request):
        data = validate(EntityInput, request.data)
        return Response({"data": entity_json(services.create_entity(self.auth, data))}, status=201)


class EntityDetailView(ApiView):
    required_permission = ARB_READ
    @api_doc(
        tag=s.TAG_ENTITIES,
        operation_id="arbitrageEntitiesRetrieve",
        summary="Detail d'une entite",
        description=(
            "Beneficiaires effectifs, dotations RSE, evaluations et decisions. Hors perimetre de l'appelant, "
            "la ressource repond 404 (jamais 403) pour ne pas reveler son existence."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'entite.")],
        responses={200: envelope(s.EntityDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": entity_json(services.get_entity_for(self.auth, _uuid(id)), detail=True)})


class BeneficialOwnerView(ApiView):
    required_permission = ARB_OWNER_OR_DECIDE
    @api_doc(
        tag=s.TAG_ENTITIES,
        operation_id="arbitrageEntitiesAddBeneficialOwner",
        summary="Declarer un beneficiaire effectif",
        description=(
            "Proprietaire de l'entite ou compte habilite a decider. Le total des parts ne peut pas depasser 100 %."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'entite.")],
        request=BeneficialOwnerInput,
        responses={201: OpenApiResponse(envelope(s.BeneficialOwnerSchema), description="Beneficiaire enregistre.")},
        errors_=(403, 404),
    )
    def post(self, request, id):
        data = validate(BeneficialOwnerInput, request.data)
        return Response({"data": model_dict(services.add_beneficial_owner(self.auth, _uuid(id), data), exclude=("entity",))}, status=201)


class RseView(ApiView):
    required_permission = ARB_OWNER_OR_DECIDE
    @api_doc(
        tag=s.TAG_ENTITIES,
        operation_id="arbitrageEntitiesDeclareRse",
        summary="Declarer une dotation RSE",
        description=(
            "Proprietaire de l'entite ou compte habilite a decider. `proofId` reference un document televerse (preuve de paiement)."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'entite.")],
        request=RseInput,
        responses={201: OpenApiResponse(envelope(s.RseDotationSchema), description="Dotation enregistree.")},
        errors_=(403, 404),
    )
    def post(self, request, id):
        data = validate(RseInput, request.data)
        return Response({"data": model_dict(services.declare_rse(self.auth, _uuid(id), data), exclude=("entity",))}, status=201)


class EntityDecisionView(ApiView):
    required_permission = "arbitrage:decide"

    @api_doc(
        tag=s.TAG_DECISIONS,
        operation_id="arbitrageDecisionsRender",
        summary="Rendre une decision LSO",
        description=(
            "Permission `arbitrage:decide`. Combine les evaluations validees (IIAC, PCL, IAC) de la periode selon les seuils actifs ; "
            "le document PDF de la decision (remis a l'entreprise, non public) est genere de facon asynchrone."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'entite.")],
        request=DecisionInput,
        responses={201: OpenApiResponse(envelope(s.DecisionSchema), description="Decision rendue.")},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(DecisionInput, request.data)
        return Response({"data": decision_json(services.render_decision(self.auth, _uuid(id), data["period"]))}, status=201)


# --- Evaluations ------------------------------------------------------------------------------


class EvaluationListView(ApiView):
    required_permission = {"GET": ARB_READ, "POST": ARB_SCORE}
    @api_doc(
        tag=s.TAG_EVALUATIONS,
        operation_id="arbitrageEvaluationsList",
        summary="Lister les evaluations du perimetre",
        description="File de travail : evaluations des entites visibles par l'appelant (les siennes, toutes en lecture globale).",
        parameters=[
            OpenApiParameter("status", str, enum=EvaluationStatus.values, description="Filtre par statut."),
            OpenApiParameter("gridCode", str, enum=GridCode.values, description="Filtre par grille."),
        ],
        responses={200: envelope(s.EvaluationListItem, many=True)},
    )
    def get(self, request):
        items = services.evaluations_for(self.auth, request.query_params.get("status"), request.query_params.get("gridCode"))[:500]
        return Response({"data": [{**evaluation_json(e), "entityName": e.entity.name} for e in items]})

    @api_doc(
        tag=s.TAG_EVALUATIONS,
        operation_id="arbitrageEvaluationsCreate",
        summary="Ouvrir une evaluation",
        description=(
            "Cree une evaluation au statut DRAFT sur la grille publiee demandee, pour une entite du perimetre de l'appelant."
        ),
        request=CreateEvaluationInput,
        responses={201: OpenApiResponse(envelope(s.EvaluationDetail), description="Evaluation creee.")},
        errors_=(403, 404, 409),
    )
    def post(self, request):
        data = validate(CreateEvaluationInput, request.data)
        evaluation = services.create_evaluation(self.auth, data["entity_id"], data["grid_code"], data["period"])
        return Response({"data": evaluation_json(evaluation, detail=True)}, status=201)


class EvaluationDetailView(ApiView):
    required_permission = {"GET": ARB_READ, "PATCH": ARB_SCORE}
    @api_doc(
        tag=s.TAG_EVALUATIONS,
        operation_id="arbitrageEvaluationsRetrieve",
        summary="Detail d'une evaluation",
        description=(
            "Notes, justificatifs, contestations et avis d'audit. Hors perimetre de l'appelant, la ressource repond 404 (jamais 403) "
            "pour ne pas reveler son existence."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'evaluation.")],
        responses={200: envelope(s.EvaluationDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": evaluation_json(services.get_evaluation_for(self.auth, _uuid(id)), detail=True)})

    @api_doc(
        tag=s.TAG_EVALUATIONS,
        operation_id="arbitrageEvaluationsSaveScores",
        summary="Enregistrer des notes",
        description=(
            "Evaluation en brouillon uniquement. `scores` : reference de critere -> `{score, comment, evidence}` ; "
            "chaque note est bornee par le maximum du critere."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'evaluation.")],
        request=SaveScoresInput,
        responses={200: envelope(s.EvaluationDetail)},
        errors_=(403, 404, 409),
    )
    def patch(self, request, id):
        data = validate(SaveScoresInput, request.data)
        evaluation = services.save_scores(self.auth, _uuid(id), data["scores"])
        return Response({"data": evaluation_json(evaluation, detail=True)})


class EvaluationSubmitView(ApiView):
    required_permission = ARB_SCORE
    @api_doc(
        tag=s.TAG_EVALUATIONS,
        operation_id="arbitrageEvaluationsSubmit",
        summary="Soumettre une evaluation",
        description=(
            "Calcule le score, la classe et les verrous, puis passe l'evaluation au statut SUBMITTED. 400 si des notes manquent. Aucun corps."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'evaluation.")],
        request=None,
        responses={200: envelope(s.EvaluationDetail)},
        errors_=(400, 403, 404, 409),
    )
    def post(self, request, id):
        return Response({"data": evaluation_json(services.submit_evaluation(self.auth, _uuid(id)), detail=True)})


class EvaluationValidateView(ApiView):
    required_permission = "arbitrage:decide"

    @api_doc(
        tag=s.TAG_EVALUATIONS,
        operation_id="arbitrageEvaluationsValidate",
        summary="Valider une evaluation",
        description=(
            "Permission `arbitrage:decide`. Seule une evaluation soumise (ou en audit) sans contestation ouverte peut etre validee. "
            "Aucun corps."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'evaluation.")],
        request=None,
        responses={200: envelope(s.EvaluationDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        return Response({"data": evaluation_json(services.validate_evaluation(self.auth, _uuid(id)), detail=True)})


class EvaluationReviseView(ApiView):
    required_permission = ARB_SCORE
    @api_doc(
        tag=s.TAG_EVALUATIONS,
        operation_id="arbitrageEvaluationsRevise",
        summary="Reviser une evaluation",
        description=(
            "Ouvre une nouvelle evaluation en brouillon qui reprend les notes de l'evaluation revisee ; le motif est trace."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'evaluation.")],
        request=ReasonInput,
        responses={201: OpenApiResponse(envelope(s.EvaluationDetail), description="Revision creee.")},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(ReasonInput, request.data)
        return Response({"data": evaluation_json(services.revise_evaluation(self.auth, _uuid(id), data["reason"]), detail=True)}, status=201)


class EvaluationContestView(ApiView):
    required_permission = ARB_READ
    @api_doc(
        tag=s.TAG_EVALUATIONS,
        operation_id="arbitrageEvaluationsContest",
        summary="Contester une evaluation",
        description=(
            "Ouvre une contestation motivee sur une evaluation soumise ou validee."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'evaluation.")],
        request=ReasonInput,
        responses={201: OpenApiResponse(envelope(s.ContestationSchema), description="Contestation ouverte.")},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(ReasonInput, request.data)
        return Response({"data": model_dict(services.contest_evaluation(self.auth, _uuid(id), data["reason"]))}, status=201)


class EvaluationCertifyView(ApiView):
    required_permission = "arbitrage:audit-scoped"

    @api_doc(
        tag=s.TAG_EVALUATIONS,
        operation_id="arbitrageEvaluationsAuditOpinion",
        summary="Rendre un avis d'audit sur une evaluation (auditeur)",
        description=(
            "Permission `arbitrage:audit-scoped` et invitation active sur l'entite. Le rapport est signe (empreinte)."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'evaluation.")],
        request=CertifyInput,
        responses={201: OpenApiResponse(envelope(s.CertificationSchema), description="Avis d'audit enregistre.")},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(CertifyInput, request.data)
        return Response({"data": model_dict(services.certify(self.auth, _uuid(id), data["opinion"], data["report"]))}, status=201)


class ContestationResolveView(ApiView):
    required_permission = "arbitrage:decide"

    @api_doc(
        tag=s.TAG_EVALUATIONS,
        operation_id="arbitrageContestationsResolve",
        summary="Trancher une contestation",
        description=(
            "Permission `arbitrage:decide`. Acceptee ou rejetee, avec resolution motivee."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la contestation.")],
        request=ResolveInput,
        responses={200: envelope(s.ContestationSchema)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(ResolveInput, request.data)
        return Response({"data": model_dict(services.resolve_contestation(self.auth, _uuid(id), data["accepted"], data["resolution"]))})


# --- Decisions, dossier LSO, index public (specification GCL-LSO-2026-01-DEV) -------------------------------------------


ARB_DECISION_READ = (*ARB_READ, "arbitrage:index-publish")
LSO_STAFF = ("arbitrage:lso-committee", "arbitrage:index-publish", "arbitrage:read-all")
ID_PARAM = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la decision.")
NUMBER_PARAM = OpenApiParameter("numero", str, OpenApiParameter.PATH, description="Numero d'attestation GCL-LSO-AAAA-NNNNN.")
INDEX_PARAMS = [
    OpenApiParameter("q", str, description="Recherche libre : entreprise, site, numero d'attestation."),
    OpenApiParameter("province", str, description="Province (libelle exact, 26 provinces)."),
    OpenApiParameter("secteur", str, enum=LsoSector.values, description="Secteur."),
    OpenApiParameter("classe", str, enum=["A", "B"], description="Classe."),
    OpenApiParameter("statut", str, enum=AttestationStatus.values, description="Statut de l'attestation."),
    OpenApiParameter("historique", bool, description="Vrai : affiche aussi les attestations expirees, retirees et remplacees."),
    OpenApiParameter("tri", str, enum=list(lso.SORTS), description="Tri : date (defaut, plus recentes d'abord), entreprise ou classe."),
    OpenApiParameter("page", int, description="Page (25 lignes par page)."),
]
VERIFY_LIMIT = (30, 60)


def _index_params(request) -> dict:
    p = request.query_params
    return {
        "q": p.get("q", "")[:120],
        "province": p.get("province", ""),
        "secteur": p.get("secteur", ""),
        "classe": p.get("classe", ""),
        "statut": p.get("statut", "") if p.get("statut", "") in AttestationStatus.values else "",
        "historique": p.get("historique", "").lower() in ("1", "true", "oui"),
        "tri": p.get("tri", "date"),
        "page": p.get("page", "1") if p.get("page", "1").isdigit() else "1",
    }


def _user_name(user) -> str | None:
    return user.full_name if user else None


def lso_decision_json(decision: Decision) -> dict:
    """Decision complete pour l'espace interne et l'entreprise elle-meme (notes par indicateur, motifs, observations)."""
    data = decision_json(decision)
    ends = lso.contradiction_ends_on(decision)
    data.update(
        {
            "fileNumber": decision.file_number,
            "degree": lso.DEGREES.get(decision.classification, ""),
            "decisionLabel": lso.decision_label(decision.classification),
            "contradictionEndsOn": ends.isoformat() if ends else None,
            "publicationBlockers": lso.publication_blockers(decision),
            "observations": [
                {"id": str(o.id), "body": o.body, "createdAt": to_json_value(o.created_at), "authorName": _user_name(o.author)}
                for o in decision.observations.select_related("author")
            ],
            "history": lso.public_json(decision, with_history=True)["history"],
        }
    )
    return data


class DossierInput(serializers.Serializer):
    site = serializers.CharField(max_length=200, required=False, allow_blank=True)
    province = serializers.ChoiceField(choices=PROVINCES, required=False, allow_blank=True)
    lso_sector = serializers.ChoiceField(choices=LsoSector.values, required=False, allow_blank=True)
    eliminatory_clause = serializers.BooleanField(required=False)
    gcl_group_link = serializers.BooleanField(required=False)
    total_note = serializers.IntegerField(min_value=0, max_value=100, required=False, allow_null=True)
    pillar_notes = serializers.ListField(
        child=serializers.IntegerField(min_value=0, max_value=lso.PILLAR_MAX), min_length=5, max_length=5, required=False, allow_empty=True
    )
    indicator_notes = serializers.ListField(
        child=serializers.IntegerField(min_value=0, max_value=lso.INDICATOR_MAX), min_length=20, max_length=20, required=False, allow_empty=True
    )
    supersedes_id = serializers.UUIDField(required=False, allow_null=True)


class NotifyInput(serializers.Serializer):
    notified_on = serializers.DateField(required=False, allow_null=True)


class LsoObservationInput(serializers.Serializer):
    body = serializers.CharField(min_length=10, max_length=10000)


class CommitteeDecisionInput(serializers.Serializer):
    decided_on = serializers.DateField()
    reasons = serializers.CharField(min_length=20, max_length=20000)


class CorrectionInput(serializers.Serializer):
    site = serializers.CharField(max_length=200, required=False)
    province = serializers.ChoiceField(choices=PROVINCES, required=False)
    lso_sector = serializers.ChoiceField(choices=LsoSector.values, required=False)
    gcl_group_link = serializers.BooleanField(required=False)
    reason = serializers.CharField(min_length=10, max_length=3000)


class IndexActionInput(serializers.Serializer):
    action = serializers.ChoiceField(choices=IndexAction.values)
    reason = serializers.CharField(max_length=3000, required=False, allow_blank=True, default="")


class DecisionListView(ApiView):
    required_permission = LSO_STAFF

    @api_doc(
        tag=s.TAG_DECISIONS,
        operation_id="arbitrageDecisionsList",
        summary="Lister les decisions LSO",
        description="Comite d'evaluation LSO, Coordination Generale, lecture globale. Filtre facultatif par etape du cycle.",
        parameters=[OpenApiParameter("etape", str, enum=LsoStage.values, description="Etape du cycle.")],
        responses={200: envelope(s.DecisionSchema, many=True)},
    )
    def get(self, request):
        qs = Decision.objects.select_related("entity", "threshold_set").order_by("-decided_at")
        stage = request.query_params.get("etape")
        if stage in LsoStage.values:
            qs = qs.filter(stage=stage)
        return Response({"data": [decision_json(d) for d in qs[:500]]})


class DecisionDetailView(ApiView):
    required_permission = ARB_DECISION_READ

    @api_doc(
        tag=s.TAG_DECISIONS,
        operation_id="arbitrageDecisionsRetrieve",
        summary="Detail d'une decision",
        description=(
            "Decision, dossier LSO (notes par indicateur, motifs, observations, historique) et motifs de refus de publication. "
            "Hors perimetre de l'appelant, la ressource repond 404 (jamais 403) pour ne pas reveler son existence."
        ),
        parameters=[ID_PARAM],
        responses={200: envelope(s.LsoDecisionSchema)},
        errors_=(404,),
    )
    def get(self, request, id):
        if self.auth.has("arbitrage:index-publish"):
            decision = Decision.objects.select_related("entity", "threshold_set").filter(id=_uuid(id)).first()
            if not decision:
                raise NotFoundError("Decision introuvable.")
        else:
            decision = services.get_decision_for(self.auth, _uuid(id))
        return Response({"data": lso_decision_json(decision)})


class DecisionDocumentView(ApiView):
    required_permission = ARB_READ

    @api_doc(
        tag=s.TAG_DECISIONS,
        operation_id="arbitrageDecisionsDocumentLink",
        summary="Lien de telechargement du document de decision",
        description=(
            "Lien signe (15 min) vers le document PDF de la decision remis a l'entreprise (non public) ; 404 tant qu'il est en "
            "cours de generation. Aucun corps."
        ),
        parameters=[ID_PARAM],
        request=None,
        responses={200: envelope(DownloadLink)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        decision = services.get_decision_for(self.auth, _uuid(id))
        if not decision.decision_document_id:
            raise NotFoundError("Document en cours de generation, reessayez dans un instant.")
        token = generate_download_link(decision.decision_document_id, self.auth)
        return Response({"data": {"url": f"/api/v1/documents/download?token={token}", "expiresInSeconds": 900}})


def _lso_doc(operation_id: str, summary: str, description: str, request, errors=(400, 404, 409)):
    return api_doc(
        tag=s.TAG_DECISIONS,
        operation_id=operation_id,
        summary=summary,
        description=description,
        parameters=[ID_PARAM],
        request=request,
        responses={200: envelope(s.LsoDecisionSchema)},
        errors_=errors,
    )


class DecisionDossierView(InternalApiView):
    required_permission = "arbitrage:lso-committee"

    @_lso_doc(
        "arbitrageDecisionsDossierUpdate",
        "Saisir le dossier LSO d'un site (brouillon)",
        "Comite d'evaluation LSO. Site, province, secteur, notes (5 piliers sur 20, 20 indicateurs sur 5), clause eliminatoire, "
        "lien declare avec GCL Group SAS. La classe est recalculee (clause eliminatoire : D). La somme des piliers doit egaler la "
        "note totale.",
        DossierInput,
    )
    def patch(self, request, id):
        data = validate(DossierInput, request.data)
        return Response({"data": lso_decision_json(lso.save_dossier(self.auth, _uuid(id), data))})


class DecisionNotifyView(InternalApiView):
    required_permission = "arbitrage:lso-committee"

    @_lso_doc(
        "arbitrageDecisionsNotifyProject",
        "Enregistrer la notification du projet de decision",
        "Secretariat du Comite d'evaluation LSO. Ouvre la contradiction de 30 jours ; l'entreprise est avertie.",
        NotifyInput,
    )
    def post(self, request, id):
        data = validate(NotifyInput, request.data)
        return Response({"data": lso_decision_json(lso.notify_project(self.auth, _uuid(id), data.get("notified_on")))})


class DecisionObservationView(InternalApiView):
    required_permission = ("arbitrage:lso-committee", "arbitrage:decision-read-own")

    @api_doc(
        tag=s.TAG_DECISIONS,
        operation_id="arbitrageDecisionsObservationsCreate",
        summary="Deposer des observations pendant la contradiction",
        description="Entreprise evaluee (pendant les 30 jours) ou Secretariat du Comite (observations recues).",
        parameters=[ID_PARAM],
        request=LsoObservationInput,
        responses={201: envelope(s.LsoObservation)},
        errors_=(400, 404, 409),
    )
    def post(self, request, id):
        data = validate(LsoObservationInput, request.data)
        o = lso.add_observation(self.auth, _uuid(id), data["body"])
        return Response(
            {"data": {"id": str(o.id), "body": o.body, "createdAt": to_json_value(o.created_at), "authorName": o.author.full_name}},
            status=201,
        )


class DecisionCommitteeView(InternalApiView):
    required_permission = "arbitrage:lso-committee"

    @_lso_doc(
        "arbitrageDecisionsCommitteeDecision",
        "Enregistrer la decision motivee du Comite",
        "Secretariat du Comite d'evaluation LSO. 409 « Délai de contradiction non écoulé » avant 30 jours.",
        CommitteeDecisionInput,
    )
    def post(self, request, id):
        data = validate(CommitteeDecisionInput, request.data)
        return Response({"data": lso_decision_json(lso.record_committee_decision(self.auth, _uuid(id), data["decided_on"], data["reasons"]))})


class DecisionCommitteeValidateView(InternalApiView):
    required_permission = "arbitrage:lso-committee"

    @_lso_doc(
        "arbitrageDecisionsCommitteeValidate",
        "Valider la decision du Comite",
        "President du Comite d'evaluation LSO : valide la decision et, pour les classes A et B, en demande la publication. "
        "Une reevaluation en classe C ou D (ou une clause eliminatoire) retire l'attestation publiee qu'elle remplace.",
        None,
        errors=(404, 409),
    )
    def post(self, request, id):
        return Response({"data": lso_decision_json(lso.validate_committee_decision(self.auth, _uuid(id)))})


class DecisionStepBackView(InternalApiView):
    required_permission = "arbitrage:lso-committee"

    @_lso_doc(
        "arbitrageDecisionsStepBack",
        "Revenir a l'etape precedente",
        "Comite d'evaluation LSO ; motif obligatoire, journalise. Impossible apres publication.",
        ReasonInput,
    )
    def post(self, request, id):
        data = validate(ReasonInput, request.data)
        return Response({"data": lso_decision_json(lso.step_back(self.auth, _uuid(id), data["reason"]))})


class DecisionPublishView(ApiView):
    required_permission = "arbitrage:index-publish"

    @_lso_doc(
        "arbitrageDecisionsPublish",
        "Publier une decision dans l'index public",
        "Coordination Generale. Refus (409) si l'index n'est pas ouvert, sans date de notification, avant 30 jours de "
        "contradiction (« Délai de contradiction non écoulé »), sans decision motivee validee, si la somme des piliers differe "
        "de la note totale, et toujours pour les classes C et D. Attribue le numero GCL-LSO-AAAA-NNNNN.",
        None,
        errors=(404, 409),
    )
    def post(self, request, id):
        return Response({"data": lso_decision_json(lso.publish(self.auth, _uuid(id)))})


class DecisionWithdrawView(ApiView):
    required_permission = "arbitrage:index-publish"

    @_lso_doc(
        "arbitrageDecisionsWithdraw",
        "Retirer une attestation publiee",
        "Coordination Generale ; motif obligatoire. La ligne reste a l'index avec la mention « retirée ».",
        ReasonInput,
    )
    def post(self, request, id):
        data = validate(ReasonInput, request.data)
        return Response({"data": lso_decision_json(lso.withdraw(self.auth, _uuid(id), data["reason"]))})


class DecisionCorrectView(ApiView):
    required_permission = "arbitrage:index-publish"

    @_lso_doc(
        "arbitrageDecisionsCorrect",
        "Corriger une attestation publiee",
        "Coordination Generale. La valeur corrigee remplace l'ancienne ; une ligne datee, avec le motif, est ajoutee a l'historique.",
        CorrectionInput,
    )
    def post(self, request, id):
        data = validate(CorrectionInput, request.data)
        reason = data.pop("reason")
        return Response({"data": lso_decision_json(lso.correct(self.auth, _uuid(id), data, reason))})


class DecisionReevaluateView(InternalApiView):
    required_permission = ("arbitrage:index-publish", "arbitrage:lso-committee")

    @_lso_doc(
        "arbitrageDecisionsReevaluate",
        "Engager la reevaluation d'une attestation",
        "Statut « en réévaluation » : l'attestation reste affichee jusqu'a la nouvelle decision.",
        ReasonInput,
    )
    def post(self, request, id):
        data = validate(ReasonInput, request.data)
        return Response({"data": lso_decision_json(lso.start_reevaluation(self.auth, _uuid(id), data["reason"]))})


class VerificationView(ApiView):
    public = True
    anonymous_rate_limit = VERIFY_LIMIT

    @api_doc(
        tag=s.TAG_DECISIONS,
        operation_id="arbitrageAttestationsVerify",
        summary="Verifier une attestation LSO par son numero",
        description=(
            "Public, 30 requetes/min/IP (cible du QR code). Un numero inconnu, non publie (brouillon, contradiction), de classe C "
            "ou D, ou un index non ouvert recoivent la meme reponse 404."
        ),
        parameters=[NUMBER_PARAM],
        responses={200: envelope(s.PublicAttestationDetail)},
        errors_=(404,),
    )
    def get(self, request, numero):
        return Response({"data": lso.public_json(lso.get_attestation(numero), with_history=True)})


class VerificationSynthesisView(ApiView):
    public = True
    anonymous_rate_limit = VERIFY_LIMIT

    @api_doc(
        tag=s.TAG_DECISIONS,
        operation_id="arbitrageAttestationsSynthesisPdf",
        summary="Synthese PDF d'une attestation LSO",
        description="Public, 30 requetes/min/IP. Memes regles que la verification ; PDF genere a la demande (QR code, code-barres).",
        parameters=[NUMBER_PARAM],
        responses={(200, "application/pdf"): OpenApiResponse(OpenApiTypes.BINARY, description="Synthese PDF.")},
        errors_=(404,),
    )
    def get(self, request, numero):
        from arbitrage.tasks import build_synthesis_pdf

        decision = lso.get_attestation(numero)
        return _attachment(build_synthesis_pdf(decision), "application/pdf", f"synthese-{decision.attestation_number}.pdf")


def _attachment(content: bytes, content_type: str, filename: str) -> HttpResponse:
    response = HttpResponse(content, content_type=content_type)
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    response["Cache-Control"] = "no-store"
    response["X-Content-Type-Options"] = "nosniff"
    response["X-Robots-Tag"] = "noindex"
    return response


class PublicIndexView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_LIMIT

    @api_doc(
        tag=s.TAG_DECISIONS,
        operation_id="arbitrageIndexList",
        summary="Index public des attestations LSO",
        description=(
            "Public ; 60 requetes/min/IP. `published` = false et liste vide tant que la Coordination Generale n'a pas ouvert "
            "l'index (jamais automatiquement, jamais avant le 30 juin 2028 a 00 h 00, heure de Kinshasa). Seules les attestations "
            "des classes A et B ; par defaut les attestations en vigueur ; 25 lignes par page."
        ),
        parameters=INDEX_PARAMS,
        responses={200: envelope(s.PublicIndex)},
    )
    def get(self, request):
        data = lso.public_index(_index_params(request))
        return Response({"data": {**data, "items": [lso.public_json(d) for d in data["items"]]}})


class PublicIndexExportView(ApiView):
    public = True
    anonymous_rate_limit = (20, 60)

    @api_doc(
        tag=s.TAG_DECISIONS,
        operation_id="arbitrageIndexExport",
        summary="Telecharger l'index (CSV)",
        description="Public ; 20 requetes/min/IP. Liste filtree, champs publics seulement, UTF-8 ; 409 avant l'ouverture de l'index.",
        parameters=[p for p in INDEX_PARAMS if p.name != "page"],
        responses={(200, "text/csv"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier CSV (UTF-8).")},
        errors_=(409,),
    )
    def get(self, request):
        content, name = lso.export_csv(_index_params(request))
        return _attachment(content, "text/csv; charset=utf-8", name)


class PublicIndexPreviewView(InternalApiView):
    required_permission = ("arbitrage:index-activate", "arbitrage:lso-committee")

    @api_doc(
        tag=s.TAG_DECISIONS,
        operation_id="arbitrageIndexPreview",
        summary="Apercu interne de l'index (repetition)",
        description=(
            "Comptes internes (Coordination Generale, Comite d'evaluation LSO). Pendant une repetition : ce que l'index montrerait, "
            "decisions publiables comprises, sans numero ni publication. 409 hors repetition et avant l'ouverture."
        ),
        parameters=[p for p in INDEX_PARAMS if p.name != "page"],
        responses={200: envelope(s.IndexPreview)},
        errors_=(409,),
    )
    def get(self, request):
        data = lso.preview(self.auth, _index_params(request))
        return Response({"data": {**data, "items": [lso.public_json(d) for d in data["items"]]}})


def index_action_json(entry: IndexActivation) -> dict:
    return {
        "id": str(entry.id),
        "action": entry.action,
        "actionLabel": IndexAction(entry.action).label,
        "status": entry.status,
        "statusLabel": IndexActionStatus(entry.status).label,
        "reason": entry.reason,
        "requestedById": str(entry.requested_by_id),
        "requestedByName": _user_name(entry.requested_by),
        "requestedAt": to_json_value(entry.requested_at),
        "expiresAt": to_json_value(entry.expires_at),
        "confirmedByName": _user_name(entry.confirmed_by),
        "confirmedAt": to_json_value(entry.confirmed_at),
        "closedByName": _user_name(entry.closed_by),
        "closedAt": to_json_value(entry.closed_at),
    }


class PublicIndexActivationView(ApiView):
    required_permission = "arbitrage:index-activate"

    @api_doc(
        tag=s.TAG_DECISIONS,
        operation_id="arbitrageIndexActivationState",
        summary="Etat de l'index et journal des activations",
        description="Coordination Generale : etat (ouvert, repetition), date d'ouverture, demande en attente et journal.",
        responses={200: envelope(s.IndexActivationState)},
    )
    def get(self, request):
        state = lso.activation_state(self.auth)
        return Response(
            {
                "data": {
                    **state,
                    "pending": index_action_json(state["pending"]) if state["pending"] else None,
                    "journal": [index_action_json(e) for e in state["journal"]],
                }
            }
        )

    @api_doc(
        tag=s.TAG_DECISIONS,
        operation_id="arbitrageIndexActivationRequest",
        summary="Demander une action sur l'index (premiere validation)",
        description=(
            "Coordination Generale, double authentification activee. ACTIVATE (jamais avant le 30 juin 2028 a 00 h 00, heure de "
            "Kinshasa), DEACTIVATE (motif obligatoire), REHEARSAL_START : en attente de la seconde validation d'un autre compte "
            "(2 h). REHEARSAL_END s'execute aussitot (sans effet public)."
        ),
        request=IndexActionInput,
        responses={201: envelope(s.IndexActionEntry)},
        errors_=(400, 403, 409),
    )
    def post(self, request):
        data = validate(IndexActionInput, request.data)
        entry = lso.request_index_action(self.auth, data["action"], data["reason"])
        return Response({"data": index_action_json(entry)}, status=201)


ACTION_ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la demande.")


class PublicIndexActivationConfirmView(ApiView):
    required_permission = "arbitrage:index-activate"

    @api_doc(
        tag=s.TAG_DECISIONS,
        operation_id="arbitrageIndexActivationConfirm",
        summary="Confirmer une action sur l'index (seconde validation)",
        description="Un second compte de la Coordination Generale, distinct du demandeur ; execute l'action et la journalise.",
        parameters=[ACTION_ID],
        request=None,
        responses={200: envelope(s.IndexActionEntry)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        return Response({"data": index_action_json(lso.confirm_index_action(self.auth, _uuid(id)))})


class PublicIndexActivationCancelView(ApiView):
    required_permission = "arbitrage:index-activate"

    @api_doc(
        tag=s.TAG_DECISIONS,
        operation_id="arbitrageIndexActivationCancel",
        summary="Annuler une demande en attente",
        description="Coordination Generale ; journalise.",
        parameters=[ACTION_ID],
        request=None,
        responses={200: envelope(s.IndexActionEntry)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        return Response({"data": index_action_json(lso.cancel_index_action(self.auth, _uuid(id)))})


# --- Auditeurs ----------------------------------------------------------------------------


def invitation_json(invitation: AuditorInvitation) -> dict:
    data = model_dict(invitation)
    data["entityName"] = invitation.entity.name
    data["auditorName"] = invitation.auditor.full_name
    return data


class InvitationListView(ApiView):
    required_permission = {"GET": ("arbitrage:auditor-invite", "arbitrage:audit-scoped"), "POST": "arbitrage:auditor-invite"}

    @api_doc(
        tag=s.TAG_AUDITORS,
        operation_id="arbitrageInvitationsList",
        summary="Lister les invitations d'auditeurs",
        description=(
            "Invitations emises (Comite d'evaluation LSO ou lecture globale) ou recues (auditeur)."
        ),
        responses={200: envelope(s.InvitationSchema, many=True)},
    )
    def get(self, request):
        return Response({"data": [invitation_json(i) for i in services.invitations_for(self.auth)]})

    @api_doc(
        tag=s.TAG_AUDITORS,
        operation_id="arbitrageInvitationsCreate",
        summary="Inviter un auditeur independant",
        description=(
            "Permission `arbitrage:auditor-invite`. Le compte invite doit avoir le role AUDITOR et ne pas etre proprietaire de l'entite ; "
            "l'acces est limite a l'entite et a la duree de la mission."
        ),
        request=InvitationInput,
        responses={201: OpenApiResponse(envelope(s.InvitationSchema), description="Invitation emise.")},
        errors_=(404,),
    )
    def post(self, request):
        data = validate(InvitationInput, request.data)
        invitation = services.invite_auditor(self.auth, data["auditor_id"], data["entity_id"], data["mission"], data["days"])
        return Response({"data": invitation_json(invitation)}, status=201)


class InvitationRevokeView(ApiView):
    required_permission = "arbitrage:auditor-invite"

    @api_doc(
        tag=s.TAG_AUDITORS,
        operation_id="arbitrageInvitationsRevoke",
        summary="Revoquer une invitation",
        description=(
            "Permission `arbitrage:auditor-invite`. Aucun corps."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'invitation.")],
        request=None,
        responses={200: envelope(s.InvitationSchema)},
        errors_=(404,),
    )
    def post(self, request, id):
        return Response({"data": invitation_json(services.revoke_invitation(self.auth, _uuid(id)))})


class DashboardView(ApiView):
    required_permission = "arbitrage:read-all"

    @api_doc(
        tag=s.TAG_DASHBOARD,
        operation_id="arbitrageDashboard",
        summary="Tableau de bord consolide des decisions LSO",
        description=(
            "Permission `arbitrage:read-all`. Derniere decision par entite, repartition par classe et par issue, ecarts PCL / IAC."
        ),
        responses={200: envelope(s.Dashboard)},
    )
    def get(self, request):
        return Response({"data": _json(services.dashboard(self.auth))})


# --- Utilitaires ------------------------------------------------------------------------------


def _uuid(value: str):
    import uuid

    try:
        return uuid.UUID(value)
    except ValueError as exc:
        raise NotFoundError("Ressource introuvable.") from exc


def _json(value):
    if isinstance(value, dict):
        return {k: _json(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_json(v) for v in value]
    return to_json_value(value)


class ContestationListView(ApiView):
    required_permission = ARB_READ
    @api_doc(
        tag=s.TAG_EVALUATIONS,
        operation_id="arbitrageContestationsList",
        summary="Lister les contestations du perimetre",
        description="Contestations des evaluations visibles par l'appelant ; filtre `status` (OPEN, ACCEPTED, REJECTED).",
        parameters=[OpenApiParameter("status", str, enum=["OPEN", "ACCEPTED", "REJECTED"], description="Filtre par statut.")],
        responses={200: envelope(s.ContestationListItem, many=True)},
    )
    def get(self, request):
        items = services.contestations_for(self.auth, request.query_params.get("status"))[:500]
        return Response(
            {
                "data": [
                    {
                        **model_dict(c),
                        "entityId": str(c.evaluation.entity_id),
                        "entityName": c.evaluation.entity.name,
                        "gridCode": c.evaluation.grid.code,
                        "period": c.evaluation.period,
                    }
                    for c in items
                ]
            }
        )


class AuditorListView(ApiView):
    required_permission = "arbitrage:auditor-invite"

    @api_doc(
        tag=s.TAG_AUDITORS,
        operation_id="arbitrageAuditorsList",
        summary="Lister les auditeurs accredites",
        description="Comptes actifs ayant le role AUDITOR, pour emettre une invitation. Permission `arbitrage:auditor-invite`.",
        responses={200: envelope(s.AuditorAccount, many=True)},
    )
    def get(self, request):
        return Response({"data": [{"id": str(u.id), "fullName": u.full_name, "email": u.email} for u in services.auditors(self.auth)]})


class AuditTriggerView(ApiView):
    required_permission = "arbitrage:audit-trigger"

    @api_doc(
        tag=s.TAG_EVALUATIONS,
        operation_id="arbitrageEvaluationsTriggerAudit",
        summary="Declencher un audit",
        description=(
            "Compte habilite (`arbitrage:audit-trigger`) : une evaluation soumise ou validee passe en audit (UNDER_AUDIT) ; "
            "motif obligatoire, entite notifiee."
        ),
        request=ReasonInput,
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'evaluation.")],
        responses={200: envelope(s.EvaluationDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(ReasonInput, request.data)
        return Response({"data": evaluation_json(services.trigger_audit(self.auth, _uuid(id), data["reason"]), detail=True)})


class EntityUnblockView(ApiView):
    required_permission = "arbitrage:decide"

    @api_doc(
        tag=s.TAG_ENTITIES,
        operation_id="arbitrageEntitiesUnblock",
        summary="Debloquer une entite",
        description="Levee motivee du blocage pose par le disjoncteur d'integrite (par exemple apres un nouvel IIAC valide).",
        request=ReasonInput,
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'entite.")],
        responses={200: envelope(s.EntitySchema)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(ReasonInput, request.data)
        return Response({"data": entity_json(services.unblock_entity(self.auth, _uuid(id), data["reason"]))})
