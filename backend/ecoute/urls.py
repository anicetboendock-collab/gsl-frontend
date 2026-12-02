"""Routes /api/v1/ecoute (dispositif d'ecoute et de soutien, dossier v7.5 p. 212-214)."""

from django.urls import path

from ecoute import api

urlpatterns = [
    path("ecoute/espace", api.MySpaceView.as_view()),
    path("ecoute/demandes", api.RequestCreateView.as_view()),
    path("ecoute/ateliers/<uuid:id>/inscription", api.WorkshopRegisterView.as_view()),
    path("ecoute/equipe/demandes", api.TeamRequestListView.as_view()),
    path("ecoute/equipe/demandes/<uuid:id>", api.TeamRequestDetailView.as_view()),
    path("ecoute/equipe/demandes/<uuid:id>/rappels", api.TeamCallbackView.as_view()),
    path("ecoute/equipe/demandes/<uuid:id>/notes", api.TeamNoteView.as_view()),
    path("ecoute/equipe/demandes/<uuid:id>/orientations", api.TeamReferralView.as_view()),
    path("ecoute/equipe/membres", api.TeamMembersView.as_view()),
    path("ecoute/equipe/annuaire", api.DirectoryView.as_view()),
    path("ecoute/equipe/annuaire/<uuid:id>", api.DirectoryDetailView.as_view()),
    path("ecoute/equipe/ateliers", api.TeamWorkshopListView.as_view()),
    path("ecoute/equipe/ateliers/<uuid:id>", api.TeamWorkshopDetailView.as_view()),
    path("ecoute/equipe/ateliers/<uuid:id>/presences", api.TeamAttendanceView.as_view()),
    path("ecoute/statistiques", api.StatisticsView.as_view()),
]
