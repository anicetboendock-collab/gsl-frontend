from django.urls import path

from politiques import api

urlpatterns = [path("politiques/acceptation", api.AcceptanceView.as_view())]
