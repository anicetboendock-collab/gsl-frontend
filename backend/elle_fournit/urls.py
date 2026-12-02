"""Routes /api/v1 des candidatures en ligne au Bootcamp Elle Fournit (voir elle_fournit/api.py)."""

from django.urls import path

from elle_fournit import api, partenariats_api

urlpatterns = [
    # Pages publiques (demandes partenaires et acheteurs, canaux ?canal=) : avant `elle-fournit/<campagne>`.
    path("elle-fournit/demandes", partenariats_api.PartnerRequestCreateView.as_view()),
    path("elle-fournit/canal/visite", partenariats_api.CanalVisitView.as_view()),
    path("elle-fournit/canal/rattacher", partenariats_api.CanalAttachView.as_view()),
    path("admin/elle-fournit/demandes", partenariats_api.AdminRequestListView.as_view()),
    path("admin/elle-fournit/demandes.csv", partenariats_api.AdminRequestExportView.as_view()),
    path("admin/elle-fournit/demandes/<str:id>", partenariats_api.AdminRequestDetailView.as_view()),
    path("admin/elle-fournit/canaux", partenariats_api.AdminCanalStatsView.as_view()),
    path("elle-fournit/<str:campagne>", api.OverviewView.as_view()),
    path("elle-fournit/<str:campagne>/candidature", api.DraftView.as_view()),
    path("elle-fournit/<str:campagne>/candidature/pieces", api.PiecesView.as_view()),
    path("elle-fournit/<str:campagne>/candidature/pieces/<str:piece_id>", api.PieceDetailView.as_view()),
    path("elle-fournit/<str:campagne>/candidature/valider", api.SubmitView.as_view()),
    path("comite/elle-fournit/<str:campagne>/candidatures", api.CommitteeListView.as_view()),
    path("comite/elle-fournit/<str:campagne>/candidatures.csv", api.CommitteeExportView.as_view()),
    path("comite/elle-fournit/<str:campagne>/candidatures-synthese.csv", api.CommitteeSummaryExportView.as_view()),
    path("comite/elle-fournit/<str:campagne>/candidatures/<str:id>", api.CommitteeDetailView.as_view()),
    path("comite/elle-fournit/<str:campagne>/candidatures/<str:id>/statut", api.CommitteeStatusView.as_view()),
    path("comite/elle-fournit/<str:campagne>/candidatures/<str:id>/pieces/<str:piece_id>", api.CommitteePieceView.as_view()),
    path("donneur-ordre/elle-fournit/documents", api.BuyerDocumentsView.as_view()),
]
