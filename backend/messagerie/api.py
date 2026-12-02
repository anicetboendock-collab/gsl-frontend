"""
Routes /api/v1/messagerie/* : messagerie entre l'etudiant ou le chercheur et son professeur referent.

- `messagerie:use` (STUDENT, RESEARCHER, PROFESSOR) : ses propres conversations uniquement (404 pour les autres) ;
- `messagerie:review-reported` (FOLLOWUP_OFFICER, double authentification) : messages signales uniquement ;
- ADMIN : aucun droit `messagerie:*` (403), comme pour le dispositif d'ecoute.
"""

from django.utils.dateparse import parse_datetime
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.errors import ValidationError
from core.internal_access import InternalApiView
from core.openapi import api_doc, envelope
from core.storage import retrieve_decrypted_document
from core.validators import validate
from core.views import ApiView
from documents.programme_api import _file
from messagerie import schemas as s
from messagerie import services
from messagerie.models import ReportStatus

USE, REVIEW = "messagerie:use", "messagerie:review-reported"
ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")
AFTER = OpenApiParameter(
    "apres", OpenApiTypes.DATETIME, description="Messages posterieurs a cet instant (rafraichissement periodique, ISO 8601)."
)
BEFORE = OpenApiParameter("avant", OpenApiTypes.DATETIME, description="Messages anterieurs a cet instant (historique, ISO 8601).")
STATUS = OpenApiParameter("status", OpenApiTypes.STR, enum=ReportStatus.values, description="Filtre par statut.")
FILE_RESPONSE = {(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier.")}


class ChatMessageInput(serializers.Serializer):
    body = serializers.CharField(max_length=services.MAX_BODY, required=False, allow_blank=True, help_text="Texte du message.")
    attachment_document_id = serializers.UUIDField(
        required=False, allow_null=True, help_text="Piece jointe : document televerse au prealable (POST /documents)."
    )


class ChatReportInput(serializers.Serializer):
    category = serializers.ChoiceField(choices=s.REPORT_CATEGORIES, help_text="Motif : determine l'organe competent du RUP.")
    reason = serializers.CharField(max_length=2000, required=False, allow_blank=True, help_text="Precisions (facultatif).")


class ChatReviewInput(serializers.Serializer):
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True)


def _instant(request, name):
    raw = request.query_params.get(name)
    if not raw:
        return None
    value = parse_datetime(raw)
    if value is None:
        raise ValidationError(f"Parametre « {name} » invalide (date ISO 8601 attendue).")
    return value


class ConversationListView(ApiView):
    required_permission = USE

    @api_doc(
        tag=s.TAG,
        operation_id="messagerieConversations",
        summary="Mes conversations",
        description=(
            "`messagerie:use`. Une conversation par paire (candidat, professeur referent), ouverte automatiquement a "
            "l'acceptation de l'encadrement et fermee (lecture seule) a sa fin. Nombre de messages non lus et apercu "
            "du dernier message (dechiffre pour le seul participant)."
        ),
        responses={200: envelope(s.ConversationSummary, many=True)},
    )
    def get(self, request):
        return Response({"data": services.list_conversations(self.auth)})


class UnreadView(ApiView):
    required_permission = USE
    # Badge du menu : un simple compteur, sans contenu, affiche aussi pendant le parcours KYU.
    kyu_gate_exempt = True

    @api_doc(
        tag=s.TAG,
        operation_id="messagerieUnread",
        summary="Nombre de messages non lus",
        description="`messagerie:use`. Compteur du badge « Messages » du menu.",
        responses={200: envelope(s.Unread)},
    )
    def get(self, request):
        return Response({"data": services.unread_summary(self.auth)})


class ThreadView(ApiView):
    required_permission = USE

    @api_doc(
        tag=s.TAG,
        operation_id="messagerieThread",
        summary="Fil d'une conversation",
        description=(
            "`messagerie:use`, participants uniquement (404 sinon). Les 50 derniers messages, ou ceux posterieurs a "
            "`apres` (rafraichissement toutes les 10 secondes), ou anterieurs a `avant` (historique). Historique en "
            "ajout seul : aucun message n'est modifie ni supprime."
        ),
        parameters=[ID, AFTER, BEFORE],
        responses={200: envelope(s.Thread)},
        errors_=(400, 404),
    )
    def get(self, request, id):
        data = services.thread(self.auth, id, after=_instant(request, "apres"), before=_instant(request, "avant"))
        return Response({"data": data})


class MessageCreateView(ApiView):
    required_permission = USE

    @api_doc(
        tag=s.TAG,
        operation_id="messagerieSend",
        summary="Envoyer un message",
        description=(
            "`messagerie:use`, participants uniquement (404 sinon). Texte (4 000 caracteres au plus) et/ou piece jointe "
            "(document televerse par l'auteur, analyse antivirale terminee). Texte chiffre au repos. 409 si la "
            "conversation est fermee. Limite : 20 messages par minute et 300 par jour (429). L'autre participant "
            "recoit une notification dans l'application (sans le texte)."
        ),
        parameters=[ID],
        request=ChatMessageInput,
        responses={201: envelope(s.ChatMessage)},
        errors_=(400, 404, 409),
    )
    def post(self, request, id):
        data = validate(ChatMessageInput, request.data)
        return Response({"data": services.send_message(self.auth, id, data)}, status=201)


class ReadView(ApiView):
    required_permission = USE

    @api_doc(
        tag=s.TAG,
        operation_id="messagerieMarkRead",
        summary="Marquer la conversation comme lue",
        description="`messagerie:use`, participants uniquement. Accuse de lecture visible de l'autre participant.",
        parameters=[ID],
        request=None,
        responses={200: envelope(s.ReadState)},
        errors_=(404,),
    )
    def post(self, request, id):
        return Response({"data": services.mark_read(self.auth, id)})


class AttachmentView(InternalApiView):
    required_permission = (USE, REVIEW)  # participant ou message signale : services.attachment_for
    # InternalApiView : la double authentification reste exigee du responsable du suivi (role interne).
    @api_doc(
        tag=s.TAG,
        operation_id="messagerieAttachment",
        summary="Télécharger la pièce jointe d'un message",
        description=(
            "Participants de la conversation (`messagerie:use`) ; responsable du suivi (`messagerie:review-reported`) "
            "pour un message signale. 404 sinon. Chaque lecture est journalisee."
        ),
        parameters=[ID],
        responses=FILE_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        message = services.attachment_for(self.auth, id)
        document = message.attachment
        return _file(retrieve_decrypted_document(document.storage_key), document.mime_type, document.original_name)


class ReportCreateView(ApiView):
    required_permission = USE

    @api_doc(
        tag=s.TAG,
        operation_id="messagerieReport",
        summary="Signaler ce message",
        description=(
            "`messagerie:use`. Un participant signale un message de son interlocuteur : signalement nominatif depose au "
            "registre unique (RUP, organe competent selon le motif) et lecture du message signale, avec les 5 messages "
            "qui le precedent, ouverte au responsable du suivi du Memoire-projet. 409 si deja signale ; 10 par jour."
        ),
        parameters=[ID],
        request=ChatReportInput,
        responses={201: envelope(s.ReportCreated)},
        errors_=(400, 404, 409),
    )
    def post(self, request, id):
        data = validate(ChatReportInput, request.data)
        return Response({"data": services.report_message(self.auth, id, data)}, status=201)


class ReportListView(InternalApiView):
    required_permission = REVIEW

    @api_doc(
        tag=s.TAG,
        operation_id="messagerieReports",
        summary="Messages signalés (responsable du suivi)",
        description=(
            "`messagerie:review-reported` (FOLLOWUP_OFFICER, double authentification). Liste sans contenu ; aucune autre "
            "conversation n'est lisible."
        ),
        parameters=[STATUS],
        responses={200: envelope(s.ReportSummary, many=True)},
    )
    def get(self, request):
        return Response({"data": services.list_reports(self.auth, request.query_params.get("status"))})


class ReportDetailView(InternalApiView):
    required_permission = REVIEW

    @api_doc(
        tag=s.TAG,
        operation_id="messagerieReportDetail",
        summary="Lire un message signalé",
        description=(
            "`messagerie:review-reported`. Le message signale et les 5 messages qui le precedent. Lecture journalisee "
            "(qui, quand, quel signalement)."
        ),
        parameters=[ID],
        responses={200: envelope(s.ReportDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.report_detail(self.auth, id)})


class ReportReviewView(InternalApiView):
    required_permission = REVIEW

    @api_doc(
        tag=s.TAG,
        operation_id="messagerieReportReview",
        summary="Marquer un signalement comme examiné",
        description="`messagerie:review-reported`. Note interne facultative, chiffree.",
        parameters=[ID],
        request=ChatReviewInput,
        responses={200: envelope(s.ReportDetail)},
        errors_=(404,),
    )
    def post(self, request, id):
        data = validate(ChatReviewInput, request.data)
        return Response({"data": services.review_report(self.auth, id, data.get("note"))})
