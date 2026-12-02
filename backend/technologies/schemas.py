"""Schemas de reponse OpenAPI des routes du Guichet international (documentation uniquement)."""
from rest_framework import serializers

from core.openapi import doc_serializer, model_schema
from documents.models import Document
from technologies.models import (
    DocumentKind,
    HolderType,
    LicenceProposal,
    NdaVersion,
    ReviewDecision,
    Sector,
    TechHolderProfile,
    Technology,
    TechnologyReview,
    TechnologyStatus,
)

TAG_HOLDER = "Guichet international - Détenteur"
TAG_ADMIN = "Guichet international - Administration"

ANONYMOUS_HELP = "« Entreprise confidentielle » lorsque le verrou est publié sans le nom de l'entreprise."

HolderProfileSchema = model_schema(
    TechHolderProfile,
    "TechHolderProfileSchema",
    extra={
        "full_name": serializers.CharField(),
        "email": serializers.EmailField(),
        "phone": serializers.CharField(allow_null=True),
    },
    doc="Profil du détenteur de technologie et de son organisation.",
)

NdaVersionSchema = model_schema(NdaVersion, "NdaVersionSchema", exclude=("created_by",), doc="Version de l'accord de confidentialité.")
NdaVersionAdminItem = model_schema(
    NdaVersion,
    "NdaVersionAdminItem",
    exclude=("created_by",),
    extra={"acceptances_count": serializers.IntegerField()},
    doc="Version de l'accord et nombre de signatures.",
)
NdaAcceptanceSchema = doc_serializer(
    "NdaAcceptanceSchema",
    {
        "id": serializers.UUIDField(),
        "nda_version_id": serializers.UUIDField(),
        "version": serializers.IntegerField(),
        "signature_name": serializers.CharField(),
        "organization": serializers.CharField(allow_null=True),
        "accepted_at": serializers.DateTimeField(),
    },
    "Signature de l'accord (nom saisi, date).",
)
NdaStatus = doc_serializer(
    "NdaStatus",
    {
        "current": NdaVersionSchema(),
        "accepted": serializers.BooleanField(help_text="Version en vigueur signée par l'appelant."),
        "acceptance": NdaAcceptanceSchema(allow_null=True),
        "history": NdaAcceptanceSchema(many=True),
    },
    "Accord de confidentialité en vigueur et signatures de l'appelant.",
)

ProblemGuichet = doc_serializer(
    "TechnologyProblemGuichet",
    {"id": serializers.UUIDField(), "name": serializers.CharField(), "code": serializers.CharField(), "slug": serializers.CharField()},
)
MatchedProblem = doc_serializer(
    "TechnologyMatchedProblem",
    {
        "id": serializers.UUIDField(),
        "title": serializers.CharField(),
        "is_anonymous": serializers.BooleanField(),
        "company": doc_serializer("TechnologyMatchedProblemCompany", {"name": serializers.CharField(help_text=ANONYMOUS_HELP)})(),
        "status": serializers.CharField(),
        "guichet": ProblemGuichet(),
        "description": serializers.CharField(),
        "challenge": serializers.CharField(),
        "location": serializers.CharField(allow_null=True),
        "deadline": serializers.DateTimeField(allow_null=True),
    },
    "Verrou rapproché (jamais d'identifiant ni de RCCM de l'entreprise).",
)
MatchSchema = doc_serializer(
    "TechnologyMatchSchema",
    {
        "id": serializers.UUIDField(),
        "rationale": serializers.CharField(),
        "created_at": serializers.DateTimeField(),
        "problem": MatchedProblem(),
    },
)
MatchReport = doc_serializer(
    "TechnologyMatchReport",
    {
        "summary": serializers.CharField(allow_null=True),
        "published_at": serializers.DateTimeField(allow_null=True),
        "matches": MatchSchema(many=True),
    },
    "Rapport d'appariement avec les verrous (visible du détenteur une fois publié).",
)
TechnologyDocumentSchema = doc_serializer(
    "TechnologyDocumentSchema",
    {
        "id": serializers.UUIDField(),
        "kind": serializers.ChoiceField(choices=DocumentKind.values),
        "document": model_schema(
            Document,
            "TechnologyDocumentFile",
            only=("id", "original_name", "mime_type", "size_bytes", "confidentiality", "scan_status", "created_at"),
        )(),
    },
)
ReviewSchema = model_schema(TechnologyReview, "TechnologyReviewSchema", only=("id", "decision", "comment", "created_at"))
LicenceSchema = model_schema(LicenceProposal, "LicenceProposalSchema", exclude=("technology",))

TechnologySchema = model_schema(
    Technology,
    "TechnologySchema",
    exclude=("match_published_by", "reviewed_by", "match_summary", "match_published_at"),
    extra={
        "form_code": serializers.CharField(help_text="FE-GCL-BREVET-2026."),
        "documents": TechnologyDocumentSchema(many=True),
        "reviews": ReviewSchema(many=True),
        "match_report": MatchReport(allow_null=True),
        "licence_proposal": LicenceSchema(allow_null=True),
        "missing_for_submission": serializers.ListField(child=serializers.CharField(), help_text="Rubriques à compléter avant soumission."),
    },
    doc="Fiche « Détenteur de technologie » (FE-GCL-BREVET-2026).",
)
TechnologyListItem = model_schema(
    Technology,
    "TechnologyListItem",
    only=("id", "reference", "title", "trl", "sectors", "status", "submitted_at", "created_at", "updated_at"),
    extra={"matched_problems": serializers.IntegerField(help_text="Verrous du rapport publié.")},
)
CompatibleProblem = doc_serializer(
    "TechnologyCompatibleProblem",
    {
        "id": serializers.UUIDField(),
        "rationale": serializers.CharField(),
        "created_at": serializers.DateTimeField(),
        "problem": MatchedProblem(),
        "technology": doc_serializer("TechnologyRef", {"id": serializers.UUIDField(), "title": serializers.CharField()})(),
    },
)
HolderOverview = doc_serializer(
    "TechHolderOverview",
    {
        "nda_accepted": serializers.BooleanField(),
        "profile_complete": serializers.BooleanField(),
        "technologies": serializers.IntegerField(),
        "submitted": serializers.IntegerField(),
        "matched_problems": serializers.IntegerField(),
        "latest": TechnologyListItem(many=True),
    },
)

HolderSummary = doc_serializer(
    "TechHolderSummary",
    {
        "id": serializers.UUIDField(),
        "full_name": serializers.CharField(),
        "email": serializers.EmailField(),
        "organization": serializers.CharField(allow_null=True),
        "holder_type": serializers.ChoiceField(choices=HolderType.values, allow_null=True),
        "country": serializers.CharField(allow_null=True),
    },
)
AdminTechnologyItem = model_schema(
    Technology,
    "AdminTechnologyItem",
    only=("id", "reference", "title", "trl", "sectors", "status", "submitted_at", "updated_at"),
    extra={
        "holder": HolderSummary(),
        "matches_count": serializers.IntegerField(),
        "match_published_at": serializers.DateTimeField(allow_null=True),
    },
)
AdminReview = doc_serializer(
    "AdminTechnologyReview",
    {
        "id": serializers.UUIDField(),
        "decision": serializers.ChoiceField(choices=ReviewDecision.values),
        "comment": serializers.CharField(),
        "created_at": serializers.DateTimeField(),
        "reviewer_name": serializers.CharField(allow_null=True),
    },
)
AdminMatchedProblemCompany = doc_serializer("AdminMatchedProblemCompany", {"name": serializers.CharField(help_text="Nom réel.")})
AdminTechnologyDetail = model_schema(
    Technology,
    "AdminTechnologyDetail",
    exclude=("match_published_by", "reviewed_by", "match_summary", "match_published_at"),
    extra={
        "form_code": serializers.CharField(),
        "documents": TechnologyDocumentSchema(many=True),
        "reviews": AdminReview(many=True),
        "match_report": MatchReport(
            allow_null=True, help_text="Toujours présent pour l'administration (brouillon compris), avec le nom réel des entreprises."
        ),
        "licence_proposal": LicenceSchema(allow_null=True),
        "missing_for_submission": serializers.ListField(child=serializers.CharField()),
        "holder": HolderSummary(),
        "nda_acceptance": NdaAcceptanceSchema(allow_null=True),
    },
)
CandidateProblem = doc_serializer(
    "TechnologyCandidateProblem",
    {
        "id": serializers.UUIDField(),
        "title": serializers.CharField(),
        "is_anonymous": serializers.BooleanField(),
        "company": AdminMatchedProblemCompany(),
        "guichet": ProblemGuichet(),
        "description": serializers.CharField(),
        "already_matched": serializers.BooleanField(),
    },
    "Verrou publié proposable à l'appariement.",
)

SECTOR_CHOICES = Sector.values
STATUS_CHOICES = TechnologyStatus.values
