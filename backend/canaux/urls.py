"""Routes /api/v1 des canaux d'acces des pages publiques (voir canaux/api.py)."""

from django.urls import path

from canaux import api

urlpatterns = [
    path("canaux/visite", api.CanalVisitView.as_view()),
    path("admin/canaux", api.AdminCanalStatsView.as_view()),
]
