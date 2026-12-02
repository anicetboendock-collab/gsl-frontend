"""Schémas de réponse OpenAPI de l'assistant plan d'affaires (documentation uniquement)."""

from rest_framework import serializers

from core.openapi import doc_serializer
from dcl_assistant.models import PlanStatus

TAG = "Foi et Prospérité - Assistant plan d'affaires"
TAG_ADMIN = "Foi et Prospérité - Assistant plan d'affaires (étude GCL)"
STATES = ["NOT_STARTED", *PlanStatus.values]

PlanState = doc_serializer(
    "BusinessPlanState",
    {
        "id": serializers.UUIDField(help_text="Référence stable du plan (jointe au dépôt du projet)."),
        "status": serializers.ChoiceField(choices=PlanStatus.values),
        "version": serializers.IntegerField(),
        "previous_plan_id": serializers.UUIDField(allow_null=True),
        "language": serializers.CharField(),
        "current_step": serializers.IntegerField(help_text="Étape en cours (1 à 8, 9 = relecture) : reprise là où le fidèle s'est arrêté."),
        "current_question": serializers.CharField(),
        "progress": serializers.JSONField(help_text="`percent`, `steps[]` (`answered`, `total`, `remaining`), `engagementsDone`."),
        "answers": serializers.JSONField(help_text="Réponses du fidèle, par clé du questionnaire (clés jamais converties)."),
        "approved_reformulations": serializers.JSONField(help_text="Reformulations approuvées par le fidèle, par champ."),
        "plan_computed": serializers.JSONField(help_text="Résultat des calculettes (section 3), calculé par le serveur."),
        "missing": serializers.JSONField(help_text="Contrôles bloquants restant à satisfaire avant la finalisation."),
        "warnings": serializers.JSONField(help_text="Alertes non bloquantes (prix, trésorerie, fourchette...)."),
        "engagements": serializers.JSONField(),
        "proposed_milestones": serializers.JSONField(help_text="Dates proposées des jalons M3 à M24."),
        "accompaniment": serializers.JSONField(allow_null=True, help_text="Séance d'accompagnement en cours."),
        "accompaniments_count": serializers.IntegerField(),
        "attachments": serializers.JSONField(),
        "rewordings": serializers.JSONField(help_text="Propositions de l'aide à la rédaction (désactivée par défaut)."),
        "reviews": serializers.JSONField(help_text="Remarques « à retravailler » de l'analyste, section par section."),
        "editable": serializers.BooleanField(),
        "can_finalize": serializers.BooleanField(),
        "finalized_at": serializers.DateTimeField(allow_null=True),
        "reference": serializers.CharField(help_text="Référence du plan, identique à l'en-tête du PDF (« Plan AE20326E »)."),
        "content_hash": serializers.CharField(allow_null=True),
        "linked_project_ref": serializers.CharField(allow_null=True),
        "pdf_path": serializers.CharField(),
        "document": serializers.JSONField(allow_null=True, help_text="Plan (10 sections) et fiche financière, tels qu'imprimés."),
        "created_at": serializers.DateTimeField(),
        "updated_at": serializers.DateTimeField(),
    },
    "Plan d'affaires du fidèle et résultat des calculettes.",
)

DraftEnvelope = doc_serializer(
    "BusinessPlanDraft",
    {
        "status": serializers.ChoiceField(choices=STATES),
        "plan": PlanState(allow_null=True),
        "latest_plan_id": serializers.UUIDField(allow_null=True),
    },
    "Brouillon en cours (`plan` nul tant que rien n'est commencé).",
)

PlanSummary = doc_serializer(
    "BusinessPlanSummary",
    {
        "id": serializers.UUIDField(),
        "status": serializers.ChoiceField(choices=PlanStatus.values),
        "version": serializers.IntegerField(),
        "project_name": serializers.CharField(allow_null=True),
        "project_sentence": serializers.CharField(allow_null=True),
        "currency": serializers.CharField(),
        "requested_amount": serializers.FloatField(allow_null=True),
        "requested_amount_usd": serializers.FloatField(allow_null=True),
        "amount_band": serializers.CharField(allow_null=True),
        "jobs_created": serializers.IntegerField(allow_null=True),
        "progress": serializers.IntegerField(),
        "finalized_at": serializers.DateTimeField(allow_null=True),
        "updated_at": serializers.DateTimeField(),
    },
)

AdminSummary = doc_serializer(
    "BusinessPlanAdminSummary",
    {
        **{name: field for name, field in PlanSummary._declared_fields.items()},
        "owner_name": serializers.CharField(),
        "similar_count": serializers.IntegerField(help_text="Plans d'autres porteurs trop semblables (contrôle anti-copie)."),
        "linked_project_ref": serializers.CharField(allow_null=True),
    },
)

AdminDetail = doc_serializer(
    "BusinessPlanAdminDetail",
    {
        **{name: field for name, field in PlanState._declared_fields.items()},
        "owner": serializers.JSONField(),
        "raw_answers": serializers.JSONField(help_text="Réponses brutes du fidèle."),
        "revisions": serializers.JSONField(help_text="Historique des modifications (séance d'accompagnement comprise)."),
        "accompaniments": serializers.JSONField(help_text="Accompagnateurs « aide à la rédaction » (nom, qualité, proche)."),
        "similar_plans": serializers.JSONField(),
        "study": serializers.JSONField(help_text="Recevabilité, grille, modèle financier, tranches, fiche-projet (section 8.5)."),
    },
)

Definition = doc_serializer(
    "BusinessPlanDefinition",
    {
        "language": serializers.CharField(),
        "languages": serializers.ListField(child=serializers.CharField()),
        "assistant_texts": serializers.JSONField(help_text="Textes du document de conception, par clé."),
        "questionnaire": serializers.JSONField(help_text="Huit étapes, questions, aides et exemples, contrôles, « Alimente »."),
        "catalogue": serializers.JSONField(help_text="27 métiers en 7 familles et « Autre activité »."),
        "parameters": serializers.JSONField(help_text="Bornes du montant, taux du jour, seuils (pour le calcul instantané)."),
        "rewording_enabled": serializers.BooleanField(),
    },
)

Parameter = doc_serializer(
    "BusinessPlanParameter",
    {
        "key": serializers.CharField(),
        "label": serializers.CharField(),
        "kind": serializers.ChoiceField(choices=["decimal", "list", "bool"]),
        "value": serializers.JSONField(),
        "default": serializers.JSONField(),
        "is_default": serializers.BooleanField(),
        "note": serializers.CharField(),
        "updated_at": serializers.DateTimeField(allow_null=True),
    },
)

MetierItem = doc_serializer(
    "BusinessPlanMetier",
    {
        "code": serializers.CharField(),
        "family": serializers.CharField(),
        "label": serializers.CharField(),
        "equipment": serializers.ListField(child=serializers.CharField()),
        "stock": serializers.ListField(child=serializers.CharField()),
        "monthly_costs": serializers.ListField(child=serializers.CharField()),
        "sale_units": serializers.ListField(child=serializers.CharField()),
        "vigilance": serializers.CharField(),
        "offered_to": serializers.ListField(child=serializers.CharField()),
        "offered_to_text": serializers.CharField(),
        "active": serializers.BooleanField(),
    },
)

Catalogue = doc_serializer("BusinessPlanCatalogue", {"families": serializers.JSONField(), "other": serializers.JSONField()})
