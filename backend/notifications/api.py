"""
Routes /api/v1/notifications — meme contrat que l'ancienne API Node.

Authentification requise, aucune permission specifique : chaque utilisateur ne
voit et ne modifie que ses propres notifications (API-07).
"""
import uuid

from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter
from rest_framework.response import Response

from core.errors import NotFoundError
from core.openapi import api_doc, envelope
from core.permissions import AUTHENTICATED
from core.serialization import model_dict
from core.views import ApiView
from notifications import schemas as s
from notifications.models import Notification

MAX_PAGE = 10_000_000  # borne l'OFFSET SQL (evite un depassement d'entier cote base)


def int_query_param(request, name: str, default: int) -> int:
    """`Number(x)` cote TS ; une valeur non numerique retombe sur la valeur par defaut (l'ancienne API repondait 500)."""
    raw = request.query_params.get(name)
    if raw is None:
        return default
    try:
        return int(float(raw))
    except (TypeError, ValueError, OverflowError):
        return default


class NotificationListView(ApiView):
    required_permission = AUTHENTICATED  # ses propres notifications (filtre user_id)
    kyu_gate_exempt = True  # KYU-INS-11 : la cloche reste accessible au demandeur

    @api_doc(
        tag=s.TAG_NOTIFICATIONS,
        operation_id="notificationsList",
        summary="Lister ses notifications",
        description=(
            "API-02 : pagination obligatoire (pageSize 50 au plus). Renvoie aussi le nombre total de notifications "
            "non lues. Une valeur non numerique retombe sur la valeur par defaut."
        ),
        parameters=[
            OpenApiParameter("page", int, description="Page, a partir de 1 (defaut 1)."),
            OpenApiParameter("pageSize", int, description="Taille de page, 1 a 50 (defaut 20)."),
        ],
        responses={200: s.NotificationPage},
    )
    def get(self, request):
        page = min(MAX_PAGE, max(1, int_query_param(request, "page", 1)))
        page_size = min(50, max(1, int_query_param(request, "pageSize", 20)))
        own = Notification.objects.filter(user_id=self.auth.user_id)
        offset = (page - 1) * page_size
        items = own.order_by("-created_at")[offset : offset + page_size]
        return Response(
            {
                "data": [model_dict(n) for n in items],
                "unread_count": own.filter(is_read=False).count(),
                "page": page,
                "page_size": page_size,
                "total": own.count(),
            }
        )


class NotificationReadView(ApiView):
    required_permission = AUTHENTICATED  # ses propres notifications (filtre user_id)
    kyu_gate_exempt = True

    @api_doc(
        tag=s.TAG_NOTIFICATIONS,
        operation_id="notificationsMarkRead",
        summary="Marquer une notification comme lue",
        description="API-07 (anti-BOLA) : proprietaire uniquement ; la notification d'un tiers repond 404. Aucun corps.",
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la notification.")],
        request=None,
        responses={200: envelope(s.NotificationSchema)},
        errors_=(404,),
    )
    def post(self, request, id):
        try:
            nid = uuid.UUID(str(id))
        except ValueError:
            nid = None
        notification = Notification.objects.filter(id=nid).first() if nid else None
        # 404 plutot que 403 : ne pas confirmer l'existence de la notification d'un tiers.
        if not notification or str(notification.user_id) != self.auth.user_id:
            raise NotFoundError("Notification introuvable.")
        notification.is_read = True
        notification.read_at = timezone.now()
        notification.save(update_fields=["is_read", "read_at"])
        return Response({"data": model_dict(notification)})


class NotificationReadAllView(ApiView):
    """Marque toutes les notifications non lues de l'utilisateur comme lues."""

    required_permission = AUTHENTICATED
    kyu_gate_exempt = True

    @api_doc(
        tag=s.TAG_NOTIFICATIONS,
        operation_id="notificationsMarkAllRead",
        summary="Marquer toutes les notifications comme lues",
        description="Marque en une seule requete toutes les notifications non lues de l'utilisateur connecte comme lues.",
        request=None,
        responses={200: envelope(s.NotificationSchema)},
    )
    def post(self, request):
        now = timezone.now()
        updated = Notification.objects.filter(user_id=self.auth.user_id, is_read=False).update(
            is_read=True, read_at=now
        )
        return Response({"data": {"marked": updated}})
