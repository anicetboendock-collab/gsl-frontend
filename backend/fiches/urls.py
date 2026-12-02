from django.urls import path

from fiches import api

urlpatterns = [
    path("fiches/guichets", api.GuichetSummariesView.as_view()),
    path("fiches/guichets/<str:slug>", api.GuichetChaineView.as_view()),
    path("fiches/resultats", api.ResultatsView.as_view()),
    path("fiches/signalements", api.ReportSubmitView.as_view()),
    path("admin/fiches/signalements", api.AdminReportListView.as_view()),
    path("admin/fiches/signalements/<uuid:id>", api.AdminReportView.as_view()),
]
