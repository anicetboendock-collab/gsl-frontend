"""Schemas OpenAPI des routes /suivi-pme (documentation uniquement, jamais utilises pour rendre)."""

from rest_framework import serializers

from core.openapi import doc_serializer
from pme_followup.models import (
    ActionArea,
    ActionStatus,
    AlertKind,
    ClosableStep,
    ClosureOutcome,
    DecisionOutcome,
    DossierStatus,
    ReferralStatus,
    Step,
    TrainingStatus,
)

TAG = "Suivi-évaluation du Parcours MPME"

S = serializers
STEP_CODES = Step.values

File = doc_serializer(
    "PmeFollowupFile",
    {
        "id": S.UUIDField(),
        "file_name": S.CharField(),
        "size_bytes": S.IntegerField(),
        "href": S.CharField(help_text="Telechargement journalise (GET /suivi-pme/documents/{id}/fichier)."),
    },
)
StepRef = doc_serializer("PmeFollowupStepRef", {"code": S.ChoiceField(choices=STEP_CODES), "label": S.CharField()})
Entity = doc_serializer(
    "PmeFollowupEntity",
    {
        "id": S.UUIDField(),
        "name": S.CharField(),
        "sector": S.CharField(allow_null=True),
        "territory": S.CharField(allow_null=True),
        "rccm": S.CharField(allow_null=True, required=False, help_text="Fiche uniquement."),
        "nif": S.CharField(allow_null=True, required=False, help_text="Fiche uniquement."),
        "arsp_number": S.CharField(allow_null=True, required=False, help_text="Fiche uniquement."),
    },
)
Attestation = doc_serializer(
    "PmeFollowupAttestation",
    {
        "id": S.UUIDField(),
        "number": S.CharField(),
        "issued_at": S.DateTimeField(),
        "valid_until": S.DateField(allow_null=True),
        "status": S.ChoiceField(choices=["VALID", "EXPIRED", "REVOKED"]),
        "status_label": S.CharField(),
        "days_left": S.IntegerField(allow_null=True, help_text="Jours restants avant l'echeance (negatif : expiree)."),
    },
)
Alert = doc_serializer(
    "PmeFollowupAlert",
    {
        "kind": S.ChoiceField(choices=AlertKind.values),
        "label": S.CharField(),
        "message": S.CharField(),
        "due_date": S.DateField(allow_null=True),
    },
)
Upgrade = doc_serializer(
    "PmeFollowupUpgradeCounts",
    {"total": S.IntegerField(), "done": S.IntegerField(), "remaining": S.IntegerField(), "overdue": S.IntegerField()},
)

_ITEM = {
    "id": S.UUIDField(help_text="Identifiant du parcours."),
    "entity": Entity(),
    "step": StepRef(help_text="Etape atteinte (la plus avancee dont la date est connue)."),
    "next_step": StepRef(allow_null=True),
    "classification": S.CharField(allow_null=True, help_text="Classe du dernier diagnostic IVP-MPME valide (A, B, C, D, DISQUALIFIE)."),
    "classification_label": S.CharField(allow_null=True),
    "score": S.CharField(allow_null=True),
    "diagnostics_count": S.IntegerField(),
    "attestation": Attestation(allow_null=True),
    "upgrade": Upgrade(),
    "alerts": Alert(many=True),
    "registered_at": S.DateTimeField(),
    "last_activity_at": S.DateTimeField(),
}
JourneyItem = doc_serializer("PmeFollowupJourneyItem", _ITEM, "MPME suivie dans une liste.")

Manager = doc_serializer(
    "PmeFollowupManager",
    {"full_name": S.CharField(), "email": S.EmailField(), "phone": S.CharField(allow_null=True)},
    "Dirigeant de la MPME : present seulement pour `pme-followup:manage`.",
)
Diagnostic = doc_serializer(
    "PmeFollowupDiagnostic",
    {
        "id": S.UUIDField(),
        "period": S.CharField(),
        "score": S.CharField(allow_null=True),
        "classification": S.CharField(),
        "classification_label": S.CharField(),
        "validated_at": S.DateTimeField(allow_null=True),
    },
)
Closure = doc_serializer(
    "PmeFollowupClosure",
    {
        "id": S.UUIDField(),
        "step": S.ChoiceField(choices=ClosableStep.values),
        "outcome": S.ChoiceField(choices=ClosureOutcome.values),
        "outcome_label": S.CharField(),
        "motivation": S.CharField(),
        "validated_by": S.CharField(),
        "created_at": S.DateTimeField(),
        "piece_ids": S.ListField(child=S.UUIDField()),
    },
)
StepRow = doc_serializer(
    "PmeFollowupStep",
    {
        "code": S.ChoiceField(choices=STEP_CODES),
        "label": S.CharField(),
        "completed_at": S.CharField(allow_null=True, help_text="Date ou date-heure de franchissement."),
        "closable": S.BooleanField(help_text="Cloture validee sur pieces (diagnostic, mise a niveau, formation)."),
        "pieces_count": S.IntegerField(required=False),
        "can_validate": S.BooleanField(required=False, help_text="Faux si l'appelant a televerse une piece de l'etape."),
        "last_closure": Closure(allow_null=True, required=False),
    },
)
Piece = doc_serializer(
    "PmeFollowupPiece",
    {
        "id": S.UUIDField(),
        "step": S.ChoiceField(choices=ClosableStep.values),
        "note": S.CharField(allow_null=True),
        "file": File(),
        "deposited_by": S.CharField(),
        "deposited_at": S.DateTimeField(),
        "uploaded_by_pme": S.BooleanField(help_text="Fichier televerse par la MPME elle-meme."),
        "mine": S.BooleanField(help_text="Piece televersee par l'appelant (il ne peut pas valider l'etape)."),
    },
)
Action = doc_serializer(
    "PmeFollowupAction",
    {
        "id": S.UUIDField(),
        "order": S.IntegerField(),
        "title": S.CharField(),
        "area": S.ChoiceField(choices=ActionArea.values),
        "area_label": S.CharField(),
        "due_date": S.DateField(),
        "status": S.ChoiceField(choices=ActionStatus.values),
        "status_label": S.CharField(),
        "done_on": S.DateField(allow_null=True),
        "note": S.CharField(allow_null=True),
        "proof": File(allow_null=True),
        "is_late": S.BooleanField(),
    },
)
Plan = doc_serializer(
    "PmeFollowupPlan",
    {
        "id": S.UUIDField(),
        "summary": S.CharField(allow_null=True),
        "target_class": S.CharField(allow_null=True),
        "established_on": S.DateField(),
        "actions": Action(many=True),
    },
)
Training = doc_serializer(
    "PmeFollowupTraining",
    {
        "id": S.UUIDField(),
        "title": S.CharField(),
        "provider": S.CharField(allow_null=True),
        "start_date": S.DateField(),
        "end_date": S.DateField(allow_null=True),
        "hours": S.IntegerField(allow_null=True),
        "status": S.ChoiceField(choices=TrainingStatus.values),
        "status_label": S.CharField(),
        "certificate": File(allow_null=True),
    },
)
Review = doc_serializer(
    "PmeFollowupAnnualReview",
    {
        "id": S.UUIDField(),
        "year": S.IntegerField(),
        "review_date": S.DateField(),
        "summary": S.CharField(),
        "recommendations": S.CharField(allow_null=True),
        "reviewed_by": S.CharField(allow_null=True),
    },
)
Referral = doc_serializer(
    "PmeFollowupReferral",
    {
        "id": S.UUIDField(),
        "principal_name": S.CharField(),
        "referred_on": S.DateField(),
        "status": S.ChoiceField(choices=ReferralStatus.values),
        "status_label": S.CharField(),
        "note": S.CharField(allow_null=True),
    },
)
Contract = doc_serializer(
    "PmeFollowupContract",
    {
        "id": S.UUIDField(),
        "title": S.CharField(),
        "principal_name": S.CharField(),
        "signed_on": S.DateField(),
        "amount": S.CharField(allow_null=True),
        "currency": S.CharField(allow_null=True),
        "proof": File(allow_null=True),
    },
)
Jobs = doc_serializer("PmeFollowupJobs", {"year": S.IntegerField(), "jobs_count": S.IntegerField(), "note": S.CharField(allow_null=True)})
DossierPiece = doc_serializer(
    "PmeFollowupDossierPiece",
    {
        "id": S.UUIDField(),
        "note": S.CharField(allow_null=True),
        "file": File(),
        "deposited_by": S.CharField(),
        "deposited_at": S.DateTimeField(),
    },
)
Decision = doc_serializer(
    "PmeFollowupDecision",
    {
        "outcome": S.ChoiceField(choices=DecisionOutcome.values),
        "motivation": S.CharField(),
        "decided_by": S.CharField(),
        "created_at": S.DateTimeField(),
    },
)
DossierJourney = doc_serializer("PmeFollowupDossierJourney", {"id": S.UUIDField(), "entity_name": S.CharField()})
Dossier = doc_serializer(
    "PmeFollowupDossier",
    {
        "id": S.UUIDField(),
        "status": S.ChoiceField(choices=DossierStatus.values),
        "status_label": S.CharField(),
        "summary": S.CharField(allow_null=True),
        "classification": S.CharField(allow_null=True),
        "score": S.CharField(allow_null=True),
        "is_renewal": S.BooleanField(),
        "prepared_by": S.CharField(),
        "created_at": S.DateTimeField(),
        "submitted_by": S.CharField(allow_null=True),
        "submitted_at": S.DateTimeField(allow_null=True),
        "decided_at": S.DateTimeField(allow_null=True),
        "decision": Decision(allow_null=True),
        "valid_until": S.DateField(allow_null=True),
        "official_document_number": S.CharField(allow_null=True),
        "pieces": DossierPiece(many=True),
        "can_decide": S.BooleanField(help_text="`pme-followup:decide` et ni preparateur, ni soumetteur, ni deposant d'une piece."),
        "can_submit": S.BooleanField(),
        "journey": DossierJourney(required=False, help_text="Liste des dossiers uniquement."),
    },
    "Dossier d'Attestation GCL.",
)
PmePiece = doc_serializer(
    "PmeFollowupPmePiece",
    {"code": S.CharField(), "label": S.CharField(), "status": S.CharField(), "file": File(), "submitted_at": S.DateTimeField()},
)
OfficialDoc = doc_serializer(
    "PmeFollowupOfficialDocument",
    {
        "id": S.UUIDField(),
        "kind": S.CharField(),
        "label": S.CharField(),
        "number": S.CharField(),
        "issued_at": S.DateTimeField(),
        "valid_until": S.DateField(allow_null=True),
        "status": S.CharField(),
    },
)
Documents = doc_serializer(
    "PmeFollowupDocuments",
    {"pme_pieces": PmePiece(many=True, help_text="Dernier depot de chaque piece du profil MPME."), "official": OfficialDoc(many=True)},
)
Event = doc_serializer(
    "PmeFollowupEvent",
    {
        "id": S.UUIDField(),
        "kind": S.CharField(),
        "summary": S.CharField(),
        "actor": S.CharField(allow_null=True),
        "created_at": S.DateTimeField(),
    },
)
Viewer = doc_serializer("PmeFollowupViewer", {"can_manage": S.BooleanField(), "can_decide": S.BooleanField()})

JourneyDetail = doc_serializer(
    "PmeFollowupJourneyDetail",
    {
        **_ITEM,
        "manager": Manager(required=False),
        "diagnostics": Diagnostic(many=True),
        "steps": StepRow(many=True),
        "pieces": Piece(many=True),
        "closures": Closure(many=True),
        "plan": Plan(allow_null=True),
        "trainings": Training(many=True),
        "annual_reviews": Review(many=True),
        "referrals": Referral(many=True),
        "contracts": Contract(many=True),
        "jobs": Jobs(many=True),
        "attestation_dossiers": Dossier(many=True),
        "documents": Documents(),
        "events": Event(many=True, help_text="Historique horodate (200 dernieres lignes)."),
        "viewer": Viewer(),
    },
    "Fiche d'une MPME suivie.",
)

CountByStep = doc_serializer(
    "PmeFollowupStepCount", {"step": S.ChoiceField(choices=STEP_CODES), "label": S.CharField(), "count": S.IntegerField()}
)
CountByClass = doc_serializer("PmeFollowupClassCount", {"class": S.ChoiceField(choices=["A", "B", "C", "D"]), "count": S.IntegerField()})
Delay = doc_serializer(
    "PmeFollowupStepDelay",
    {
        "step": S.ChoiceField(choices=STEP_CODES),
        "label": S.CharField(),
        "average_days": S.FloatField(allow_null=True),
        "count": S.IntegerField(),
    },
)
MoneyTotal = doc_serializer("PmeFollowupMoneyTotal", {"currency": S.CharField(), "total": S.CharField()})
CostAmount = doc_serializer(
    "PmeFollowupCostAmount", {"currency": S.CharField(), "total": S.CharField(), "per_pme": S.CharField(allow_null=True)}
)
Cost = doc_serializer(
    "PmeFollowupCost",
    {
        "available": S.BooleanField(),
        "message": S.CharField(required=False, help_text="Absent si les donnees financieres sont disponibles."),
        "accompanied": S.IntegerField(required=False),
        "amounts": CostAmount(many=True, required=False),
    },
    "Cout moyen d'accompagnement par MPME (depenses du dispositif Parcours MPME, Partie E).",
)
Facet = doc_serializer("PmeFollowupFacet", {"value": S.CharField(), "label": S.CharField()})
AlertCount = doc_serializer(
    "PmeFollowupAlertCount", {"kind": S.ChoiceField(choices=AlertKind.values), "label": S.CharField(), "count": S.IntegerField()}
)
Indicators = doc_serializer(
    "PmeFollowupIndicators",
    {
        "pme_total": S.IntegerField(),
        "by_step": CountByStep(many=True),
        "by_class": CountByClass(many=True),
        "not_diagnosed": S.IntegerField(),
        "average_class_progression": S.FloatField(help_text="Classes gagnees entre le premier et le dernier diagnostic valide (A=4 ... D=1)."),
        "class_progression_sample": S.IntegerField(help_text="MPME ayant au moins deux diagnostics valides."),
        "average_delays": Delay(many=True, help_text="Delai moyen (jours) depuis l'etape franchie precedente."),
        "attested": S.IntegerField(help_text="MPME titulaires d'une Attestation GCL en cours de validite."),
        "attestations_issued": S.IntegerField(),
        "referenced": S.IntegerField(),
        "contracts_signed": S.IntegerField(),
        "contract_amounts": MoneyTotal(many=True),
        "jobs_declared": S.IntegerField(),
        "cost_per_pme": Cost(),
        "alerts": AlertCount(many=True),
        "facets": doc_serializer("PmeFollowupFacets", {"sectors": Facet(many=True), "territories": Facet(many=True)})(),
    },
)
PrincipalRef = doc_serializer("PmeFollowupPrincipal", {"id": S.UUIDField(), "name": S.CharField(), "sector": S.CharField(allow_null=True)})
AlertRow = doc_serializer(
    "PmeFollowupAlertRow",
    {
        "journey_id": S.UUIDField(),
        "entity_name": S.CharField(),
        "kind": S.ChoiceField(choices=AlertKind.values),
        "label": S.CharField(),
        "message": S.CharField(),
        "due_date": S.DateField(allow_null=True),
    },
)
