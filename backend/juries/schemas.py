"""Schemas OpenAPI des routes /suivi-jurys et /jurys (documentation uniquement, jamais utilises pour rendre)."""

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.openapi import doc_serializer
from juries.indicators import INDICATOR_CODES
from juries.models import CertificationStatus, College, DecisionOutcome, SessionKind, SessionMode, SessionStatus


def choice(values, **kwargs) -> serializers.ChoiceField:
    """
    Choix documente par un motif (`^(A|B)$`) plutot qu'une enumeration : le post-traitement de
    drf-spectacular nommerait chaque enumeration d'apres le champ (`status`, `kind`, `outcome`...) et
    entrerait en collision avec les autres modules du contrat. La validation reste celle d'un ChoiceField.
    """
    values = list(values)
    schema = {"type": "string", "pattern": "^(" + "|".join(values) + ")$", "example": values[0]}
    field_class = extend_schema_field(schema)(type("JuryChoiceField", (serializers.ChoiceField,), {}))
    return field_class(choices=values, **kwargs)


TAG = "Organisation des jurys"
TAG_MEMBER = "Espace des membres de jury"
TAG_ME = "Suivi-evaluation consolide"

ACCESS = ["OK", "ACKNOWLEDGEMENT_REQUIRED", "CONFIDENTIALITY_REQUIRED", "COI_DECLARATION_REQUIRED", "RECUSED"]

Criterion = doc_serializer(
    "JuryCriterion", {"code": serializers.CharField(), "label": serializers.CharField(), "max": serializers.IntegerField()}
)
Grid = doc_serializer(
    "JuryGrid",
    {
        "id": serializers.UUIDField(),
        "kind": choice(SessionKind.values),
        "version": serializers.IntegerField(),
        "criteria": Criterion(many=True),
        "note": serializers.CharField(),
        "is_active": serializers.BooleanField(),
        "created_at": serializers.DateTimeField(),
    },
)
GridRef = doc_serializer("JuryGridRef", {"version": serializers.IntegerField(), "criteria": Criterion(many=True)})


def _session() -> dict:
    return {
        "id": serializers.UUIDField(),
        "reference": serializers.CharField(),
        "kind": choice(SessionKind.values),
        "kind_label": serializers.CharField(),
        "title": serializers.CharField(),
        "scheduled_at": serializers.DateTimeField(),
        "ends_at": serializers.DateTimeField(allow_null=True),
        "mode": choice(SessionMode.values),
        "mode_label": serializers.CharField(),
        "place": serializers.CharField(),
        "video_link": serializers.CharField(),
        "status": choice(SessionStatus.values),
        "status_label": serializers.CharField(),
    }


SessionItem = doc_serializer(
    "JurySessionItem",
    {
        **_session(),
        "members_count": serializers.IntegerField(),
        "dossiers_count": serializers.IntegerField(),
        "composition_complete": serializers.BooleanField(),
    },
)
CollegeCount = doc_serializer(
    "JuryCollegeCount",
    {
        "college": choice(College.values),
        "label": serializers.CharField(),
        "required": serializers.IntegerField(),
        "present": serializers.IntegerField(),
    },
)
Composition = doc_serializer(
    "JuryComposition",
    {
        "complete": serializers.BooleanField(),
        "colleges": CollegeCount(many=True),
        "voting_members": serializers.IntegerField(),
        "min_voting_members": serializers.IntegerField(),
        "missing": CollegeCount(many=True),
        "issues": serializers.ListField(child=serializers.CharField()),
    },
)
ConvocationState = doc_serializer(
    "JuryConvocationState",
    {
        "number": serializers.IntegerField(),
        "sent_at": serializers.DateTimeField(),
        "acknowledged_at": serializers.DateTimeField(allow_null=True),
    },
)
CoiState = doc_serializer(
    "JuryCoiState",
    {
        "complete": serializers.BooleanField(),
        "declared_at": serializers.DateTimeField(allow_null=True),
        "conflict_dossier_ids": serializers.ListField(child=serializers.UUIDField()),
        "uncovered_dossier_ids": serializers.ListField(child=serializers.UUIDField()),
    },
)


def _state() -> dict:
    return {
        "convocation": ConvocationState(allow_null=True),
        "confidentiality_at": serializers.DateTimeField(allow_null=True),
        "coi": CoiState(),
    }


Person = doc_serializer(
    "JuryPerson", {"id": serializers.UUIDField(), "full_name": serializers.CharField(), "email": serializers.EmailField(required=False)}
)
MemberRow = doc_serializer(
    "JuryMember",
    {
        "id": serializers.UUIDField(),
        "user": Person(),
        "college": choice(College.values),
        "college_label": serializers.CharField(),
        "has_vote": serializers.BooleanField(),
        "organisation": serializers.CharField(),
        "is_president": serializers.BooleanField(),
        "withdrawn_at": serializers.DateTimeField(allow_null=True),
        "withdrawn_reason": serializers.CharField(),
        "signed_at": serializers.DateTimeField(allow_null=True),
        **_state(),
    },
)
ScoreItem = doc_serializer("JuryScoreItem", {"criterion": serializers.CharField(), "value": serializers.IntegerField()})
Recusal = doc_serializer(
    "JuryRecusal", {"member_id": serializers.UUIDField(), "member_name": serializers.CharField(), "reason": serializers.CharField()}
)
EvaluationRow = doc_serializer(
    "JuryEvaluation",
    {
        "member_id": serializers.UUIDField(),
        "member_name": serializers.CharField(),
        "total": serializers.CharField(help_text="Note sur 20 (decimal en chaine)."),
        "comment": serializers.CharField(),
        "scores": ScoreItem(many=True),
        "counted": serializers.BooleanField(help_text="Faux si le membre est retire du dossier ou sans voix deliberative."),
        "created_at": serializers.DateTimeField(),
    },
)
Stats = doc_serializer(
    "JuryDossierStats",
    {
        "eligible_voters": serializers.IntegerField(),
        "evaluations": serializers.IntegerField(),
        "excluded_evaluations": serializers.IntegerField(),
        "quorum": serializers.IntegerField(),
        "average": serializers.CharField(allow_null=True),
    },
)
DecisionRow = doc_serializer(
    "JuryDecision",
    {
        "id": serializers.UUIDField(),
        "outcome": choice(DecisionOutcome.values),
        "outcome_label": serializers.CharField(),
        "average": serializers.CharField(allow_null=True),
        "evaluations_count": serializers.IntegerField(),
        "votes_for": serializers.IntegerField(allow_null=True),
        "votes_against": serializers.IntegerField(allow_null=True),
        "abstentions": serializers.IntegerField(allow_null=True),
        "motivation": serializers.CharField(),
        "created_at": serializers.DateTimeField(),
    },
)
DossierRow = doc_serializer(
    "JurySessionDossier",
    {
        "id": serializers.UUIDField(),
        "order": serializers.IntegerField(),
        "title": serializers.CharField(),
        "candidate_name": serializers.CharField(),
        "summary": serializers.CharField(),
        "follow_up_id": serializers.UUIDField(allow_null=True),
        "application_id": serializers.UUIDField(allow_null=True),
        "participant_id": serializers.UUIDField(allow_null=True),
        "has_document": serializers.BooleanField(),
        "recusals": Recusal(many=True),
        "evaluations": EvaluationRow(many=True),
        "stats": Stats(),
        "decision": DecisionRow(allow_null=True),
    },
)
Signature = doc_serializer(
    "JuryMinutesSignature",
    {
        "member_id": serializers.UUIDField(),
        "signer_name": serializers.CharField(),
        "signed_hash": serializers.CharField(),
        "signed_at": serializers.DateTimeField(),
    },
)
Signer = doc_serializer(
    "JuryMinutesSigner", {"member_id": serializers.UUIDField(), "full_name": serializers.CharField(), "signed": serializers.BooleanField()}
)
MinutesDoc = doc_serializer(
    "JuryMinutes",
    {
        "id": serializers.UUIDField(),
        "number": serializers.CharField(),
        "content_hash": serializers.CharField(help_text="SHA-256 du contenu canonique (JSON trie)."),
        "content": serializers.JSONField(help_text="Contenu fige du proces-verbal (cles en francais, non converties)."),
        "prepared_by": Person(),
        "created_at": serializers.DateTimeField(),
        "signatures": Signature(many=True),
        "required_signers": Signer(many=True),
        "complete": serializers.BooleanField(),
        "is_preparer": serializers.BooleanField(),
    },
)
CertificationEvent = doc_serializer(
    "JuryCertificationEvent",
    {
        "status": choice(CertificationStatus.values),
        "status_label": serializers.CharField(),
        "comment": serializers.CharField(),
        "actor": serializers.CharField(),
        "created_at": serializers.DateTimeField(),
    },
)
CertificationDoc = doc_serializer(
    "JuryCertification",
    {
        "id": serializers.UUIDField(),
        "firm": serializers.CharField(),
        "status": choice(CertificationStatus.values),
        "status_label": serializers.CharField(),
        "due_date": serializers.DateField(),
        "overdue": serializers.BooleanField(),
        "transmitted_at": serializers.DateTimeField(allow_null=True),
        "certified_at": serializers.DateTimeField(allow_null=True),
        "comment": serializers.CharField(),
        "has_report": serializers.BooleanField(),
        "events": CertificationEvent(many=True),
    },
)
Choice = doc_serializer("JuryChoice", {"value": serializers.CharField(), "label": serializers.CharField()})
SessionDetail = doc_serializer(
    "JurySessionDetail",
    {
        **_session(),
        "members_count": serializers.IntegerField(),
        "dossiers_count": serializers.IntegerField(),
        "composition_complete": serializers.BooleanField(),
        "notes": serializers.CharField(),
        "cancelled_reason": serializers.CharField(),
        "published_at": serializers.DateTimeField(allow_null=True),
        "created_at": serializers.DateTimeField(),
        "grid": Grid(),
        "outcomes": Choice(many=True),
        "composition": Composition(),
        "members": MemberRow(many=True),
        "dossiers": DossierRow(many=True),
        "minutes": MinutesDoc(allow_null=True),
        "certification": CertificationDoc(allow_null=True),
        "alerts": serializers.ListField(child=serializers.CharField()),
    },
)
Alert = doc_serializer(
    "JuryAlert",
    {
        "session_id": serializers.UUIDField(),
        "reference": serializers.CharField(),
        "title": serializers.CharField(),
        "message": serializers.CharField(),
    },
)
Overview = doc_serializer(
    "JuryOverview",
    {
        "sessions": SessionItem(many=True),
        "upcoming": SessionItem(many=True),
        "alerts": Alert(many=True),
        "counts": serializers.DictField(child=serializers.IntegerField(), help_text="Nombre de sessions par statut."),
    },
)
Candidate = doc_serializer(
    "JuryMemberCandidate",
    {
        "id": serializers.UUIDField(),
        "full_name": serializers.CharField(),
        "email": serializers.EmailField(),
        "roles": serializers.ListField(child=serializers.CharField()),
        "suggested_college": choice(College.values, allow_null=True),
    },
)
Available = doc_serializer(
    "JuryAvailableDossier",
    {
        "id": serializers.UUIDField(),
        "type": choice(["FOLLOW_UP", "APPLICATION"]),
        "title": serializers.CharField(),
        "candidate_name": serializers.CharField(),
        "guichet": serializers.CharField(),
    },
)
Count = doc_serializer("JuryCount", {"sent": serializers.IntegerField()})

# --- Espace membre --------------------------------------------------------------------------------------------------

Me = doc_serializer(
    "JuryMe",
    {
        "member_id": serializers.UUIDField(),
        "college": choice(College.values),
        "college_label": serializers.CharField(),
        "has_vote": serializers.BooleanField(),
        "is_president": serializers.BooleanField(),
        **_state(),
    },
)
PublicMember = doc_serializer(
    "JuryPublicMember",
    {
        "full_name": serializers.CharField(),
        "college": choice(College.values),
        "college_label": serializers.CharField(),
        "has_vote": serializers.BooleanField(),
        "is_president": serializers.BooleanField(),
    },
)
MyEvaluation = doc_serializer(
    "JuryMyEvaluation",
    {
        "total": serializers.CharField(),
        "comment": serializers.CharField(),
        "scores": ScoreItem(many=True),
        "created_at": serializers.DateTimeField(),
    },
)
MemberDossierItem = doc_serializer(
    "JuryMemberDossierItem",
    {
        "id": serializers.UUIDField(),
        "title": serializers.CharField(),
        "candidate_name": serializers.CharField(),
        "access": choice(ACCESS),
        "decided": serializers.BooleanField(),
        "my_evaluation": MyEvaluation(allow_null=True),
    },
)
PublicSignature = doc_serializer("JuryPublicSignature", {"signer_name": serializers.CharField(), "signed_at": serializers.DateTimeField()})
MemberMinutes = doc_serializer(
    "JuryMemberMinutes",
    {
        "number": serializers.CharField(),
        "content_hash": serializers.CharField(),
        "content": serializers.JSONField(),
        "created_at": serializers.DateTimeField(),
        "signatures": PublicSignature(many=True),
        "my_signature_at": serializers.DateTimeField(allow_null=True),
        "is_preparer": serializers.BooleanField(),
        "can_sign": serializers.BooleanField(),
        "complete": serializers.BooleanField(),
    },
)
MemberSession = doc_serializer(
    "JuryMemberSession",
    {
        **_session(),
        "video_link": serializers.CharField(help_text="Vide tant que la convocation n'est pas accusee."),
        "cancelled_reason": serializers.CharField(),
        "me": Me(),
        "confidentiality_text": serializers.CharField(),
        "confidentiality_version": serializers.CharField(),
        "confidentiality_hash": serializers.CharField(),
        "composition": PublicMember(many=True),
        "dossiers_count": serializers.IntegerField(),
        "dossiers": MemberDossierItem(many=True, help_text="Vide tant que l'engagement de confidentialite n'est pas signe."),
        "grid": GridRef(),
        "minutes": MemberMinutes(allow_null=True),
    },
)
MemberDossier = doc_serializer(
    "JuryMemberDossier",
    {
        "id": serializers.UUIDField(),
        "session_id": serializers.UUIDField(),
        "session_title": serializers.CharField(),
        "session_status": choice(SessionStatus.values),
        "title": serializers.CharField(),
        "candidate_name": serializers.CharField(),
        "summary": serializers.CharField(),
        "details": serializers.DictField(child=serializers.CharField(), help_text="Guichet, objectif du projet ou motivation."),
        "has_document": serializers.BooleanField(),
        "grid": GridRef(),
        "can_score": serializers.BooleanField(),
        "my_evaluation": MyEvaluation(allow_null=True),
    },
)

# --- Suivi-evaluation -------------------------------------------------------------------------------------------------

Indicator = doc_serializer(
    "MeIndicator",
    {
        "code": choice(sorted(INDICATOR_CODES)),
        "label": serializers.CharField(),
        "dispositif": serializers.CharField(),
        "dispositif_label": serializers.CharField(),
        "available": serializers.BooleanField(),
        "value": serializers.IntegerField(allow_null=True),
        "target": serializers.CharField(allow_null=True),
        "target_note": serializers.CharField(),
        "rate": serializers.FloatField(allow_null=True, help_text="Valeur rapportee a la cible (1 = cible atteinte)."),
    },
)
Money = doc_serializer("MeMoney", {"currency": serializers.CharField(), "amount": serializers.CharField()})
Cost = doc_serializer(
    "MeCost",
    {
        "label": serializers.CharField(),
        "results": serializers.IntegerField(),
        "currency": serializers.CharField(),
        "amount": serializers.CharField(allow_null=True),
    },
)
CostRow = doc_serializer(
    "MeCostPerResult",
    {
        "dispositif": serializers.CharField(),
        "label": serializers.CharField(),
        "available": serializers.BooleanField(),
        "message": serializers.CharField(required=False, help_text="« Données financières non encore disponibles »."),
        "spending": Money(many=True),
        "costs": Cost(many=True),
    },
)
Report = doc_serializer(
    "MeActivityReport",
    {
        "id": serializers.UUIDField(),
        "title": serializers.CharField(),
        "period_start": serializers.DateField(),
        "period_end": serializers.DateField(),
        "file_hash": serializers.CharField(help_text="SHA-256 du PDF."),
        "data_hash": serializers.CharField(help_text="SHA-256 des donnees figees."),
        "generated_by": serializers.CharField(),
        "created_at": serializers.DateTimeField(),
    },
)
Framework = doc_serializer(
    "MeResultsFramework",
    {
        "period": serializers.CharField(),
        "computed_at": serializers.DateTimeField(),
        "indicators": Indicator(many=True),
        "pme_available": serializers.BooleanField(),
        "pme_message": serializers.CharField(),
        "memoire": serializers.JSONField(help_text="Projets par etape, taux de retard, bourses (followup.indicators)."),
        "pme": serializers.JSONField(allow_null=True, help_text="Detail du Parcours MPME, absent s'il n'est pas disponible."),
        "bootcamp": serializers.DictField(child=serializers.IntegerField()),
        "jurys": serializers.DictField(child=serializers.IntegerField()),
        "cost_per_result": CostRow(many=True),
        "reports": Report(many=True),
        "can_configure": serializers.BooleanField(help_text="Vrai avec `me:configure` (modification des cibles)."),
    },
)
Target = doc_serializer(
    "MeTarget",
    {
        "indicator": serializers.CharField(),
        "period": serializers.CharField(),
        "target": serializers.CharField(),
        "note": serializers.CharField(),
    },
)
