"""Routes /api/v1 des fiches d'enregistrement des profils (FE-GCL-*-2026)."""

from django.urls import path

from registration import api

urlpatterns = [
    path("fiches-enregistrement", api.OverviewView.as_view()),
    path("fiches-enregistrement/<str:fiche>", api.MyFicheView.as_view()),
    path("fiches-enregistrement/<str:fiche>/soumettre", api.SubmitView.as_view()),
    path("fiches-enregistrement/<str:fiche>/resoumettre", api.ResubmitView.as_view()),
    path("fiches-enregistrement/<str:fiche>/pieces", api.DocumentsView.as_view()),
    path("fiches-enregistrement/<str:fiche>/pieces/<str:link_id>", api.DocumentDetailView.as_view()),
    path("admin/fiches-enregistrement", api.AdminListView.as_view()),
    path("admin/fiches-enregistrement/parametres", api.AdminParametersView.as_view()),
    path("admin/fiches-enregistrement/<str:id>", api.AdminDetailView.as_view()),
    path("admin/fiches-enregistrement/<str:id>/decision", api.AdminDecisionView.as_view()),
]
