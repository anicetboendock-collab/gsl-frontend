"""Routes /api/v1 du module tco (calculateurs TCO des donneurs d'ordre, MPME et etudiants-chercheurs)."""

from django.urls import path

from tco import api

urlpatterns = [
    path("tco/outils", api.ToolsView.as_view()),
    path("tco/formulaires/<str:tool>/<str:tab>", api.FormView.as_view()),
    path("tco/calcul", api.CalcView.as_view()),
    path("tco/dossiers", api.DossierListView.as_view()),
    path("tco/dossiers/<uuid:id>", api.DossierDetailView.as_view()),
    path("tco/dossiers/<uuid:id>/versions", api.VersionListView.as_view()),
    path("tco/dossiers/<uuid:id>/versions/<int:number>", api.VersionDetailView.as_view()),
    path("tco/dossiers/<uuid:id>/versions/<int:number>/export.csv", api.CsvExportView.as_view()),
    path("tco/dossiers/<uuid:id>/versions/<int:number>/export.pdf", api.PdfExportView.as_view()),
    path("tco/dossiers/<uuid:id>/historique", api.HistoryView.as_view()),
    path("tco/dossiers/<uuid:id>/soumettre", api.SubmitView.as_view()),
    path("tco/dossiers/<uuid:id>/commentaires", api.CommentListView.as_view()),
    path("tco/dossiers/<uuid:id>/decision", api.DecisionView.as_view()),
    path("tco/dossiers/<uuid:id>/dupliquer", api.DuplicateView.as_view()),
    path("tco/dossiers/<uuid:id>/comparer", api.CompareView.as_view()),
    path("tco/dossiers/<uuid:id>/partages", api.ShareListView.as_view()),
    path("tco/dossiers/<uuid:id>/partages/<uuid:share_id>/revocation", api.ShareRevokeView.as_view()),
    path("tco/destinataires", api.RecipientsView.as_view()),
    path("tco/verification/<str:fingerprint>", api.VerificationView.as_view()),
    path("tco/parametres", api.ParameterSetView.as_view()),
    path("tco/taux-change", api.ExchangeRateView.as_view()),
]
