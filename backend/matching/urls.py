"""Routes /api/v1/matching (suggestions explicables ; aucune affectation automatique)."""

from django.urls import path

from matching import api

urlpatterns = [
    path("matching/domaines", api.DomainListView.as_view()),
    path("matching/recommandations", api.CandidateRecommendationsView.as_view()),
    path("matching/professeur", api.ProfessorSuggestionsView.as_view()),
    path("matching/professeur/candidats/<uuid:id>/disponibilite", api.InterestView.as_view()),
]
