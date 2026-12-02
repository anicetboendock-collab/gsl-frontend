"""
Routes /api/v1/admin/* (utilisateurs, roles, journal d'audit) — meme contrat
que l'ancienne API Node, plus `GET /admin/audit/verify` (preuve d'integrite du
journal a empreintes chainees).
"""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from accounts import admin_services as services
from accounts import schemas as s
from core.enums import RoleName, UserStatus
from core.openapi import Message, api_doc, envelope
from core.validators import validate
from core.views import ApiView
from notifications.api import MAX_PAGE, int_query_param
from problems.api import StrictUUIDField


class UserStatusInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=["ACTIVE", "LOCKED", "DISABLED"])


class AssignRoleInput(serializers.Serializer):
    # L'ancienne API se limitait aux 7 roles historiques ; les roles du moteur
    # d'arbitrage (MoU §13.1) ne sont pas auto-inscriptibles et doivent pouvoir
    # etre attribues ici.
    role = serializers.ChoiceField(choices=RoleName.values)
    guichet_id = StrictUUIDField(required=False)


class AdminUserListView(ApiView):
    required_permission = "user:manage"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminUsersList",
        summary="Lister les utilisateurs",
        description=(
            "Permission `user:manage`. Filtrable par `role`, `status` et `search` (recherche partielle, sans casse, "
            "sur l'email ou le nom). 200 resultats au plus, du plus recent au plus ancien. Un `role` ou un `status` "
            "inconnu renvoie une liste vide."
        ),
        parameters=[
            OpenApiParameter("role", str, enum=RoleName.values, description="Role attribue."),
            OpenApiParameter("status", str, enum=UserStatus.values, description="Statut du compte."),
            OpenApiParameter("search", str, description="Fragment d'email ou de nom."),
        ],
        responses={200: envelope(s.AdminUserListItem, many=True)},
    )
    def get(self, request):
        params = request.query_params
        users = services.list_users(
            role=params.get("role") or None,
            status=params.get("status") or None,
            search=params.get("search") or None,
        )
        return Response({"data": users})


class AdminUserDetailView(ApiView):
    required_permission = "user:manage"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminUsersRetrieve",
        summary="Detail d'un utilisateur",
        description="Permission `user:manage`.",
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'utilisateur.")],
        responses={200: envelope(s.AdminUserDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.get_user_detail(id)})


class AdminUserStatusView(ApiView):
    required_permission = "user:manage"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminUsersSetStatus",
        summary="Changer le statut d'un utilisateur",
        description=(
            "Permission `user:manage`. Repasser a ACTIVE reinitialise le compteur d'echecs et le verrouillage ; "
            "LOCKED/DISABLED revoquent les sessions actives."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'utilisateur.")],
        request=UserStatusInput,
        responses={200: envelope(s.AdminUser)},
        errors_=(404,),
    )
    def post(self, request, id):
        status = validate(UserStatusInput, request.data)["status"]
        return Response({"data": services.update_user_status(id, status, self.auth.user_id)})


class AdminUserRolesView(ApiView):
    required_permission = "user:manage"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminUsersAssignRole",
        summary="Attribuer un role a un utilisateur",
        description=(
            "Permission `user:manage`. `guichetId` facultatif restreint l'attribution a ce guichet (RBAC scoped, AUTH-06). "
            "Tous les roles sont attribuables ici, y compris ceux du moteur d'arbitrage."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'utilisateur.")],
        request=AssignRoleInput,
        responses={201: OpenApiResponse(envelope(s.RoleAssignment), description="Role attribue.")},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(AssignRoleInput, request.data)
        assignment = services.assign_role(id, data["role"], data.get("guichet_id"), self.auth.user_id)
        return Response({"data": assignment}, status=201)


class AdminRoleAssignmentView(ApiView):
    required_permission = "user:manage"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminRolesDelete",
        summary="Retirer une attribution de role",
        description="Permission `user:manage`.",
        parameters=[OpenApiParameter("assignment_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'attribution de role.")],
        responses={200: OpenApiResponse(Message, description="Attribution retiree.")},
        errors_=(404,),
    )
    def delete(self, request, assignment_id):
        services.remove_role_assignment(assignment_id, self.auth.user_id)
        return Response({"message": "Attribution de role supprimee."})


class AdminAuditListView(ApiView):
    required_permission = "audit:read"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminAuditList",
        summary="Consulter le journal d'audit",
        description="GEN-08 : permission `audit:read`. API-02 : pagine (pageSize 100 au plus), filtrable par `resourceType`.",
        parameters=[
            OpenApiParameter("page", int, description="Page, a partir de 1 (defaut 1)."),
            OpenApiParameter("pageSize", int, description="Taille de page, 1 a 100 (defaut 50)."),
            OpenApiParameter("resourceType", str, description="Type de ressource, ex. `Guichet`."),
        ],
        responses={200: s.AuditLogPage},
    )
    def get(self, request):
        page = min(MAX_PAGE, max(1, int_query_param(request, "page", 1)))
        page_size = min(100, max(1, int_query_param(request, "pageSize", 50)))
        resource_type = request.query_params.get("resourceType") or None
        return Response(services.list_audit_logs(page=page, page_size=page_size, resource_type=resource_type))


class AdminAuditVerifyView(ApiView):
    required_permission = "audit:read"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminAuditVerify",
        summary="Verifier l'integrite du journal d'audit",
        description="Permission `audit:read`. Recalcule la chaine d'empreintes et indique le premier maillon rompu.",
        responses={200: envelope(s.AuditChainVerification)},
    )
    def get(self, request):
        return Response({"data": services.verify_audit_chain()})
