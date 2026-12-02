"""
URLconf restreinte des tests du module : authentification, defi anti-robot et
routes contact. Les tests ne dependent ainsi d'aucun autre module en cours
d'evolution ; la suite OpenAPI (core) verifie, elle, la configuration complete.
"""

from django.urls import include, path

urlpatterns = [
    path(
        "api/v1/",
        include([path("", include("core.urls")), path("", include("accounts.urls")), path("", include("contact.urls"))]),
    ),
]
