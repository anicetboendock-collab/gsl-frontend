from django.urls import path

from doleances import api, rup_api

urlpatterns = [
    path("doleances", api.GrievanceListView.as_view()),
    path("doleances/concessions", api.ConcessionListView.as_view()),
    path("doleances/statistiques", api.StatisticsView.as_view()),
    path("doleances/suivi/<str:code>", api.TrackView.as_view()),
    path("doleances/<uuid:id>/traiter", api.HandleView.as_view()),
    path("doleances/<uuid:id>/photo", api.PhotoView.as_view()),
    # Registre unique des plaintes et signalements (RUP) : rubrique « Signaler » de chaque tableau de bord.
    path("signalements", rup_api.SubmitView.as_view()),
    path("signalements/mes-signalements", rup_api.MineView.as_view()),
    path("signalements/bilan", rup_api.BilanView.as_view()),
    path("signalements/suivi/<str:code>", rup_api.TrackView.as_view()),
    path("signalements/registre", rup_api.RegisterView.as_view()),
    path("signalements/registre/<uuid:id>", rup_api.RegisterDetailView.as_view()),
    path("signalements/registre/<uuid:id>/traiter", rup_api.HandleView.as_view()),
]
