"""Routes /api/v1 de l'assistant plan d'affaires (Foi et Prospérité)."""

from django.urls import path

from dcl_assistant import api

urlpatterns = [
    path("plans-affaires", api.MyPlansView.as_view()),
    path("plans-affaires/questionnaire", api.DefinitionView.as_view()),
    path("plans-affaires/brouillon", api.DraftView.as_view()),
    path("plans-affaires/brouillon/finaliser", api.FinalizeView.as_view()),
    path("plans-affaires/brouillon/accompagnement", api.AccompanimentView.as_view()),
    path("plans-affaires/brouillon/accompagnement/fin", api.AccompanimentEndView.as_view()),
    path("plans-affaires/brouillon/pieces", api.AttachmentsView.as_view()),
    path("plans-affaires/brouillon/pieces/<uuid:link_id>", api.AttachmentDetailView.as_view()),
    path("plans-affaires/brouillon/reformulations", api.RewordingView.as_view()),
    path("plans-affaires/brouillon/reformulations/<uuid:rewording_id>/decision", api.RewordingDecisionView.as_view()),
    path("plans-affaires/<uuid:id>", api.MyPlanView.as_view()),
    path("plans-affaires/<uuid:id>/pdf", api.MyPlanPdfView.as_view()),
    path("plans-affaires/<uuid:id>/nouvelle-version", api.NewVersionView.as_view()),
    path("admin/plans-affaires", api.AdminListView.as_view()),
    path("admin/plans-affaires/parametres", api.AdminParametersView.as_view()),
    path("admin/plans-affaires/metiers", api.AdminMetiersView.as_view()),
    path("admin/plans-affaires/metiers/<str:code>", api.AdminMetierDetailView.as_view()),
    path("admin/plans-affaires/<uuid:id>", api.AdminDetailView.as_view()),
    path("admin/plans-affaires/<uuid:id>/pdf", api.AdminPdfView.as_view()),
    path("admin/plans-affaires/<uuid:id>/a-retravailler", api.AdminReworkView.as_view()),
]
