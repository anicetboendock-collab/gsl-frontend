"""Schemas de reponse OpenAPI des routes contact et formulaires (documentation uniquement)."""

from rest_framework import serializers

from contact.catalog import InvitationStatus, RoutingScope
from contact.models import ContactMessage, EventInvitationRequest, FormSubmission, NewsletterSubscription
from core.openapi import doc_serializer, model_schema
from projects.models import Event

TAG_PUBLIC = "Contact et formulaires"
TAG_ADMIN = "Contact et formulaires - Administration"

Receipt = doc_serializer(
    "ContactReceipt",
    {"reference": serializers.CharField(help_text="Reference a rappeler dans tout echange, ex. `MSG-2026-7F3A2C`.")},
    "Accuse d'enregistrement d'un message ou d'une demande.",
)

FormReceipt = doc_serializer(
    "FormReceipt",
    {
        "reference": serializers.CharField(),
        "packAvailable": serializers.BooleanField(required=False, help_text="Pack Maturite 2027 seulement : PDF deja publie."),
        "downloadUrl": serializers.CharField(
            required=False, allow_null=True, help_text="Pack Maturite 2027 seulement : lien signe (30 jours) vers le PDF."
        ),
    },
    "Accuse d'enregistrement d'un formulaire public.",
)

SubscriptionState = doc_serializer(
    "NewsletterSubscriptionState",
    {
        "list": serializers.ChoiceField(choices=["ACTUALITES", "AGENDA"]),
        "status": serializers.ChoiceField(choices=["PENDING", "CONFIRMED", "UNSUBSCRIBED"]),
    },
    "Etat de l'abonnement apres confirmation ou desinscription.",
)

PublicEvent = model_schema(
    Event,
    "InvitationEvent",
    only=("id", "name", "type", "location", "city", "start_date", "end_date", "description", "status"),
    doc="Resume d'un evenement ouvert aux demandes d'invitation.",
)

ContactMessageSchema = model_schema(
    ContactMessage,
    "ContactMessage",
    exclude=("ip_hash",),
    extra={"assigned_to_name": serializers.CharField(allow_null=True, help_text="Nom de l'administrateur attributaire.")},
    doc="Message recu par le formulaire de contact (B12).",
)

FormSubmissionSchema = model_schema(
    FormSubmission,
    "FormSubmission",
    exclude=("ip_hash",),
    help_texts={"payload": "Champs valides du formulaire (cles snake_case, selon `kind`)."},
    doc="Demande issue d'un formulaire public.",
)

SubscriptionSchema = model_schema(
    NewsletterSubscription,
    "NewsletterSubscription",
    only=("id", "list", "email", "status", "consent_at", "confirmed_at", "unsubscribed_at", "created_at"),
    doc="Abonnement par courriel (adresse et consentement uniquement).",
)

InvitationRequestSchema = model_schema(
    EventInvitationRequest,
    "EventInvitationRequest",
    exclude=("ip_hash", "decided_by"),
    extra={"event_name": serializers.CharField()},
    doc="Demande d'invitation a un evenement (B10).",
)

InvitationCounts = doc_serializer(
    "InvitationCounts",
    {k: serializers.IntegerField() for k in ("pending", "accepted", "refused")},
    "Nombre de demandes par statut.",
)

EventInvitationSummary = doc_serializer(
    "EventInvitationSummary",
    {
        "id": serializers.UUIDField(),
        "name": serializers.CharField(),
        "type": serializers.CharField(),
        "location": serializers.CharField(allow_null=True),
        "city": serializers.CharField(),
        "startDate": serializers.DateTimeField(allow_null=True),
        "endDate": serializers.DateTimeField(allow_null=True),
        "description": serializers.CharField(allow_null=True),
        "status": serializers.CharField(),
        "isOpen": serializers.BooleanField(help_text="A venir et ouvert aux demandes."),
        "requests": InvitationCounts(),
    },
    "Evenement et compteurs de demandes d'invitation.",
)

RoutingRow = doc_serializer(
    "ContactRoutingRule",
    {
        "scope": serializers.ChoiceField(choices=RoutingScope.values),
        "code": serializers.CharField(),
        "label": serializers.CharField(),
        "email": serializers.EmailField(),
        "defaultEmail": serializers.EmailField(),
        "updatedAt": serializers.DateTimeField(allow_null=True),
    },
    "Ligne de la table de routage (objet du contact ou formulaire -> adresse interne).",
)

Assignable = doc_serializer(
    "ContactAssignable",
    {"id": serializers.UUIDField(), "fullName": serializers.CharField(), "email": serializers.CharField()},
    "Administrateur pouvant se voir attribuer un message.",
)

PackRelease = doc_serializer(
    "PackMaturityRelease",
    {
        "id": serializers.UUIDField(),
        "publishedAt": serializers.DateTimeField(),
        "documentId": serializers.UUIDField(),
        "originalName": serializers.CharField(),
        "sizeBytes": serializers.IntegerField(),
        "scanStatus": serializers.CharField(),
    },
    "PDF publie.",
)

PackStatus = doc_serializer(
    "PackMaturityStatus",
    {
        "release": PackRelease(allow_null=True),
        "pendingRequests": serializers.IntegerField(help_text="Demandes en attente du PDF."),
        "sentRequests": serializers.IntegerField(),
    },
    "Etat de diffusion du Pack Maturite 2027.",
)

PackUploadForm = doc_serializer("PackMaturityUploadForm", {"file": serializers.FileField(help_text="PDF du Pack Maturite 2027.")})

INVITATION_DECISIONS = [InvitationStatus.ACCEPTED.value, InvitationStatus.REFUSED.value]


PackAvailability = doc_serializer(
    "PackMaturityAvailability",
    {
        "available": serializers.BooleanField(help_text="Vrai si un PDF du Pack Maturite 2027 est publie et telechargeable."),
        "publishedAt": serializers.DateTimeField(allow_null=True),
    },
    "Disponibilite publique du Pack Maturite 2027 (affichage du bouton « Telecharger » du site, fiches B7 et B21).",
)
