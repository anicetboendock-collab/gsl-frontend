"""Routes /api/v1 du module research (encadrement des memoires, centres de recherche, invitations, institutions)."""
from django.urls import path

from research import api

urlpatterns = [
    path("encadreurs", api.SupervisorSearchView.as_view()),
    path("centres-recherche", api.CenterSearchView.as_view()),
    path("centres-recherche/mes-centres", api.MyCentersView.as_view()),
    path("centres-recherche/<str:id>", api.MyCenterView.as_view()),
    path("invitations/<str:token>", api.InvitationView.as_view()),
    path("invitations/<str:token>/accepter", api.InvitationAcceptView.as_view()),
    path("admin/centres-recherche", api.AdminCenterListView.as_view()),
    path("admin/centres-recherche/<str:id>", api.AdminCenterDetailView.as_view()),
    path("admin/institutions/invitations", api.AdminInstitutionInvitationListView.as_view()),
    path("admin/institutions/invitations/<str:id>/renvoyer", api.AdminInstitutionInvitationResendView.as_view()),
    path("admin/institutions/invitations/<str:id>/revoquer", api.AdminInstitutionInvitationRevokeView.as_view()),
    path("admin/institutions/comptes", api.AdminInstitutionAccountListView.as_view()),
    # Dossier v7.5 : type d'institution (autorite / acheteur public) valide par l'Incubateur.
    path("institution/type", api.MyInstitutionTypeView.as_view()),
    path("admin/institutions/comptes/<uuid:id>/type", api.AdminInstitutionTypeView.as_view()),
]
