from django.urls import path

from particuliers import api

urlpatterns = [
    path("particulier/tableau-de-bord", api.DashboardView.as_view()),
    path("particulier/fiche", api.FicheView.as_view()),
    path("particulier/dons", api.DonationsView.as_view()),
    path("particulier/idees", api.IdeasView.as_view()),
    path("particulier/mentorat", api.MentoringView.as_view()),
    path("particulier/enfant", api.ChildView.as_view()),
    path("particulier/cash-flow-direct/etre-informe", api.CashFlowInterestView.as_view()),
    path("admin/particuliers", api.AdminSummaryView.as_view()),
    path("admin/particuliers/idees", api.AdminIdeasView.as_view()),
    path("admin/particuliers/idees/<uuid:id>/orienter", api.AdminOrientView.as_view()),
    path("admin/particuliers/mentors", api.AdminOffersView.as_view()),
    path("admin/particuliers/mentors/<uuid:id>/decision", api.AdminOfferDecisionView.as_view()),
    path("admin/particuliers/autorisations", api.AdminAuthorizationsView.as_view()),
    path("admin/particuliers/autorisations/<uuid:id>/decision", api.AdminAuthorizationDecisionView.as_view()),
]
