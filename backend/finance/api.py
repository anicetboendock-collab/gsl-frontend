"""
Routes /api/v1/finances/* (fonctions financieres internes) et /api/v1/partenaire/transparence/*
(partenaire financier). Toute route verifie le role, le perimetre objet par objet et la double
authentification (403 MFA_REQUIRED) avant toute logique ; les regles de gestion sont dans
`finance.services`, les chiffres dans `finance.figures` (une seule formule par indicateur).
"""

import datetime

from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from applications.services import parse_uuid
from core.errors import NotFoundError, ValidationError
from core.openapi import Message, api_doc, envelope
from core.permissions import ROLE_PERMISSIONS
from core.ratelimit import get_redis
from core.serialization import to_json_value
from core.storage import retrieve_decrypted_document
from core.validators import validate
from core.views import ApiView
from documents.programme_api import _file
from finance import access, exports, figures, journal, presenters, services, sync
from finance import schemas as s
from finance.accounting import get_connector
from finance.models import (
    PENDING_STATUSES,
    AuditorAccess,
    Convention,
    Expense,
    ExpenseDocument,
    FinanceProject,
    JournalEntry,
    JournalVerification,
    Partner,
    PartnerMember,
    PaymentRoute,
    ProjectAssignment,
    Receipt,
    StatementLine,
    SyncRun,
)
from finance.money import money

ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")
AMOUNT = {"max_digits": 16, "decimal_places": 2}
FILTERS = [
    OpenApiParameter("convention", OpenApiTypes.UUID, description="Convention."),
    OpenApiParameter("from", OpenApiTypes.DATE, description="Debut de periode."),
    OpenApiParameter("to", OpenApiTypes.DATE, description="Fin de periode."),
    OpenApiParameter("project", OpenApiTypes.UUID, description="Projet (niveau 2)."),
    OpenApiParameter("line", OpenApiTypes.UUID, description="Ligne budgetaire (niveau 2)."),
    OpenApiParameter("nature", OpenApiTypes.UUID, description="Nature de depense (niveau 2)."),
]
FILE_RESPONSE = {(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier.")}

# Plafonds d'acces des vues (refus par defaut, audit du 9 novembre 2026, F1). Le perimetre fin reste dans
# `finance.access` (fenetre d'auditeur, affectation de projet, dispositif, adhesion partenaire, MFA).
# Lecture interne (`access.internal_scope`) : fonctions financieres et responsables du suivi de leur dispositif.
INTERNAL_READ = (
    "finance:read-all",
    "finance:read-own-project",
    *(f"role:{role}" for role in access.OFFICER_DISPOSITIFS),
)
# Contexte : tout compte qui ouvre un espace financier (interne, partenaire, gestion des acces).
FINANCE_CONTEXT = (*INTERNAL_READ, "finance:transparency-read", "finance:access-manage")
COMMIT = ("finance:commit", "finance:commit-own-project")
# Pieces : l'engageur aussi, dont le responsable du suivi qui a cree la demande de paiement (`followup:decide`).
ATTACH = ("finance:entry", *COMMIT, "followup:decide")


def _data(payload, status=200):
    return Response({"data": payload}, status=status)


def _expense_queryset():
    return Expense.objects.select_related("convention", "budget_line", "project", "nature", "committed_by").prefetch_related(
        "documents", "signatures"
    )


def _expense_in_scope(auth, expense_id) -> Expense:
    scope = access.internal_scope(auth)
    expense = _expense_queryset().filter(id=parse_uuid(expense_id)).first() if parse_uuid(expense_id) else None
    if expense is None:
        raise NotFoundError("Dépense introuvable.")
    mine = str(expense.committed_by_id) == str(auth.user_id)
    if not mine:
        if scope.project_ids is not None and expense.budget_line.project_id not in scope.project_ids:
            raise NotFoundError("Dépense introuvable.")
        if scope.dispositif_codes is not None and expense.budget_line.dispositif.code not in scope.dispositif_codes:
            raise NotFoundError("Dépense introuvable.")
    return expense


# --- Entrees ------------------------------------------------------------------------------------------------


class FinanceConflictDeclaration(serializers.Serializer):
    no_conflict = serializers.BooleanField(
        help_text="Vrai : « je n'ai aucun intérêt dans cette dépense ». Faux : interet declare (exclut de la decision)."
    )
    statement = serializers.CharField(max_length=2000, required=False, allow_blank=True)


class FinanceValidationInput(serializers.Serializer):
    decision = serializers.CharField(help_text="APPROVE ou REJECT.")
    conflict_of_interest = FinanceConflictDeclaration(required=False)
    comment = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class FinanceCommitInput(serializers.Serializer):
    budget_line_id = serializers.UUIDField()
    label = serializers.CharField(max_length=240)
    amount = serializers.DecimalField(**AMOUNT)
    currency = serializers.CharField(max_length=3, help_text="USD ou CDF.")
    payment_means = serializers.CharField(required=False, help_text="VIREMENT, MOBILE_MONEY, CHEQUE ou ESPECES.")
    nature_code = serializers.CharField(required=False, allow_blank=True)
    beneficiary_label = serializers.CharField(max_length=200, required=False, allow_blank=True)
    competition_offers = serializers.IntegerField(required=False, allow_null=True, min_value=0)


class FinanceExpenseUpdateInput(serializers.Serializer):
    label = serializers.CharField(max_length=240, required=False)
    amount = serializers.DecimalField(required=False, **AMOUNT)
    currency = serializers.CharField(max_length=3, required=False)
    payment_means = serializers.CharField(required=False)
    beneficiary_label = serializers.CharField(max_length=200, required=False, allow_blank=True)
    competition_offers = serializers.IntegerField(required=False, allow_null=True, min_value=0)


class FinanceAttachInput(serializers.Serializer):
    document_id = serializers.UUIDField(help_text="PDF ou image televerse par POST /documents (antivirus, type reel, empreinte SHA-256).")
    kind = serializers.CharField(help_text="FACTURE, CONTRAT, ETAT_PAIEMENT, MISE_EN_CONCURRENCE, PREUVE_PAIEMENT ou AUTRE.")


class FinancePaymentInput(serializers.Serializer):
    paid_on = serializers.DateField()
    means = serializers.CharField(help_text="VIREMENT, MOBILE_MONEY, CHEQUE ou ESPECES.")
    account_id = serializers.UUIDField()
    reference = serializers.CharField(max_length=120, required=False, allow_blank=True)


class FinanceReasonInput(serializers.Serializer):
    reason = serializers.CharField(max_length=3000)


class FinanceReceiptInput(serializers.Serializer):
    convention_id = serializers.UUIDField()
    account_id = serializers.UUIDField()
    received_on = serializers.DateField()
    amount = serializers.DecimalField(**AMOUNT)
    currency = serializers.CharField(max_length=3)
    label = serializers.CharField(max_length=240)
    payer_reference = serializers.CharField(max_length=120, required=False, allow_blank=True)
    proof_document_id = serializers.UUIDField(help_text="Preuve du versement (PDF ou image).")


class FinanceAssignInput(serializers.Serializer):
    convention_id = serializers.UUIDField()
    label = serializers.CharField(max_length=240, required=False, allow_blank=True)


class FinanceInstalmentInput(serializers.Serializer):
    due_date = serializers.DateField()
    amount = serializers.DecimalField(**AMOUNT)
    label = serializers.CharField(max_length=160, required=False, allow_blank=True)


THRESHOLD_KW = {"max_digits": 14, "decimal_places": 2, "required": False, "allow_null": True}


class FinanceConventionInput(serializers.Serializer):
    partner_id = serializers.UUIDField()
    reference = serializers.CharField(max_length=60)
    title = serializers.CharField(max_length=240)
    analytic_code = serializers.CharField(max_length=24, required=False, allow_blank=True)
    signed_on = serializers.DateField(required=False, allow_null=True)
    start_date = serializers.DateField(required=False, allow_null=True)
    end_date = serializers.DateField(required=False, allow_null=True)
    total_amount = serializers.DecimalField(**AMOUNT)
    currency = serializers.CharField(max_length=3, required=False)
    access_level = serializers.IntegerField(min_value=1, max_value=3, required=False)
    dispositifs = serializers.ListField(child=serializers.CharField(), required=False)
    double_signature_threshold_usd = serializers.DecimalField(**THRESHOLD_KW)
    competition_threshold_usd = serializers.DecimalField(**THRESHOLD_KW)
    cash_ceiling_usd = serializers.DecimalField(**THRESHOLD_KW)
    alert_threshold_pct = serializers.DecimalField(**THRESHOLD_KW)
    reallocation_threshold_pct = serializers.DecimalField(**THRESHOLD_KW)
    management_fee_rate_pct = serializers.DecimalField(**THRESHOLD_KW)
    committee_frequency = serializers.CharField(max_length=80, required=False, allow_blank=True)
    financial_contact = serializers.CharField(max_length=160, required=False, allow_blank=True)
    dedicated_account_id = serializers.UUIDField(required=False, allow_null=True)
    instalments = FinanceInstalmentInput(many=True, required=False)


class FinanceConventionUpdateInput(serializers.Serializer):
    title = serializers.CharField(max_length=240, required=False)
    access_level = serializers.IntegerField(min_value=1, max_value=3, required=False)
    double_signature_threshold_usd = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0, required=False)
    competition_threshold_usd = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0, required=False)
    cash_ceiling_usd = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0, required=False)
    alert_threshold_pct = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=0, required=False)
    reallocation_threshold_pct = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=0, required=False)
    management_fee_rate_pct = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=0, required=False)
    thresholds_confirmed = serializers.BooleanField(
        required=False, help_text="Vrai : seuils fournis par la direction (fin du statut provisoire)."
    )
    committee_frequency = serializers.CharField(max_length=80, required=False, allow_blank=True)
    financial_contact = serializers.CharField(max_length=160, required=False, allow_blank=True)
    status = serializers.CharField(required=False, help_text="ACTIVE ou CLOSED.")
    dispositifs = serializers.ListField(child=serializers.CharField(), required=False)


class FinanceBudgetLineInput(serializers.Serializer):
    code = serializers.CharField(max_length=24)
    label = serializers.CharField(max_length=200)
    rubrique = serializers.CharField(max_length=120, required=False, allow_blank=True)
    dispositif = serializers.CharField(required=False, allow_blank=True)
    project_id = serializers.UUIDField(required=False, allow_null=True)
    nature = serializers.CharField(required=False, allow_blank=True)
    amount = serializers.DecimalField(**AMOUNT)


class FinanceBudgetInput(serializers.Serializer):
    lines = FinanceBudgetLineInput(many=True)
    reason = serializers.CharField(max_length=2000)


class FinanceActivationInput(serializers.Serializer):
    partner_agreement_document_id = serializers.UUIDField(required=False, allow_null=True)


class FinanceReallocationInput(serializers.Serializer):
    from_line_id = serializers.UUIDField()
    to_line_id = serializers.UUIDField()
    amount = serializers.DecimalField(**AMOUNT)
    reason = serializers.CharField(max_length=2000)


class FinanceAgreementInput(serializers.Serializer):
    document_id = serializers.UUIDField(required=False, allow_null=True, help_text="Accord ecrit numerise (obligatoire hors espace partenaire).")
    note = serializers.CharField(max_length=2000, required=False, allow_blank=True)


class FinancePartnerInput(serializers.Serializer):
    name = serializers.CharField(max_length=200)
    kind = serializers.CharField(help_text="ENTREPRISE, INSTITUTION, FONDATION ou FONDS_PROPRES.")
    publish_name_amount = serializers.BooleanField(required=False)


class FinanceProjectInput(serializers.Serializer):
    code = serializers.CharField(max_length=32)
    name = serializers.CharField(max_length=240)
    dispositif = serializers.CharField()
    kind = serializers.CharField(required=False)
    guichet_id = serializers.UUIDField(required=False, allow_null=True)


class FinanceAccountInput(serializers.Serializer):
    code = serializers.CharField(max_length=24)
    name = serializers.CharField(max_length=160)
    kind = serializers.CharField(help_text="BANK, MOBILE_MONEY ou CASH.")
    institution = serializers.CharField(max_length=120, required=False, allow_blank=True)
    number_masked = serializers.CharField(max_length=40, required=False, allow_blank=True)
    currency = serializers.CharField(max_length=3, required=False)
    syscohada_account = serializers.CharField(max_length=12, required=False, allow_blank=True)


class FinanceRouteInput(serializers.Serializer):
    origin = serializers.CharField(max_length=60, help_text="Origine des demandes (ex. FOLLOWUP_TRANCHE).")
    project_ref = serializers.CharField(max_length=80, required=False, allow_blank=True, help_text="Vide : regle par defaut de l'origine.")
    budget_line_id = serializers.UUIDField()
    nature_code = serializers.CharField(max_length=24)


class FinanceAssignmentInput(serializers.Serializer):
    user_id = serializers.UUIDField()
    project_id = serializers.UUIDField()


class FinanceAuditorGrantInput(serializers.Serializer):
    user_id = serializers.UUIDField()
    valid_from = serializers.DateTimeField()
    valid_until = serializers.DateTimeField()
    note = serializers.CharField(max_length=300, required=False, allow_blank=True)


class FinancePartnerMemberInput(serializers.Serializer):
    partner_id = serializers.UUIDField()
    user_id = serializers.UUIDField()
    function = serializers.CharField(max_length=120, required=False, allow_blank=True)


class FinanceFileUpload(serializers.Serializer):
    file = serializers.FileField(help_text="CSV ou Excel (.xlsx), 5 Mo au plus.")
    account_id = serializers.UUIDField(required=False, help_text="Releves : compte concerne.")


# --- Contexte et tableaux de bord ---------------------------------------------------------------------------


class ContextView(ApiView):
    required_permission = FINANCE_CONTEXT
    @api_doc(
        tag=s.TAG,
        operation_id="financesContext",
        summary="Mon contexte financier",
        description=(
            "Roles et permissions financiers effectifs, MFA, perimetre (projets, partenaire, fenetre d'auditeur), derniere "
            "synchronisation. Sans MFA exigee (le front l'utilise pour guider l'activation)."
        ),
        responses={200: envelope(s.FinanceContext)},
    )
    def get(self, request):
        auth = self.auth
        roles = access.effective_roles(auth)
        perms = sorted({p for r in roles for p in ROLE_PERMISSIONS.get(r, []) if p.startswith("finance:") and access.has(auth, p)})
        try:
            scope = (
                access.internal_scope(auth).kind
                if any(p.startswith("finance:read") for p in perms) or set(auth.roles) & set(access.OFFICER_DISPOSITIFS)
                else "NONE"
            )
        except Exception:
            scope = "NONE"
        member = PartnerMember.objects.select_related("partner").filter(user_id=auth.user_id, revoked_at__isnull=True).first()
        grant = access.active_auditor_access(auth.user_id)
        projects = ProjectAssignment.objects.filter(user_id=auth.user_id, revoked_at__isnull=True).select_related("project")
        return _data(
            figures.jsonify(
                {
                    "roles": auth.roles,
                    "permissions": perms,
                    "mfa_enabled": access.mfa_ok(auth),
                    "scope": "PARTNER" if member and scope == "NONE" else scope,
                    "projects": [{"id": str(a.project_id), "code": a.project.code, "name": a.project.name} for a in projects],
                    "auditor_access": {"valid_from": grant.valid_from, "valid_until": grant.valid_until} if grant else None,
                    "partner": {"id": str(member.partner_id), "name": member.partner.name} if member else None,
                    "sync": sync.sync_status(),
                }
            )
        )


class DashboardView(ApiView):
    required_permission = INTERNAL_READ
    @api_doc(
        tag=s.TAG,
        operation_id="financesDashboard",
        summary="Tableau de bord financier interne",
        description=(
            "Gestion financiere, coordination, auditeur (vue globale) ; chef de projet (son seul projet) ; responsables du suivi "
            "(leur dispositif). Memes formules que l'espace partenaire. Filtres periode, projet, ligne, nature."
        ),
        parameters=FILTERS,
        responses={200: envelope(s.Dashboard)},
    )
    def get(self, request):
        scope = access.internal_scope(self.auth)
        f = figures.Filters.from_params(request.query_params)
        return _data(presenters.internal_dashboard(self.auth, scope, f, request.query_params.get("convention")))


class ExecutionView(DashboardView):
    @api_doc(
        tag=s.TAG,
        operation_id="financesExecution",
        summary="Execution financiere du perimetre (responsables du suivi)",
        description=(
            "Lecture de l'execution financiere : FOLLOWUP_OFFICER (Memoire-projet), PME_OFFICER (Parcours MPME), JURY_OFFICER (consolide), "
            "et toutes les fonctions financieres internes. MFA obligatoire. Indicateurs agreges, sans donnee personnelle."
        ),
        parameters=FILTERS,
        responses={200: envelope(s.Dashboard)},
    )
    def get(self, request):
        return super().get(request)


class ReferentialsView(ApiView):
    required_permission = INTERNAL_READ
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesReferentials",
        summary="Referentiels du perimetre",
        description="Conventions, projets, lignes, natures, dispositifs et comptes visibles de l'appelant.",
        responses={200: envelope(s.Referentials)},
    )
    def get(self, request):
        return _data(presenters.referentials(access.internal_scope(self.auth)))


# --- Referentiels et budget -----------------------------------------------------------------------------------


class ConventionListView(ApiView):
    required_permission = {"GET": INTERNAL_READ, "POST": "finance:configure"}
    @api_doc(
        tag=s.TAG_CONFIG, operation_id="financesConventionsList", summary="Conventions", responses={200: envelope(s.ConventionBrief, many=True)}
    )
    def get(self, request):
        scope = access.internal_scope(self.auth)
        return _data([presenters.convention_settings(c) for c in figures.conventions_for(scope)])

    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesConventionsCreate",
        summary="Creer une convention (fiche de parametrage)",
        description=(
            "Coordination (`finance:configure`). Seuils absents : valeurs PROVISOIRES par defaut, signalees jusqu'a confirmation par la "
            "direction."
        ),
        request=FinanceConventionInput,
        responses={201: envelope(s.ConventionBrief)},
        errors_=(403, 409),
    )
    def post(self, request):
        c = services.create_convention(self.auth, validate(FinanceConventionInput, request.data))
        return _data(presenters.convention_settings(c), 201)


def _convention_payload(c: Convention) -> dict:
    routes = PaymentRoute.objects.filter(active=True, budget_line__convention=c).select_related("budget_line", "nature")
    return {
        "convention": presenters.convention_settings(c),
        "budget": presenters.budget_detail(c),
        "routes": [
            {"id": str(r.id), "origin": r.origin, "project_ref": r.project_ref, "line": r.budget_line.code, "nature": r.nature.code}
            for r in routes
        ],
    }


class ConventionDetailView(ApiView):
    required_permission = {"GET": INTERNAL_READ, "PATCH": "finance:configure"}
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesConventionsRetrieve",
        summary="Convention, budget et versions",
        parameters=[ID],
        responses={200: envelope(s.Convention)},
        errors_=(404,),
    )
    def get(self, request, id):
        scope = access.internal_scope(self.auth)
        c = figures.conventions_for(scope).filter(id=parse_uuid(id)).first() if parse_uuid(id) else None
        if c is None:
            raise NotFoundError("Convention introuvable.")
        return _data(_convention_payload(c))

    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesConventionsUpdate",
        summary="Parametrer une convention (seuils, niveau d'acces)",
        description="Coordination. Chaque changement est journalise (avant / apres).",
        parameters=[ID],
        request=FinanceConventionUpdateInput,
        responses={200: envelope(s.Convention)},
        errors_=(403, 404),
    )
    def patch(self, request, id):
        c = services.update_convention(self.auth, id, validate(FinanceConventionUpdateInput, request.data))
        return _data(_convention_payload(c))


class BudgetCreateView(ApiView):
    required_permission = "finance:budget-manage"
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesBudgetCreate",
        summary="Saisir une version du budget",
        description="Gestion financiere ou coordination. Version en projet ; versions successives conservees (ajout seul).",
        parameters=[ID],
        request=FinanceBudgetInput,
        responses={201: envelope(s.Convention)},
        errors_=(403, 404),
    )
    def post(self, request, id):
        data = validate(FinanceBudgetInput, request.data)
        version = services.create_budget_version(self.auth, id, lines=data["lines"], reason=data["reason"])
        return _data(_convention_payload(version.convention), 201)


class BudgetActivateView(ApiView):
    required_permission = "finance:budget-activate"
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesBudgetActivate",
        summary="Mettre en vigueur une version du budget",
        description=(
            "Coordination. Revision d'un budget deja en vigueur : accord ecrit du partenaire obligatoire (409 PARTNER_AGREEMENT_REQUIRED)."
        ),
        parameters=[ID],
        request=FinanceActivationInput,
        responses={200: envelope(s.Convention)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(FinanceActivationInput, request.data)
        version = services.activate_budget_version(self.auth, id, partner_agreement_document_id=data.get("partner_agreement_document_id"))
        return _data(_convention_payload(version.convention))


class ReallocationCreateView(ApiView):
    required_permission = "finance:reallocate"
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesReallocationCreate",
        summary="Demander une reaffectation entre lignes",
        description="Sous le seuil de la convention : appliquee aussitot (nouvelle version). Au-dela : en attente de l'accord du partenaire.",
        parameters=[ID],
        request=FinanceReallocationInput,
        responses={201: envelope(s.Convention)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(FinanceReallocationInput, request.data)
        realloc = services.request_reallocation(self.auth, id, **data)
        return _data(_convention_payload(realloc.convention), 201)


class ReallocationAgreementView(ApiView):
    required_permission = "finance:reallocate"
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesReallocationAgreement",
        summary="Consigner l'accord ecrit du partenaire",
        description="Gestion financiere ou coordination, accord ecrit numerise joint. La reaffectation prend alors effet.",
        parameters=[ID],
        request=FinanceAgreementInput,
        responses={200: envelope(s.Generic)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(FinanceAgreementInput, request.data)
        realloc = services.record_partner_agreement(self.auth, id, document_id=data.get("document_id"), note=data.get("note", ""))
        return _data({"id": str(realloc.id), "status": realloc.status})


class ReallocationRejectView(ApiView):
    required_permission = "finance:reallocate"
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesReallocationReject",
        summary="Abandonner une reaffectation en attente",
        parameters=[ID],
        request=FinanceReasonInput,
        responses={200: envelope(s.Generic)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        realloc = services.reject_reallocation(self.auth, id, reason=validate(FinanceReasonInput, request.data)["reason"])
        return _data({"id": str(realloc.id), "status": realloc.status})


class PartnerCreateView(ApiView):
    required_permission = "finance:configure"
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesPartnerCreate",
        summary="Creer un partenaire financier",
        request=FinancePartnerInput,
        responses={201: envelope(s.Generic)},
        errors_=(403, 409),
    )
    def post(self, request):
        p = services.create_partner(self.auth, **validate(FinancePartnerInput, request.data))
        return _data({"id": str(p.id), "name": p.name}, 201)


class ProjectCreateView(ApiView):
    required_permission = "finance:configure"
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesProjectCreate",
        summary="Creer un projet (axe dispositif et projet)",
        request=FinanceProjectInput,
        responses={201: envelope(s.Generic)},
        errors_=(403, 409),
    )
    def post(self, request):
        d = validate(FinanceProjectInput, request.data)
        p = services.create_project(
            self.auth,
            code=d["code"],
            name=d["name"],
            dispositif_code=d["dispositif"],
            kind=d.get("kind", "RESEARCH"),
            guichet_id=d.get("guichet_id"),
        )
        return _data({"id": str(p.id), "code": p.code}, 201)


class AccountCreateView(ApiView):
    required_permission = "finance:configure"
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesAccountCreate",
        summary="Creer un compte (banque, Mobile Money, caisse)",
        request=FinanceAccountInput,
        responses={201: envelope(s.Generic)},
        errors_=(403, 409),
    )
    def post(self, request):
        a = services.create_account(self.auth, validate(FinanceAccountInput, request.data))
        return _data({"id": str(a.id), "code": a.code}, 201)


class RouteView(ApiView):
    required_permission = {"GET": "finance:read-all", "POST": "finance:configure"}
    @api_doc(
        tag=s.TAG_CONFIG, operation_id="financesRoutesList", summary="Routage des demandes de paiement", responses={200: envelope(s.GenericList)}
    )
    def get(self, request):
        access.assert_access(self.auth, "finance:read-all")
        routes = PaymentRoute.objects.filter(active=True).select_related("budget_line__convention", "nature")
        return _data(
            {
                "rows": [
                    {
                        "id": str(r.id),
                        "origin": r.origin,
                        "project_ref": r.project_ref,
                        "convention": r.budget_line.convention.reference,
                        "line": r.budget_line.code,
                        "line_id": str(r.budget_line_id),
                        "nature": r.nature.code,
                    }
                    for r in routes
                ]
            }
        )

    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesRoutesSet",
        summary="Parametrer le routage d'une origine",
        description="Coordination. Les demandes de paiement d'un module (ex. tranches de bourse) entrent dans le circuit sur cette ligne.",
        request=FinanceRouteInput,
        responses={201: envelope(s.Generic)},
        errors_=(403, 404),
    )
    def post(self, request):
        d = validate(FinanceRouteInput, request.data)
        r = services.set_payment_route(
            self.auth, origin=d["origin"], project_ref=d.get("project_ref", ""), budget_line_id=d["budget_line_id"], nature_code=d["nature_code"]
        )
        return _data({"id": str(r.id)}, 201)


# --- Recettes -------------------------------------------------------------------------------------------------


class ReceiptListView(ApiView):
    required_permission = {"GET": "finance:read-all", "POST": "finance:entry"}
    @api_doc(
        tag=s.TAG_CIRCUIT,
        operation_id="financesReceiptsList",
        summary="Recettes",
        parameters=[FILTERS[0]],
        responses={200: envelope(s.Receipt, many=True)},
    )
    def get(self, request):
        access.assert_access(self.auth, "finance:read-all")
        rows = Receipt.objects.select_related("convention", "account", "recorded_by").order_by("-received_on", "-created_at")
        if parse_uuid(request.query_params.get("convention")):
            rows = rows.filter(convention_id=parse_uuid(request.query_params.get("convention")))
        return _data([presenters.receipt_json(r) for r in rows[:500]])

    @api_doc(
        tag=s.TAG_CIRCUIT,
        operation_id="financesReceiptsCreate",
        summary="Saisir un versement recu",
        description="Gestion financiere. Preuve jointe obligatoire ; taux BCC du jour conserve. Visible du partenaire aussitot.",
        request=FinanceReceiptInput,
        responses={201: envelope(s.Receipt)},
        errors_=(403, 404),
    )
    def post(self, request):
        r = services.record_receipt(self.auth, **validate(FinanceReceiptInput, request.data))
        return _data(presenters.receipt_json(r), 201)


class ReceiptDetailView(ApiView):
    required_permission = ("finance:read-all", "finance:entry")
    @api_doc(
        tag=s.TAG_CIRCUIT,
        operation_id="financesReceiptsUpdate",
        summary="Modifier une recette (toujours refuse)",
        description=(
            "Une recette enregistree est immuable : la tentative est refusee (409 IMMUTABLE_ENTRY) et tracee au journal. Corriger par "
            "contre-passation."
        ),
        parameters=[ID],
        request=None,
        responses={409: OpenApiResponse(description="Refus trace.")},
        errors_=(403, 404),
    )
    def patch(self, request, id):
        access.assert_access(self.auth, "finance:read-all", "finance:entry")
        receipt = Receipt.objects.filter(id=parse_uuid(id)).first() if parse_uuid(id) else None
        if receipt is None:
            raise NotFoundError("Recette introuvable.")
        services.refuse_modification(self.auth, receipt, dict(request.data))


class ReceiptReversalView(ApiView):
    required_permission = "finance:entry"
    @api_doc(
        tag=s.TAG_CIRCUIT,
        operation_id="financesReceiptsReverse",
        summary="Contre-passer une recette",
        parameters=[ID],
        request=FinanceReasonInput,
        responses={201: envelope(s.Receipt)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        r = services.reverse_receipt(self.auth, id, reason=validate(FinanceReasonInput, request.data)["reason"])
        return _data(presenters.receipt_json(r), 201)


class StatementImportView(ApiView):
    required_permission = "finance:entry"
    @api_doc(
        tag=s.TAG_CIRCUIT,
        operation_id="financesStatementImport",
        summary="Importer un releve bancaire ou Mobile Money",
        description="CSV ou Excel. Chaque credit peut ensuite etre affecte a une convention (recette).",
        request={"multipart/form-data": FinanceFileUpload},
        responses={201: envelope(s.Generic)},
        errors_=(403, 409),
    )
    def post(self, request):
        upload = request.FILES.get("file")
        if upload is None or not request.data.get("account_id"):
            raise ValidationError("Fichier et compte obligatoires.")
        st = services.import_statement(self.auth, account_id=request.data.get("account_id"), data=upload.read(), filename=upload.name)
        return _data({"id": str(st.id), "rows": st.row_count}, 201)


class StatementLinesView(ApiView):
    required_permission = "finance:read-all"
    @api_doc(
        tag=s.TAG_CIRCUIT, operation_id="financesStatementLines", summary="Lignes de releve a affecter", responses={200: envelope(s.GenericList)}
    )
    def get(self, request):
        access.assert_access(self.auth, "finance:read-all")
        lines = StatementLine.objects.filter(amount__gt=0, receipt__isnull=True).select_related("account").order_by("-line_date")[:300]
        return _data(
            {
                "rows": [
                    {
                        "id": str(line.id),
                        "date": line.line_date.isoformat(),
                        "label": line.label,
                        "amount": money(line.amount),
                        "currency": line.currency,
                        "reference": line.reference,
                        "account": line.account.code,
                    }
                    for line in lines
                ]
            }
        )


class StatementAssignView(ApiView):
    required_permission = "finance:entry"
    @api_doc(
        tag=s.TAG_CIRCUIT,
        operation_id="financesStatementAssign",
        summary="Affecter un credit a une convention",
        parameters=[ID],
        request=FinanceAssignInput,
        responses={201: envelope(s.Receipt)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        d = validate(FinanceAssignInput, request.data)
        r = services.assign_statement_line(self.auth, id, convention_id=d["convention_id"], label=d.get("label", ""))
        return _data(presenters.receipt_json(r), 201)


# --- Circuit de la depense ------------------------------------------------------------------------------------


class ExpenseListView(ApiView):
    required_permission = {"GET": INTERNAL_READ, "POST": COMMIT}
    @api_doc(
        tag=s.TAG_CIRCUIT,
        operation_id="financesExpensesList",
        summary="Depenses du perimetre",
        description=(
            "`queue=validation` : depenses que l'appelant peut valider (jamais les siennes). `queue=direction` : seconde signature. "
            "`status`, `convention`."
        ),
        parameters=[
            OpenApiParameter("queue", str, description="validation, direction ou paiement."),
            OpenApiParameter("status", str, description="Statut."),
            FILTERS[0],
        ],
        responses={200: envelope(s.Expense, many=True)},
    )
    def get(self, request):
        auth = self.auth
        scope = access.internal_scope(auth)
        rows = _expense_queryset().order_by("-committed_at")
        if scope.project_ids is not None:
            rows = rows.filter(budget_line__project_id__in=scope.project_ids)
        if scope.dispositif_codes is not None:
            rows = rows.filter(budget_line__dispositif__code__in=scope.dispositif_codes)
        q = request.query_params
        if parse_uuid(q.get("convention")):
            rows = rows.filter(convention_id=parse_uuid(q.get("convention")))
        if q.get("status"):
            rows = rows.filter(status=q["status"])
        queue = q.get("queue")
        if queue == "validation":
            rows = (
                rows.filter(status__in=PENDING_STATUSES)
                .exclude(committed_by_id=auth.user_id)
                .exclude(signatures__user_id=auth.user_id)
                .order_by("committed_at")
            )
        elif queue == "direction":
            rows = rows.filter(status="A_CONTRESIGNER").exclude(committed_by_id=auth.user_id).exclude(signatures__user_id=auth.user_id)
        elif queue == "paiement":
            rows = rows.filter(status="VALIDEE")
        return _data([presenters.expense_json(e) for e in rows.distinct()[:300]])

    @api_doc(
        tag=s.TAG_CIRCUIT,
        operation_id="financesExpensesCommit",
        summary="Engager une depense",
        description=(
            "Gestion financiere (toute ligne) ou chef de projet (lignes de SON projet). Controles : disponibilite de la ligne "
            "(409 BUDGET_INSUFFICIENT), plafond especes (409 CASH_CEILING_EXCEEDED). Taux BCC du jour conserve."
        ),
        request=FinanceCommitInput,
        responses={201: envelope(s.Expense)},
        errors_=(403, 404, 409),
    )
    def post(self, request):
        d = validate(FinanceCommitInput, request.data)
        e = services.commit_expense(self.auth, **{k: v for k, v in d.items() if v is not None or k == "competition_offers"})
        return _data(presenters.expense_json(_expense_queryset().get(id=e.id), self.auth, detail=True), 201)


class ExpenseDetailView(ApiView):
    required_permission = {"GET": INTERNAL_READ, "PATCH": COMMIT}
    @api_doc(
        tag=s.TAG_CIRCUIT,
        operation_id="financesExpensesRetrieve",
        summary="Detail d'une depense (circuit, pieces, paiements)",
        parameters=[ID],
        responses={200: envelope(s.Expense)},
        errors_=(404,),
    )
    def get(self, request, id):
        return _data(presenters.expense_json(_expense_in_scope(self.auth, id), self.auth, detail=True))

    @api_doc(
        tag=s.TAG_CIRCUIT,
        operation_id="financesExpensesUpdate",
        summary="Corriger un engagement non encore valide",
        description="Par son auteur, tant que la depense est « engagee ». Au-dela : 409 IMMUTABLE_ENTRY, tentative tracee au journal.",
        parameters=[ID],
        request=FinanceExpenseUpdateInput,
        responses={200: envelope(s.Expense)},
        errors_=(403, 404, 409),
    )
    def patch(self, request, id):
        expense = _expense_in_scope(self.auth, id)
        services.update_expense(self.auth, expense.id, validate(FinanceExpenseUpdateInput, request.data))
        return _data(presenters.expense_json(_expense_queryset().get(id=expense.id), self.auth, detail=True))


class ExpenseAttachView(ApiView):
    required_permission = ATTACH
    @api_doc(
        tag=s.TAG_CIRCUIT,
        operation_id="financesExpensesAttach",
        summary="Rattacher une piece (PDF ou image)",
        parameters=[ID],
        request=FinanceAttachInput,
        responses={201: envelope(s.Expense)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        d = validate(FinanceAttachInput, request.data)
        expense = _expense_in_scope(self.auth, id)
        services.attach_document(self.auth, expense.id, document_id=d["document_id"], kind=d["kind"])
        return _data(presenters.expense_json(_expense_queryset().get(id=expense.id), self.auth, detail=True), 201)


class ExpenseValidateView(ApiView):
    required_permission = "finance:validate"
    @api_doc(
        tag=s.TAG_CIRCUIT,
        operation_id="financesExpensesValidate",
        summary="Valider, contresigner ou rejeter une depense",
        description=(
            "Validateur ou coordonnateur. Declaration de conflit d'interets obligatoire (400 CONFLICT_DECLARATION_REQUIRED ; interet "
            "declare : 403 "
            "CONFLICT_OF_INTEREST). Jamais l'engageur ni deux fois la meme personne (403 SEPARATION_OF_DUTIES). Au-dela du seuil de mise "
            "en concurrence : "
            "preuve exigee (409 COMPETITION_PROOF_REQUIRED). Au-dela du seuil de double signature : seconde signature, dont celle de la "
            "direction."
        ),
        parameters=[ID],
        request=FinanceValidationInput,
        responses={200: envelope(s.Expense)},
        errors_=(400, 403, 404, 409),
    )
    def post(self, request, id):
        d = validate(FinanceValidationInput, request.data)
        coi = d.get("conflict_of_interest")
        expense = _expense_in_scope(self.auth, id)
        services.validate_expense(
            self.auth,
            expense.id,
            decision=d["decision"],
            no_conflict_declared=coi["no_conflict"] if coi else None,
            conflict_statement=(coi or {}).get("statement", ""),
            comment=d.get("comment", ""),
        )
        return _data(presenters.expense_json(_expense_queryset().get(id=expense.id), self.auth, detail=True))


class ExpensePayView(ApiView):
    required_permission = "finance:pay"
    @api_doc(
        tag=s.TAG_CIRCUIT,
        operation_id="financesExpensesPay",
        summary="Payer une depense validee",
        description=(
            "Personne habilitee (`finance:pay`), distincte de l'engageur et des signataires (403 SEPARATION_OF_DUTIES). Refus : sans "
            "piece justificative "
            "(409 SUPPORTING_DOCUMENT_REQUIRED), sans seconde signature (409 DOUBLE_SIGNATURE_REQUIRED), especes au-dela du plafond (409 "
            "CASH_CEILING_EXCEEDED). "
            "Emet le signal `finance.signals.payment_executed`."
        ),
        parameters=[ID],
        request=FinancePaymentInput,
        responses={200: envelope(s.Expense)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        d = validate(FinancePaymentInput, request.data)
        expense = _expense_in_scope(self.auth, id)
        services.pay_expense(self.auth, expense.id, **d)
        return _data(presenters.expense_json(_expense_queryset().get(id=expense.id), self.auth, detail=True))


class ExpenseReverseView(ApiView):
    required_permission = "finance:pay"
    @api_doc(
        tag=s.TAG_CIRCUIT,
        operation_id="financesExpensesReverse",
        summary="Contre-passer un paiement",
        parameters=[ID],
        request=FinanceReasonInput,
        responses={200: envelope(s.Expense)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        expense = _expense_in_scope(self.auth, id)
        services.reverse_payment(self.auth, expense.id, reason=validate(FinanceReasonInput, request.data)["reason"])
        return _data(presenters.expense_json(_expense_queryset().get(id=expense.id), self.auth, detail=True))


class PieceFileView(ApiView):
    required_permission = INTERNAL_READ
    @api_doc(
        tag=s.TAG_CIRCUIT,
        operation_id="financesPieceFile",
        summary="Consulter une piece rattachee",
        description="Perimetre de la depense ; chaque lecture est journalisee.",
        parameters=[ID],
        responses=FILE_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        piece = ExpenseDocument.objects.select_related("document", "expense").filter(id=parse_uuid(id)).first() if parse_uuid(id) else None
        if piece is None:
            raise NotFoundError("Pièce introuvable.")
        _expense_in_scope(self.auth, piece.expense_id)
        if not piece.document.is_usable:
            raise NotFoundError("Pièce introuvable.")
        data = retrieve_decrypted_document(piece.document.storage_key)
        services.log(
            self.auth,
            "piece.consulted",
            piece,
            {"expense": piece.expense.reference, "sha256": piece.sha256},
            convention_id=piece.expense.convention_id,
        )
        return _file(data, piece.mime_type, piece.original_name)


# --- Logiciel comptable, concordance et journal ----------------------------------------------------------------


class SyncView(ApiView):
    required_permission = {"GET": "finance:read-all", "POST": "finance:sync"}
    @api_doc(
        tag=s.TAG_INTEGRATION,
        operation_id="financesSyncStatus",
        summary="Etat de la synchronisation et concordance",
        responses={200: envelope(s.Sync)},
    )
    def get(self, request):
        access.assert_access(self.auth, "finance:read-all")
        connector = get_connector()
        health = connector.health()
        from finance.models import ConcordanceReport

        runs = SyncRun.objects.filter(connector=connector.code)[:20]
        reports = ConcordanceReport.objects.filter(connector=connector.code)[:10]
        return _data(
            figures.jsonify(
                {
                    "status": sync.sync_status(),
                    "health": {"ok": health.ok, "message": health.message},
                    "runs": [
                        {
                            "id": str(r.id),
                            "trigger": r.trigger,
                            "status": r.status,
                            "started_at": r.started_at,
                            "finished_at": r.finished_at,
                            "pulled": r.pulled,
                            "pushed": r.pushed,
                            "errors": r.errors,
                        }
                        for r in runs
                    ],
                    "reports": [
                        {
                            "id": str(r.id),
                            "date": r.report_date,
                            "status": r.status,
                            "max_gap": r.max_gap,
                            "message": r.message,
                            "lines": r.lines,
                            "run_at": r.run_at,
                        }
                        for r in reports
                    ],
                }
            )
        )

    @api_doc(
        tag=s.TAG_INTEGRATION,
        operation_id="financesSyncRun",
        summary="Lancer une synchronisation",
        request=None,
        responses={200: envelope(s.Generic)},
        errors_=(403,),
    )
    def post(self, request):
        access.assert_access(self.auth, "finance:sync")
        run = sync.run_sync(trigger="MANUAL", user_id=self.auth.user_id, roles=self.auth.roles)
        return _data({"id": str(run.id), "status": run.status, "pulled": run.pulled, "pushed": run.pushed})


class ConcordanceView(ApiView):
    required_permission = ("finance:sync", "finance:journal-verify")
    @api_doc(
        tag=s.TAG_INTEGRATION,
        operation_id="financesConcordanceRun",
        summary="Produire le rapport de concordance",
        request=None,
        responses={200: envelope(s.Generic)},
        errors_=(403,),
    )
    def post(self, request):
        access.assert_access(self.auth, "finance:sync", "finance:journal-verify")
        report = sync.run_concordance(user_id=self.auth.user_id, roles=self.auth.roles)
        return _data(
            figures.jsonify(
                {"id": str(report.id), "status": report.status, "max_gap": report.max_gap, "lines": report.lines, "message": report.message}
            )
        )


class AccountingImportView(ApiView):
    required_permission = "finance:entry"
    @api_doc(
        tag=s.TAG_INTEGRATION,
        operation_id="financesAccountingImport",
        summary="Importer un fichier d'ecritures du logiciel comptable",
        description="Echange de fichiers (CSV ou Excel, quatre axes analytiques). Un fichier n'est jamais importe deux fois.",
        request={"multipart/form-data": FinanceFileUpload},
        responses={201: envelope(s.Generic)},
        errors_=(403, 409),
    )
    def post(self, request):
        access.assert_access(self.auth, "finance:entry")
        upload = request.FILES.get("file")
        if upload is None:
            raise ValidationError("Aucun fichier fourni.")
        record = sync.import_accounting_file(data=upload.read(), filename=upload.name, user_id=self.auth.user_id, roles=self.auth.roles)
        return _data({"id": str(record.id), "rows": record.row_count, "errors": record.errors}, 201)


class AccountingExportView(ApiView):
    required_permission = ("finance:entry", "finance:journal-read")
    @api_doc(
        tag=s.TAG_INTEGRATION,
        operation_id="financesAccountingExport",
        summary="Fichier des operations a transmettre au logiciel comptable",
        description="Operations validees de la plateforme (format de l'import, `ref_plateforme` renseignee) depuis la date `since`.",
        parameters=[OpenApiParameter("since", OpenApiTypes.DATE, description="Depuis ce jour (defaut : 30 jours).")],
        responses={(200, "text/csv"): OpenApiResponse(OpenApiTypes.BINARY, description="CSV.")},
    )
    def get(self, request):
        access.assert_access(self.auth, "finance:entry", "finance:journal-read")
        from finance.accounting.file_import import operation_csv
        from finance.models import AccountingPush

        try:
            since = datetime.date.fromisoformat(request.query_params.get("since") or "")
        except ValueError:
            since = timezone.localdate() - datetime.timedelta(days=30)
        pushes = AccountingPush.objects.filter(attempted_at__date__gte=since).exclude(status="FAILED").order_by("attempted_at")
        content = operation_csv([p.payload for p in pushes])
        services.log(
            self.auth,
            "accounting.export_downloaded",
            None,
            {"since": since.isoformat(), "operations": pushes.count()},
            object_type="AccountingPush",
        )
        return _file(content, "text/csv; charset=utf-8", f"operations-plateforme-{since.isoformat()}.csv")


class JournalView(ApiView):
    required_permission = "finance:journal-read"
    @api_doc(
        tag=s.TAG_INTEGRATION,
        operation_id="financesJournal",
        summary="Journal d'audit financier (E11)",
        description="Auditeur (pendant sa fenetre d'acces) et coordination. `before` : pagination par sequence ; `object` : un objet.",
        parameters=[
            OpenApiParameter("before", int, description="Sequence."),
            OpenApiParameter("object", str, description="Identifiant d'objet."),
            OpenApiParameter("action", str, description="Prefixe d'action."),
        ],
        responses={200: envelope(s.Journal)},
    )
    def get(self, request):
        access.assert_access(self.auth, "finance:journal-read")
        q = request.query_params
        rows = JournalEntry.objects.order_by("-sequence")
        if (q.get("before") or "").isdigit():
            rows = rows.filter(sequence__lt=int(q["before"]))
        if q.get("object"):
            rows = rows.filter(object_id=q["object"])
        if q.get("action"):
            rows = rows.filter(action__startswith=q["action"])
        entries = list(rows.select_related("actor")[:100])
        return _data(
            {
                "count": JournalEntry.objects.count(),
                "entries": [
                    {
                        "sequence": e.sequence,
                        "created_at": to_json_value(e.created_at),
                        "actor": {"id": str(e.actor_id), "full_name": e.actor.full_name if e.actor else None} if e.actor_id else None,
                        "actor_roles": e.actor_roles,
                        "action": e.action,
                        "object_type": e.object_type,
                        "object_id": e.object_id,
                        "payload": e.payload,
                        "entry_hash": e.entry_hash,
                        "prev_hash": e.prev_hash,
                    }
                    for e in entries
                ],
                "verifications": [
                    {
                        "verified_at": to_json_value(v.verified_at),
                        "intact": v.intact,
                        "broken_at_sequence": v.broken_at_sequence,
                        "entries_count": v.entries_count,
                    }
                    for v in JournalVerification.objects.all()[:10]
                ],
            }
        )


class JournalVerifyView(ApiView):
    required_permission = "finance:journal-verify"
    @api_doc(
        tag=s.TAG_INTEGRATION,
        operation_id="financesJournalVerify",
        summary="Verifier l'integrite du journal",
        description="Recalcule toute la chaine d'empreintes ; designe la premiere ligne alteree. Le resultat est lui-meme journalise.",
        request=None,
        responses={200: envelope(s.Verification)},
    )
    def post(self, request):
        access.assert_access(self.auth, "finance:journal-verify")
        result = journal.run_verification(self.auth.user_id, self.auth.roles)
        return _data(
            {
                "intact": result.intact,
                "broken_at_sequence": result.broken_at_sequence,
                "entries_count": result.entries_count,
                "verified_at": to_json_value(result.verified_at),
            }
        )


# --- Gestion des acces ----------------------------------------------------------------------------------------


class AccessView(ApiView):
    required_permission = "finance:access-manage"
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesAccessList",
        summary="Acces par projet, auditeurs et partenaires",
        responses={200: envelope(s.GenericList)},
    )
    def get(self, request):
        access.assert_access(self.auth, "finance:access-manage")
        from accounts.models import User

        def users(role):
            return [
                {"id": str(u.id), "full_name": u.full_name, "email": u.email}
                for u in User.objects.filter(roles__role=role).order_by("full_name")
            ]

        return _data(
            figures.jsonify(
                {
                    "rows": {
                        "assignments": [
                            {
                                "id": str(a.id),
                                "user": a.user.full_name,
                                "email": a.user.email,
                                "project": a.project.code,
                                "assigned_at": a.assigned_at,
                            }
                            for a in ProjectAssignment.objects.filter(revoked_at__isnull=True).select_related("user", "project")
                        ],
                        "auditors": [
                            {
                                "id": str(g.id),
                                "user": g.user.full_name,
                                "email": g.user.email,
                                "valid_from": g.valid_from,
                                "valid_until": g.valid_until,
                                "active": g.valid_until > timezone.now(),
                            }
                            for g in AuditorAccess.objects.filter(revoked_at__isnull=True).select_related("user")
                        ],
                        "partner_members": [
                            {"id": str(m.id), "user": m.user.full_name, "email": m.user.email, "partner": m.partner.name, "function": m.function}
                            for m in PartnerMember.objects.filter(revoked_at__isnull=True).select_related("user", "partner")
                        ],
                        "candidates": {
                            "project_managers": users("PROJECT_MANAGER"),
                            "auditors": users("FINANCE_AUDITOR"),
                            "partners": users("PARTNER"),
                        },
                        "partners": [{"id": str(p.id), "name": p.name} for p in Partner.objects.all()],
                        "projects": [{"id": str(p.id), "code": p.code, "name": p.name} for p in FinanceProject.objects.order_by("code")],
                    }
                }
            )
        )


class AssignmentView(ApiView):
    required_permission = "finance:access-manage"
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesAccessAssign",
        summary="Affecter un chef de projet a son projet",
        request=FinanceAssignmentInput,
        responses={201: envelope(s.Generic)},
        errors_=(403, 404, 409),
    )
    def post(self, request):
        a = services.assign_project(self.auth, **validate(FinanceAssignmentInput, request.data))
        return _data({"id": str(a.id)}, 201)


class AssignmentRevokeView(ApiView):
    required_permission = "finance:access-manage"
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesAccessRevokeProject",
        summary="Retirer une affectation (immediat)",
        parameters=[ID],
        responses={200: envelope(Message)},
        errors_=(403, 404),
    )
    def delete(self, request, id):
        services.revoke_project(self.auth, id)
        return _data({"message": "Affectation retirée."})


class AuditorGrantView(ApiView):
    required_permission = "finance:access-manage"
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesAccessAuditor",
        summary="Ouvrir une periode d'acces d'auditeur",
        request=FinanceAuditorGrantInput,
        responses={201: envelope(s.Generic)},
        errors_=(403, 404),
    )
    def post(self, request):
        g = services.grant_auditor_access(self.auth, **validate(FinanceAuditorGrantInput, request.data))
        return _data({"id": str(g.id)}, 201)


class AuditorRevokeView(ApiView):
    required_permission = "finance:access-manage"
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesAccessRevokeAuditor",
        summary="Clore un acces d'auditeur (immediat)",
        parameters=[ID],
        responses={200: envelope(Message)},
        errors_=(403, 404),
    )
    def delete(self, request, id):
        services.revoke_auditor_access(self.auth, id)
        return _data({"message": "Accès clos."})


class PartnerMemberView(ApiView):
    required_permission = "finance:access-manage"
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesAccessPartner",
        summary="Autoriser un compte dans l'espace partenaire",
        request=FinancePartnerMemberInput,
        responses={201: envelope(s.Generic)},
        errors_=(403, 404, 409),
    )
    def post(self, request):
        m = services.add_partner_member(self.auth, **validate(FinancePartnerMemberInput, request.data))
        return _data({"id": str(m.id)}, 201)


class PartnerMemberRevokeView(ApiView):
    required_permission = "finance:access-manage"
    @api_doc(
        tag=s.TAG_CONFIG,
        operation_id="financesAccessRevokePartner",
        summary="Retirer un compte partenaire (immediat)",
        parameters=[ID],
        responses={200: envelope(Message)},
        errors_=(403, 404),
    )
    def delete(self, request, id):
        services.revoke_partner_member(self.auth, id)
        return _data({"message": "Accès retiré."})


# --- Espace partenaire « Reseau de transparence » ---------------------------------------------------------------


def _log_view(auth, convention) -> None:
    """Consultations tracees (Partie E §6), au plus une ligne par utilisateur et par convention toutes les 10 minutes."""
    key = f"finance:transparency-view:{auth.user_id}:{convention.id}"
    try:
        fresh = get_redis().set(key, "1", nx=True, ex=600)
    except Exception:
        fresh = True
    if fresh:
        services.log(auth, "transparency.viewed", convention, {"reference": convention.reference})


class TransparencyView(ApiView):
    required_permission = "finance:transparency-read"
    @api_doc(
        tag=s.TAG_PARTNER,
        operation_id="transparencyDashboard",
        summary="Tableau de bord du partenaire",
        description=(
            "Lecture seule des fonds de SON organisation, selon le niveau d'acces de la convention (1 : synthese ; 2 : detail par ligne, "
            "projet, "
            "mois et liste des operations sans pieces). Jamais les fonds d'un autre partenaire (404). MFA obligatoire. Mise a jour immediate."
        ),
        parameters=FILTERS,
        responses={200: envelope(s.Partner)},
        errors_=(403, 404),
    )
    def get(self, request):
        member, convention = access.partner_convention(self.auth, request.query_params.get("convention"))
        _, conventions = access.partner_conventions(self.auth)
        data = presenters.partner_dashboard(member, convention, list(conventions), figures.Filters.from_params(request.query_params))
        _log_view(self.auth, convention)
        return _data(data)


class TransparencyExportView(ApiView):
    required_permission = "finance:transparency-read"
    @api_doc(
        tag=s.TAG_PARTNER,
        operation_id="transparencyExport",
        summary="Exporter le tableau de bord (Excel ou PDF)",
        description="Meme contenu que l'ecran, selon le niveau d'acces. Chaque export est journalise avec son empreinte SHA-256.",
        parameters=[OpenApiParameter("fichier", str, description="xlsx (defaut) ou pdf."), *FILTERS],
        responses=FILE_RESPONSE,
        errors_=(403, 404),
    )
    def get(self, request):
        member, convention = access.partner_convention(self.auth, request.query_params.get("convention"))
        _, conventions = access.partner_conventions(self.auth)
        data = presenters.partner_dashboard(member, convention, list(conventions), figures.Filters.from_params(request.query_params))
        fmt = request.query_params.get("fichier", "xlsx")
        if fmt == "pdf":
            content, mime, ext = exports.to_pdf(data), "application/pdf", "pdf"
        else:
            content, mime, ext = exports.to_xlsx(data), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx"
        services.log(self.auth, "transparency.exported", convention, {"format": ext, "sha256": exports.fingerprint(content)})
        return _file(content, mime, f"transparence-{convention.reference}-{timezone.localdate().isoformat()}.{ext}")


class TransparencyAgreementView(ApiView):
    required_permission = "finance:transparency-read"
    @api_doc(
        tag=s.TAG_PARTNER,
        operation_id="transparencyReallocationAgree",
        summary="Donner l'accord du partenaire a une reaffectation",
        description="Utilisateur autorise du partenaire concerne. L'accord est enregistre puis la reaffectation prend effet.",
        parameters=[ID],
        request=FinanceAgreementInput,
        responses={200: envelope(s.Generic)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        d = validate(FinanceAgreementInput, request.data)
        access.partner_conventions(self.auth)
        r = services.record_partner_agreement(self.auth, id, note=d.get("note", ""))
        return _data({"id": str(r.id), "status": r.status})


class TransparencyRefusalView(ApiView):
    required_permission = "finance:transparency-read"
    @api_doc(
        tag=s.TAG_PARTNER,
        operation_id="transparencyReallocationRefuse",
        summary="Refuser une reaffectation",
        parameters=[ID],
        request=FinanceReasonInput,
        responses={200: envelope(s.Generic)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        access.partner_conventions(self.auth)
        r = services.reject_reallocation(self.auth, id, reason=validate(FinanceReasonInput, request.data)["reason"])
        return _data({"id": str(r.id), "status": r.status})
