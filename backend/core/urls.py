from django.urls import path

from core import api

urlpatterns = [
    path("health", api.HealthView.as_view()),
    path("anti-robot/defi", api.AltchaChallengeView.as_view()),
]
