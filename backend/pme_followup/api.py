"""
Routes /api/v1/suivi-pme/* : tableau de bord interne du responsable du suivi-evaluation du
Parcours MPME (role PME_OFFICER) et decision de l'Incubateur sur les dossiers d'Attestation GCL.

Toutes les vues heritent de `InternalApiView` : 403 `MFA_REQUIRED` pour un role interne sans
double authentification, avant toute logique metier.
"""

from django.db.models import Q
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from applications.services import parse_uuid
from arbitrage.models import EntityKind, EvaluatedEntity
from core.audit import write_audit_log
from core.errors import NotFoundError
from core.internal_access import InternalApiView
from core.openapi import api_doc, envelope
from core.permissions import assert_permission
from core.storage import retrieve_decrypted_document
from core.validators import validate
from documents.models import Document
from documents.programme_api import _file
from pme_followup import access, indicators, presenters, services
from pme_followup import schemas as s
from pme_followup.models import (
    ActionArea,
    ActionStatus,
    AlertKind,
    AttestationPiece,
    ClosableStep,
    ClosureOutcome,
    Currency,
    DecisionOutcome,
    DeclaredContract,
    DossierStatus,
    PmeJourney,
    ReferralStatus,
    Step,
    StepPiece,
    TrainingAttendance,
    TrainingStatus,
    UpgradeAction,
)

ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")
READ, MANAGE, DECIDE = access.READ, access.MANAGE, access.DECIDE
CLASS_FILTER = ["A", "B", "C", "D", "DISQUALIFIE", "NON_DIAGNOSTIQUEE"]
AMOUNT = {"max_digits": 16, "decimal_places": 2, "min_value": 0}


# --- Entrees ------------------------------------------------------------------------------------------------


class PmePieceInput(serializers.Serializer):
    step = serializers.ChoiceField(choices=ClosableStep.values)
    document_id = serializers.UUIDField(help_text="Fichier televerse par POST /documents (par l'appelant ou par la MPME).")
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class PmeClosureInput(serializers.Serializer):
    step = serializers.ChoiceField(choices=ClosableStep.values)
    outcome = serializers.ChoiceField(choices=ClosureOutcome.values)
    motivation = serializers.CharField(max_length=5000, required=False, allow_blank=True, help_text="Obligatoire pour un refus.")
    piece_ids = serializers.ListField(child=serializers.UUIDField(), required=False, help_text="Defaut : toutes les pieces de l'etape.")


class PmePlanInput(serializers.Serializer):
    summary = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    target_class = serializers.ChoiceField(choices=["", "A", "B", "C"], required=False)
    established_on = serializers.DateField(required=False)


class PmeActionInput(serializers.Serializer):
    title = serializers.CharField(max_length=220)
    area = serializers.ChoiceField(choices=ActionArea.values, required=False)
    due_date = serializers.DateField()
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class PmeActionUpdateInput(serializers.Serializer):
    title = serializers.CharField(max_length=220, required=False)
    area = serializers.ChoiceField(choices=ActionArea.values, required=False)
    due_date = serializers.DateField(required=False, help_text="Un report exige un motif (`note`).")
    status = serializers.ChoiceField(choices=ActionStatus.values, required=False)
    done_on = serializers.DateField(required=False, allow_null=True)
    proof_document_id = serializers.UUIDField(required=False, allow_null=True)
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True, help_text="Motif d'un report ou d'un abandon.")


class PmeTrainingInput(serializers.Serializer):
    title = serializers.CharField(max_length=220)
    provider = serializers.CharField(max_length=200, required=False, allow_blank=True)
    start_date = serializers.DateField()
    end_date = serializers.DateField(required=False, allow_null=True)
    hours = serializers.IntegerField(required=False, allow_null=True, min_value=0, max_value=10000)
    status = serializers.ChoiceField(choices=TrainingStatus.values, required=False)
    certificate_document_id = serializers.UUIDField(required=False, allow_null=True)


class PmeTrainingUpdateInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=TrainingStatus.values, required=False)
    end_date = serializers.DateField(required=False, allow_null=True)
    hours = serializers.IntegerField(required=False, allow_null=True, min_value=0, max_value=10000)
    certificate_document_id = serializers.UUIDField(required=False, allow_null=True)


class PmeReviewInput(serializers.Serializer):
    year = serializers.IntegerField(min_value=2000, max_value=2100)
    review_date = serializers.DateField(required=False)
    summary = serializers.CharField(max_length=5000)
    recommendations = serializers.CharField(max_length=5000, required=False, allow_blank=True)


class PmeReferralInput(serializers.Serializer):
    principal_id = serializers.UUIDField(help_text="Donneur d'ordre (entite PRINCIPAL), voir GET /suivi-pme/donneurs-ordre.")
    referred_on = serializers.DateField(required=False)
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class PmeReferralUpdateInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=ReferralStatus.values, required=False)
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class PmeContractInput(serializers.Serializer):
    title = serializers.CharField(max_length=220)
    signed_on = serializers.DateField()
    principal_id = serializers.UUIDField(required=False, allow_null=True)
    principal_name = serializers.CharField(max_length=200, required=False, allow_blank=True, help_text="Donneur d'ordre hors plateforme.")
    referral_id = serializers.UUIDField(required=False, allow_null=True)
    amount = serializers.DecimalField(required=False, allow_null=True, **AMOUNT)
    currency = serializers.ChoiceField(choices=Currency.values, required=False, allow_blank=True)
    proof_document_id = serializers.UUIDField(required=False, allow_null=True)


class PmeJobsInput(serializers.Serializer):
    year = serializers.IntegerField(min_value=2000, max_value=2100)
    jobs_count = serializers.IntegerField(min_value=0, max_value=1_000_000)
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class PmeDossierInput(serializers.Serializer):
    summary = serializers.CharField(max_length=5000, required=False, allow_blank=True, help_text="Note de synthese pour l'Incubateur.")


class PmeDossierPieceInput(serializers.Serializer):
    document_id = serializers.UUIDField()
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class PmeDecisionInput(serializers.Serializer):
    outcome = serializers.ChoiceField(choices=DecisionOutcome.values)
    motivation = serializers.CharField(max_length=5000)


def _detail(auth, journey_id) -> dict:
    journey = access.get_journey(auth, journey_id)
    journey = services.journeys_queryset().get(id=journey.id)
    return presenters.journey_detail(services.journey_state(journey), auth)


def _detail_response(auth, journey_id, status=200) -> Response:
    return Response({"data": _detail(auth, journey_id)}, status=status)


DETAIL = {200: envelope(s.JourneyDetail)}
CREATED = {201: envelope(s.JourneyDetail)}


# --- Lecture ----------------------------------------------------------------------------------------------------


class JourneyListView(InternalApiView):
    required_permission = READ

    @api_doc(
        tag=s.TAG,
        operation_id="suiviPmeList",
        summary="MPME suivies",
        description=(
            "`pme-followup:read`. Un parcours par MPME inscrite (entite SME), ouvert automatiquement. Filtres : `step` (etape atteinte), "
            "`classification` (dernier diagnostic valide ; `NON_DIAGNOSTIQUEE`), `sector`, `territory`, `alert` (type d'alerte), `search`."
        ),
        parameters=[
            OpenApiParameter("step", str, enum=Step.values, description="Etape atteinte."),
            OpenApiParameter("classification", str, enum=CLASS_FILTER, description="Classe IVP-MPME."),
            OpenApiParameter("sector", str, description="Secteur d'activite (valeur exacte, voir les facettes des indicateurs)."),
            OpenApiParameter("territory", str, description="Territoire (valeur exacte)."),
            OpenApiParameter("alert", str, enum=AlertKind.values, description="MPME portant cette alerte."),
            OpenApiParameter("search", str, description="Nom de l'entreprise."),
        ],
        responses={200: envelope(s.JourneyItem, many=True)},
    )
    def get(self, request):
        params = request.query_params
        filters = {k: params.get(k) for k in ("step", "classification", "sector", "territory", "alert", "search")}
        return Response({"data": [presenters.journey_item(state) for state in services.list_states(filters)]})


class JourneyDetailView(InternalApiView):
    required_permission = READ

    @api_doc(
        tag=s.TAG,
        operation_id="suiviPmeRetrieve",
        summary="Fiche d'une MPME suivie",
        description=(
            "`pme-followup:read`. Historique des diagnostics, evolution du score et de la classe, etapes et clotures, pieces, plan "
            "de mise a niveau (actions realisees et restantes), formations, suivi annuel, referencements, contrats, emplois, "
            "dossiers d'Attestation GCL et echeance, documents, historique. Le dirigeant (nom, e-mail, telephone) n'apparait que "
            "pour `pme-followup:manage`. 404 pour un donneur d'ordre ou un identifiant inconnu."
        ),
        parameters=[ID],
        responses=DETAIL,
        errors_=(404,),
    )
    def get(self, request, id):
        return _detail_response(self.auth, id)


class IndicatorsView(InternalApiView):
    required_permission = READ

    @api_doc(
        tag=s.TAG,
        operation_id="suiviPmeIndicators",
        summary="Indicateurs du Parcours MPME",
        description=(
            "`pme-followup:read`. MPME par etape et par classe, progression moyenne de classe, delais moyens par etape, MPME attestees "
            "et referencees, contrats de sous-traitance signes, emplois declares, cout moyen d'accompagnement par MPME (donnees "
            "financieres de la Partie E, `available: false` tant que le module financier ne les fournit pas), alertes par type."
        ),
        responses={200: envelope(s.Indicators)},
    )
    def get(self, request):
        states = services.list_states({})
        data = indicators.summarize(states)
        counts = {k: 0 for k in AlertKind.values}
        for state in states:
            for alert in state.alerts():
                counts[alert["kind"]] += 1
        data["alerts"] = [{"kind": k, "label": AlertKind(k).label, "count": counts[k]} for k in AlertKind.values]
        entities = [st.journey.entity for st in states]
        data["facets"] = {
            "sectors": [{"value": x, "label": x} for x in sorted({e.sector for e in entities if e.sector})],
            "territories": [{"value": x, "label": x} for x in sorted({e.territory for e in entities if e.territory})],
        }
        return Response({"data": data})


class AlertsView(InternalApiView):
    required_permission = READ

    @api_doc(
        tag=s.TAG,
        operation_id="suiviPmeAlerts",
        summary="Alertes du Parcours MPME",
        description=(
            "`pme-followup:read`. Attestations a renouveler (90 jours avant l'echeance, ou expirees), MPME inactives (180 jours), "
            "plans de mise a niveau en retard. Calculees a la demande ; la tache periodique les notifie une seule fois."
        ),
        parameters=[OpenApiParameter("kind", str, enum=AlertKind.values, description="Type d'alerte.")],
        responses={200: envelope(s.AlertRow, many=True)},
    )
    def get(self, request):
        kind = request.query_params.get("kind")
        rows = []
        for state in services.list_states({"alert": kind} if kind else {}):
            for alert in state.alerts():
                if kind and alert["kind"] != kind:
                    continue
                rows.append({"journey_id": str(state.journey.id), "entity_name": state.journey.entity_name, **presenters.alert_json(alert)})
        rows.sort(key=lambda r: (r["due_date"] or "", r["entity_name"]))
        return Response({"data": rows})


class PrincipalsView(InternalApiView):
    required_permission = MANAGE

    @api_doc(
        tag=s.TAG,
        operation_id="suiviPmePrincipals",
        summary="Donneurs d'ordre (referencement)",
        description="`pme-followup:manage`. Entites PRINCIPAL auxquelles une MPME peut etre referencee.",
        responses={200: envelope(s.PrincipalRef, many=True)},
    )
    def get(self, request):
        rows = EvaluatedEntity.objects.filter(kind=EntityKind.PRINCIPAL).order_by("name")
        return Response({"data": [{"id": str(e.id), "name": e.name, "sector": e.sector or None} for e in rows]})


FILE_RESPONSE = {(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier.")}


class DocumentFileView(InternalApiView):
    required_permission = READ

    @api_doc(
        tag=s.TAG,
        operation_id="suiviPmeDocumentFile",
        summary="Telecharger une piece du suivi",
        description=(
            "`pme-followup:read`. Piece versee a une etape ou a un dossier d'Attestation GCL, preuve d'une action ou d'un contrat, "
            "attestation de formation, ou piece deposee par la MPME dans son espace ; 404 pour tout autre document. Lecture journalisee."
        ),
        parameters=[ID],
        responses=FILE_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        from dashboards.models import PieceSubmission

        assert_permission(self.auth, READ)
        pk = parse_uuid(id)
        document = Document.objects.filter(id=pk).first() if pk else None
        sme_owners = PmeJourney.objects.filter(entity__isnull=False, entity__kind=EntityKind.SME).values("entity__owner_id")
        linked = document is not None and (
            StepPiece.objects.filter(document=document).exists()
            or AttestationPiece.objects.filter(document=document).exists()
            or UpgradeAction.objects.filter(proof_document=document).exists()
            or TrainingAttendance.objects.filter(certificate_document=document).exists()
            or DeclaredContract.objects.filter(proof_document=document).exists()
            or PieceSubmission.objects.filter(Q(document=document), profile="pme", user_id__in=sme_owners).exists()
        )
        if not linked or not document.is_usable:
            raise NotFoundError("Document introuvable.")
        data = retrieve_decrypted_document(document.storage_key)
        write_audit_log(user_id=self.auth.user_id, action="pme_followup.document_read", resource_type="Document", resource_id=document.id)
        return _file(data, document.mime_type, document.original_name)


# --- Actions sur un parcours ---------------------------------------------------------------------------------------


def _action_doc(operation_id: str, summary: str, description: str, request, *, status: int = 201, errors_=(404, 409)):
    return api_doc(
        tag=s.TAG,
        operation_id=operation_id,
        summary=summary,
        description=description,
        parameters=[ID],
        request=request,
        responses=CREATED if status == 201 else DETAIL,
        errors_=errors_,
    )


class PieceView(InternalApiView):
    required_permission = MANAGE

    @_action_doc(
        "suiviPmePieceAdd",
        "Verser une piece au dossier d'une etape",
        "`pme-followup:manage`. Diagnostic, mise a niveau ou formation ; fichier televerse par l'appelant ou par la MPME (404 sinon). "
        "En ajout seul. 409 si l'etape est deja cloturee ou la piece deja versee.",
        PmePieceInput,
    )
    def post(self, request, id):
        data = validate(PmePieceInput, request.data)
        services.add_piece(self.auth, id, data["step"], data["document_id"], data.get("note", ""))
        return _detail_response(self.auth, id, 201)


class ClosureView(InternalApiView):
    required_permission = MANAGE

    @_action_doc(
        "suiviPmeClosure",
        "Statuer sur la cloture d'une etape",
        "`pme-followup:manage`. Validation (ou refus motive) sur pieces. 403 `SEPARATION_DES_TACHES` si l'appelant a "
        "televerse l'une des pieces. Prealables : diagnostic IVP-MPME valide (diagnostic) ; diagnostic cloture et toutes les actions "
        "du plan realisees ou abandonnees (mise a niveau) ; au moins une formation suivie (formation). En ajout seul.",
        PmeClosureInput,
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(PmeClosureInput, request.data)
        services.close_step(self.auth, id, data)
        return _detail_response(self.auth, id, 201)


class PlanView(InternalApiView):
    required_permission = MANAGE

    @_action_doc(
        "suiviPmePlanSave",
        "Etablir ou mettre a jour le plan de mise a niveau",
        "`pme-followup:manage`. A partir du dernier diagnostic IVP-MPME valide (409 s'il n'y en a pas, ou si l'etape est cloturee).",
        PmePlanInput,
        status=200,
    )
    def put(self, request, id):
        data = validate(PmePlanInput, request.data)
        services.save_plan(self.auth, id, data)
        return _detail_response(self.auth, id)


class ActionCreateView(InternalApiView):
    required_permission = MANAGE

    @_action_doc("suiviPmeActionAdd", "Ajouter une action au plan de mise a niveau", "`pme-followup:manage`.", PmeActionInput)
    def post(self, request, id):
        data = validate(PmeActionInput, request.data)
        services.add_action(self.auth, id, data)
        return _detail_response(self.auth, id, 201)


class ActionUpdateView(InternalApiView):
    required_permission = MANAGE

    @_action_doc(
        "suiviPmeActionUpdate",
        "Mettre a jour une action du plan",
        "`pme-followup:manage`. Statut (realisee : date du jour par defaut), preuve, report motive de l'echeance, abandon motive.",
        PmeActionUpdateInput,
        status=200,
    )
    def patch(self, request, id):
        data = validate(PmeActionUpdateInput, request.data)
        action = services.update_action(self.auth, id, data)
        return _detail_response(self.auth, action.plan.journey_id)


class TrainingCreateView(InternalApiView):
    required_permission = MANAGE

    @_action_doc("suiviPmeTrainingAdd", "Enregistrer une formation", "`pme-followup:manage`.", PmeTrainingInput)
    def post(self, request, id):
        data = validate(PmeTrainingInput, request.data)
        services.add_training(self.auth, id, data)
        return _detail_response(self.auth, id, 201)


class TrainingUpdateView(InternalApiView):
    required_permission = MANAGE

    @_action_doc("suiviPmeTrainingUpdate", "Mettre a jour une formation", "`pme-followup:manage`.", PmeTrainingUpdateInput, status=200)
    def patch(self, request, id):
        data = validate(PmeTrainingUpdateInput, request.data)
        training = services.update_training(self.auth, id, data)
        return _detail_response(self.auth, training.journey_id)


class ReviewView(InternalApiView):
    required_permission = MANAGE

    @_action_doc(
        "suiviPmeAnnualReview",
        "Enregistrer le suivi annuel",
        "`pme-followup:manage`. MPME attestees uniquement (409 sinon) ; un suivi par annee. Le rapport de suivi annuel est range "
        "dans « Mes documents officiels » de la MPME.",
        PmeReviewInput,
    )
    def post(self, request, id):
        data = validate(PmeReviewInput, request.data)
        services.add_annual_review(self.auth, id, data)
        return _detail_response(self.auth, id, 201)


class ReferralCreateView(InternalApiView):
    required_permission = MANAGE

    @_action_doc(
        "suiviPmeReferralAdd",
        "Referencer la MPME aupres d'un donneur d'ordre",
        "`pme-followup:manage`. Un referencement par donneur d'ordre ; le dossier de referencement est range dans les documents de la MPME.",
        PmeReferralInput,
    )
    def post(self, request, id):
        data = validate(PmeReferralInput, request.data)
        services.add_referral(self.auth, id, data)
        return _detail_response(self.auth, id, 201)


class ReferralUpdateView(InternalApiView):
    required_permission = MANAGE

    @_action_doc("suiviPmeReferralUpdate", "Mettre a jour un referencement", "`pme-followup:manage`.", PmeReferralUpdateInput, status=200)
    def patch(self, request, id):
        data = validate(PmeReferralUpdateInput, request.data)
        referral = services.update_referral(self.auth, id, data)
        return _detail_response(self.auth, referral.journey_id)


class ContractView(InternalApiView):
    required_permission = MANAGE

    @_action_doc(
        "suiviPmeContractAdd",
        "Declarer un contrat de sous-traitance signe",
        "`pme-followup:manage`. Montant facultatif (devise obligatoire s'il est donne) ; preuve facultative.",
        PmeContractInput,
    )
    def post(self, request, id):
        data = validate(PmeContractInput, request.data)
        services.add_contract(self.auth, id, data)
        return _detail_response(self.auth, id, 201)


class JobsView(InternalApiView):
    required_permission = MANAGE

    @_action_doc(
        "suiviPmeJobs",
        "Declarer les emplois d'une annee",
        "`pme-followup:manage`. Une declaration par annee : une nouvelle declaration la remplace (journalisee).",
        PmeJobsInput,
        status=200,
    )
    def put(self, request, id):
        data = validate(PmeJobsInput, request.data)
        services.declare_jobs(self.auth, id, data)
        return _detail_response(self.auth, id)


# --- Dossiers d'Attestation GCL ----------------------------------------------------------------------------------------


def _dossier_response(auth, dossier_id, status=200) -> Response:
    dossier, _ = access.get_dossier(auth, dossier_id)
    dossier = services.dossiers_queryset().get(id=dossier.id)
    return Response({"data": presenters.dossier_json(dossier, auth, with_journey=True)}, status=status)


DOSSIER = envelope(s.Dossier)


class DossierListView(InternalApiView):
    required_permission = READ

    @api_doc(
        tag=s.TAG,
        operation_id="suiviPmeDossiers",
        summary="Dossiers d'Attestation GCL",
        description="`pme-followup:read`. Filtre `status`.",
        parameters=[OpenApiParameter("status", str, enum=DossierStatus.values, description="Statut du dossier.")],
        responses={200: envelope(s.Dossier, many=True)},
    )
    def get(self, request):
        status = request.query_params.get("status")
        status = status if status in DossierStatus.values else None
        rows = services.dossiers_queryset(status)[:500]
        return Response({"data": [presenters.dossier_json(d, self.auth, with_journey=True) for d in rows]})


class DossierCreateView(InternalApiView):
    required_permission = MANAGE

    @api_doc(
        tag=s.TAG,
        operation_id="suiviPmeDossierPrepare",
        summary="Preparer un dossier d'Attestation GCL",
        description=(
            "`pme-followup:manage`. Prealables : diagnostic, mise a niveau et formations clotures, dernier diagnostic de classe "
            "requise (A ou B par defaut), aucun dossier en cours, et attestation en cours a moins de 90 jours de son echeance "
            "pour un renouvellement."
        ),
        parameters=[ID],
        request=PmeDossierInput,
        responses={201: DOSSIER},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(PmeDossierInput, request.data)
        dossier = services.prepare_dossier(self.auth, id, data)
        return _dossier_response(self.auth, dossier.id, 201)


class DossierPieceView(InternalApiView):
    required_permission = MANAGE

    @api_doc(
        tag=s.TAG,
        operation_id="suiviPmeDossierPiece",
        summary="Verser une piece au dossier d'Attestation GCL",
        description="`pme-followup:manage`. Dossier en preparation uniquement. En ajout seul.",
        parameters=[ID],
        request=PmeDossierPieceInput,
        responses={201: DOSSIER},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(PmeDossierPieceInput, request.data)
        services.add_dossier_piece(self.auth, id, data["document_id"], data.get("note", ""))
        return _dossier_response(self.auth, id, 201)


class DossierSubmitView(InternalApiView):
    required_permission = MANAGE

    @api_doc(
        tag=s.TAG,
        operation_id="suiviPmeDossierSubmit",
        summary="Soumettre un dossier a la decision de l'Incubateur",
        description="`pme-followup:manage`. Au moins une piece ; l'administration est notifiee.",
        parameters=[ID],
        request=None,
        responses={200: DOSSIER},
        errors_=(404, 409),
    )
    def post(self, request, id):
        services.submit_dossier(self.auth, id)
        return _dossier_response(self.auth, id)


class DossierDecisionView(InternalApiView):
    required_permission = DECIDE

    @api_doc(
        tag=s.TAG,
        operation_id="suiviPmeDossierDecide",
        summary="Decision de l'Incubateur sur un dossier d'Attestation GCL",
        description=(
            "`pme-followup:decide` (administration de l'Incubateur ; jamais le responsable du suivi). 403 `SEPARATION_DES_TACHES` "
            "pour la personne qui a prepare, soumis ou alimente le dossier. Accordee : l'Attestation GCL est delivree, valable deux "
            "ans, dans « Mes documents officiels » de la MPME. Decision motivee, en ajout seul."
        ),
        parameters=[ID],
        request=PmeDecisionInput,
        responses={200: DOSSIER},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(PmeDecisionInput, request.data)
        services.decide_dossier(self.auth, id, data)
        return _dossier_response(self.auth, id)
