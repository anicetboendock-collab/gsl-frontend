"""URLconf restreinte des tests des pages publiques Elle Fournit (aucune dependance aux modules en cours d'evolution)."""

from django.urls import include, path

urlpatterns = [
    path(
        "api/v1/",
        include([path("", include("core.urls")), path("", include("accounts.urls")), path("", include("elle_fournit.urls"))]),
    ),
]
