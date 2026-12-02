"""Route /api/v1/reporting/kpi — meme contrat que l'ancienne API Node."""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter
from rest_framework.response import Response

from core.errors import ForbiddenError
from core.openapi import api_doc, envelope
from core.permissions import can_access_guichet
from core.views import ApiView
from reporting import schemas as s
from reporting import services


class KpiView(ApiView):
    """
    KPI globaux, ou par guichet avec `?guichetId=`. `reporting:read-all`, ou `reporting:read-scoped` limite aux
    guichets de ses portees (`guichetScopes` du jeton, audit F1) pour le detail d'un guichet ; les indicateurs
    globaux restent des agregats sans donnee individuelle.
    """

    required_permission = ("reporting:read-all", "reporting:read-scoped")

    @api_doc(
        tag=s.TAG_REPORTING,
        operation_id="reportingKpi",
        summary="Tableau de bord KPI (section 27)",
        description=(
            "`reporting:read-all` ou `reporting:read-scoped`. Sans `guichetId` : indicateurs globaux (`GlobalKpis`). "
            "Avec `guichetId` : repartition par statut des candidatures, projets et problematiques du guichet "
            "(`GuichetKpis`)."
        ),
        parameters=[OpenApiParameter("guichetId", OpenApiTypes.UUID, description="Guichet a detailler.")],
        responses={200: envelope(s.Kpis, name="KpisResponse")},
        errors_=(403,),
    )
    def get(self, request):
        if not self.auth.has("reporting:read-all") and not self.auth.has("reporting:read-scoped"):
            raise ForbiddenError()
        include_sensitive = self.auth.has("guichet:manage")
        guichet_id = request.query_params.get("guichetId")
        if guichet_id:
            if not can_access_guichet(self.auth, guichet_id, "reporting:read-all", "reporting:read-scoped"):
                raise ForbiddenError("Guichet hors de votre perimetre.")
            return Response({"data": services.get_guichet_kpis(guichet_id, include_sensitive)})
        return Response({"data": services.get_global_kpis(include_sensitive)})
