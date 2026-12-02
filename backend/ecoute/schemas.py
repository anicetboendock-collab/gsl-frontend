"""Schemas OpenAPI des routes /ecoute (documentation uniquement)."""

from rest_framework import serializers

from core.openapi import doc_serializer
from ecoute.models import (
    CallbackOutcome,
    ContactChannel,
    NoteKind,
    PreferredTime,
    RequesterSpace,
    RequestPurpose,
    RequestStatus,
    ResourceKind,
    Theme,
    WorkshopKind,
    WorkshopStatus,
)

TAG = "Écoute et soutien"
S = serializers

Line = doc_serializer(
    "EcouteLine",
    {
        "phone": S.CharField(),
        "phone_href": S.CharField(help_text="Lien d'appel (`tel:`)."),
        "email": S.CharField(),
        "availability": S.CharField(),
        "danger": S.CharField(),
        "confidentiality": S.CharField(),
    },
)
Resource = doc_serializer(
    "EcouteDownload",
    {
        "code": S.CharField(),
        "title": S.CharField(),
        "status": S.ChoiceField(choices=["AVAILABLE", "COMING_SOON"]),
        "href": S.CharField(allow_null=True),
    },
)
WorkshopPublic = doc_serializer(
    "EcouteWorkshop",
    {
        "id": S.UUIDField(),
        "kind": S.ChoiceField(choices=WorkshopKind.values),
        "title": S.CharField(),
        "description": S.CharField(),
        "starts_at": S.DateTimeField(),
        "duration_minutes": S.IntegerField(),
        "location": S.CharField(),
        "capacity": S.IntegerField(),
        "status": S.ChoiceField(choices=WorkshopStatus.values),
        "registered": S.BooleanField(required=False),
        "full": S.BooleanField(required=False),
        "registered_count": S.IntegerField(required=False),
        "attended_count": S.IntegerField(required=False),
    },
)
MyRequest = doc_serializer(
    "EcouteMyRequest",
    {
        "id": S.UUIDField(),
        "reference": S.CharField(),
        "status": S.ChoiceField(choices=RequestStatus.values),
        "channel": S.ChoiceField(choices=ContactChannel.values, required=False),
        "created_at": S.DateTimeField(),
    },
)
Space = doc_serializer(
    "EcouteSpace",
    {
        "line": Line(),
        "space": S.ChoiceField(choices=RequesterSpace.values),
        "can_ask_advice": S.BooleanField(help_text="Encadreur ou laboratoire : conseil possible pour un etudiant."),
        "requests": MyRequest(many=True),
        "workshops": WorkshopPublic(many=True),
        "resources": Resource(many=True),
    },
)
Registered = doc_serializer("EcouteRegistrationState", {"registered": S.BooleanField()})
Ref = doc_serializer("EcouteMemberRef", {"id": S.UUIDField(), "full_name": S.CharField(allow_null=True)})
OrientationResource = doc_serializer(
    "EcouteOrientationResource",
    {
        "id": S.UUIDField(),
        "province": S.CharField(),
        "city": S.CharField(),
        "name": S.CharField(),
        "kind": S.ChoiceField(choices=ResourceKind.values),
        "phone": S.CharField(),
        "email": S.CharField(),
        "address": S.CharField(),
        "notes": S.CharField(),
        "active": S.BooleanField(),
        "referrals_count": S.IntegerField(allow_null=True),
    },
)
RequestSummary = doc_serializer(
    "EcouteRequestSummary",
    {
        "id": S.UUIDField(),
        "reference": S.CharField(),
        "requester_name": S.CharField(allow_null=True),
        "space": S.ChoiceField(choices=RequesterSpace.values),
        "purpose": S.ChoiceField(choices=RequestPurpose.values),
        "channel": S.ChoiceField(choices=ContactChannel.values),
        "preferred_time": S.ChoiceField(choices=PreferredTime.values),
        "contact": S.CharField(),
        "status": S.ChoiceField(choices=RequestStatus.values),
        "theme": S.ChoiceField(choices=Theme.values, allow_null=True),
        "assigned_to": Ref(allow_null=True),
        "overdue": S.BooleanField(help_text="Nouvelle demande non prise en charge depuis plus de 24 h."),
        "created_at": S.DateTimeField(),
        "taken_in_charge_at": S.DateTimeField(allow_null=True),
        "closed_at": S.DateTimeField(allow_null=True),
    },
)
RequestDetail = doc_serializer(
    "EcouteRequestDetail",
    {
        **{k: v for k, v in RequestSummary._declared_fields.items()},
        "requester": S.JSONField(help_text="Identite dechiffree du demandeur (nom, e-mail, telephone)."),
        "message": S.CharField(),
        "callbacks": S.ListField(child=S.JSONField()),
        "notes": S.ListField(child=S.JSONField()),
        "referrals": S.ListField(child=S.JSONField()),
    },
)
Participant = doc_serializer(
    "EcouteParticipant",
    {
        "id": S.UUIDField(),
        "full_name": S.CharField(allow_null=True),
        "email": S.CharField(allow_null=True),
        "space": S.CharField(allow_null=True),
        "attended": S.BooleanField(allow_null=True),
        "registered_at": S.DateTimeField(),
    },
)
WorkshopDetail = doc_serializer(
    "EcouteWorkshopDetail",
    {**{k: v for k, v in WorkshopPublic._declared_fields.items()}, "participants": Participant(many=True)},
)
Count = doc_serializer("EcouteCount", {"value": S.CharField(), "count": S.IntegerField(allow_null=True)})
MonthCount = doc_serializer("EcouteMonthCount", {"month": S.CharField(), "count": S.IntegerField(allow_null=True)})
Statistics = doc_serializer(
    "EcouteStatistics",
    {
        "year": S.IntegerField(allow_null=True),
        "masked_below": S.IntegerField(allow_null=True, help_text="Cases de moins de N demandes masquees (null)."),
        "total": S.IntegerField(allow_null=True),
        "by_status": Count(many=True),
        "by_space": Count(many=True),
        "by_theme": Count(many=True),
        "by_channel": Count(many=True),
        "by_month": MonthCount(many=True),
        "median_take_in_charge_hours": S.FloatField(allow_null=True),
        "taken_in_charge_within_24h": S.IntegerField(allow_null=True),
        "workshops_held": S.IntegerField(),
        "workshop_attendances": S.IntegerField(allow_null=True),
    },
)

CHOICES = {
    "callback_outcome": CallbackOutcome.values,
    "note_kind": NoteKind.values,
}
