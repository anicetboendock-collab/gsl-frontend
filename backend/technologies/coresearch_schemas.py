"""Schemas de reponse OpenAPI du Guichet Co-Research & Tech Transfer (documentation uniquement)."""
from rest_framework import serializers

from core.openapi import doc_serializer, model_schema
from technologies.coresearch import BASE_FIELDS, WORK_FIELDS
from technologies.models import Binome, BinomeMilestone, BinomeStatus, BinomeStep, PackageStatus

TAG_MEMBER = "Guichet international - Binôme Co-Research"
TAG_ADMIN = "Guichet international - Administration des binômes"

Bounds = doc_serializer(
    "CoResearchGrantBounds",
    {
        "bourse_min_usd": serializers.CharField(),
        "bourse_max_usd": serializers.CharField(),
        "bourse_bounds_confirmed": serializers.BooleanField(help_text="Faux tant que la direction n'a pas confirmé les bornes."),
        "updated_at": serializers.DateTimeField(),
    },
    "Bornes de la bourse de R&D (2 500 à 10 000 USD selon la note, à confirmer).",
)
CandidateSchema = doc_serializer(
    "BinomeCandidate",
    {
        "id": serializers.UUIDField(),
        "full_name": serializers.CharField(),
        "email": serializers.EmailField(allow_null=True, help_text="Masquée au détenteur avant l'engagement de confidentialité."),
        "space": serializers.CharField(help_text="Espace du membre : `etudiant` ou `chercheur`."),
        "institution": serializers.CharField(allow_null=True),
        "detail": serializers.CharField(allow_null=True),
    },
    "Membre congolais du binôme (jeune chercheur ou diplômé).",
)
CandidateSearchItem = doc_serializer(
    "BinomeCandidateSearchItem",
    {**CandidateSchema._declared_fields, "has_active_binome": serializers.BooleanField()},
    "Compte étudiant ou chercheur proposable comme membre congolais.",
)
HolderSchema = doc_serializer(
    "BinomeHolder",
    {
        "id": serializers.UUIDField(),
        "full_name": serializers.CharField(),
        "email": serializers.EmailField(),
        "organization": serializers.CharField(allow_null=True),
        "holder_type": serializers.CharField(allow_null=True),
        "country": serializers.CharField(allow_null=True),
    },
    "Détenteur de technologie (chercheur étranger, titulaire de brevet).",
)
TechnologySummary = doc_serializer(
    "BinomeTechnologySummary",
    {
        "id": serializers.UUIDField(),
        "reference": serializers.CharField(allow_null=True),
        "title": serializers.CharField(),
        "trl": serializers.IntegerField(allow_null=True),
        "sectors": serializers.ListField(child=serializers.CharField()),
        "patent_status": serializers.CharField(allow_null=True),
        "status": serializers.CharField(required=False, help_text="Administration uniquement."),
    },
    "Résumé de la technologie (jamais la description, les pièces ni les conditions de licence).",
)
ProblemSummary = doc_serializer(
    "BinomeProblemSummary",
    {
        "id": serializers.UUIDField(),
        "title": serializers.CharField(),
        "is_anonymous": serializers.BooleanField(),
        "company": doc_serializer(
            "BinomeProblemCompany", {"name": serializers.CharField(help_text="« Entreprise confidentielle » si anonyme.")}
        )(),
        "guichet": doc_serializer(
            "BinomeProblemGuichet",
            {"id": serializers.UUIDField(), "name": serializers.CharField(), "code": serializers.CharField(), "slug": serializers.CharField()},
        )(),
    },
    "Verrou d'origine (étape 1).",
)
WorkSchema = model_schema(
    Binome, "BinomeWork", only=WORK_FIELDS, doc="Rubriques de travail du binôme (immersion, capital, plan, MPME, bourse, contrat)."
)
MilestoneSchema = model_schema(BinomeMilestone, "BinomeMilestoneSchema", exclude=("binome",))
PackageItem = doc_serializer(
    "BinomePackageItem",
    {
        "key": serializers.ChoiceField(choices=["MOBILITY", "VISA", "FINANCING"]),
        "label": serializers.CharField(),
        "status": serializers.ChoiceField(choices=PackageStatus.values),
        "note": serializers.CharField(),
        "updated_at": serializers.CharField(allow_null=True),
    },
    "Élément du « Welcoming Package ».",
)
EventSchema = doc_serializer(
    "BinomeEventSchema",
    {
        "id": serializers.UUIDField(),
        "kind": serializers.CharField(),
        "step": serializers.ChoiceField(choices=BinomeStep.values),
        "message": serializers.CharField(),
        "created_at": serializers.DateTimeField(),
        "actor_label": serializers.CharField(),
    },
    "Événement de l'historique (en ajout seul).",
)

_base = model_schema(Binome, "BinomeBase", only=BASE_FIELDS)._declared_fields
BinomeDetail = doc_serializer(
    "BinomeDetail",
    {
        **_base,
        "viewer": serializers.ChoiceField(choices=["admin", "holder", "candidate"]),
        "confidentiality_required": serializers.BooleanField(help_text="Membre congolais : engagement de confidentialité à signer d'abord."),
        "confidentiality_text": serializers.CharField(),
        "candidate_confidentiality_name": serializers.CharField(allow_null=True),
        "candidate": CandidateSchema(),
        "holder": HolderSchema(allow_null=True),
        "technology": TechnologySummary(allow_null=True),
        "problem": ProblemSummary(allow_null=True),
        "work": WorkSchema(allow_null=True),
        "milestones": MilestoneSchema(many=True),
        "welcome_package": PackageItem(many=True),
        "events": EventSchema(many=True),
        "missing_for_next_step": serializers.ListField(child=serializers.CharField()),
        "grant_bounds": Bounds(),
        "selection_note": serializers.CharField(required=False, help_text="Administration uniquement."),
        "technology_id": serializers.UUIDField(required=False, allow_null=True, help_text="Administration uniquement."),
    },
    "Binôme d'innovation, vu par l'administration, le détenteur ou le membre congolais.",
)
BinomeListItem = doc_serializer(
    "BinomeListItem",
    {
        "id": serializers.UUIDField(),
        "reference": serializers.CharField(),
        "step": serializers.ChoiceField(choices=BinomeStep.values),
        "status": serializers.ChoiceField(choices=BinomeStatus.values),
        "created_at": serializers.DateTimeField(),
        "updated_at": serializers.DateTimeField(),
        "holder": doc_serializer(
            "BinomeListHolder", {"full_name": serializers.CharField(), "organization": serializers.CharField(allow_null=True)}
        )(allow_null=True),
        "candidate": doc_serializer(
            "BinomeListCandidate", {"full_name": serializers.CharField(), "space": serializers.CharField()}
        )(),
        "technology_title": serializers.CharField(allow_null=True),
        "pme_name": serializers.CharField(allow_null=True),
        "confidentiality_required": serializers.BooleanField(),
    },
    "Binôme (liste).",
)
