"""Routes /api/v1 de la page « Appels d'offres » (voir appels_offres/api.py)."""

from django.urls import path

from appels_offres import api

urlpatterns = [
    path("appels-d-offres", api.PublicListView.as_view()),
    path("appels-d-offres/<str:id>/dossier", api.PublicDossierView.as_view()),
    path("admin/appels-d-offres", api.AdminListView.as_view()),
    path("admin/appels-d-offres/<str:id>", api.AdminDetailView.as_view()),
    path("admin/appels-d-offres/<str:id>/dossier", api.AdminDossierView.as_view()),
    path("admin/appels-d-offres/<str:id>/questions", api.AdminQuestionsView.as_view()),
    path("admin/appels-d-offres/<str:id>/questions/<str:question_id>", api.AdminQuestionDetailView.as_view()),
]
