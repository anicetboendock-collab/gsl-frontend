"""Schemas de reponse OpenAPI de /reporting/kpi (documentation uniquement, jamais utilises pour rendre)."""
from drf_spectacular.utils import PolymorphicProxySerializer
from rest_framework import serializers

from core.enums import ApplicationStatus, ProblemStatus, ProjectStatus
from core.openapi import doc_serializer, model_schema
from guichets.models import Guichet

TAG_REPORTING = "Reporting"

KpiPipeline = doc_serializer(
    "KpiPipeline",
    {
        "applications_received": serializers.IntegerField(),
        "applications_validated": serializers.IntegerField(),
        "projects_submitted": serializers.IntegerField(),
        "projects_validated": serializers.IntegerField(),
    },
)
KpiEntrepreneurship = doc_serializer(
    "KpiEntrepreneurship", {"smes_created": serializers.IntegerField(), "jobs_created": serializers.IntegerField()}
)
KpiFinance = doc_serializer(
    "KpiFinance",
    {
        "funding_approved": serializers.JSONField(
            help_text=(
                "Somme des financements APPROVED : decimal en chaine (ex. \"250000\"), ou le nombre 0 lorsqu'aucun "
                "financement n'est approuve."
            )
        )
    },
)
KpiImpact = doc_serializer("KpiImpact", {"projects_funded": serializers.IntegerField()})
KpiGuichet = model_schema(Guichet, "KpiGuichet", only=("id", "name", "code"))
KpiByGuichet = doc_serializer(
    "KpiByGuichet",
    {
        "guichet": KpiGuichet(allow_null=True, help_text="Null si le guichet n'existe plus."),
        "projects_count": serializers.IntegerField(),
    },
)
GlobalKpis = doc_serializer(
    "GlobalKpis",
    {
        "pipeline": KpiPipeline(),
        "entrepreneurship": KpiEntrepreneurship(),
        "finance": KpiFinance(),
        "impact": KpiImpact(),
        "by_guichet": KpiByGuichet(many=True),
    },
    "Indicateurs globaux (sans `guichetId`). Le guichet sensible n'apparait qu'avec `guichet:manage`.",
)


def _breakdown(name, statuses):
    return doc_serializer(
        name,
        {
            "_count": serializers.IntegerField(label="Effectif", help_text="Effectif (cle `_count` conservee telle quelle)."),
            "status": serializers.ChoiceField(choices=statuses),
        },
    )


GuichetKpis = doc_serializer(
    "GuichetKpis",
    {
        "applications": _breakdown("KpiApplicationStatusCount", ApplicationStatus.values)(many=True),
        "projects": _breakdown("KpiProjectStatusCount", ProjectStatus.values)(many=True),
        "problems": _breakdown("KpiProblemStatusCount", ProblemStatus.values)(many=True),
    },
    "Repartition par statut pour un guichet (avec `guichetId`) ; listes vides pour un guichet inconnu ou masque.",
)

Kpis = PolymorphicProxySerializer(
    component_name="Kpis",
    serializers=[GlobalKpis, GuichetKpis],
    resource_type_field_name=None,
)
