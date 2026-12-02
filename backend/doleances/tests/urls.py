"""
URLconf restreinte des tests du module (meme principe que contact/tests/urls.py) : authentification, defi anti-robot et
routes doleances. Les tests ne dependent ainsi d'aucun autre module en cours d'evolution ; la suite OpenAPI (core)
verifie la configuration complete.
"""

from django.urls import include, path

urlpatterns = [
    path(
        "api/v1/",
        include([path("", include("core.urls")), path("", include("accounts.urls")), path("", include("doleances.urls"))]),
    ),
]
