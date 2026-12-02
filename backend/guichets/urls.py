from django.urls import path

from guichets import api

# `<str:id>` partout : le detail accepte un id OU un slug, et un id mal forme doit
# produire le 404 « Guichet introuvable. » de l'ancienne API, pas un 404 de routage.
urlpatterns = [
    path("guichets", api.GuichetListView.as_view()),
    path("guichets/<str:id>", api.GuichetDetailView.as_view()),
    path("guichets/<str:id>/sub-guichets", api.SubGuichetView.as_view()),
    path("guichets/<str:id>/resources", api.GuichetResourceView.as_view()),
    path("guichets/<str:id>/ressources/<str:resource_id>", api.GuichetResourceItemView.as_view()),
    path("guichets/<str:id>/ressources/<str:resource_id>/telechargement", api.GuichetResourceDownloadView.as_view()),
    path("universites", api.UniversityListView.as_view()),
    path("universites/<str:id>", api.UniversityDetailView.as_view()),
    path("hubs", api.HubListView.as_view()),
    path("stats/home", api.HomeStatsView.as_view()),
]
