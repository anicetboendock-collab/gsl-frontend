"""Routes /api/v1 de la page « Carrières et engagement » (voir carrieres/api.py)."""

from django.urls import path

from carrieres import api

urlpatterns = [
    path("carrieres/candidatures", api.SubmitView.as_view()),
    path("admin/carrieres/candidatures", api.AdminListView.as_view()),
    path("admin/carrieres/candidatures.csv", api.AdminCsvView.as_view()),
    path("admin/carrieres/candidatures/<str:id>", api.AdminDetailView.as_view()),
    path("admin/carrieres/candidatures/<str:id>/pieces/<str:piece>", api.AdminPieceView.as_view()),
]
