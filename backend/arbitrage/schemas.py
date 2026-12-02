"""Schemas de reponse OpenAPI des routes /arbitrage (documentation uniquement, jamais utilises pour rendre)."""
from rest_framework import serializers

from arbitrage.models import (
    AttestationStatus,
    AuditCertification,
    AuditorInvitation,
    BeneficialOwner,
    Contestation,
    Criterion,
    Decision,
    DecisionOutcome,
    EvaluatedEntity,
    Evaluation,
    GridTemplate,
    HistoryKind,
    IndexAction,
    IndexActionStatus,
    LsoSector,
    Pillar,
    RseDotation,
    ThresholdSet,
)
from core.enums import ScanStatus
from core.openapi import DECIMAL_HELP, doc_serializer, model_schema

TAG_REFERENTIALS = "Arbitrage - Referentiels"
TAG_ENTITIES = "Arbitrage - Entites"
TAG_EVALUATIONS = "Arbitrage - Evaluations"
TAG_DECISIONS = "Arbitrage - Decisions"
TAG_AUDITORS = "Arbitrage - Auditeurs"
TAG_DASHBOARD = "Arbitrage - Tableau de bord"


def _decimal(**kwargs):
    kwargs.setdefault("help_text", DECIMAL_HELP)
    return serializers.CharField(**kwargs)


# --- Referentiels ------------------------------------------------------------------------------------------

CriterionSchema = model_schema(Criterion, "GridCriterion", exclude=("grid", "pillar"), doc="Critere d'une grille.")
PillarSchema = model_schema(
    Pillar, "GridPillar", exclude=("grid",), extra={"criteria": CriterionSchema(many=True)}, doc="Pilier (ou axe) d'une grille."
)
GridSchema = model_schema(
    GridTemplate,
    "Grid",
    exclude=("created_by",),
    help_texts={"pillar_minimums": "Minimum exige par pilier (code de pilier -> points), ex. `{\"P2\": 12}`."},
    extra={"pillars": PillarSchema(many=True)},
    doc="Grille d'evaluation publiee, avec ses piliers et criteres.",
)
GridVersion = model_schema(
    GridTemplate, "GridVersion", only=("id", "version", "status", "change_note", "published_at"), doc="Version d'une grille."
)
GridDetail = model_schema(
    GridTemplate,
    "GridDetail",
    exclude=("created_by",),
    help_texts={"pillar_minimums": "Minimum exige par pilier (code de pilier -> points)."},
    extra={"pillars": PillarSchema(many=True), "history": GridVersion(many=True)},
    doc="Version publiee d'une grille et historique de toutes ses versions.",
)

ThresholdSetSchema = model_schema(ThresholdSet, "ThresholdSet", doc="Jeu de seuils de decision versionne.")
ThresholdOverview = doc_serializer(
    "ThresholdOverview",
    {"active": ThresholdSetSchema(), "history": ThresholdSetSchema(many=True)},
    "Seuils actifs et historique des versions.",
)

# --- Evaluations ---------------------------------------------------------------------------------------------

EVALUATION_HELP = {
    "lock_reasons": "Verrous declenches (liste), vide si aucun.",
    "pillar_scores": "Score par pilier (code de pilier -> decimal en chaine).",
    "classification": "Classe A, B, C ou D ; chaine vide tant que l'evaluation n'est pas calculee.",
}

EvaluationSummary = model_schema(
    Evaluation,
    "EvaluationSummary",
    help_texts=EVALUATION_HELP,
    extra={"grid_code": serializers.CharField(), "grid_version": serializers.IntegerField()},
    doc="Evaluation, sans le detail des notes.",
)

EvidenceRef = doc_serializer(
    "EvaluationEvidence",
    {
        "id": serializers.UUIDField(),
        "originalName": serializers.CharField(),
        "scanStatus": serializers.ChoiceField(choices=ScanStatus.values),
    },
    "Piece justificative d'une note.",
)
ScoreLine = doc_serializer(
    "EvaluationScore",
    {
        "ref": serializers.CharField(help_text="Reference du critere, ex. `PCL1.1`."),
        "score": _decimal(),
        "comment": serializers.CharField(allow_blank=True),
        "evidence": EvidenceRef(many=True),
    },
    "Note d'un critere.",
)
ContestationSchema = model_schema(Contestation, "Contestation", doc="Contestation d'une evaluation.")
ContestationInEvaluation = model_schema(Contestation, "EvaluationContestation", exclude=("evaluation",))
CertificationSchema = model_schema(AuditCertification, "AuditCertification", doc="Avis d'audit d'un auditeur independant.")
CertificationInEvaluation = model_schema(AuditCertification, "EvaluationCertification", exclude=("evaluation",))

EvaluationDetail = model_schema(
    Evaluation,
    "EvaluationDetail",
    help_texts=EVALUATION_HELP,
    extra={
        "grid_code": serializers.CharField(),
        "grid_version": serializers.IntegerField(),
        "scores": ScoreLine(many=True, help_text="Notes par critere, dans l'ordre de la grille."),
        "contestations": ContestationInEvaluation(many=True),
        "certifications": CertificationInEvaluation(many=True),
    },
    doc="Evaluation detaillee : notes, contestations, avis d'audit.",
)

# --- Decisions --------------------------------------------------------------------------------------------------

DecisionAxis = doc_serializer(
    "DecisionAxis",
    {
        "label": serializers.CharField(help_text="Libelle de l'axe ; le dernier axe, `Ensemble`, compare les deux totaux."),
        "pclPercent": _decimal(help_text="Part declaree (PCL), en % (decimal en chaine)."),
        "iacPercent": _decimal(help_text="Part constatee sur le terrain (IAC), en % (decimal en chaine)."),
        "gap": _decimal(help_text="Ecart PCL - IAC, en points (decimal en chaine)."),
        "status": serializers.ChoiceField(choices=["CONFORME", "SOUS_SURVEILLANCE", "CRITIQUE"]),
        "discordant": serializers.BooleanField(help_text="Vrai si l'ecart atteint le seuil de discordance."),
    },
    "Comparaison PCL / IAC d'un axe (histogramme du document de decision).",
)

DecisionSchema = model_schema(
    Decision,
    "Decision",
    help_texts={"locks": "Verrous appliques (liste d'objets `{code, ...}`)."},
    extra={
        "axes": DecisionAxis(many=True, help_text="Comparaison par axe ; liste vide si aucune evaluation IAC."),
        "entity_name": serializers.CharField(),
        "threshold_version": serializers.IntegerField(),
    },
    doc="Decision LSO (licence sociale d'operer).",
)

# --- Dossier LSO, attestations, index public (specification GCL-LSO-2026-01-DEV) ---------------------------------------

LsoObservation = doc_serializer(
    "LsoObservation",
    {
        "id": serializers.UUIDField(),
        "body": serializers.CharField(),
        "createdAt": serializers.DateTimeField(),
        "authorName": serializers.CharField(allow_null=True),
    },
    "Observation deposee pendant la contradiction de 30 jours.",
)
PillarNote = doc_serializer(
    "LsoPillarNote",
    {"code": serializers.CharField(), "label": serializers.CharField(), "note": serializers.IntegerField(help_text="Sur 20.")},
)
HistoryLine = doc_serializer(
    "LsoHistoryLine",
    {
        "date": serializers.DateTimeField(),
        "kind": serializers.ChoiceField(choices=HistoryKind.values),
        "label": serializers.CharField(),
        "summary": serializers.CharField(),
        "reason": serializers.CharField(allow_blank=True),
    },
    "Ligne datee de l'historique public (corrections, retraits, reevaluations).",
)
LsoDecisionSchema = model_schema(
    Decision,
    "LsoDecision",
    help_texts={"locks": "Verrous appliques (liste d'objets `{code, ...}`)."},
    extra={
        "axes": DecisionAxis(many=True),
        "entity_name": serializers.CharField(),
        "threshold_version": serializers.IntegerField(),
        "file_number": serializers.CharField(help_text="Reference interne du dossier (jamais publiee)."),
        "degree": serializers.CharField(),
        "decision_label": serializers.CharField(help_text="« LSO attestée » (A, B) ou « LSO non attestée » (C, D)."),
        "contradiction_ends_on": serializers.DateField(allow_null=True),
        "publication_blockers": serializers.ListField(child=serializers.CharField(), help_text="Motifs de refus de publication."),
        "observations": LsoObservation(many=True),
        "history": HistoryLine(many=True),
    },
    doc="Decision LSO avec son dossier (reserve a l'entreprise evaluee et aux comptes internes).",
)

_PUBLIC_FIELDS = {
    "attestationNumber": serializers.CharField(allow_null=True, help_text="GCL-LSO-AAAA-NNNNN ; null dans l'apercu de repetition."),
    "entityName": serializers.CharField(),
    "site": serializers.CharField(),
    "province": serializers.CharField(),
    "sector": serializers.ChoiceField(choices=LsoSector.values),
    "sectorLabel": serializers.CharField(),
    "classification": serializers.ChoiceField(choices=["A", "B"]),
    "degree": serializers.CharField(),
    "decision": serializers.CharField(),
    "totalNote": serializers.IntegerField(),
    "pillars": PillarNote(many=True),
    "decisionDate": serializers.DateField(),
    "publishedAt": serializers.DateTimeField(allow_null=True),
    "validUntil": serializers.DateField(allow_null=True),
    "status": serializers.ChoiceField(choices=AttestationStatus.values, allow_null=True),
    "statusLabel": serializers.CharField(),
    "withdrawnAt": serializers.DateTimeField(allow_null=True),
    "withdrawalReason": serializers.CharField(allow_blank=True),
    "replacedBy": serializers.CharField(allow_null=True, help_text="Numero de l'attestation qui la remplace."),
    "gclGroupMention": serializers.CharField(allow_null=True),
}
PublicAttestation = doc_serializer("PublicAttestation", _PUBLIC_FIELDS, "Champs publics d'une attestation LSO (section 5.1).")
PublicAttestationDetail = doc_serializer(
    "PublicAttestationDetail", {**_PUBLIC_FIELDS, "history": HistoryLine(many=True)}, "Page de verification d'une attestation."
)
PublicIndex = doc_serializer(
    "PublicIndex",
    {
        "published": serializers.BooleanField(help_text="Faux tant que la Coordination Generale n'a pas ouvert l'index."),
        "openingAt": serializers.DateTimeField(help_text="Premiere date d'ouverture possible (30 juin 2028, 00 h 00, Kinshasa)."),
        "items": PublicAttestation(many=True),
        "total": serializers.IntegerField(),
        "page": serializers.IntegerField(),
        "pageSize": serializers.IntegerField(),
    },
)
IndexPreview = doc_serializer(
    "IndexPreview",
    {
        "published": serializers.BooleanField(),
        "rehearsal": serializers.BooleanField(),
        "openingAt": serializers.DateTimeField(),
        "items": PublicAttestation(many=True),
    },
    "Apercu interne pendant la repetition (rien n'est publie).",
)
IndexActionEntry = doc_serializer(
    "IndexActionEntry",
    {
        "id": serializers.UUIDField(),
        "action": serializers.ChoiceField(choices=IndexAction.values),
        "actionLabel": serializers.CharField(),
        "status": serializers.ChoiceField(choices=IndexActionStatus.values),
        "statusLabel": serializers.CharField(),
        "reason": serializers.CharField(allow_blank=True),
        "requestedById": serializers.UUIDField(),
        "requestedByName": serializers.CharField(allow_null=True),
        "requestedAt": serializers.DateTimeField(),
        "expiresAt": serializers.DateTimeField(),
        "confirmedByName": serializers.CharField(allow_null=True),
        "confirmedAt": serializers.DateTimeField(allow_null=True),
        "closedByName": serializers.CharField(allow_null=True),
        "closedAt": serializers.DateTimeField(allow_null=True),
    },
    "Ligne du journal des actions sur l'index (double validation).",
)
IndexActivationState = doc_serializer(
    "IndexActivationState",
    {
        "published": serializers.BooleanField(),
        "rehearsal": serializers.BooleanField(),
        "openingAt": serializers.DateTimeField(),
        "activationAllowed": serializers.BooleanField(help_text="Faux avant le 30 juin 2028, 00 h 00, heure de Kinshasa."),
        "pending": IndexActionEntry(allow_null=True),
        "journal": IndexActionEntry(many=True),
    },
)

# --- Entites -----------------------------------------------------------------------------------------------------

EntitySchema = model_schema(EvaluatedEntity, "EvaluatedEntity", doc="Entite evaluee (MPME ou donneur d'ordre).")
BeneficialOwnerSchema = model_schema(BeneficialOwner, "BeneficialOwner", exclude=("entity",), doc="Beneficiaire effectif.")
RseDotationSchema = model_schema(RseDotation, "RseDotation", exclude=("entity",), doc="Dotation RSE declaree.")
EntityDetail = model_schema(
    EvaluatedEntity,
    "EvaluatedEntityDetail",
    extra={
        "beneficialOwners": BeneficialOwnerSchema(many=True),
        "rseDotations": RseDotationSchema(many=True),
        "evaluations": EvaluationSummary(many=True),
        "decisions": DecisionSchema(many=True),
    },
    doc="Entite evaluee avec beneficiaires effectifs, dotations RSE, evaluations et decisions.",
)

# --- Auditeurs et tableau de bord ---------------------------------------------------------------------------------------

InvitationSchema = model_schema(
    AuditorInvitation,
    "AuditorInvitation",
    extra={"entity_name": serializers.CharField(), "auditor_name": serializers.CharField()},
    doc="Invitation d'un auditeur independant sur une entite.",
)

GapRow = doc_serializer(
    "DashboardGapRow",
    {
        "entityId": serializers.UUIDField(),
        "entityName": serializers.CharField(),
        "period": serializers.CharField(),
        "pcl": _decimal(help_text="Score PCL effectif (decimal en chaine)."),
        "iac": _decimal(allow_null=True, help_text="Score IAC (decimal en chaine), null si absent."),
        "gap": _decimal(allow_null=True, help_text="Ecart PCL - IAC (decimal en chaine), null si IAC absent."),
        "outcome": serializers.ChoiceField(choices=DecisionOutcome.values),
        "classification": serializers.CharField(),
        "forensicAuditRequired": serializers.BooleanField(),
    },
)
DashboardIndicators = doc_serializer(
    "DashboardIndicators",
    {
        "decisionDelayMedianDays": serializers.FloatField(
            allow_null=True, help_text="Delai median dossier complet -> decision, en jours ouvrables (null sans decision)."
        ),
        "decisionsWithinTarget": serializers.IntegerField(help_text="Decisions rendues dans le delai cible."),
        "decisionDelayTargetDays": serializers.IntegerField(help_text="Delai cible (MoU tableau 4), en jours ouvrables."),
        "closedCampaigns": serializers.IntegerField(),
        "receivableCampaigns": serializers.IntegerField(help_text="Campagnes IAC closes ayant atteint le quorum."),
        "receivableRate": serializers.FloatField(allow_null=True, help_text="% de campagnes closes recevables, null si aucune."),
    },
    "Indicateurs de performance du MoU (tableau 4).",
)
Dashboard = doc_serializer(
    "ArbitrageDashboard",
    {
        "indicators": DashboardIndicators(),
        "entities": serializers.IntegerField(),
        "blockedEntities": serializers.IntegerField(),
        "pendingValidations": serializers.IntegerField(),
        "openContestations": serializers.IntegerField(),
        "byClass": serializers.DictField(child=serializers.IntegerField(), help_text="Classe -> nombre d'entites (derniere decision)."),
        "byOutcome": serializers.DictField(child=serializers.IntegerField(), help_text="Issue -> nombre d'entites (derniere decision)."),
        "gapAnalysis": GapRow(many=True),
    },
    "Vue consolidee : derniere decision par entite, verrous, ecarts PCL / IAC.",
)


# --- Listes transverses -------------------------------------------------------------------

EvaluationListItem = model_schema(
    Evaluation,
    "EvaluationListItem",
    help_texts=EVALUATION_HELP,
    extra={"grid_code": serializers.CharField(), "grid_version": serializers.IntegerField(), "entity_name": serializers.CharField()},
    doc="Evaluation dans une file de travail.",
)
ContestationListItem = model_schema(
    Contestation,
    "ContestationListItem",
    extra={
        "entity_id": serializers.UUIDField(),
        "entity_name": serializers.CharField(),
        "grid_code": serializers.CharField(),
        "period": serializers.CharField(),
    },
    doc="Contestation avec l'entite et la grille concernees.",
)
AuditorAccount = doc_serializer(
    "AuditorAccount",
    {"id": serializers.UUIDField(), "fullName": serializers.CharField(), "email": serializers.EmailField()},
    "Compte d'auditeur accredite.",
)
