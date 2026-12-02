"""Schemas OpenAPI des routes /messagerie (documentation uniquement)."""

from rest_framework import serializers

from core.openapi import doc_serializer
from messagerie.models import ConversationKind, ConversationStatus, ReportStatus

TAG = "Messagerie d'encadrement"
S = serializers
REPORT_CATEGORIES = ["HARASSMENT", "CORRUPTION", "DATA", "NUISANCE"]

Attachment = doc_serializer(
    "ChatAttachment",
    {"id": S.UUIDField(), "name": S.CharField(), "mime_type": S.CharField(), "size_bytes": S.IntegerField()},
)
Other = doc_serializer(
    "ChatParticipant",
    {"id": S.UUIDField(), "full_name": S.CharField(), "role_label": S.CharField()},
)
ConversationSummary = doc_serializer(
    "ChatConversation",
    {
        "id": S.UUIDField(),
        "kind": S.ChoiceField(choices=ConversationKind.values),
        "status": S.ChoiceField(choices=ConversationStatus.values),
        "subject": S.CharField(help_text="Problématique ou guichet du mémoire encadré."),
        "closed_reason": S.CharField(),
        "closed_at": S.DateTimeField(allow_null=True),
        "other": Other(),
        "unread_count": S.IntegerField(),
        "last_message_at": S.DateTimeField(allow_null=True),
        "last_message_preview": S.CharField(),
        "last_message_mine": S.BooleanField(),
    },
)
ChatMessage = doc_serializer(
    "ChatMessage",
    {
        "id": S.UUIDField(),
        "author_id": S.UUIDField(),
        "author_name": S.CharField(),
        "mine": S.BooleanField(),
        "body": S.CharField(),
        "attachment": Attachment(allow_null=True),
        "created_at": S.DateTimeField(),
        "read_by_other": S.BooleanField(help_text="Accusé de lecture (seulement pour ses propres messages)."),
    },
)
Thread = doc_serializer(
    "ChatThread",
    {
        "conversation": ConversationSummary(),
        "messages": ChatMessage(many=True),
        "has_more": S.BooleanField(),
        "other_last_read_at": S.DateTimeField(allow_null=True),
        "can_write": S.BooleanField(),
        "report_categories": S.ListField(child=S.ChoiceField(choices=REPORT_CATEGORIES)),
    },
)
ReadState = doc_serializer(
    "ChatReadState",
    {"conversation_id": S.UUIDField(), "unread_count": S.IntegerField(), "last_read_at": S.DateTimeField(allow_null=True)},
)
Unread = doc_serializer(
    "ChatUnread",
    {"total": S.IntegerField(help_text="Messages non lus."), "conversations": S.IntegerField(help_text="Conversations avec des non-lus.")},
)
ReportCreated = doc_serializer(
    "ChatReportCreated",
    {
        "id": S.UUIDField(),
        "status": S.ChoiceField(choices=ReportStatus.values),
        "tracking_code": S.CharField(help_text="Code de suivi du RUP."),
        "organ_label": S.CharField(),
        "created_at": S.DateTimeField(),
    },
)
ReportSummary = doc_serializer(
    "ChatReportSummary",
    {
        "id": S.UUIDField(),
        "category": S.ChoiceField(choices=REPORT_CATEGORIES),
        "status": S.ChoiceField(choices=ReportStatus.values),
        "created_at": S.DateTimeField(),
        "reviewed_at": S.DateTimeField(allow_null=True),
        "reporter_name": S.CharField(),
        "candidate_name": S.CharField(),
        "professor_name": S.CharField(),
        "subject": S.CharField(),
        "rup_tracking_code": S.CharField(),
    },
)
ReportedMessage = doc_serializer(
    "ChatReportedMessage",
    {
        "id": S.UUIDField(),
        "author_name": S.CharField(),
        "body": S.CharField(),
        "attachment": Attachment(allow_null=True),
        "created_at": S.DateTimeField(),
        "reported": S.BooleanField(help_text="Vrai pour le message signalé ; faux pour les messages de contexte."),
    },
)
ReportDetail = doc_serializer(
    "ChatReportDetail",
    {
        **{name: field for name, field in ReportSummary._declared_fields.items()},
        "reason": S.CharField(),
        "review_note": S.CharField(),
        "messages": ReportedMessage(many=True),
        "context_size": S.IntegerField(help_text="Nombre maximal de messages de contexte précédant le message signalé."),
    },
)
