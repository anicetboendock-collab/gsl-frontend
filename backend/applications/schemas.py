"""Schemas de reponse OpenAPI des routes /candidatures/* (documentation uniquement, jamais utilises pour rendre)."""
from drf_spectacular.utils import PolymorphicProxySerializer
from rest_framework import serializers

from applications.models import (
    ApplicantProfile,
    Application,
    ApplicationDocument,
    ApplicationEndorsement,
    EndorsementKind,
    EndorsementStatus,
)
from core.openapi import doc_serializer, model_schema
from documents.schemas import DocumentFull
from guichets.models import Guichet
from guichets.schemas import GuichetSchema

TAG_APPLICATIONS = "Candidatures"
TAG_SUPERVISION = "Encadrement des mémoires"

FORM_DATA_HELP = "Reponses au formulaire dynamique du guichet (cles libres, jamais converties en camelCase)."

HELP = {"form_data": FORM_DATA_HELP}

ApplicationSchema = model_schema(Application, "Application", help_texts=HELP, doc="Candidature.")

ApplicationGuichetOwn = model_schema(Guichet, "ApplicationGuichetOwn", only=("id", "name", "code", "slug"))
ApplicationGuichetReview = model_schema(Guichet, "ApplicationGuichetReview", only=("id", "name", "code"))
ApplicationUser = doc_serializer(
    "ApplicationUser",
    {"id": serializers.UUIDField(), "full_name": serializers.CharField(), "email": serializers.EmailField()},
)

ApplicationProblemCompany = doc_serializer(
    "ApplicationProblemCompany",
    {"name": serializers.CharField(help_text="« Entreprise confidentielle » pour un verrou anonyme (hors administration).")},
)
ApplicationProblem = doc_serializer(
    "ApplicationProblem",
    {
        "id": serializers.UUIDField(),
        "title": serializers.CharField(),
        "is_anonymous": serializers.BooleanField(help_text="Verrou publie sans le nom de l'entreprise."),
        "company": ApplicationProblemCompany(help_text="Entreprise porteuse."),
    },
)
PROBLEM_FIELD_HELP = "Problematique d'entreprise a laquelle le memoire repond ; null pour une candidature libre."

ApplicationOwn = model_schema(
    Application,
    "ApplicationOwn",
    help_texts=HELP,
    extra={"guichet": ApplicationGuichetOwn(), "problem": ApplicationProblem(allow_null=True, help_text=PROBLEM_FIELD_HELP)},
    doc="Candidature de l'utilisateur connecte (`scope=own`).",
)
ApplicationForReview = model_schema(
    Application,
    "ApplicationForReview",
    help_texts=HELP,
    extra={
        "guichet": ApplicationGuichetReview(),
        "user": ApplicationUser(),
        "problem": ApplicationProblem(allow_null=True, help_text=PROBLEM_FIELD_HELP),
    },
    doc="Candidature a evaluer (`scope=review`), avec le candidat.",
)

ApplicationDocumentLink = model_schema(
    ApplicationDocument,
    "ApplicationDocumentLink",
    extra={"document": DocumentFull()},
    doc="Piece jointe d'une candidature.",
)
FormFieldDef = doc_serializer(
    "FormFieldDef",
    {
        "name": serializers.CharField(),
        "label": serializers.CharField(),
        "type": serializers.ChoiceField(choices=["text", "textarea", "number", "date", "select", "multiselect", "checkbox", "file"]),
        "required": serializers.BooleanField(),
        "options": serializers.ListField(child=serializers.CharField(), required=False),
        "max_length": serializers.IntegerField(required=False),
        "profiles": serializers.ListField(
            child=serializers.ChoiceField(choices=ApplicantProfile.values),
            required=False,
            help_text="Profils de candidat concernes (tous si absent).",
        ),
    },
    "Champ du formulaire dynamique.",
)

EndorsementSupervisor = doc_serializer(
    "EndorsementSupervisor",
    {
        "id": serializers.UUIDField(),
        "full_name": serializers.CharField(),
        "title": serializers.CharField(allow_null=True),
        "organization": serializers.CharField(allow_null=True),
        "department": serializers.CharField(allow_null=True),
    },
)
EndorsementCenter = doc_serializer(
    "EndorsementCenter",
    {
        "id": serializers.UUIDField(),
        "name": serializers.CharField(),
        "acronym": serializers.CharField(allow_null=True),
        "status": serializers.ChoiceField(choices=["ACTIVE", "PENDING"]),
    },
)
EndorsementInvitation = doc_serializer(
    "EndorsementInvitation",
    {
        "email": serializers.EmailField(),
        "invited_name": serializers.CharField(),
        "center_name": serializers.CharField(allow_null=True),
        "expires_at": serializers.DateTimeField(),
        "accepted": serializers.BooleanField(help_text="Vrai des que l'invite a rejoint la plateforme."),
    },
)
ApplicationEndorsementSchema = model_schema(
    ApplicationEndorsement,
    "ApplicationEndorsement",
    only=("id", "kind", "status", "comment", "decided_at", "created_at"),
    extra={
        "supervisor": EndorsementSupervisor(allow_null=True, help_text="Encadreur (demande SUPERVISOR rattachee a un compte)."),
        "research_center": EndorsementCenter(allow_null=True),
        "invitation": EndorsementInvitation(allow_null=True, help_text="Invitation envoyee par le candidat, le cas echeant."),
        "awaiting_registration": serializers.BooleanField(help_text="L'invite n'a pas encore rejoint la plateforme."),
    },
    doc="Demande d'accord courante (la plus recente non annulee) pour un type d'encadrement.",
)
EndorsementRequirements = doc_serializer(
    "EndorsementRequirements",
    {
        "supervisor_required": serializers.BooleanField(help_text="Faux pour un chercheur (encadreur facultatif)."),
        "research_center_required": serializers.BooleanField(),
        "ready": serializers.BooleanField(help_text="Vrai quand la soumission est possible du point de vue de l'encadrement."),
        "missing": serializers.ListField(child=serializers.CharField(), help_text="Ce qui manque, en phrases affichables."),
    },
)

ApplicationDetail = model_schema(
    Application,
    "ApplicationDetail",
    help_texts=HELP,
    extra={
        "guichet": GuichetSchema(),
        "documents": ApplicationDocumentLink(many=True),
        "user": ApplicationUser(),
        "problem": ApplicationProblem(allow_null=True, help_text=PROBLEM_FIELD_HELP),
        "form_schema": FormFieldDef(many=True, help_text="Formulaire du guichet reduit aux champs du profil du candidat."),
        "endorsements": ApplicationEndorsementSchema(many=True),
        "endorsement_requirements": EndorsementRequirements(),
    },
    doc="Candidature detaillee.",
)

ApplicationListItem = PolymorphicProxySerializer(
    component_name="ApplicationListItem",
    serializers=[ApplicationOwn, ApplicationForReview],
    resource_type_field_name=None,
    many=True,
)


# --- Demandes d'encadrement (vue de l'encadreur et du centre) ------------------------------------------

RequestCandidateField = doc_serializer("RequestCandidateField", {"label": serializers.CharField(), "value": serializers.CharField()})
RequestCandidate = doc_serializer(
    "RequestCandidate",
    {
        "full_name": serializers.CharField(),
        "profile_type": serializers.ChoiceField(choices=ApplicantProfile.values),
        "fields": RequestCandidateField(many=True, help_text="Informations academiques declarees dans le formulaire."),
    },
    "Candidat : jamais ses coordonnees.",
)
RequestDocument = doc_serializer("RequestDocument", {"label": serializers.CharField(), "name": serializers.CharField()})
RequestGuichet = doc_serializer(
    "RequestGuichet", {"id": serializers.UUIDField(), "name": serializers.CharField(), "code": serializers.CharField()}
)
RequestApplication = model_schema(
    Application,
    "EndorsementRequestApplication",
    only=("id", "status", "applicant_profile", "motivation", "created_at", "submitted_at"),
    extra={
        "guichet": RequestGuichet(),
        "problem": ApplicationProblem(allow_null=True, help_text=PROBLEM_FIELD_HELP),
        "candidate": RequestCandidate(),
        "documents": RequestDocument(many=True, help_text="Noms des pieces jointes (sans telechargement)."),
    },
)
RequestCenter = doc_serializer(
    "EndorsementRequestCenter",
    {"id": serializers.UUIDField(), "name": serializers.CharField(), "acronym": serializers.CharField(allow_null=True)},
)
OtherEndorsement = doc_serializer(
    "OtherEndorsement",
    {
        "kind": serializers.ChoiceField(choices=EndorsementKind.values),
        "status": serializers.ChoiceField(choices=EndorsementStatus.values),
        "name": serializers.CharField(allow_null=True),
    },
)
EndorsementRequest = model_schema(
    ApplicationEndorsement,
    "EndorsementRequest",
    only=("id", "kind", "status", "comment", "decided_at", "created_at"),
    extra={
        "research_center": RequestCenter(allow_null=True, help_text="Centre sollicite (demande RESEARCH_CENTER)."),
        "application": RequestApplication(),
        "other_endorsements": OtherEndorsement(many=True, help_text="Etat de l'autre accord (encadreur ou centre)."),
    },
    doc="Demande d'encadrement recue par un professeur ou un centre de recherche.",
)
