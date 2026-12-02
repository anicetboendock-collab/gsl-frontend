"""Routes /api/v1 du Guichet international (detenteurs de technologies et de brevets)."""
from django.urls import path

from technologies import api, coresearch_api

# `<str:id>` : un identifiant mal forme repond 404 « Technologie introuvable. » dans l'enveloppe JSON.
urlpatterns = [
    path("detenteur/vue-ensemble", api.OverviewView.as_view()),
    path("detenteur/profil", api.ProfileView.as_view()),
    path("detenteur/accord-confidentialite", api.NdaView.as_view()),
    path("detenteur/accord-confidentialite/accepter", api.NdaAcceptView.as_view()),
    path("detenteur/verrous-compatibles", api.CompatibleProblemsView.as_view()),
    path("technologies", api.TechnologyListView.as_view()),
    path("technologies/<str:id>", api.TechnologyDetailView.as_view()),
    path("technologies/<str:id>/soumettre", api.TechnologySubmitView.as_view()),
    path("technologies/<str:id>/pieces", api.TechnologyDocumentsView.as_view()),
    path("technologies/<str:id>/pieces/<str:link_id>", api.TechnologyDocumentDetailView.as_view()),
    path("technologies/<str:id>/licence", api.TechnologyLicenceView.as_view()),
    path("admin/technologies", api.AdminTechnologyListView.as_view()),
    path("admin/accords-confidentialite", api.AdminNdaView.as_view()),
    path("admin/technologies/<str:id>", api.AdminTechnologyDetailView.as_view()),
    path("admin/technologies/<str:id>/revue", api.AdminTechnologyReviewView.as_view()),
    path("admin/technologies/<str:id>/verrous-candidats", api.AdminCandidateProblemsView.as_view()),
    path("admin/technologies/<str:id>/appariements", api.AdminMatchListView.as_view()),
    path("admin/technologies/<str:id>/appariements/<str:match_id>", api.AdminMatchDetailView.as_view()),
    path("admin/technologies/<str:id>/rapport", api.AdminReportView.as_view()),
    # Guichet Co-Research & Tech Transfer : binomes d'innovation (detenteur + jeune chercheur congolais).
    path("co-research/binomes", coresearch_api.MemberListView.as_view()),
    path("co-research/binomes/<str:id>", coresearch_api.MemberDetailView.as_view()),
    path("co-research/binomes/<str:id>/confidentialite", coresearch_api.MemberConfidentialityView.as_view()),
    path("admin/co-research/binomes", coresearch_api.AdminListView.as_view()),
    path("admin/co-research/candidats", coresearch_api.AdminCandidatesView.as_view()),
    path("admin/co-research/parametres", coresearch_api.AdminConfigView.as_view()),
    path("admin/co-research/binomes/<str:id>", coresearch_api.AdminDetailView.as_view()),
    path("admin/co-research/binomes/<str:id>/jalons", coresearch_api.AdminMilestonesView.as_view()),
    path("admin/co-research/binomes/<str:id>/jalons/<str:milestone_id>", coresearch_api.AdminMilestoneDetailView.as_view()),
    path("admin/co-research/binomes/<str:id>/transition", coresearch_api.AdminTransitionView.as_view()),
]
