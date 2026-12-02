"""Schemas OpenAPI des routes /suivis et /admin/suivis (documentation uniquement, jamais utilises pour rendre)."""

from rest_framework import serializers

from core.openapi import doc_serializer
from followup.models import (
    Currency,
    DecisionOutcome,
    DeliverableStatus,
    DeliverableType,
    FollowUpStatus,
    FunderKind,
    MessageKind,
    OpinionRole,
    Outcome,
    PaymentKind,
    PaymentMeans,
    PaymentSource,
    Recommendation,
)
from followup.outcomes import STEPS

TAG = "Suivi des boursiers"
TAG_ADMIN = "Suivi des boursiers - Administration"
TAG_OFFICER = "Suivi du Memoire-projet - Responsable du suivi"

TRANCHE_STATUSES = ["EN_ATTENTE", "LIVRABLE_DEPOSE", "VALIDE", "PAYE", "REFUSE"]
STEP_CODES = [code for code, _ in STEPS]
VIEWER_ROLES = ["ADMIN", "SCHOLAR", "FUNDER", "TUTOR", "SUPERVISOR", "CENTER"]
AMOUNT_HELP = "Montant decimal en chaine. ABSENT de la reponse pour l'encadreur et le centre (sauf decision du Programme)."


def _amount(help_text: str = AMOUNT_HELP):
    return serializers.CharField(required=False, help_text=help_text)


Guichet = doc_serializer("FollowUpGuichet", {"id": serializers.UUIDField(), "code": serializers.CharField(), "name": serializers.CharField()})
Person = doc_serializer(
    "FollowUpPerson",
    {
        "id": serializers.UUIDField(),
        "full_name": serializers.CharField(),
        "email": serializers.EmailField(required=False, help_text="Administration uniquement."),
    },
)
ProblemCompany = doc_serializer("FollowUpProblemCompany", {"name": serializers.CharField()})
Problem = doc_serializer(
    "FollowUpProblem",
    {
        "id": serializers.UUIDField(),
        "title": serializers.CharField(),
        "is_anonymous": serializers.BooleanField(),
        "company": ProblemCompany(help_text="« Entreprise confidentielle » pour un verrou anonyme (hors Programme et financeur)."),
    },
)
Funder = doc_serializer(
    "FollowUpFunder",
    {
        "kind": serializers.ChoiceField(choices=FunderKind.values),
        "name": serializers.CharField(),
        "company_id": serializers.UUIDField(allow_null=True, help_text="Administration uniquement."),
    },
)
Center = doc_serializer(
    "FollowUpCenter", {"id": serializers.UUIDField(), "name": serializers.CharField(), "acronym": serializers.CharField(allow_null=True)}
)
Tutor = doc_serializer(
    "FollowUpTutor",
    {
        "full_name": serializers.CharField(),
        "has_account": serializers.BooleanField(),
        "email": serializers.CharField(required=False, help_text="Administration uniquement."),
    },
)
Progress = doc_serializer("FollowUpProgress", {"validated": serializers.IntegerField(), "total": serializers.IntegerField()})
NextDeliverable = doc_serializer(
    "FollowUpNextDeliverable",
    {
        "id": serializers.UUIDField(),
        "title": serializers.CharField(),
        "due_date": serializers.DateField(),
        "status": serializers.ChoiceField(choices=DeliverableStatus.values),
    },
)

OutcomeDoc = doc_serializer(
    "FollowUpOutcome",
    {
        "code": serializers.ChoiceField(choices=Outcome.values),
        "label": serializers.CharField(),
        "decided_at": serializers.DateTimeField(allow_null=True),
    },
)

_HEADER = {
    "id": serializers.UUIDField(),
    "status": serializers.ChoiceField(choices=FollowUpStatus.values),
    "status_label": serializers.CharField(),
    "project_title": serializers.CharField(),
    "technical_objective": serializers.CharField(allow_null=True),
    "guichet": Guichet(),
    "problem": Problem(allow_null=True),
    "application_id": serializers.UUIDField(allow_null=True, help_text="Administration uniquement."),
    "scholar": Person(),
    "funder": Funder(),
    "supervisor": Person(allow_null=True),
    "research_center": Center(allow_null=True),
    "tutor": Tutor(allow_null=True),
    "start_date": serializers.DateField(allow_null=True),
    "planned_end_date": serializers.DateField(allow_null=True),
    "created_at": serializers.DateTimeField(),
    "tutor_validation_required": serializers.BooleanField(help_text="La convention exige la validation du tuteur industriel."),
    "promotion": serializers.CharField(allow_null=True),
    "officer": Person(allow_null=True, required=False, help_text="Responsable du suivi attitre (Programme uniquement)."),
    "step": serializers.ChoiceField(choices=STEP_CODES, help_text="Dernier jalon franchi."),
    "step_label": serializers.CharField(),
    "outcome": OutcomeDoc(allow_null=True, help_text="Issue publiee par le Jury Special."),
    "progress": Progress(),
    "next_deliverable": NextDeliverable(allow_null=True),
    "late_count": serializers.IntegerField(),
    "to_review_count": serializers.IntegerField(),
    "total_amount": _amount(),
    "currency": serializers.ChoiceField(choices=Currency.values, required=False),
    "paid_amount": _amount(),
    "remaining_amount": _amount(),
}

FollowUpItem = doc_serializer(
    "FollowUpItem",
    {
        **_HEADER,
        "viewer_role": serializers.ChoiceField(choices=VIEWER_ROLES),
        "to_pay_count": serializers.IntegerField(required=False, help_text="Tranches a verser (montants visibles uniquement)."),
    },
    "Dossier de suivi dans une liste.",
)

Version = doc_serializer(
    "DeliverableVersion",
    {
        "id": serializers.UUIDField(),
        "number": serializers.IntegerField(),
        "file_name": serializers.CharField(),
        "size_bytes": serializers.IntegerField(),
        "note": serializers.CharField(allow_null=True),
        "deposited_at": serializers.DateTimeField(),
        "href": serializers.CharField(help_text="Telechargement (GET /suivis/versions/{id}/fichier)."),
    },
)
Opinion = doc_serializer(
    "DeliverableOpinion",
    {
        "id": serializers.UUIDField(),
        "role": serializers.ChoiceField(choices=OpinionRole.values),
        "role_label": serializers.CharField(),
        "author_name": serializers.CharField(),
        "version_number": serializers.IntegerField(),
        "scores": serializers.DictField(child=serializers.IntegerField(), help_text="Note par code de critere (cles non converties)."),
        "grid_version": serializers.IntegerField(),
        "comment": serializers.CharField(),
        "recommendation": serializers.ChoiceField(choices=Recommendation.values),
        "recommendation_label": serializers.CharField(),
        "created_at": serializers.DateTimeField(),
    },
)
Decision = doc_serializer(
    "DeliverableDecision",
    {
        "id": serializers.UUIDField(),
        "outcome": serializers.ChoiceField(choices=DecisionOutcome.values),
        "outcome_label": serializers.CharField(),
        "motivation": serializers.CharField(),
        "corrections": serializers.CharField(allow_null=True, help_text="Corrections attendues (refus)."),
        "version_number": serializers.IntegerField(),
        "new_due_date": serializers.DateField(allow_null=True),
        "decided_at": serializers.DateTimeField(),
    },
)
PaymentDoc = doc_serializer(
    "FollowUpPayment",
    {
        "id": serializers.UUIDField(),
        "kind": serializers.ChoiceField(choices=PaymentKind.values),
        "amount": serializers.CharField(help_text="Negatif pour une contre-passation."),
        "currency": serializers.ChoiceField(choices=Currency.values),
        "paid_on": serializers.DateField(),
        "means": serializers.ChoiceField(choices=PaymentMeans.values),
        "means_label": serializers.CharField(),
        "reference": serializers.CharField(allow_null=True),
        "reason": serializers.CharField(allow_null=True, required=False, help_text="Motif d'une contre-passation (administration)."),
        "reverses_id": serializers.UUIDField(allow_null=True),
        "is_reversed": serializers.BooleanField(),
        "source": serializers.ChoiceField(choices=PaymentSource.values, help_text="FINANCE : execute par le circuit de la depense."),
        "source_label": serializers.CharField(),
        "payment_request_id": serializers.CharField(allow_null=True),
        "has_proof": serializers.BooleanField(),
        "proof_href": serializers.CharField(allow_null=True),
        "recorded_at": serializers.DateTimeField(),
    },
)
Supervision = doc_serializer(
    "FollowUpSupervision",
    {
        "director": serializers.ChoiceField(choices=Recommendation.values, allow_null=True, help_text="Validation du directeur de memoire."),
        "tutor": serializers.ChoiceField(choices=Recommendation.values, allow_null=True, help_text="Validation du tuteur industriel."),
        "tutor_required": serializers.BooleanField(),
        "complete": serializers.BooleanField(help_text="Validations requises donnees : la tranche est payable."),
    },
)
PaymentRequestDoc = doc_serializer(
    "FollowUpPaymentRequest",
    {
        "id": serializers.CharField(),
        "status": serializers.CharField(allow_null=True),
        "requested_at": serializers.DateTimeField(allow_null=True),
    },
)
DeliverableDoc = doc_serializer(
    "FollowUpDeliverable",
    {
        "id": serializers.UUIDField(),
        "order": serializers.IntegerField(),
        "type": serializers.ChoiceField(choices=DeliverableType.values),
        "type_label": serializers.CharField(),
        "title": serializers.CharField(),
        "expected_content": serializers.CharField(allow_null=True),
        "due_date": serializers.DateField(),
        "status": serializers.ChoiceField(choices=DeliverableStatus.values),
        "status_label": serializers.CharField(),
        "is_late": serializers.BooleanField(help_text="Echeance depassee sans depot (ou sans correction)."),
        "correction_reason": serializers.CharField(allow_null=True),
        "validated_at": serializers.DateTimeField(allow_null=True),
        "versions": Version(many=True),
        "opinions": Opinion(many=True, help_text="Boursier : seulement les avis des versions deja decidees."),
        "decisions": Decision(many=True),
        "expected_opinions": serializers.ListField(child=serializers.ChoiceField(choices=OpinionRole.values)),
        "missing_opinions": serializers.ListField(child=serializers.ChoiceField(choices=OpinionRole.values)),
        "can_deposit": serializers.BooleanField(),
        "can_give_opinion": serializers.BooleanField(),
        "can_decide": serializers.BooleanField(),
        "supervision": Supervision(),
        "can_validate_tranche": serializers.BooleanField(help_text="Controle de conformite possible : la tranche est payable."),
        "decision_blocked_reason": serializers.CharField(allow_null=True, help_text="Pourquoi l'appelant ne peut pas decider."),
        "tranche_amount": _amount(),
        "paid_amount": _amount(),
        "remaining_amount": _amount(),
        "tranche_status": serializers.ChoiceField(choices=TRANCHE_STATUSES, required=False),
        "tranche_status_label": serializers.CharField(required=False),
        "last_paid_on": serializers.DateField(allow_null=True, required=False),
        "payments": PaymentDoc(many=True, required=False),
        "payment_request": PaymentRequestDoc(allow_null=True, required=False, help_text="Programme uniquement."),
    },
)
Convention = doc_serializer(
    "FollowUpConvention",
    {
        "reference": serializers.CharField(allow_null=True),
        "signed_at": serializers.DateField(allow_null=True),
        "has_document": serializers.BooleanField(),
        "href": serializers.CharField(allow_null=True, help_text="Seulement si les montants sont visibles (la convention les mentionne)."),
        "file_name": serializers.CharField(allow_null=True),
    },
)
Criterion = doc_serializer(
    "FollowUpCriterion", {"code": serializers.CharField(), "label": serializers.CharField(), "max": serializers.IntegerField()}
)
GridRef = doc_serializer("FollowUpGridRef", {"version": serializers.IntegerField(), "criteria": Criterion(many=True)})
Viewer = doc_serializer(
    "FollowUpViewer",
    {
        "role": serializers.ChoiceField(choices=VIEWER_ROLES),
        "roles": serializers.ListField(child=serializers.ChoiceField(choices=VIEWER_ROLES)),
        "opinion_role": serializers.ChoiceField(choices=OpinionRole.values, allow_null=True),
        "amounts_visible": serializers.BooleanField(),
        "can_message": serializers.BooleanField(),
    },
)
Event = doc_serializer(
    "FollowUpEvent",
    {
        "id": serializers.UUIDField(),
        "kind": serializers.CharField(),
        "from_status": serializers.CharField(allow_null=True),
        "to_status": serializers.CharField(allow_null=True),
        "reason": serializers.CharField(allow_null=True),
        "payload": serializers.JSONField(),
        "actor_name": serializers.CharField(allow_null=True),
        "created_at": serializers.DateTimeField(),
    },
)
FollowUpDetail = doc_serializer(
    "FollowUpDetail",
    {
        **_HEADER,
        "convention": Convention(),
        "grid": GridRef(),
        "viewer": Viewer(),
        "deliverables": DeliverableDoc(many=True),
        "amounts_visible_to_supervision": serializers.BooleanField(required=False),
        "plan_sum_matches": serializers.BooleanField(required=False),
        "allowed_transitions": serializers.ListField(child=serializers.ChoiceField(choices=FollowUpStatus.values), required=False),
        "events": Event(many=True, required=False, help_text="Historique (administration uniquement)."),
    },
    "Dossier de suivi detaille, adapte a l'appelant.",
)

AmountRow = doc_serializer(
    "FollowUpAmounts",
    {
        "currency": serializers.ChoiceField(choices=Currency.values),
        "committed": serializers.CharField(),
        "paid": serializers.CharField(),
        "remaining": serializers.CharField(),
    },
)
Facet = doc_serializer("FollowUpFacet", {"value": serializers.CharField(), "label": serializers.CharField()})
Facets = doc_serializer("FollowUpFacets", {"guichets": Facet(many=True), "funders": Facet(many=True)})
Kpis = doc_serializer(
    "FollowUpKpis",
    {
        "running": serializers.IntegerField(help_text="Boursiers en cours (convention signee ou projet en cours)."),
        "late_deliverables": serializers.IntegerField(),
        "deliverables_to_review": serializers.IntegerField(),
        "tranches_to_pay": serializers.IntegerField(help_text="Tranches validees en cours de paiement (circuit de la depense)."),
        "tranches_to_validate": serializers.IntegerField(help_text="Tranches payables en attente du controle de conformite."),
        "eligible_applications": serializers.IntegerField(help_text="Candidatures retenues sans dossier de suivi."),
        "amounts": AmountRow(many=True, help_text="Montants engages, verses et restants, par devise."),
        "facets": Facets(),
    },
)
Eligible = doc_serializer(
    "FollowUpEligibleApplication",
    {
        "id": serializers.UUIDField(),
        "scholar": Person(),
        "applicant_profile": serializers.CharField(),
        "guichet": Guichet(),
        "problem": Problem(allow_null=True),
        "decided_at": serializers.DateTimeField(allow_null=True),
    },
)
Grid = doc_serializer(
    "FollowUpGrid",
    {
        "id": serializers.UUIDField(),
        "version": serializers.IntegerField(),
        "criteria": Criterion(many=True),
        "note": serializers.CharField(allow_null=True),
        "is_active": serializers.BooleanField(),
        "created_at": serializers.DateTimeField(),
    },
)


# --- Responsable du suivi du Memoire-projet ---------------------------------------------------------------------

University = doc_serializer("FollowUpUniversity", {"id": serializers.UUIDField(), "name": serializers.CharField()})
TrancheRef = doc_serializer(
    "FollowUpTrancheRef",
    {"deliverable_id": serializers.UUIDField(), "title": serializers.CharField(), "status": serializers.ChoiceField(choices=TRANCHE_STATUSES)},
)
OfficerItem = doc_serializer(
    "FollowUpOfficerItem",
    {
        **_HEADER,
        "viewer_role": serializers.ChoiceField(choices=VIEWER_ROLES),
        "to_pay_count": serializers.IntegerField(required=False),
        "university": University(allow_null=True),
        "to_validate_count": serializers.IntegerField(help_text="Tranches payables en attente du controle de conformite."),
        "tranches": TrancheRef(many=True),
    },
    "Projet dans la vue d'ensemble du responsable du suivi.",
)
StepCount = doc_serializer(
    "FollowUpStepCount",
    {"step": serializers.ChoiceField(choices=STEP_CODES), "label": serializers.CharField(), "count": serializers.IntegerField()},
)
GuichetCount = doc_serializer(
    "FollowUpGuichetCount",
    {
        "guichet_id": serializers.UUIDField(),
        "code": serializers.CharField(),
        "name": serializers.CharField(),
        "count": serializers.IntegerField(),
    },
)
BourseRow = doc_serializer(
    "FollowUpBourseRow",
    {
        "currency": serializers.ChoiceField(choices=Currency.values),
        "planned": serializers.CharField(),
        "paid": serializers.CharField(),
        "rate": serializers.FloatField(),
    },
)
OutcomeCount = doc_serializer(
    "FollowUpOutcomeCount",
    {"outcome": serializers.ChoiceField(choices=Outcome.values), "label": serializers.CharField(), "count": serializers.IntegerField()},
)
OfficerFacets = doc_serializer(
    "FollowUpOfficerFacets",
    {
        "guichets": Facet(many=True),
        "entreprises": Facet(many=True),
        "laboratoires": Facet(many=True),
        "universites": Facet(many=True),
        "promotions": Facet(many=True),
        "etapes": Facet(many=True),
        "officers": Facet(many=True),
    },
)
OfficerIndicators = doc_serializer(
    "FollowUpOfficerIndicators",
    {
        "projects_total": serializers.IntegerField(),
        "eligible_applications": serializers.IntegerField(),
        "by_step": StepCount(many=True),
        "by_guichet": GuichetCount(many=True),
        "running_projects": serializers.IntegerField(),
        "late_projects": serializers.IntegerField(),
        "late_rate": serializers.FloatField(help_text="Part des projets en cours ayant au moins un livrable en retard (0 a 1)."),
        "validated_deliverables": serializers.IntegerField(),
        "deliverables_total": serializers.IntegerField(),
        "payment_requests": serializers.IntegerField(help_text="Demandes de paiement creees dans le circuit de la depense."),
        "bourses": BourseRow(many=True, help_text="Bourses prevues (conventions signees) et versees, par devise."),
        "outcomes": OutcomeCount(many=True),
        "tranches_to_validate": serializers.IntegerField(),
        "tranches_in_payment": serializers.IntegerField(),
        "deliverables_to_review": serializers.IntegerField(),
        "finance_available": serializers.BooleanField(help_text="Module financier (circuit de la depense) installe."),
        "facets": OfficerFacets(),
    },
)
Contact = doc_serializer(
    "FollowUpContact", {"name": serializers.CharField(), "role": serializers.CharField(), "email": serializers.CharField(allow_null=True)}
)
ProjectRef = doc_serializer(
    "FollowUpProjectRef",
    {
        "id": serializers.UUIDField(),
        "title": serializers.CharField(),
        "scholar_name": serializers.CharField(),
        "status": serializers.ChoiceField(choices=FollowUpStatus.values),
        "step": serializers.ChoiceField(choices=STEP_CODES),
        "step_label": serializers.CharField(),
        "promotion": serializers.CharField(allow_null=True),
    },
)
DirectoryEntry = doc_serializer(
    "FollowUpDirectoryEntry",
    {
        "kind": serializers.ChoiceField(choices=["UNIVERSITE", "ENTREPRISE", "CENTRE"]),
        "id": serializers.UUIDField(),
        "name": serializers.CharField(),
        "contacts": Contact(many=True),
        "projects": ProjectRef(many=True),
        "project_count": serializers.IntegerField(),
    },
)
Attachment = doc_serializer(
    "FollowUpMessageAttachment",
    {"file_name": serializers.CharField(), "size_bytes": serializers.IntegerField(), "href": serializers.CharField()},
)
Message = doc_serializer(
    "FollowUpMessage",
    {
        "id": serializers.UUIDField(),
        "kind": serializers.ChoiceField(choices=MessageKind.values),
        "kind_label": serializers.CharField(),
        "author_name": serializers.CharField(),
        "author_role": serializers.CharField(),
        "author_role_label": serializers.CharField(),
        "body": serializers.CharField(),
        "meeting_date": serializers.DateField(allow_null=True),
        "attachment": Attachment(allow_null=True),
        "created_at": serializers.DateTimeField(),
    },
)
