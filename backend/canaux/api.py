"""
Routes /api/v1 des canaux d'acces des pages publiques (note GCL-SITE-2026-11-RIT, chapitres 1.1 et 2.3).

Public :
  POST /canaux/visite       compteur agrege d'une visite arrivee par ?canal= (Guichet Brevets, Reserve des ingenieurs)
Administration (`reporting:read-all`, ADMIN) :
  GET  /admin/canaux        statistiques par canal (affichees dans l'administration, onglet « Canaux d'accès »)
"""

from rest_framework import serializers
from rest_framework.response import Response

from canaux import services
from canaux.models import CanalPage
from contact.inputs import StrictSerializer
from core.internal_access import InternalApiView
from core.openapi import api_doc, doc_serializer, envelope
from core.validators import validate
from core.views import ApiView

TAG = "Canaux d'accès des pages publiques"
STATS_PERMISSION = "reporting:read-all"


class PageCanalVisitInput(StrictSerializer):
    canal = serializers.CharField(max_length=16)
    page = serializers.ChoiceField(choices=CanalPage.values)


CanalAck = doc_serializer("CanalVisitAck", {"canal": serializers.CharField(), "known": serializers.BooleanField()})
CanalStat = doc_serializer(
    "CanalStat",
    {
        "canal": serializers.CharField(),
        "label": serializers.CharField(help_text="Document qui porte le QR code, ou « Canal non répertorié »."),
        "known": serializers.BooleanField(),
        "targetPage": serializers.CharField(help_text="Page visée par le QR code (vide si le canal n'est pas répertorié)."),
        "visits": serializers.IntegerField(),
        "visitsByPage": serializers.DictField(child=serializers.IntegerField()),
        "engineerDossiers": serializers.IntegerField(help_text="Dossiers de la Réserve des ingénieurs commencés par ce canal."),
        "engineerSubmitted": serializers.IntegerField(help_text="Dossiers de la Réserve des ingénieurs soumis par ce canal."),
    },
)


class CanalVisitView(ApiView):
    public = True
    anonymous_rate_limit = (30, 600)

    @api_doc(
        tag=TAG,
        operation_id="canalVisit",
        summary="Compter une visite arrivée par un canal",
        description=(
            "Public, 30 appels / 10 min / IP. Compteur agrégé par canal, page et jour (heure de Kinshasa), sans donnée "
            "personnelle. Canal : 1 à 16 lettres, chiffres, « - » ou « _ » (mis en majuscules)."
        ),
        request=PageCanalVisitInput,
        responses={201: envelope(CanalAck)},
    )
    def post(self, request):
        data = validate(PageCanalVisitInput, request.data)
        return Response({"data": services.record_visit(data["canal"], data["page"])}, status=201)


class AdminCanalStatsView(InternalApiView):
    required_permission = STATS_PERMISSION

    @api_doc(
        tag=TAG,
        operation_id="canalStats",
        summary="Statistiques par canal d'accès",
        description=f"`{STATS_PERMISSION}`. Par canal : document d'origine, page visée, visites totales et par page.",
        responses={200: envelope(CanalStat, many=True)},
    )
    def get(self, request):
        return Response({"data": services.canal_stats()})
