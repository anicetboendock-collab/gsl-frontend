"""URLconf restreinte des tests : authentification, défi anti-robot, publications et candidatures."""

from django.urls import include, path

urlpatterns = [
    path(
        "api/v1/",
        include(
            [
                path("", include("core.urls")),
                path("", include("accounts.urls")),
                path("", include("appels_offres.urls")),
                path("", include("carrieres.urls")),
            ]
        ),
    ),
]
