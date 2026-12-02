from django.urls import path

from followup import api

# `<str:id>` et non `<uuid:id>` : un identifiant mal forme repond 404 dans l'enveloppe JSON.
# Les routes litterales (`indicateurs`, `grilles`...) precedent `admin/suivis/<id>`.
urlpatterns = [
    path("suivis", api.FollowUpListView.as_view()),
    path("suivis/livrables/<str:id>/depots", api.DepositView.as_view()),
    path("suivis/livrables/<str:id>/avis", api.OpinionView.as_view()),
    path("suivis/versions/<str:id>/fichier", api.VersionFileView.as_view()),
    path("suivis/versements/<str:id>/preuve", api.ProofFileView.as_view()),
    path("suivis/messages/<str:id>/piece-jointe", api.MessageFileView.as_view()),
    path("suivis/<str:id>", api.FollowUpDetailView.as_view()),
    path("suivis/<str:id>/convention", api.ConventionFileView.as_view()),
    path("suivis/<str:id>/messages", api.MessagesView.as_view()),
    path("admin/suivis", api.AdminFollowUpListView.as_view()),
    path("admin/suivis/indicateurs", api.AdminKpiView.as_view()),
    path("admin/suivis/candidatures-eligibles", api.AdminEligibleView.as_view()),
    path("admin/suivis/grilles", api.AdminGridView.as_view()),
    path("admin/suivis/livrables/<str:id>/decision", api.AdminDecisionView.as_view()),
    path("admin/suivis/versements/<str:id>/contrepassation", api.AdminReversalView.as_view()),
    path("admin/suivis/<str:id>", api.AdminFollowUpDetailView.as_view()),
    path("admin/suivis/<str:id>/plan", api.AdminPlanView.as_view()),
    path("admin/suivis/<str:id>/statut", api.AdminStatusView.as_view()),
    # Responsable du suivi du Memoire-projet (dossier v3.1, Partie C, section 1).
    path("suivi-memoire/projets", api.OfficerProjectsView.as_view()),
    path("suivi-memoire/candidatures", api.OfficerCandidaturesView.as_view()),
    path("suivi-memoire/indicateurs", api.OfficerIndicatorsView.as_view()),
    path("suivi-memoire/annuaire", api.OfficerDirectoryView.as_view()),
    path("suivi-memoire/livrables/<str:id>/validation", api.OfficerDecisionView.as_view()),
]
