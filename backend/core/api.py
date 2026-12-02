import logging

from django.db import connection
from drf_spectacular.utils import OpenApiResponse
from rest_framework.response import Response

from core import schemas as s
from core.altcha import create_challenge
from core.openapi import api_doc
from core.ratelimit import get_redis
from core.views import ApiView

logger = logging.getLogger("health")


class HealthView(ApiView):
    """Etat de la base et de Redis ; public, utilise par le Load Balancer et la supervision."""

    public = True

    @api_doc(
        tag=s.TAG_HEALTH,
        operation_id="health",
        summary="Sonde de sante (liveness/readiness)",
        description="Verifie la connectivite reelle a la base de donnees et a Redis. Public, sans limite de debit anonyme.",
        responses={
            200: OpenApiResponse(s.Health, description="Service en bon etat (`status` = `ok`)."),
            503: OpenApiResponse(s.Health, description="Service degrade : base de donnees et/ou Redis injoignables (`status` = `degraded`)."),
        },
    )
    def get(self, request):
        checks = {"database": False, "redis": False}
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
            checks["database"] = True
        except Exception:
            logger.exception("Healthcheck : base de donnees injoignable")
        try:
            checks["redis"] = bool(get_redis().ping())
        except Exception:
            logger.exception("Healthcheck : Redis injoignable")
        healthy = all(checks.values())
        return Response({"status": "ok" if healthy else "degraded", "checks": checks}, status=200 if healthy else 503)


class AltchaChallengeView(ApiView):
    """Defi de preuve de travail pour les formulaires publics (anti-robot, MoU tableau 15)."""

    public = True
    anonymous_rate_limit = (60, 60)

    @api_doc(
        tag=s.TAG_ALTCHA,
        operation_id="antiRobotChallenge",
        summary="Obtenir un defi anti-robot",
        description="Defi de preuve de travail ALTCHA pour les formulaires publics (MoU tableau 15). Public ; 60 requetes/min/IP.",
        responses={200: s.AltchaChallenge},
    )
    def get(self, request):
        return Response(create_challenge())
