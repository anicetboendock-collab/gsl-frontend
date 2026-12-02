from django.urls import path

from accounts import admin_api as api

# `<str:...>` : un identifiant mal forme doit produire le 404 metier de l'ancienne
# API (« Utilisateur introuvable. », ...), pas un 404 de routage.
urlpatterns = [
    path("admin/users", api.AdminUserListView.as_view()),
    path("admin/users/<str:id>", api.AdminUserDetailView.as_view()),
    path("admin/users/<str:id>/status", api.AdminUserStatusView.as_view()),
    path("admin/users/<str:id>/roles", api.AdminUserRolesView.as_view()),
    path("admin/roles/<str:assignment_id>", api.AdminRoleAssignmentView.as_view()),
    path("admin/audit", api.AdminAuditListView.as_view()),
    path("admin/audit/verify", api.AdminAuditVerifyView.as_view()),
]
