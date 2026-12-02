"""URLconf restreinte des tests des canaux d'acces (aucune dependance aux modules en cours d'evolution)."""

from django.urls import include, path

urlpatterns = [
    path(
        "api/v1/",
        include([path("", include("core.urls")), path("", include("accounts.urls")), path("", include("canaux.urls"))]),
    ),
]
