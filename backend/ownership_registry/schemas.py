"""Schemas OpenAPI du Registre (documentation uniquement, jamais utilises pour rendre une reponse)."""

from rest_framework import serializers

from core.openapi import doc_serializer

TAG = "Registre de la propriété réelle - Déclarant"
TAG_PUBLIC = "Registre de la propriété réelle - Public et consentement"
TAG_CONSULT = "Registre de la propriété réelle - Donneurs d'ordres"
TAG_INTERNAL = "Registre de la propriété réelle - Cellule de vérification"
TAG_MANAGER = "Registre de la propriété réelle - Responsable du Registre"
TAG_APPEAL = "Registre de la propriété réelle - Comité de recours"

J = serializers.JSONField

State = doc_serializer(
    "RprState",
    {"enabled": serializers.BooleanField(), "note": serializers.CharField()},
    "Ouverture du module (drapeau OWNERSHIP_REGISTRY_ENABLED).",
)
PublicFiche = doc_serializer(
    "RprPublicFiche",
    {
        "name": serializers.CharField(),
        "rccm": serializers.CharField(),
        "sector": serializers.CharField(allow_null=True),
        "status": serializers.CharField(),
        "verified_on": serializers.DateField(allow_null=True),
        "pcr": serializers.CharField(allow_null=True),
        "pcr_display": serializers.CharField(allow_null=True),
        "gcl_group_participation": serializers.BooleanField(),
        "disclaimer": serializers.CharField(),
        "private_tool_note": serializers.CharField(),
    },
    "Fiche publique (Art. 20) : aucun nom de personne physique, aucune pièce, aucune donnée d'identification.",
)
Consent = doc_serializer(
    "RprConsent",
    {
        "company": serializers.CharField(),
        "person": J(),
        "participation": J(allow_null=True),
        "text": J(),
        "channels": J(),
        "expires_at": serializers.DateTimeField(),
        "private_tool_note": serializers.CharField(),
    },
    "Données du bénéficiaire effectif présentées avant la signature de son consentement.",
)
OtpSent = doc_serializer(
    "RprOtpSent",
    {
        "channel": serializers.CharField(),
        "destination": serializers.CharField(help_text="Adresse masquée."),
        "expires_in_seconds": serializers.IntegerField(),
        "resend_after_seconds": serializers.IntegerField(),
        "demo_code": serializers.CharField(required=False, help_text="Uniquement si SMS_DEMO_ECHO=true (démonstration, jamais en production)."),
    },
)
SignatureOut = doc_serializer(
    "RprSignature",
    {
        "id": serializers.UUIDField(),
        "signed_at": serializers.DateTimeField(),
        "document_hash": serializers.CharField(),
        "channel": serializers.CharField(),
    },
)
MyFile = doc_serializer(
    "RprMyFile",
    {
        "company": J(allow_null=True),
        "card": J(),
        "declarations": J(),
        "current": J(allow_null=True),
        "open": J(allow_null=True),
        "measures": J(),
        "consultations": J(),
        "texts": J(),
    },
    "Dossier de l'entreprise du déclarant : versions, carte du tableau de bord, mesures, journal des consultations.",
)
Card = doc_serializer(
    "RprCard",
    {
        "status": serializers.CharField(),
        "message": serializers.CharField(),
        "action": serializers.CharField(),
        "next_deadline": serializers.DateField(allow_null=True),
    },
)
DeclarationOut = doc_serializer(
    "RprDeclaration",
    {
        "id": serializers.UUIDField(),
        "file_number": serializers.CharField(),
        "version": serializers.IntegerField(),
        "status": serializers.CharField(),
        "outcome": serializers.CharField(allow_null=True),
        "content": J(help_text="Formulaire DBE-GCL : sections A à F ter."),
        "pieces": J(),
        "computation": J(help_text="Trois indicateurs (jamais additionnés), seuil, écart, mention obligatoire."),
        "controls": J(
            required=False, help_text="Brouillon : contrôles automatiques par étape, personnes à déclarer, pièces requises, consentements."
        ),
        "signatures": J(required=False),
        "requests": J(required=False),
        "decisions": J(required=False),
        "instruction": J(required=False),
        "signals": J(required=False),
    },
)
Controls = doc_serializer(
    "RprControls",
    {
        "issues": J(),
        "ready_to_sign": serializers.BooleanField(),
        "can_deposit": serializers.BooleanField(),
        "mandatory_persons": J(),
        "required_pieces": J(),
        "consents": J(),
        "declarant_signed": serializers.BooleanField(),
        "document_hash": serializers.CharField(),
        "computation": J(),
        "signals": J(),
    },
)
PieceOut = doc_serializer(
    "RprPiece",
    {
        "id": serializers.UUIDField(),
        "kind": serializers.CharField(),
        "sha256": serializers.CharField(),
        "identity_storage": serializers.BooleanField(),
    },
)
ConsentLinks = doc_serializer(
    "RprConsentLinks", {"links": J(help_text="Par personne : envoyé ou non, canal ; `demoLink` en démonstration seulement.")}
)
Referentials = doc_serializer(
    "RprReferentials", {"sectors": J(), "pieces": J(), "texts": J(), "parameters": J(), "mention": serializers.CharField()}
)
ConsultationOut = doc_serializer(
    "RprConsultation",
    {
        "id": serializers.UUIDField(),
        "company": J(),
        "market_reference": serializers.CharField(),
        "motive": serializers.CharField(),
        "engaged": serializers.BooleanField(),
        "engagement_text": J(allow_null=True),
        "declaration": J(allow_null=True),
    },
)
Search = doc_serializer("RprCompanySearch", {"results": J()})
Context = doc_serializer(
    "RprContext",
    {
        "roles": J(),
        "permissions": J(),
        "mfa_enabled": serializers.BooleanField(),
        "independent_of_investments": serializers.BooleanField(),
        "declared_links": J(),
        "enabled": serializers.BooleanField(),
    },
)
Dashboard = doc_serializer(
    "RprDashboard",
    {
        "queues": J(),
        "late": J(),
        "unappreciated": J(),
        "deadlines": J(),
        "appeals": J(),
        "to_validate": J(required=False),
        "transmissions": J(required=False),
        "flagged": J(required=False),
    },
)
Listing = doc_serializer("RprListing", {"results": J()})
Generic = doc_serializer("RprResult", {"result": J()}, "Résultat de l'action (objet mis à jour).")
Stats = doc_serializer(
    "RprStats",
    {
        "by_status": J(),
        "by_outcome": J(),
        "average_business_days": serializers.FloatField(allow_null=True),
        "pcr_by_sector": J(),
        "signals": J(),
        "note": serializers.CharField(),
    },
)
Bods = doc_serializer("RprBods", {"bods_version": serializers.CharField(), "statements": J()}, "Export BODS 0.4 (Open Ownership).")
JournalOut = doc_serializer("RprJournal", {"entries": J(), "verifications": J()})
Verification = doc_serializer(
    "RprJournalVerification",
    {
        "intact": serializers.BooleanField(),
        "broken_at_sequence": serializers.IntegerField(allow_null=True),
        "entries_count": serializers.IntegerField(),
    },
)
