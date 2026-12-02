"""Routes /api/v1 de la Reserve des ingenieurs du transfert technologique (voir reserve_ingenieurs/api.py)."""

from django.urls import path

from reserve_ingenieurs import api

urlpatterns = [
    path("reserve-ingenieurs/mon-dossier", api.OverviewView.as_view()),
    path("reserve-ingenieurs/mon-dossier/pieces", api.PiecesView.as_view()),
    path("reserve-ingenieurs/mon-dossier/pieces/<str:piece_id>", api.PieceDetailView.as_view()),
    path("reserve-ingenieurs/mon-dossier/soumettre", api.SubmitView.as_view()),
    path("reserve-ingenieurs/mon-dossier/export", api.ExportView.as_view()),
    path("reserve-ingenieurs/mon-dossier/suppression", api.DeletionView.as_view()),
    path("admin/reserve-ingenieurs/dossiers", api.AdminListView.as_view()),
    path("admin/reserve-ingenieurs/dossiers/<str:id>", api.AdminDetailView.as_view()),
    path("admin/reserve-ingenieurs/dossiers/<str:id>/pieces/<str:piece_id>", api.AdminPieceView.as_view()),
    path("admin/reserve-ingenieurs/pme", api.AdminPmeListView.as_view()),
    path("admin/reserve-ingenieurs/pme/exclusion", api.AdminPmeExclusionView.as_view()),
]
