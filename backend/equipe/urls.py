"""Routes /api/v1 des fiches de la page Gouvernance (voir equipe/api.py)."""

from django.urls import path

from equipe import api

urlpatterns = [
    path("equipe", api.PublicView.as_view()),
    path("equipe/fiches/<str:id>/photo", api.PublicPhotoView.as_view()),
    path("admin/equipe", api.AdminListView.as_view()),
    path("admin/equipe/<str:id>", api.AdminDetailView.as_view()),
    path("admin/equipe/<str:id>/deplacer", api.AdminMoveView.as_view()),
    path("admin/equipe/<str:id>/photo", api.AdminPhotoView.as_view()),
]
