"""Schemas de reponse OpenAPI des guichets, universites, hubs et statistiques publiques (documentation uniquement)."""
from rest_framework import serializers

from core.openapi import doc_serializer, model_schema
from documents.models import Document
from guichets.models import UNIVERSITY_PUBLIC_FIELDS, Guichet, GuichetResource, Hub, SubGuichet, University
from guichets.services import _DOCUMENT_EXCLUDE
from problems.models import Problem

TAG_GUICHETS = "Guichets"
TAG_UNIVERSITIES = "Universites & Hubs"
TAG_REPORTING = "Reporting"

COUNT_HELP = "Compteurs (cle `_count` conservee telle quelle, heritee du contrat Prisma)."
COUNT_DETAIL_HELP = (
    COUNT_HELP + " Sans `guichet:manage` : `applications` exclut les brouillons et `problems` ne compte que les "
    "problematiques PUBLISHED + PUBLIC ; avec `guichet:manage`, comptes complets."
)

GuichetSchema = model_schema(Guichet, "Guichet", doc="Guichet sectoriel.")

GuichetListCount = doc_serializer(
    "GuichetListCount",
    {
        "sub_guichets": serializers.IntegerField(),
        "applications": serializers.IntegerField(),
        "projects": serializers.IntegerField(),
        "problems": serializers.IntegerField(),
    },
)
TDR_URL_HELP = (
    "Lien de telechargement du TDR officiel du guichet (ressource de type TDR, document PUBLIC et sain), "
    "sinon null : le site n'affiche alors pas le bouton « Telecharger le TDR »."
)

GuichetListItem = model_schema(
    Guichet,
    "GuichetListItem",
    extra={
        "tdr_download_url": serializers.CharField(allow_null=True, help_text=TDR_URL_HELP),
        "tdr_size_bytes": serializers.IntegerField(allow_null=True, help_text="Taille du TDR en octets (null sans TDR)."),
        "_count": GuichetListCount(label="Compteurs", help_text=COUNT_DETAIL_HELP),
    },
    doc="Guichet dans la liste publique.",
)

SubGuichetSchema = model_schema(SubGuichet, "SubGuichet", doc="Sous-guichet (filiere).")
GuichetResourceSchema = model_schema(GuichetResource, "GuichetResource", exclude=("source_sha256",), doc="Ressource documentaire d'un guichet.")
GuichetResourceDocument = model_schema(
    Document,
    "GuichetResourceDocument",
    exclude=_DOCUMENT_EXCLUDE,
    doc="Document lie a une ressource de guichet (enregistrement complet, sans l'etat d'analyse antivirus).",
)
GuichetResourceWithDocument = model_schema(
    GuichetResource,
    "GuichetResourceWithDocument",
    exclude=("source_sha256",),
    extra={
        "document": GuichetResourceDocument(allow_null=True),
        "download_url": serializers.CharField(
            allow_null=True,
            help_text=(
                "Lien de telechargement public (document PUBLIC et sain), sinon null. Le public ne recoit que les "
                "ressources dont le document est PUBLIC."
            ),
        ),
    },
)
GuichetPublishedProblem = model_schema(
    Problem,
    "GuichetPublishedProblem",
    extra={
        "guichet": model_schema(Guichet, "GuichetPublishedProblemGuichet", only=("id", "name", "code", "slug"))(),
        "company": doc_serializer("GuichetPublishedProblemCompany", {"name": serializers.CharField()})(),
    },
    doc="Problematique publiee du guichet (meme forme que `scope=public` de GET /problematiques).",
)
# Verrou anonyme : ni `companyId` ni nom reel (« Entreprise confidentielle »), comme le catalogue public.
GuichetPublishedProblem._declared_fields["company_id"].required = False
GuichetDetailCount = doc_serializer(
    "GuichetDetailCount",
    {
        "applications": serializers.IntegerField(),
        "projects": serializers.IntegerField(),
        "problems": serializers.IntegerField(),
    },
)
GuichetDetail = model_schema(
    Guichet,
    "GuichetDetail",
    extra={
        "sub_guichets": SubGuichetSchema(many=True),
        "resources": GuichetResourceWithDocument(many=True),
        "problems": GuichetPublishedProblem(
            many=True,
            help_text="Problematiques publiees du guichet (catalogue public : PUBLISHED + PUBLIC), comme GET /problematiques?scope=public.",
        ),
        "tdr_download_url": serializers.CharField(allow_null=True, help_text=TDR_URL_HELP),
        "tdr_size_bytes": serializers.IntegerField(allow_null=True, help_text="Taille du TDR en octets (null sans TDR)."),
        "_count": GuichetDetailCount(label="Compteurs", help_text=COUNT_DETAIL_HELP),
    },
    doc="Guichet detaille, avec sous-guichets, ressources et problematiques publiees.",
)

UniversitySchema = model_schema(University, "University", doc="Universite partenaire.")
UniversityCount = doc_serializer(
    "UniversityCount", {"hubs": serializers.IntegerField(), "student_profiles": serializers.IntegerField()}
)
UniversityListItem = model_schema(
    University,
    "UniversityListItem",
    only=UNIVERSITY_PUBLIC_FIELDS,
    extra={"_count": UniversityCount(label="Compteurs", help_text=COUNT_HELP)},
)

HubSchema = model_schema(Hub, "Hub", doc="Hub d'innovation.")
HubUniversity = doc_serializer("HubUniversity", {"name": serializers.CharField()})
HubCount = doc_serializer("HubCount", {"projects": serializers.IntegerField(), "events": serializers.IntegerField()})
HubListItem = model_schema(
    Hub,
    "HubListItem",
    extra={"university": HubUniversity(), "_count": HubCount(label="Compteurs", help_text=COUNT_HELP)},
)

HomeStats = doc_serializer(
    "HomeStats",
    {
        "projects_count": serializers.IntegerField(),
        "validated_projects": serializers.IntegerField(),
        "smes_count": serializers.IntegerField(),
        "active_guichets": serializers.IntegerField(),
        "hubs_count": serializers.IntegerField(),
        "universities_count": serializers.IntegerField(),
        "jobs_created": serializers.IntegerField(),
    },
    "Indicateurs agreges publics de la page d'accueil (aucune donnee individuelle).",
)
