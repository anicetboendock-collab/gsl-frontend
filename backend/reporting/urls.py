from django.urls import path

from reporting import api

urlpatterns = [
    path("reporting/kpi", api.KpiView.as_view()),
]
