from django.urls import path

from dashboards import api

urlpatterns = [
    # Avant les routes `tableau-de-bord/<space>/...` (meme prefixe, autre derniere partie).
    path("tableau-de-bord/institution/indicateurs", api.InstitutionIndicatorsView.as_view()),
    path("tableau-de-bord/<str:space>/accueil", api.WelcomeView.as_view()),
    path("tableau-de-bord/<str:space>/accueil/vu", api.WelcomeSeenView.as_view()),
    path("tableau-de-bord/<str:space>/documents", api.MyDocumentsView.as_view()),
    path("tableau-de-bord/<str:space>/outils", api.YourToolsView.as_view()),
    path("tableau-de-bord/<str:space>/pieces/<str:code>", api.PieceDepositView.as_view()),
    path("tableau-de-bord/<str:space>/travaux/<uuid:id>/fichier", api.StudentWorkFileView.as_view()),
    path("admin/pieces", api.AdminPieceListView.as_view()),
    path("admin/pieces/<uuid:id>/decision", api.AdminPieceDecisionView.as_view()),
]
