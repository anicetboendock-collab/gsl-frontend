from django.conf import settings
from django.urls import include, path
from drf_spectacular.views import SpectacularJSONAPIView

from core.authentication import CookieJWTAuthentication
from core.permissions import PUBLIC, DeclaredAccess


class ApiSchemaView(SpectacularJSONAPIView):
    """
    Specification OpenAPI (jalon J1). Audit F5 : publique seulement si API_DOCS_PUBLIC (vrai par defaut en
    developpement) ; sinon reservee a l'administration (la page /api-docs du front est elle aussi reservee).
    """

    authentication_classes = [CookieJWTAuthentication]
    permission_classes = [DeclaredAccess]

    @property
    def required_permission(self):
        return PUBLIC if settings.API_DOCS_PUBLIC else "role:ADMIN"


urlpatterns = [
    path("api/v1/", include("config.api_urls")),
    path("api/docs/openapi.json", ApiSchemaView.as_view()),
]
