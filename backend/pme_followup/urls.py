from django.urls import path

from pme_followup import api

# `<str:id>` et non `<uuid:id>` : un identifiant mal forme repond 404 dans l'enveloppe JSON.
# Les routes litterales (`indicateurs`, `alertes`...) precedent `suivi-pme/pme/<id>`.
urlpatterns = [
    path("suivi-pme/pme", api.JourneyListView.as_view()),
    path("suivi-pme/indicateurs", api.IndicatorsView.as_view()),
    path("suivi-pme/alertes", api.AlertsView.as_view()),
    path("suivi-pme/donneurs-ordre", api.PrincipalsView.as_view()),
    path("suivi-pme/attestations", api.DossierListView.as_view()),
    path("suivi-pme/attestations/<str:id>/pieces", api.DossierPieceView.as_view()),
    path("suivi-pme/attestations/<str:id>/soumission", api.DossierSubmitView.as_view()),
    path("suivi-pme/attestations/<str:id>/decision", api.DossierDecisionView.as_view()),
    path("suivi-pme/documents/<str:id>/fichier", api.DocumentFileView.as_view()),
    path("suivi-pme/actions/<str:id>", api.ActionUpdateView.as_view()),
    path("suivi-pme/formations/<str:id>", api.TrainingUpdateView.as_view()),
    path("suivi-pme/referencements/<str:id>", api.ReferralUpdateView.as_view()),
    path("suivi-pme/pme/<str:id>", api.JourneyDetailView.as_view()),
    path("suivi-pme/pme/<str:id>/pieces", api.PieceView.as_view()),
    path("suivi-pme/pme/<str:id>/clotures", api.ClosureView.as_view()),
    path("suivi-pme/pme/<str:id>/plan", api.PlanView.as_view()),
    path("suivi-pme/pme/<str:id>/plan/actions", api.ActionCreateView.as_view()),
    path("suivi-pme/pme/<str:id>/formations", api.TrainingCreateView.as_view()),
    path("suivi-pme/pme/<str:id>/suivis-annuels", api.ReviewView.as_view()),
    path("suivi-pme/pme/<str:id>/referencements", api.ReferralCreateView.as_view()),
    path("suivi-pme/pme/<str:id>/contrats", api.ContractView.as_view()),
    path("suivi-pme/pme/<str:id>/emplois", api.JobsView.as_view()),
    path("suivi-pme/pme/<str:id>/attestations", api.DossierCreateView.as_view()),
]
