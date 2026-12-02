"""Schemas de reponse OpenAPI des routes /problematiques (documentation uniquement, jamais utilises pour rendre)."""
from rest_framework import serializers

from core.openapi import doc_serializer, model_schema
from documents.schemas import DocumentFull
from guichets.models import Guichet
from guichets.schemas import GuichetSchema
from problems.models import Problem, ProblemDocument

TAG_PROBLEMS = "Problematiques"

HELP = {
    "budget_indicative": "Budget indicatif : decimal serialise en chaine (ex. \"70000\"), ou null.",
    "required_skills": "Liste de competences (chaines), ou null.",
    "company_id": (
        "Profil de l'entreprise proprietaire. Absent lorsque le verrou est anonyme (`isAnonymous`) et que l'appelant "
        "n'est ni le proprietaire ni l'administration."
    ),
    "is_anonymous": (
        "Verrou publie sans le nom de l'entreprise : l'entreprise apparait comme « Entreprise confidentielle », "
        "sans identifiant ni RCCM, hors administration et proprietaire."
    ),
    "is_public_institution": (
        "Verrou depose par une institution publique (case « institution publique » de la fiche "
        "FE-GCL-DONNEUR-ORDRES-2026 ; toujours vrai pour un compte INSTITUTION). Absent, comme `companyId`, des "
        "reponses publiques d'un verrou anonyme."
    ),
}


def _optional_company_id(serializer_class):
    """`companyId` et `isPublicInstitution` ne sont pas garantis : ils disparaissent des reponses publiques d'un verrou anonyme."""
    serializer_class._declared_fields["company_id"].required = False
    serializer_class._declared_fields["is_public_institution"].required = False
    return serializer_class

ProblemSchema = model_schema(Problem, "Problem", help_texts=HELP, doc="Problematique.")
IDENTITY_HIDDEN_HELP = "« Entreprise confidentielle » lorsque le verrou est anonyme (hors administration et proprietaire)."

ProblemListGuichet = model_schema(
    Guichet,
    "ProblemListGuichet",
    only=("id", "name", "code"),
    extra={"slug": serializers.CharField(required=False, help_text="Present uniquement en `scope=public`.")},
    doc="Guichet de la problematique.",
)

ProblemCompanyName = doc_serializer("ProblemCompanyName", {"name": serializers.CharField(help_text=IDENTITY_HIDDEN_HELP)})

ProblemListItem = _optional_company_id(model_schema(
    Problem,
    "ProblemListItem",
    help_texts=HELP,
    extra={
        "guichet": ProblemListGuichet(),
        "company": ProblemCompanyName(
            required=False, help_text="Entreprise porteuse : presente en `scope=public` et `scope=review`, absente en `scope=own`."
        ),
    },
    doc=(
        "Problematique dans une liste. `scope=public` : guichet avec `slug` + `company` ; `scope=own` : guichet "
        "sans `slug`, sans `company` ; `scope=review` : guichet sans `slug` + `company`."
    ),
))

ProblemCompany = doc_serializer(
    "ProblemCompany",
    {
        "id": serializers.UUIDField(required=False, help_text="Absent pour un verrou anonyme (hors administration et proprietaire)."),
        "name": serializers.CharField(help_text=IDENTITY_HIDDEN_HELP),
        "user_id": serializers.UUIDField(required=False, help_text="Absent pour un verrou anonyme (hors administration et proprietaire)."),
    },
    "Entreprise proprietaire du verrou.",
)
ProblemDocumentLink = model_schema(
    ProblemDocument, "ProblemDocumentLink", extra={"document": DocumentFull()}, doc="Piece jointe d'une problematique."
)
ProblemRetainedCandidate = doc_serializer(
    "ProblemRetainedCandidate",
    {
        "student_name": serializers.CharField(),
        "university": serializers.CharField(allow_null=True),
        "faculty": serializers.CharField(allow_null=True),
        "program": serializers.CharField(allow_null=True, help_text="Filiere / departement."),
        "level": serializers.CharField(allow_null=True),
        "motivation": serializers.CharField(allow_null=True),
        "validated_at": serializers.DateTimeField(allow_null=True),
    },
)
ProblemDetail = _optional_company_id(model_schema(
    Problem,
    "ProblemDetail",
    help_texts=HELP,
    extra={
        "guichet": GuichetSchema(),
        "company": ProblemCompany(),
        "documents": ProblemDocumentLink(many=True),
        "candidatures": ProblemRetainedCandidate(
            many=True,
            required=False,
            help_text=(
                "Present uniquement pour l'entreprise proprietaire : candidatures VALIDATED qui visent cette "
                "problematique, sans documents, coordonnees, score ni commentaire interne."
            ),
        ),
    },
    doc="Problematique detaillee.",
))

IdentityUndertaking = doc_serializer(
    "ProblemIdentityUndertakingText",
    {
        "version": serializers.CharField(),
        "title": serializers.CharField(),
        "text": serializers.CharField(),
        "accepted_at": serializers.DateTimeField(allow_null=True, help_text="Date de signature par l'appelant, ou null."),
    },
)
IdentityAccessStatus = doc_serializer(
    "ProblemIdentityAccessStatus",
    {
        "problem_id": serializers.UUIDField(),
        "is_anonymous": serializers.BooleanField(),
        "eligible": serializers.BooleanField(help_text="Encadreur ou centre de recherche d'un candidat retenu sur ce verrou."),
        "capacity": serializers.ChoiceField(choices=["SUPERVISOR", "RESEARCH_CENTER"], allow_null=True),
        "undertaking": IdentityUndertaking(),
    },
    "Etat de l'acces a l'identite d'une entreprise anonyme (sans l'identite).",
)
IdentityReveal = doc_serializer(
    "ProblemIdentityReveal",
    {
        "problem_id": serializers.UUIDField(),
        "capacity": serializers.ChoiceField(choices=["SUPERVISOR", "RESEARCH_CENTER"]),
        "accessed_at": serializers.DateTimeField(),
        "company": doc_serializer(
            "ProblemIdentityCompany",
            {
                "name": serializers.CharField(),
                "rccm": serializers.CharField(allow_null=True),
                "sector": serializers.CharField(allow_null=True),
                "address": serializers.CharField(allow_null=True),
                "website": serializers.CharField(allow_null=True),
            },
        )(),
    },
    "Identite de l'entreprise ; la consultation est enregistree.",
)
IdentityAccessLogItem = doc_serializer(
    "ProblemIdentityAccessLogItem",
    {
        "id": serializers.UUIDField(),
        "user_id": serializers.UUIDField(),
        "full_name": serializers.CharField(allow_null=True),
        "capacity": serializers.CharField(),
        "accessed_at": serializers.DateTimeField(),
    },
)
