from django.urls import path

from articles import api

# `actualites/<str:id>` recoit le slug public ; `/status` recoit l'id (UUID).
urlpatterns = [
    path("actualites", api.ArticleListView.as_view()),
    path("actualites/<str:id>", api.ArticleDetailView.as_view()),
    path("actualites/<str:id>/status", api.ArticleStatusView.as_view()),
]
