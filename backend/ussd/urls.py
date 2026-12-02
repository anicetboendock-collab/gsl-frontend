from django.urls import path

from ussd import api

urlpatterns = [
    path("ussd/callback", api.UssdCallbackView.as_view()),
    path("ussd/simulateur", api.UssdSimulatorView.as_view()),
]
