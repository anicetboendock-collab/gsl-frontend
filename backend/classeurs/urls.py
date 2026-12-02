from django.urls import path

from classeurs import api

urlpatterns = [
    path("classeurs/outils", api.OutilsView.as_view()),
    path("classeurs/outils/<str:code>/exemplaires", api.DelivranceView.as_view()),
    path("classeurs/exemplaires", api.MesExemplairesView.as_view()),
    path("classeurs/depots", api.DepotView.as_view()),
    path("classeurs/exemplaires/<str:identifiant>", api.ExemplaireView.as_view()),
    path("classeurs/exemplaires/<str:identifiant>/fichier", api.FichierView.as_view()),
    path("classeurs/exemplaires/<str:identifiant>/comparaison", api.ComparaisonView.as_view()),
    path("classeurs/exemplaires/<str:identifiant>/depots/<str:depot>/rapport.pdf", api.RapportPdfView.as_view()),
    path("classeurs/exemplaires/<str:identifiant>/depots/<str:depot>/rapport.csv", api.RapportCsvView.as_view()),
    path("classeurs/verification/<str:identifiant>", api.VerificationView.as_view()),
    path("admin/classeurs/outils", api.AdminOutilsView.as_view()),
    path("admin/classeurs/versions", api.AdminVersionsView.as_view()),
    path("admin/classeurs/versions/<str:id>/retrait", api.AdminRetraitView.as_view()),
    path("admin/classeurs/exemplaires", api.AdminExemplairesView.as_view()),
    path("admin/classeurs/exemplaires/<str:identifiant>/revocation", api.AdminRevocationView.as_view()),
]
