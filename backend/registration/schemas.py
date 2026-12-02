"""Schemas de reponse OpenAPI des fiches d'enregistrement (documentation uniquement)."""

from rest_framework import serializers

from core.openapi import doc_serializer
from registration.models import ApplicationType, CandidateStatus, Decision, FicheKind, FicheStatus

TAG_APPLICANT = "Fiches d'enregistrement - Candidat"
TAG_ADMIN = "Fiches d'enregistrement - Administration"

STATUSES = [*FicheStatus.values, "NOT_STARTED"]
# Recevabilite en texte documente : meme jeu de valeurs que d'autres formulaires (enumeration partagee evitee).
DECISION_HELP = "Recevabilité : " + ", ".join(Decision.values) + "."

Condition = doc_serializer(
    "FicheCondition",
    {
        "field": serializers.CharField(help_text="Champ de la fiche (ou `candidate_status`)."),
        "values": serializers.ListField(child=serializers.JSONField(), help_text="Valeurs qui rendent la condition vraie."),
        "negate": serializers.BooleanField(),
    },
    "Condition « Obligatoire si » / « Affiché si ».",
)
FieldOption = doc_serializer(
    "FicheFieldOption",
    {
        "value": serializers.CharField(),
        "label": serializers.CharField(help_text="Libellé exact de la fiche."),
        "precision": serializers.BooleanField(help_text="Case suivie d'une zone libre : réponse `<champ>_precision`."),
        "precision_label": serializers.CharField(allow_null=True),
    },
)
ColumnOption = doc_serializer("FicheColumnOption", {"value": serializers.CharField(), "label": serializers.CharField()})
FieldRow = doc_serializer("FicheFieldRow", {"name": serializers.CharField(), "label": serializers.CharField(), "input": serializers.CharField()})
FieldColumn = doc_serializer(
    "FicheFieldColumn", {"name": serializers.CharField(), "label": serializers.CharField(), "options": ColumnOption(many=True)}
)
FieldDef = doc_serializer(
    "FicheFieldDefinition",
    {
        "name": serializers.CharField(help_text="Clé de la réponse dans `answers` (jamais convertie en camelCase)."),
        "label": serializers.CharField(),
        "type": serializers.ChoiceField(
            choices=["text", "textarea", "date", "email", "phone", "number", "choice", "multi", "checkbox", "matrix", "table"]
        ),
        "required": serializers.BooleanField(),
        "required_if": Condition(allow_null=True),
        "show_if": Condition(allow_null=True),
        "help": serializers.CharField(allow_null=True),
        "options": FieldOption(many=True),
        "rows": FieldRow(many=True),
        "columns": FieldColumn(many=True),
        "row_header": serializers.CharField(allow_null=True),
        "max_length": serializers.IntegerField(allow_null=True),
        "minimum": serializers.IntegerField(allow_null=True),
        "maximum": serializers.IntegerField(allow_null=True),
        "sensitive": serializers.BooleanField(help_text="Donnée bancaire chiffrée au repos."),
        "linked": serializers.BooleanField(help_text="Valeur portée par le compte, le profil, le centre ou le KYU (`linkedAnswers`)."),
        "placeholder": serializers.CharField(allow_null=True),
    },
)
Note = doc_serializer("FicheNote", {"title": serializers.CharField(), "text": serializers.CharField()})
SectionDef = doc_serializer(
    "FicheSectionDefinition",
    {
        "id": serializers.CharField(),
        "title": serializers.CharField(),
        "badge": serializers.CharField(allow_null=True, help_text="« Obligatoire », « Facultatif à ce stade »..."),
        "intro": serializers.CharField(allow_null=True),
        "level": serializers.IntegerField(),
        "show_if": Condition(allow_null=True),
        "notice": serializers.CharField(allow_null=True, help_text="Texte paramétré par l'administration (valeur arrêtée par la direction)."),
        "notes": Note(many=True),
        "fields": FieldDef(many=True),
    },
)
SourceOption = doc_serializer(
    "FicheSourceOption", {"value": serializers.CharField(), "label": serializers.CharField(), "precision": serializers.BooleanField()}
)
DocumentSlotDef = doc_serializer(
    "FicheDocumentSlot",
    {
        "code": serializers.CharField(),
        "label": serializers.CharField(),
        "required": serializers.BooleanField(),
        "required_if": Condition(allow_null=True),
    },
)
Declaration = doc_serializer("FicheDeclaration", {"name": serializers.CharField(), "label": serializers.CharField()})
FicheDefinition = doc_serializer(
    "FicheDefinition",
    {
        "kind": serializers.ChoiceField(choices=FicheKind.values),
        "slug": serializers.CharField(),
        "form_code": serializers.CharField(help_text="FE-GCL-ETUDIANT-2026..."),
        "version": serializers.CharField(),
        "title": serializers.CharField(),
        "subtitle": serializers.CharField(),
        "confidentiality": serializers.CharField(help_text="Encadré « Confidentialité et utilisation des données »."),
        "source_options": SourceOption(many=True),
        "has_application_type": serializers.BooleanField(),
        "sections": SectionDef(many=True),
        "documents_title": serializers.CharField(),
        "documents": DocumentSlotDef(many=True),
        "declarations_title": serializers.CharField(),
        "declarations": Declaration(many=True),
        "declaration_fields": FieldDef(many=True),
        "signature_label": serializers.CharField(),
        "signature_function_label": serializers.CharField(allow_null=True),
    },
    "Définition d'une version de fiche d'enregistrement (sections, champs, pièces, déclarations).",
)

DocumentFile = doc_serializer(
    "FicheDocumentFile",
    {
        "id": serializers.UUIDField(),
        "original_name": serializers.CharField(),
        "mime_type": serializers.CharField(),
        "size_bytes": serializers.IntegerField(),
        "scan_status": serializers.CharField(),
        "created_at": serializers.DateTimeField(),
    },
)
FicheDocument = doc_serializer("FicheDocument", {"id": serializers.UUIDField(), "slot": serializers.CharField(), "document": DocumentFile()})
SlotLabel = doc_serializer("FicheSlotLabel", {"slot": serializers.CharField(), "label": serializers.CharField()})
FieldLabel = doc_serializer("FicheFieldLabel", {"field": serializers.CharField(), "label": serializers.CharField()})
Missing = doc_serializer(
    "FicheMissingItem", {"field": serializers.CharField(), "label": serializers.CharField(), "section": serializers.CharField()}
)
PublicDecision = doc_serializer(
    "FichePublicDecision",
    {
        "decision": serializers.CharField(help_text=DECISION_HELP),
        "label": serializers.CharField(),
        "decided_at": serializers.DateTimeField(allow_null=True),
        "message": serializers.CharField(allow_null=True, help_text="Message de l'administration au candidat."),
    },
)
Parcours = doc_serializer(
    "FicheParcoursItem", {"field": serializers.CharField(), "label": serializers.CharField(), "value": serializers.CharField()}
)

_FICHE_FIELDS = {
    "id": serializers.UUIDField(allow_null=True, help_text="Nul tant que la fiche n'est pas commencée."),
    "kind": serializers.ChoiceField(choices=FicheKind.values),
    "form_code": serializers.CharField(),
    "schema_version": serializers.CharField(),
    "reference": serializers.CharField(allow_null=True, help_text="N° de dossier, attribué à la soumission (FE-ETU-2026-000123)."),
    "status": serializers.ChoiceField(choices=STATUSES),
    "status_label": serializers.CharField(),
    "candidate_status": serializers.ChoiceField(choices=CandidateStatus.values, allow_null=True),
    "source": serializers.CharField(allow_null=True),
    "source_precision": serializers.CharField(allow_null=True),
    "application_type": serializers.ChoiceField(choices=ApplicationType.values),
    "previous_reference": serializers.CharField(allow_null=True),
    "signatory_name": serializers.CharField(),
    "signatory_function": serializers.CharField(),
    "answers": serializers.JSONField(help_text="Réponses (clés de la définition, jamais converties en camelCase)."),
    "linked_answers": serializers.JSONField(help_text="Valeurs portées par le compte, le profil, le centre ou le KYU."),
    "readonly_fields": serializers.ListField(child=serializers.CharField()),
    "linked_origins": FieldLabel(many=True),
    "kyu_reference": serializers.CharField(allow_null=True),
    "documents": FicheDocument(many=True),
    "reused_documents": SlotLabel(many=True),
    "progress": serializers.IntegerField(),
    "missing": Missing(many=True),
    "editable": serializers.BooleanField(),
    "can_resubmit": serializers.BooleanField(),
    "submitted_at": serializers.DateTimeField(allow_null=True),
    "decision": PublicDecision(allow_null=True),
    "parcours": Parcours(many=True),
    "created_at": serializers.DateTimeField(allow_null=True),
    "updated_at": serializers.DateTimeField(allow_null=True),
}
FicheState = doc_serializer("RegistrationFicheState", dict(_FICHE_FIELDS), "Fiche d'enregistrement du candidat.")
MyFiche = doc_serializer(
    "MyRegistrationFiche", {"definition": FicheDefinition(), "fiche": FicheState()}, "Définition de la fiche et état de la fiche du candidat."
)
OverviewItem = doc_serializer(
    "RegistrationFicheOverviewItem",
    {
        "kind": serializers.ChoiceField(choices=FicheKind.values),
        "slug": serializers.CharField(),
        "form_code": serializers.CharField(),
        "title": serializers.CharField(),
        "status": serializers.ChoiceField(choices=STATUSES),
        "reference": serializers.CharField(allow_null=True),
        "progress": serializers.IntegerField(),
        "href": serializers.CharField(allow_null=True),
    },
)

AdminListItem = doc_serializer(
    "AdminRegistrationFicheItem",
    {
        "id": serializers.UUIDField(),
        "kind": serializers.ChoiceField(choices=FicheKind.values),
        "form_code": serializers.CharField(),
        "reference": serializers.CharField(allow_null=True),
        "status": serializers.ChoiceField(choices=FicheStatus.values),
        "status_label": serializers.CharField(),
        "display_name": serializers.CharField(),
        "email": serializers.CharField(),
        "candidate_status": serializers.ChoiceField(choices=CandidateStatus.values, allow_null=True),
        "domain_label": serializers.CharField(allow_null=True),
        "application_type": serializers.ChoiceField(choices=ApplicationType.values),
        "progress": serializers.IntegerField(),
        "documents_count": serializers.IntegerField(),
        "submitted_at": serializers.DateTimeField(allow_null=True),
        "decided_at": serializers.DateTimeField(allow_null=True),
    },
)
ReviewState = doc_serializer(
    "RegistrationReviewState",
    {
        "decision": serializers.CharField(allow_null=True, help_text=DECISION_HELP),
        "review_answers": serializers.JSONField(help_text="Champs du Cadre réservé à GCL propres à la fiche."),
        "follow_up": serializers.CharField(help_text="« Suite donnée » (interne)."),
        "applicant_message": serializers.CharField(),
        "decided_at": serializers.DateTimeField(allow_null=True),
        "decided_by": serializers.CharField(allow_null=True),
    },
)
HistoryItem = doc_serializer(
    "RegistrationReviewHistoryItem",
    {
        "id": serializers.UUIDField(),
        "decision": serializers.CharField(help_text=DECISION_HELP),
        "decision_label": serializers.CharField(),
        "reviewer": serializers.CharField(allow_null=True),
        "follow_up": serializers.CharField(),
        "applicant_message": serializers.CharField(),
        "notified": serializers.BooleanField(),
        "created_at": serializers.DateTimeField(),
    },
)
AdminUser = doc_serializer(
    "AdminRegistrationFicheUser",
    {
        "id": serializers.UUIDField(),
        "full_name": serializers.CharField(),
        "email": serializers.CharField(),
        "roles": serializers.ListField(child=serializers.CharField()),
    },
)
AdminFiche = doc_serializer(
    "AdminRegistrationFicheState",
    {
        **_FICHE_FIELDS,
        "user": AdminUser(),
        "review": ReviewState(),
        "history": HistoryItem(many=True),
        "previous_fiche_id": serializers.UUIDField(allow_null=True),
    },
)
DecisionOption = doc_serializer("RegistrationDecisionOption", {"value": serializers.CharField(), "label": serializers.CharField()})
ReviewDefinition = doc_serializer(
    "RegistrationReviewDefinition",
    {"decisions": DecisionOption(many=True), "fields": FieldDef(many=True), "source_options": SourceOption(many=True)},
    "Champs du « Cadre réservé à GCL (usage interne) » de la fiche.",
)
AdminDetail = doc_serializer(
    "AdminRegistrationFicheDetail",
    {"definition": FicheDefinition(), "review_definition": ReviewDefinition(), "fiche": AdminFiche()},
)
ParameterItem = doc_serializer(
    "RegistrationParameterItem",
    {
        "key": serializers.CharField(),
        "label": serializers.CharField(),
        "value": serializers.CharField(),
        "default": serializers.CharField(),
        "is_default": serializers.BooleanField(help_text="Vrai : valeur par défaut, à confirmer par la direction."),
        "note": serializers.CharField(),
    },
)
