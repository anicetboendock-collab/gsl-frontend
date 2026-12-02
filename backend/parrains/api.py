"""Routes /api/v1/parrain/* (College des Parrains) et /api/v1/admin/parrains/* (equipe du Programme)."""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.audit import write_audit_log
from core.openapi import api_doc, doc_serializer, envelope
from core.storage import retrieve_decrypted_document
from core.validators import LowerEmailField, validate
from core.views import ApiView
from documents.programme_api import _file
from parrains import services
from parrains.models import CollegeDocumentKind, ExpenseStatus, MandateStatus

TAG = "Collège des Parrains"
S = serializers
OWN, MANAGE = "parrain:own", "parrain:manage"
ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")
FILE_RESPONSE = {(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier.")}

Mandate = doc_serializer(
    "ParrainMandate",
    {
        "id": S.UUIDField(),
        "title": S.CharField(),
        "full_name": S.CharField(),
        "email": S.CharField(),
        "designation_date": S.DateField(),
        "start_date": S.DateField(),
        "end_date": S.DateField(),
        "fronts": S.ListField(child=S.CharField()),
        "status": S.ChoiceField(choices=MandateStatus.values),
        "acceptance_signed_at": S.DateTimeField(allow_null=True),
        "account_id": S.UUIDField(allow_null=True),
    },
)
Meeting = doc_serializer(
    "ParrainCollegeMeeting", {"id": S.UUIDField(), "title": S.CharField(), "starts_at": S.DateTimeField(), "location": S.CharField()}
)
CollegeDoc = doc_serializer(
    "ParrainCollegeDocument",
    {
        "id": S.UUIDField(),
        "kind": S.ChoiceField(choices=CollegeDocumentKind.values),
        "title": S.CharField(),
        "meeting_id": S.UUIDField(allow_null=True),
        "file_name": S.CharField(),
        "size_bytes": S.IntegerField(),
        "published_at": S.DateTimeField(),
    },
)
Dashboard = doc_serializer(
    "ParrainDashboard",
    {
        "mandate": Mandate(),
        "archived": S.BooleanField(),
        "read_only": S.BooleanField(required=False),
        "next_meeting": Meeting(allow_null=True, required=False),
        "last_board_reply_at": S.DateTimeField(allow_null=True, required=False),
        "declaration_due_on": S.DateField(required=False),
        "indicators": S.JSONField(required=False, help_text="Indicateurs nationaux agreges (memes que l'espace Institutions)."),
    },
)
College = doc_serializer("ParrainCollege", {"meetings": Meeting(many=True), "documents": CollegeDoc(many=True)})
Engagement = doc_serializer(
    "ParrainEngagementReport",
    {
        "id": S.UUIDField(),
        "front": S.CharField(),
        "period": S.CharField(),
        "actions": S.CharField(),
        "document_id": S.UUIDField(allow_null=True),
        "created_at": S.DateTimeField(),
    },
)
EngagementState = doc_serializer("ParrainEngagement", {"fronts": S.ListField(child=S.CharField()), "reports": Engagement(many=True)})
Declaration = doc_serializer(
    "ParrainInterestDeclaration",
    {"id": S.UUIDField(), "year": S.IntegerField(), "interests": S.CharField(), "conflict": S.CharField(), "declared_at": S.DateTimeField()},
)
Declarations = doc_serializer("ParrainDeclarations", {"due_on": S.DateField(), "items": Declaration(many=True)})
Expense = doc_serializer(
    "ParrainExpense",
    {
        "id": S.UUIDField(),
        "spent_on": S.DateField(),
        "nature": S.CharField(),
        "amount": S.CharField(),
        "currency": S.CharField(),
        "document_id": S.UUIDField(allow_null=True),
        "status": S.ChoiceField(choices=ExpenseStatus.values),
        "admin_note": S.CharField(),
        "decided_at": S.DateTimeField(allow_null=True),
        "created_at": S.DateTimeField(),
        "parrain": S.CharField(required=False),
    },
)
AdminMandate = doc_serializer(
    "ParrainAdminMandate",
    {
        **dict(Mandate._declared_fields),
        "invitation_status": S.CharField(allow_null=True),
        "declarations_count": S.IntegerField(),
        "engagement_reports_count": S.IntegerField(),
        "expenses_pending": S.IntegerField(),
    },
)
AdminDetail = doc_serializer(
    "ParrainAdminMandateDetail",
    {
        **dict(AdminMandate._declared_fields),
        "declarations": Declaration(many=True),
        "engagement_reports": Engagement(many=True),
        "expenses": Expense(many=True),
    },
)


class ParrainEngagementInput(serializers.Serializer):
    front = serializers.CharField(max_length=200)
    period = serializers.CharField(max_length=60)
    actions = serializers.CharField(min_length=10, max_length=10000)
    document_id = serializers.UUIDField(required=False, allow_null=True)


class ParrainDeclarationInput(serializers.Serializer):
    interests = serializers.CharField(min_length=5, max_length=10000)
    conflict = serializers.CharField(max_length=5000, required=False, allow_blank=True)


class ParrainExpenseInput(serializers.Serializer):
    spent_on = serializers.DateField()
    nature = serializers.CharField(max_length=200)
    amount = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0)
    currency = serializers.ChoiceField(choices=["USD", "CDF"])
    document_id = serializers.UUIDField(required=False, allow_null=True, help_text="Justificatif (POST /documents).")


class ParrainInviteInput(serializers.Serializer):
    title = serializers.CharField(max_length=80)
    full_name = serializers.CharField(min_length=2, max_length=200)
    email = LowerEmailField()
    designation_date = serializers.DateField()
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    fronts = serializers.ListField(child=serializers.CharField(max_length=200), required=False, max_length=12)


class ParrainStatusInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=MandateStatus.values)


class ParrainMeetingInput(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    starts_at = serializers.DateTimeField()
    location = serializers.CharField(max_length=200)


class ParrainCollegeDocumentInput(serializers.Serializer):
    kind = serializers.ChoiceField(choices=CollegeDocumentKind.values)
    title = serializers.CharField(max_length=200)
    document_id = serializers.UUIDField()
    meeting_id = serializers.UUIDField(required=False, allow_null=True)


class ParrainExpenseDecisionInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=[ExpenseStatus.APPROVED, ExpenseStatus.REIMBURSED, ExpenseStatus.REJECTED])
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True)


# --- Espace du parrain ---------------------------------------------------------------------------------------------


class DashboardView(ApiView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="parrainDashboard",
        summary="Tableau de bord Parrains",
        description=(
            "`parrain:own`. Mandat, prochaine reunion du College, derniere reponse du CA, echeance de la declaration d'interets, "
            "indicateurs nationaux agreges. Aucun dossier individuel."
        ),
        responses={200: envelope(Dashboard)},
        errors_=(404,),
    )
    def get(self, request):
        return Response({"data": services.dashboard(self.auth.user_id)})


class AcceptanceView(ApiView):
    required_permission = OWN

    @api_doc(
        tag=TAG, operation_id="parrainSignAcceptance", summary="Signer l'acte d'acceptation", description="`parrain:own`.",
        request=None, responses={200: envelope(Mandate)}, errors_=(403, 404),
    )  # fmt: skip
    def post(self, request):
        return Response({"data": services.sign_acceptance(self.auth.user_id)})


class CollegeView(ApiView):
    required_permission = OWN

    @api_doc(
        tag=TAG, operation_id="parrainCollege", summary="Le Collège",
        description="`parrain:own`. Calendrier, ordres du jour, comptes rendus, avis et reponses du Conseil d'administration.",
        responses={200: envelope(College)}, errors_=(403, 404),
    )  # fmt: skip
    def get(self, request):
        return Response({"data": services.college(self.auth.user_id)})


class CollegeFileView(ApiView):
    required_permission = OWN

    @api_doc(
        tag=TAG, operation_id="parrainCollegeFile", summary="Télécharger un document du Collège", description="`parrain:own`. Journalise.",
        parameters=[ID], responses=FILE_RESPONSE, errors_=(403, 404),
    )  # fmt: skip
    def get(self, request, id):
        d = services.college_file(self.auth.user_id, id)
        data = retrieve_decrypted_document(d.document.storage_key)
        write_audit_log(user_id=self.auth.user_id, action="parrain.college_document_read", resource_type="CollegeDocument", resource_id=d.id)
        return _file(data, d.document.mime_type, d.document.original_name)


class EngagementView(ApiView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="parrainEngagement",
        summary="Mon engagement",
        description="`parrain:own`.",
        responses={200: envelope(EngagementState)},
        errors_=(403, 404),
    )
    def get(self, request):
        return Response({"data": services.engagement(self.auth.user_id)})

    @api_doc(
        tag=TAG, operation_id="parrainEngagementReport", summary="Rendre compte de mes actions",
        description="`parrain:own`. Compte rendu par front d'engagement. 403 en fin de mandat (lecture seule).",
        request=ParrainEngagementInput, responses={201: envelope(Engagement)}, errors_=(403, 404),
    )  # fmt: skip
    def post(self, request):
        data = validate(ParrainEngagementInput, request.data)
        return Response({"data": services.add_engagement(self.auth.user_id, data)}, status=201)


class DeclarationsView(ApiView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="parrainDeclarations",
        summary="Mes déclarations d'intérêts",
        description="`parrain:own`.",
        responses={200: envelope(Declarations)},
        errors_=(403, 404),
    )
    def get(self, request):
        return Response({"data": services.declarations(self.auth.user_id)})

    @api_doc(
        tag=TAG, operation_id="parrainDeclare", summary="Déclarer mes intérêts",
        description="`parrain:own`. A l'entree en fonction, puis chaque annee ; signalement d'un conflit d'interets.",
        request=ParrainDeclarationInput, responses={201: envelope(Declaration)}, errors_=(403, 404),
    )  # fmt: skip
    def post(self, request):
        data = validate(ParrainDeclarationInput, request.data)
        return Response({"data": services.declare(self.auth.user_id, data)}, status=201)


class ExpensesView(ApiView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="parrainExpenses",
        summary="Mes frais",
        description="`parrain:own`. Justificatifs et relevés.",
        responses={200: envelope(Expense, many=True)},
        errors_=(403, 404),
    )
    def get(self, request):
        return Response({"data": services.expenses(self.auth.user_id)})

    @api_doc(
        tag=TAG, operation_id="parrainExpenseSubmit", summary="Déposer une note de frais", description="`parrain:own`.",
        request=ParrainExpenseInput, responses={201: envelope(Expense)}, errors_=(403, 404),
    )  # fmt: skip
    def post(self, request):
        data = validate(ParrainExpenseInput, request.data)
        return Response({"data": services.add_expense(self.auth.user_id, data)}, status=201)


# --- Administration ------------------------------------------------------------------------------------------------


class AdminListView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG,
        operation_id="adminParrainsList",
        summary="Parrains et mandats",
        description="`parrain:manage`.",
        responses={200: envelope(AdminMandate, many=True)},
    )
    def get(self, request):
        return Response({"data": services.admin_list()})

    @api_doc(
        tag=TAG, operation_id="adminParrainsInvite", summary="Inviter un parrain désigné par le CA",
        description=(
            "`parrain:manage`. Seul moyen d'ouvrir un compte PARRAIN (aucune inscription libre) : lien d'invitation personnel "
            "(30 jours, usage unique), mandat (designation, dates, fronts d'engagement)."
        ),
        request=ParrainInviteInput, responses={201: envelope(AdminMandate)}, errors_=(409,),
    )  # fmt: skip
    def post(self, request):
        data = validate(ParrainInviteInput, request.data)
        return Response({"data": services.admin_invite(self.auth.user_id, data)}, status=201)


class AdminDetailView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG,
        operation_id="adminParrainRetrieve",
        summary="Dossier d'un parrain",
        description="`parrain:manage`.",
        parameters=[ID],
        responses={200: envelope(AdminDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.admin_detail(id)})


class AdminStatusView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG, operation_id="adminParrainStatus", summary="Fin de mandat : lecture seule ou archivage",
        description="`parrain:manage`. L'archivage desactive le compte.", parameters=[ID], request=ParrainStatusInput,
        responses={200: envelope(AdminMandate)}, errors_=(404,),
    )  # fmt: skip
    def post(self, request, id):
        data = validate(ParrainStatusInput, request.data)
        return Response({"data": services.admin_set_status(self.auth.user_id, id, data["status"])})


class AdminCollegeView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG,
        operation_id="adminParrainsCollege",
        summary="Collège : réunions et documents",
        description="`parrain:manage`.",
        responses={200: envelope(College)},
    )
    def get(self, request):
        return Response({"data": services.college()})


class AdminMeetingView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG,
        operation_id="adminParrainsMeetingCreate",
        summary="Programmer une réunion du Collège",
        description="`parrain:manage`.",
        request=ParrainMeetingInput,
        responses={201: envelope(Meeting)},
    )
    def post(self, request):
        data = validate(ParrainMeetingInput, request.data)
        return Response({"data": services.admin_create_meeting(self.auth.user_id, data)}, status=201)


class AdminCollegeDocumentView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG, operation_id="adminParrainsDocumentPublish", summary="Publier un document du Collège",
        description="`parrain:manage`. Ordre du jour, compte rendu, avis, reponse du CA (fichier televerse par POST /documents).",
        request=ParrainCollegeDocumentInput, responses={201: envelope(CollegeDoc)}, errors_=(404,),
    )  # fmt: skip
    def post(self, request):
        data = validate(ParrainCollegeDocumentInput, request.data)
        return Response({"data": services.admin_publish_document(self.auth.user_id, data)}, status=201)


class AdminCollegeFileView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG,
        operation_id="adminParrainsCollegeFile",
        summary="Télécharger un document du Collège",
        description="`parrain:manage`.",
        parameters=[ID],
        responses=FILE_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        d = services.college_file(None, id)
        data = retrieve_decrypted_document(d.document.storage_key)
        return _file(data, d.document.mime_type, d.document.original_name)


class AdminExpensesView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG,
        operation_id="adminParrainsExpenses",
        summary="Notes de frais des parrains",
        description="`parrain:manage`.",
        responses={200: envelope(Expense, many=True, name="ParrainAdminExpenseListResponse")},
    )
    def get(self, request):
        return Response({"data": services.admin_expenses()})


class AdminExpenseDecisionView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG, operation_id="adminParrainsExpenseDecide", summary="Traiter une note de frais", description="`parrain:manage`.",
        parameters=[ID], request=ParrainExpenseDecisionInput, responses={200: envelope(Expense)}, errors_=(404,),
    )  # fmt: skip
    def post(self, request, id):
        data = validate(ParrainExpenseDecisionInput, request.data)
        return Response({"data": services.admin_decide_expense(self.auth.user_id, id, data)})
