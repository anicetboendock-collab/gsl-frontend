"""
Routes /api/v1/suivis/* (boursier, encadreur, centre, entreprise), /api/v1/admin/suivis/* (Programme)
et /api/v1/suivi-memoire/* (responsable du suivi du Memoire-projet, dossier v3.1).

Toutes les vues heritent de `InternalApiView` : un titulaire d'un role interne de l'Incubateur sans
double authentification active recoit 403 MFA_REQUIRED (sans effet pour les autres roles).
"""

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from accounts.models import CompanyProfile
from applications.services import parse_uuid
from core.audit import write_audit_log
from core.errors import NotFoundError
from core.internal_access import InternalApiView as ApiView
from core.openapi import api_doc, envelope
from core.storage import retrieve_decrypted_document
from core.validators import validate
from documents.programme_api import _file
from followup import access, officer, presenters, services
from followup import schemas as s
from followup.indicators import memoire_indicators
from followup.models import (
    Currency,
    DecisionOutcome,
    DeliverableType,
    DeliverableVersion,
    EvaluationGrid,
    FollowUp,
    FollowUpStatus,
    FunderKind,
    MessageKind,
    Payment,
    Recommendation,
)
from guichets.models import Guichet

ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")
AMOUNT = {"max_digits": 14, "decimal_places": 2, "min_value": 0}
# Plafond des routes des parties au dossier : la relation avec CE dossier est verifiee ensuite (access.get_for, 404 sinon).
_PARTIES = ("followup:read-all", "followup:read-own", "followup:review-supervised", "followup:review-funded")


# --- Entrees ------------------------------------------------------------------------------------------------


class FollowUpCreateInput(serializers.Serializer):
    application_id = serializers.UUIDField(help_text="Candidature retenue (VALIDATED) sans dossier de suivi.")
    project_title = serializers.CharField(max_length=300, required=False, allow_blank=True)
    technical_objective = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    funder_kind = serializers.ChoiceField(choices=FunderKind.values, required=False)
    total_amount = serializers.DecimalField(required=False, **AMOUNT)
    currency = serializers.ChoiceField(choices=Currency.values, required=False)
    tutor_name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    tutor_email = serializers.EmailField(required=False, allow_blank=True)
    start_date = serializers.DateField(required=False)
    planned_end_date = serializers.DateField(required=False)
    tutor_validation_required = serializers.BooleanField(
        required=False, help_text="La convention exige la validation du tuteur industriel (defaut : projet finance par une entreprise)."
    )
    promotion = serializers.CharField(max_length=20, required=False, allow_blank=True, help_text="Defaut : annee de debut.")
    officer_id = serializers.UUIDField(required=False, allow_null=True, help_text="Responsable du suivi attitre (facultatif).")


class FollowUpUpdateInput(serializers.Serializer):
    project_title = serializers.CharField(max_length=300, required=False)
    technical_objective = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    funder_kind = serializers.ChoiceField(choices=FunderKind.values, required=False)
    total_amount = serializers.DecimalField(required=False, **AMOUNT)
    currency = serializers.ChoiceField(choices=Currency.values, required=False)
    tutor_name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    tutor_email = serializers.EmailField(required=False, allow_blank=True)
    convention_reference = serializers.CharField(max_length=80, required=False, allow_blank=True)
    convention_document_id = serializers.UUIDField(required=False, allow_null=True, help_text="PDF televerse par POST /documents.")
    convention_signed_at = serializers.DateField(required=False, allow_null=True)
    start_date = serializers.DateField(required=False, allow_null=True)
    planned_end_date = serializers.DateField(required=False, allow_null=True)
    amounts_visible_to_supervision = serializers.BooleanField(
        required=False, help_text="Montrer les montants a l'encadreur et au centre (faux par defaut)."
    )
    tutor_validation_required = serializers.BooleanField(required=False, help_text="Fige par la signature de la convention.")
    promotion = serializers.CharField(max_length=20, required=False, allow_blank=True)
    officer_id = serializers.UUIDField(required=False, allow_null=True, help_text="Responsable du suivi attitre ; null pour aucun.")
    reason = serializers.CharField(max_length=2000, required=False, allow_blank=True, help_text="Motif d'un ajustement apres signature.")


class FollowUpPlanItemInput(serializers.Serializer):
    id = serializers.UUIDField(required=False, allow_null=True, help_text="Livrable existant ; absent pour un nouveau livrable.")
    type = serializers.ChoiceField(choices=DeliverableType.values)
    title = serializers.CharField(max_length=220)
    expected_content = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    due_date = serializers.DateField()
    tranche_amount = serializers.DecimalField(**AMOUNT)


class FollowUpPlanInput(serializers.Serializer):
    deliverables = FollowUpPlanItemInput(many=True)
    total_amount = serializers.DecimalField(required=False, allow_null=True, **AMOUNT)
    reason = serializers.CharField(max_length=2000, required=False, allow_blank=True, help_text="Obligatoire apres la signature (avenant).")


class FollowUpStatusInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=FollowUpStatus.values)
    reason = serializers.CharField(max_length=2000, required=False, allow_blank=True)


class FollowUpDepositInput(serializers.Serializer):
    document_id = serializers.UUIDField(help_text="Fichier televerse par POST /documents (verifie, chiffre, analyse).")
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True, help_text="Note aux evaluateurs.")


class FollowUpOpinionInput(serializers.Serializer):
    scores = serializers.DictField(child=serializers.IntegerField(), help_text="Une note par critere de la grille du dossier.")
    comment = serializers.CharField(max_length=5000)
    recommendation = serializers.ChoiceField(choices=Recommendation.values)


class FollowUpDecisionInput(serializers.Serializer):
    outcome = serializers.ChoiceField(choices=DecisionOutcome.values)
    motivation = serializers.CharField(max_length=5000)
    corrections = serializers.CharField(
        max_length=5000, required=False, allow_blank=True, help_text="Corrections attendues (obligatoires pour A_CORRIGER)."
    )
    new_due_date = serializers.DateField(required=False, allow_null=True, help_text="A_CORRIGER : nouvelle echeance (facultative).")


class FollowUpMessageInput(serializers.Serializer):
    body = serializers.CharField(max_length=5000)
    kind = serializers.ChoiceField(choices=[MessageKind.MESSAGE, MessageKind.COMPTE_RENDU], required=False)
    attachment_document_id = serializers.UUIDField(required=False, allow_null=True, help_text="Piece jointe televersee par POST /documents.")
    meeting_date = serializers.DateField(required=False, allow_null=True, help_text="COMPTE_RENDU : date de la reunion (obligatoire).")


class FollowUpReversalInput(serializers.Serializer):
    reason = serializers.CharField(max_length=3000)


class FollowUpCriterionInput(serializers.Serializer):
    code = serializers.CharField(max_length=40)
    label = serializers.CharField(max_length=120)
    max = serializers.IntegerField()


class FollowUpGridInput(serializers.Serializer):
    criteria = FollowUpCriterionInput(many=True)
    note = serializers.CharField(max_length=300, required=False, allow_blank=True)


def _detail(auth, follow_up_id) -> dict:
    follow_up, rel = access.get_for(auth, follow_up_id)
    return presenters.follow_up_detail(follow_up, auth, rel)


# --- Boursier, encadreur, centre, entreprise --------------------------------------------------------------------


class FollowUpListView(ApiView):
    required_permission = _PARTIES

    @api_doc(
        tag=s.TAG,
        operation_id="suivisList",
        summary="Mes dossiers de suivi",
        description=(
            "`scope=own` (boursier, `followup:read-own`), `supervised` (encadreur ou centre, `followup:review-supervised`) ou "
            "`funded` (entreprise qui finance ou tuteur designe, `followup:review-funded`). Defaut : le perimetre du role. "
            "Jamais de dossier en preparation. Montants absents pour l'encadreur et le centre."
        ),
        parameters=[OpenApiParameter("scope", str, enum=["own", "supervised", "funded"], description="Perimetre.")],
        responses={200: envelope(s.FollowUpItem, many=True)},
    )
    def get(self, request):
        auth = self.auth
        scope = request.query_params.get("scope") or access.default_scope(auth)
        if scope not in ("own", "supervised", "funded"):
            scope = access.default_scope(auth)
        rows = (
            FollowUp.objects.filter(access.scope_filter(auth, scope))
            .select_related("scholar", "guichet", "problem__company", "funder_company", "supervisor", "research_center", "tutor")
            .prefetch_related("deliverables")
            .order_by("-created_at")
        )
        day = services.today()
        data = []
        for follow_up in rows:
            rel = access.relations(auth, follow_up)
            if rel:
                data.append(presenters.follow_up_item(follow_up, auth, rel, day))
        return Response({"data": data})


class FollowUpDetailView(ApiView):
    required_permission = _PARTIES

    @api_doc(
        tag=s.TAG,
        operation_id="suivisRetrieve",
        summary="Detail d'un dossier de suivi",
        description=(
            "Toute personne liee au dossier (Programme, boursier, encadreur, centre, entreprise qui finance, tuteur designe) ; 404 sinon. "
            "La reponse depend de l'appelant : montants retires pour l'encadreur et le centre, avis visibles du boursier une fois "
            "la decision du Programme rendue, historique reserve au Programme."
        ),
        parameters=[ID],
        responses={200: envelope(s.FollowUpDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": _detail(self.auth, id)})


class DepositView(ApiView):
    required_permission = "followup:deposit-own"

    @api_doc(
        tag=s.TAG,
        operation_id="suivisDeposit",
        summary="Deposer une version d'un livrable",
        description=(
            "Boursier du dossier uniquement (404 sinon). Le fichier est d'abord televerse par POST /documents (type reel, "
            "neutralisation, chiffrement, antivirus). Plusieurs versions possibles tant que le livrable n'est pas en evaluation ; "
            "409 si le dossier est suspendu ou clos. Le premier depot fait passer le projet « en cours »."
        ),
        parameters=[ID],
        request=FollowUpDepositInput,
        responses={201: envelope(s.FollowUpDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(FollowUpDepositInput, request.data)
        version = services.deposit(self.auth, id, data["document_id"], data.get("note", ""))
        return Response({"data": _detail(self.auth, version.deliverable.follow_up_id)}, status=201)


class OpinionView(ApiView):
    required_permission = ("followup:review-supervised", "followup:review-funded")

    @api_doc(
        tag=s.TAG,
        operation_id="suivisOpinion",
        summary="Donner un avis sur un livrable",
        description=(
            "`followup:review-supervised` (encadreur : avis scientifique ; centre : avis du laboratoire, facultatif) ou "
            "`followup:review-funded` (tuteur designe ou entreprise qui finance : avis du tuteur industriel). Un avis par role et par "
            "version (409 sinon) : notes de la grille du dossier, commentaire et recommandation. En ajout seul."
        ),
        parameters=[ID],
        request=FollowUpOpinionInput,
        responses={201: envelope(s.FollowUpDetail)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(FollowUpOpinionInput, request.data)
        opinion = services.give_opinion(self.auth, id, data)
        return Response({"data": _detail(self.auth, opinion.deliverable.follow_up_id)}, status=201)


def _audited_file(auth, document, action: str, resource_type: str, resource_id) -> HttpResponse:
    if not document.is_usable:
        raise NotFoundError("Document introuvable.")
    data = retrieve_decrypted_document(document.storage_key)
    write_audit_log(user_id=auth.user_id, action=action, resource_type=resource_type, resource_id=resource_id)
    return _file(data, document.mime_type, document.original_name)


FILE_RESPONSE = {(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier.")}


class VersionFileView(ApiView):
    required_permission = _PARTIES

    @api_doc(
        tag=s.TAG,
        operation_id="suivisVersionFile",
        summary="Telecharger une version deposee",
        description="Toute personne liee au dossier (404 sinon). Chaque lecture est journalisee.",
        parameters=[ID],
        responses=FILE_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        pk = parse_uuid(id)
        version = DeliverableVersion.objects.select_related("document", "deliverable").filter(id=pk).first() if pk else None
        if version is None:
            raise NotFoundError("Document introuvable.")
        try:
            access.get_for(self.auth, version.deliverable.follow_up_id)
        except NotFoundError as exc:
            raise NotFoundError("Document introuvable.") from exc
        return _audited_file(self.auth, version.document, "followup.version_read", "DeliverableVersion", version.id)


class ConventionFileView(ApiView):
    required_permission = _PARTIES

    @api_doc(
        tag=s.TAG,
        operation_id="suivisConventionFile",
        summary="Telecharger la convention signee",
        description="Programme, boursier et entreprise qui finance (la convention mentionne le montant de la bourse) ; 404 sinon.",
        parameters=[ID],
        responses=FILE_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        follow_up, rel = access.get_for(self.auth, id)
        if not access.amounts_visible(rel, follow_up) or follow_up.convention_document is None:
            raise NotFoundError("Document introuvable.")
        return _audited_file(self.auth, follow_up.convention_document, "followup.convention_read", "FollowUp", follow_up.id)


class ProofFileView(ApiView):
    required_permission = ("followup:read-all", "followup:read-own")  # Programme et boursier du dossier

    @api_doc(
        tag=s.TAG,
        operation_id="suivisPaymentProof",
        summary="Telecharger la preuve d'un versement",
        description="Programme et boursier du dossier ; 404 sinon.",
        parameters=[ID],
        responses=FILE_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        pk = parse_uuid(id)
        payment = Payment.objects.select_related("proof").filter(id=pk).first() if pk else None
        if payment is None or payment.proof is None:
            raise NotFoundError("Document introuvable.")
        try:
            _, rel = access.get_for(self.auth, payment.follow_up_id)
        except NotFoundError as exc:
            raise NotFoundError("Document introuvable.") from exc
        if not rel & {access.ADMIN, access.SCHOLAR}:
            raise NotFoundError("Document introuvable.")
        return _audited_file(self.auth, payment.proof, "followup.proof_read", "Payment", payment.id)


# --- Administration ----------------------------------------------------------------------------------------------


class AdminFollowUpListView(ApiView):
    required_permission = {"GET": "followup:read-all", "POST": "followup:manage"}

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminSuivisList",
        summary="Dossiers de suivi des boursiers",
        description=(
            "`followup:read-all`. Filtres : `status`, `guichet` (UUID), `funder` (`PROGRAMME` ou UUID du profil entreprise), "
            "`late=1` (au moins un livrable en retard), `toPay=1` (au moins une tranche a verser), `search` (boursier ou projet), "
            "`application` (dossier d'une candidature)."
        ),
        parameters=[
            OpenApiParameter("status", str, enum=FollowUpStatus.values, description="Statut du dossier."),
            OpenApiParameter("guichet", OpenApiTypes.UUID, description="Guichet."),
            OpenApiParameter("funder", str, description="PROGRAMME ou identifiant du profil entreprise."),
            OpenApiParameter("late", bool, description="Livrables en retard seulement."),
            OpenApiParameter("toPay", bool, description="Tranches a verser seulement."),
            OpenApiParameter("search", str, description="Nom du boursier ou titre du projet."),
            OpenApiParameter("application", OpenApiTypes.UUID, description="Dossier ouvert pour cette candidature."),
        ],
        responses={200: envelope(s.FollowUpItem, many=True)},
    )
    def get(self, request):
        params = request.query_params
        rows = services.admin_queryset({k: params.get(k) for k in ("status", "guichet", "funder", "search", "application")})
        day = services.today()
        items = [presenters.follow_up_item(f, self.auth, {access.ADMIN}, day) for f in rows[:500]]
        if params.get("late") in ("1", "true"):
            items = [i for i in items if i["late_count"]]
        if params.get("toPay") in ("1", "true"):
            items = [i for i in items if i.get("to_pay_count")]
        return Response({"data": items})

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminSuivisCreate",
        summary="Ouvrir un dossier de suivi",
        description=(
            "`followup:manage`. A partir d'une candidature retenue (409 si elle ne l'est pas ou si elle a deja un dossier). "
            "Prerempli : boursier, guichet, verrou, financeur (l'entreprise du verrou, sinon le Programme), encadreur et centre "
            "(accords acceptes), et le plan par defaut des livrables minimaux (repartition proposee 25 % chacun, a ajuster)."
        ),
        request=FollowUpCreateInput,
        responses={201: envelope(s.FollowUpDetail)},
        errors_=(404, 409),
    )
    def post(self, request):
        data = validate(FollowUpCreateInput, request.data)
        follow_up = services.create_follow_up(self.auth, data)
        return Response({"data": _detail(self.auth, follow_up.id)}, status=201)


class AdminKpiView(ApiView):
    required_permission = "followup:read-all"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminSuivisKpis",
        summary="Indicateurs du suivi des boursiers",
        description="Boursiers en cours, livrables en retard et a evaluer, tranches a verser, montants engages / verses / restants par devise.",
        responses={200: envelope(s.Kpis)},
    )
    def get(self, request):
        data = services.kpis()
        guichets = Guichet.objects.filter(follow_ups__isnull=False).distinct().order_by("order", "code")
        companies = CompanyProfile.objects.filter(funded_follow_ups__isnull=False).distinct().order_by("name")
        data["facets"] = {
            "guichets": [{"value": str(g.id), "label": f"{g.code} · {g.name}"} for g in guichets],
            "funders": [{"value": "PROGRAMME", "label": "Programme"}] + [{"value": str(c.id), "label": c.name} for c in companies],
        }
        return Response({"data": data})


class AdminEligibleView(ApiView):
    required_permission = "followup:manage"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminSuivisEligible",
        summary="Candidatures retenues sans dossier de suivi",
        description="`followup:manage`.",
        responses={200: envelope(s.Eligible, many=True)},
    )
    def get(self, request):
        return Response({"data": [presenters.eligible_json(a) for a in services.eligible_applications()]})


class AdminFollowUpDetailView(ApiView):
    required_permission = "followup:manage"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminSuivisUpdate",
        summary="Modifier la fiche d'un dossier de suivi",
        description=(
            "`followup:manage`. Avant la signature : tous les champs. Apres : montant, devise, financeur et convention sont figes "
            "(409, par avenant au plan) ; les autres ajustements sont historises avec leur motif."
        ),
        parameters=[ID],
        request=FollowUpUpdateInput,
        responses={200: envelope(s.FollowUpDetail)},
        errors_=(404, 409),
    )
    def patch(self, request, id):
        data = validate(FollowUpUpdateInput, request.data)
        services.update_follow_up(self.auth, id, data)
        return Response({"data": _detail(self.auth, id)})


class AdminPlanView(ApiView):
    required_permission = "followup:manage"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminSuivisPlan",
        summary="Enregistrer le plan de livrables",
        description=(
            "`followup:manage`. Liste ordonnee complete des livrables (un livrable absent est retire, s'il n'a aucun depot). "
            "Avant la signature : libre. Apres : avenant motive (`reason`), somme des tranches egale au montant de la bourse (409 "
            "sinon) ; un livrable valide, rejete ou paye garde son type et sa tranche."
        ),
        parameters=[ID],
        request=FollowUpPlanInput,
        responses={200: envelope(s.FollowUpDetail)},
        errors_=(404, 409),
    )
    def put(self, request, id):
        data = validate(FollowUpPlanInput, request.data)
        services.save_plan(self.auth, id, data)
        return Response({"data": _detail(self.auth, id)})


class AdminStatusView(ApiView):
    required_permission = "followup:manage"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminSuivisStatus",
        summary="Changer le statut d'un dossier",
        description=(
            "`followup:manage`. EN_PREPARATION → CONVENTION_SIGNEE (convention renseignee et somme des tranches egale au montant) "
            "→ EN_COURS → SUSPENDU / TERMINE (tous les livrables decides) / ABANDONNE. Motif obligatoire pour suspendre, arreter ou "
            "reprendre. La signature range la convention dans « Mes documents officiels » du boursier ; la fin du projet y ajoute "
            "l'attestation de fin de parcours."
        ),
        parameters=[ID],
        request=FollowUpStatusInput,
        responses={200: envelope(s.FollowUpDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(FollowUpStatusInput, request.data)
        services.change_status(self.auth, id, data["status"], data.get("reason"))
        return Response({"data": _detail(self.auth, id)})


DECISION_DESCRIPTION = (
    "`followup:decide` (responsable du suivi du Memoire-projet ou administration), sur la derniere version deposee. "
    "VALIDE : exige la validation du directeur de memoire et, si la convention le prevoit, du tuteur industriel (409 sinon) ; "
    "cree automatiquement la demande de paiement de la tranche prevue dans le circuit de la depense (409 si le module financier "
    "est indisponible : rien n'est valide) ; le montant n'est jamais saisi. A_CORRIGER (refus : motif et corrections attendues, "
    "nouvelle echeance facultative) ou REJETE : notifies a l'etudiant et a son directeur de memoire. 403 pour le deposant, un "
    "validateur de la version, une partie au projet, ou un autre responsable que celui attitre au projet (separation des taches)."
)


class AdminDecisionView(ApiView):
    required_permission = "followup:decide"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminSuivisDecision",
        summary="Controle de conformite d'un livrable et validation de sa tranche",
        description=DECISION_DESCRIPTION,
        parameters=[ID],
        request=FollowUpDecisionInput,
        responses={201: envelope(s.FollowUpDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(FollowUpDecisionInput, request.data)
        decision = services.decide(self.auth, id, data)
        return Response({"data": _detail(self.auth, decision.deliverable.follow_up_id)}, status=201)


class AdminReversalView(ApiView):
    required_permission = "followup:pay"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminSuivisPaymentReversal",
        summary="Contre-passer un versement errone",
        description=(
            "`followup:pay` (administration). Ecriture negative motivee ; le versement d'origine n'est jamais modifie (ajout seul). "
            "Le versement lui-meme n'est jamais saisi ici : il est enregistre quand le circuit de la depense signale son execution."
        ),
        parameters=[ID],
        request=FollowUpReversalInput,
        responses={201: envelope(s.FollowUpDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(FollowUpReversalInput, request.data)
        reversal = services.reverse_payment(self.auth, id, data["reason"])
        return Response({"data": _detail(self.auth, reversal.follow_up_id)}, status=201)


class AdminGridView(ApiView):
    required_permission = {"GET": "followup:read-all", "POST": "followup:manage"}

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminSuivisGrids",
        summary="Versions de la grille d'evaluation des livrables",
        description="`followup:read-all`. La plus recente d'abord ; une seule active.",
        responses={200: envelope(s.Grid, many=True)},
    )
    def get(self, request):
        return Response({"data": [presenters.grid_json(g) for g in EvaluationGrid.objects.order_by("-version")]})

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminSuivisGridPublish",
        summary="Publier une nouvelle version de la grille",
        description=(
            "`followup:manage`. 1 a 12 criteres, codes uniques, notes sur 5 ou sur 20. Aussitot active pour les nouveaux dossiers ; "
            "les dossiers ouverts gardent leur version."
        ),
        request=FollowUpGridInput,
        responses={201: envelope(s.Grid)},
    )
    def post(self, request):
        data = validate(FollowUpGridInput, request.data)
        grid = services.create_grid(self.auth, [dict(c) for c in data["criteria"]], data.get("note", ""))
        return Response({"data": presenters.grid_json(grid)}, status=201)


class OfficerDecisionView(AdminDecisionView):
    @api_doc(
        tag=s.TAG_OFFICER,
        operation_id="suiviMemoireValidation",
        summary="Valider ou refuser une tranche de bourse",
        description=DECISION_DESCRIPTION,
        parameters=[ID],
        request=FollowUpDecisionInput,
        responses={201: envelope(s.FollowUpDetail)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        return super().post(request, id)


# --- Responsable du suivi du Memoire-projet ---------------------------------------------------------------------

OVERVIEW_FILTERS = ("status", "guichet", "universite", "entreprise", "laboratoire", "promotion", "search", "officer")
OVERVIEW_PARAMETERS = [
    OpenApiParameter("status", str, enum=FollowUpStatus.values, description="Statut du dossier."),
    OpenApiParameter("guichet", OpenApiTypes.UUID, description="Guichet."),
    OpenApiParameter("universite", OpenApiTypes.UUID, description="Universite de l'etudiant (ou du laboratoire)."),
    OpenApiParameter("entreprise", str, description="PROGRAMME ou identifiant du profil de l'entreprise partenaire."),
    OpenApiParameter("laboratoire", OpenApiTypes.UUID, description="Laboratoire d'accueil."),
    OpenApiParameter("promotion", str, description="Promotion (annee d'entree)."),
    OpenApiParameter("etape", str, enum=[c for c, _ in s.STEPS], description="Etape (dernier jalon franchi)."),
    OpenApiParameter("officer", OpenApiTypes.UUID, description="Responsable du suivi attitre."),
    OpenApiParameter("late", bool, description="Projets en retard seulement."),
    OpenApiParameter("toValidate", bool, description="Projets ayant une tranche a valider."),
    OpenApiParameter("search", str, description="Nom de l'etudiant ou titre du projet."),
]


def _overview(params):
    rows = officer.overview_queryset({k: params.get(k) for k in OVERVIEW_FILTERS})
    step = params.get("etape")
    if step:
        from followup.outcomes import step_of

        rows = [f for f in rows if step_of(f) == step]
    return rows


class OfficerProjectsView(ApiView):
    required_permission = "followup:officer"

    @api_doc(
        tag=s.TAG_OFFICER,
        operation_id="suiviMemoireProjets",
        summary="Vue d'ensemble des projets du Memoire-projet",
        description=(
            "`followup:officer`. Tous les projets ouverts, filtrables par guichet, universite, entreprise, laboratoire, promotion et "
            "etape ; retards par rapport au calendrier de la convention, tranches a valider, issue. Chaque lecture est journalisee."
        ),
        parameters=OVERVIEW_PARAMETERS,
        responses={200: envelope(s.OfficerItem, many=True)},
    )
    def get(self, request):
        params = request.query_params
        day = services.today()
        items = [presenters.officer_item(f, self.auth, day) for f in list(_overview(params))[:500]]
        if params.get("late") in ("1", "true"):
            items = [i for i in items if i["late_count"]]
        if params.get("toValidate") in ("1", "true"):
            items = [i for i in items if i["to_validate_count"]]
        write_audit_log(user_id=self.auth.user_id, action="followup.officer_overview", resource_type="FollowUp", resource_id=None)
        return Response({"data": items})


class OfficerCandidaturesView(ApiView):
    required_permission = "followup:officer"

    @api_doc(
        tag=s.TAG_OFFICER,
        operation_id="suiviMemoireCandidatures",
        summary="Candidatures retenues sans dossier de suivi",
        description="`followup:officer`. Etape « candidature » : en attente de mise en relation et d'ouverture du dossier.",
        responses={200: envelope(s.Eligible, many=True)},
    )
    def get(self, request):
        return Response({"data": [presenters.eligible_json(a) for a in services.eligible_applications()]})


class OfficerIndicatorsView(ApiView):
    required_permission = "followup:officer"

    @api_doc(
        tag=s.TAG_OFFICER,
        operation_id="suiviMemoireIndicateurs",
        summary="Indicateurs du Memoire-projet",
        description=(
            "`followup:officer`. Projets par etape et par guichet, taux de projets en retard, livrables valides, bourses versees par "
            "rapport aux bourses prevues (par devise), issues obtenues ; tranches a valider ; valeurs des filtres. Memes filtres que la "
            "vue d'ensemble (sans `etape`)."
        ),
        parameters=[p for p in OVERVIEW_PARAMETERS if p.name not in ("etape", "late", "toValidate")],
        responses={200: envelope(s.OfficerIndicators)},
    )
    def get(self, request):
        params = request.query_params
        filtered = any(params.get(k) for k in OVERVIEW_FILTERS)
        queryset = officer.overview_queryset({k: params.get(k) for k in OVERVIEW_FILTERS}) if filtered else None
        data = memoire_indicators(queryset)
        kpis = services.kpis()
        data["tranches_to_validate"] = kpis["tranches_to_validate"]
        data["tranches_in_payment"] = kpis["tranches_to_pay"]
        data["deliverables_to_review"] = kpis["deliverables_to_review"]
        data["finance_available"] = services.finance_bridge.finance_available()
        data["facets"] = officer.facets()
        return Response({"data": data})


class OfficerDirectoryView(ApiView):
    required_permission = "followup:officer"

    @api_doc(
        tag=s.TAG_OFFICER,
        operation_id="suiviMemoireAnnuaire",
        summary="Annuaire des interlocuteurs",
        description=(
            "`followup:officer`. Interlocuteurs par universite, entreprise et centre de recherche (directeurs de memoire, tuteurs, "
            "responsables d'entreprise, membres des laboratoires) avec l'historique des projets communs. Lecture journalisee."
        ),
        parameters=[OpenApiParameter("type", str, enum=["UNIVERSITE", "ENTREPRISE", "CENTRE"], description="Type d'organisation.")],
        responses={200: envelope(s.DirectoryEntry, many=True)},
    )
    def get(self, request):
        kind = request.query_params.get("type")
        if kind not in ("UNIVERSITE", "ENTREPRISE", "CENTRE"):
            kind = None
        write_audit_log(user_id=self.auth.user_id, action="followup.directory_read", resource_type="FollowUp", resource_id=None)
        return Response({"data": officer.directory(kind)})


class MessagesView(ApiView):
    required_permission = _PARTIES

    @api_doc(
        tag=s.TAG,
        operation_id="suivisMessages",
        summary="Fil d'echanges du projet",
        description=(
            "Toute personne liee au dossier (etudiant, directeur de memoire, tuteur ou entreprise, laboratoire, responsable du suivi) ; "
            "404 sinon. Messages, comptes rendus de reunion et relances automatiques, du plus ancien au plus recent."
        ),
        parameters=[ID],
        responses={200: envelope(s.Message, many=True)},
        errors_=(404,),
    )
    def get(self, request, id):
        _, _, rows = officer.messages_for(self.auth, id)
        return Response({"data": [presenters.message_json(m) for m in rows]})

    @api_doc(
        tag=s.TAG,
        operation_id="suivisMessagePost",
        summary="Ecrire dans le fil d'echanges du projet",
        description=(
            "Parties au projet ; le responsable du suivi avec `followup:message`. COMPTE_RENDU : date de reunion obligatoire, piece "
            "jointe facultative (televersee par POST /documents). Les autres participants sont prevenus. En ajout seul."
        ),
        parameters=[ID],
        request=FollowUpMessageInput,
        responses={201: envelope(s.Message)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(FollowUpMessageInput, request.data)
        message = officer.post_message(self.auth, id, data)
        return Response({"data": presenters.message_json(message)}, status=201)


class MessageFileView(ApiView):
    required_permission = _PARTIES

    @api_doc(
        tag=s.TAG,
        operation_id="suivisMessageFile",
        summary="Telecharger la piece jointe d'un message",
        description="Toute personne liee au dossier (404 sinon). Chaque lecture est journalisee.",
        parameters=[ID],
        responses=FILE_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        message = officer.message_attachment(self.auth, id)
        return _audited_file(self.auth, message.attachment, "followup.message_file_read", "ProjectMessage", message.id)
