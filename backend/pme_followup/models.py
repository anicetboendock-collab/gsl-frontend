"""
Suivi-evaluation du Parcours MPME (dossier v3.1, Partie C, tableaux de bord internes, section 2).

Un parcours (`PmeJourney`) est tenu pour chaque MPME (entite `arbitrage.EvaluatedEntity` de type
SME) : inscription, diagnostic IVP-MPME et classe, plan de mise a niveau, formations, Attestation
GCL, suivi annuel, referencement aupres des donneurs d'ordre, contrats obtenus. Les diagnostics
eux-memes restent dans le moteur d'arbitrage (`arbitrage.Evaluation`, grille IVP) : ce module les
lit, il ne les modifie jamais.

Tables en ajout seul (declencheurs PostgreSQL, migration 0002) : pieces deposees, clotures
d'etape, pieces et decisions des dossiers d'Attestation GCL, historique du parcours. Elles ne
pointent ni vers l'entite ni vers une evaluation (cles simples + instantane) : la suppression
d'une entite de demonstration (`seed_demo --reset-demo`) detache le parcours sans toucher a son
historique.
"""

import uuid

from django.db import models


class Step(models.TextChoices):
    INSCRIPTION = "INSCRIPTION", "Inscription"
    DIAGNOSTIC = "DIAGNOSTIC", "Diagnostic IVP-MPME"
    MISE_A_NIVEAU = "MISE_A_NIVEAU", "Plan de mise à niveau"
    FORMATION = "FORMATION", "Formations suivies"
    ATTESTATION = "ATTESTATION", "Attestation GCL"
    SUIVI_ANNUEL = "SUIVI_ANNUEL", "Suivi annuel"
    REFERENCEMENT = "REFERENCEMENT", "Référencement auprès des donneurs d'ordre"
    CONTRATS = "CONTRATS", "Contrats obtenus"


STEP_ORDER = list(Step.values)


class ClosableStep(models.TextChoices):
    """Etapes dont la cloture est validee sur pieces par le responsable du suivi."""

    DIAGNOSTIC = "DIAGNOSTIC", "Diagnostic IVP-MPME"
    MISE_A_NIVEAU = "MISE_A_NIVEAU", "Plan de mise à niveau"
    FORMATION = "FORMATION", "Formations suivies"


class ClosureOutcome(models.TextChoices):
    VALIDEE = "VALIDEE", "Clôture validée"
    REJETEE = "REJETEE", "Clôture refusée"


class ActionArea(models.TextChoices):
    LEGAL = "LEGAL", "Documents légaux"
    FISCAL_SOCIAL = "FISCAL_SOCIAL", "Obligations fiscales et sociales"
    GOUVERNANCE = "GOUVERNANCE", "Gouvernance"
    QUALITE = "QUALITE", "Qualité"
    SECURITE = "SECURITE", "Sécurité"
    COMPTABILITE = "COMPTABILITE", "Tenue des comptes"
    AUTRE = "AUTRE", "Autre"


class ActionStatus(models.TextChoices):
    A_FAIRE = "A_FAIRE", "À faire"
    EN_COURS = "EN_COURS", "En cours"
    REALISEE = "REALISEE", "Réalisée"
    ABANDONNEE = "ABANDONNEE", "Abandonnée"


class TrainingStatus(models.TextChoices):
    INSCRITE = "INSCRITE", "Inscrite"
    SUIVIE = "SUIVIE", "Suivie"
    ABANDONNEE = "ABANDONNEE", "Abandonnée"


class ReferralStatus(models.TextChoices):
    TRANSMIS = "TRANSMIS", "Dossier transmis"
    RETENU = "RETENU", "Fournisseur retenu"
    NON_RETENU = "NON_RETENU", "Non retenu"


class Currency(models.TextChoices):
    USD = "USD", "Dollar américain"
    CDF = "CDF", "Franc congolais"


class DossierStatus(models.TextChoices):
    PREPARE = "PREPARE", "En préparation"
    SOUMIS = "SOUMIS", "Soumis à l'Incubateur"
    ACCORDEE = "ACCORDEE", "Attestation accordée"
    REFUSEE = "REFUSEE", "Attestation refusée"


class DecisionOutcome(models.TextChoices):
    ACCORDEE = "ACCORDEE", "Attestation accordée"
    REFUSEE = "REFUSEE", "Attestation refusée"


class AlertKind(models.TextChoices):
    ATTESTATION_A_RENOUVELER = "ATTESTATION_A_RENOUVELER", "Attestation à renouveler"
    PME_INACTIVE = "PME_INACTIVE", "MPME inactive"
    PLAN_EN_RETARD = "PLAN_EN_RETARD", "Plan de mise à niveau en retard"


class PmeJourney(models.Model):
    """Parcours d'une MPME ; les dates de cloture sont tenues par pme_followup.services."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    # SET_NULL : la suppression d'une entite (reinitialisation de la demonstration) detache le
    # parcours, dont l'historique est en ajout seul ; `entity_name` garde le nom.
    entity = models.OneToOneField("arbitrage.EvaluatedEntity", null=True, blank=True, on_delete=models.SET_NULL, related_name="pme_journey")
    entity_name = models.CharField(max_length=200)
    registered_at = models.DateTimeField()
    diagnostic_closed_at = models.DateTimeField(null=True, blank=True)
    upgrade_closed_at = models.DateTimeField(null=True, blank=True)
    training_closed_at = models.DateTimeField(null=True, blank=True)
    first_attested_at = models.DateTimeField(null=True, blank=True)
    last_activity_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "pme_journeys"
        ordering = ["entity_name"]


class StepPiece(models.Model):
    """Piece versee au dossier d'une etape (fichier televerse par POST /documents). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    journey = models.ForeignKey(PmeJourney, on_delete=models.PROTECT, related_name="pieces")
    step = models.CharField(max_length=16, choices=ClosableStep.choices)
    document = models.ForeignKey("documents.Document", on_delete=models.PROTECT, related_name="pme_step_pieces")
    note = models.TextField(blank=True, default="")
    deposited_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "pme_step_pieces"
        ordering = ["created_at"]
        constraints = [models.UniqueConstraint(fields=["journey", "step", "document"], name="uniq_pme_step_piece")]


class StepClosure(models.Model):
    """Decision sur la cloture d'une etape, prise sur pieces ; `snapshot` fige ce qui a ete verifie. Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    journey = models.ForeignKey(PmeJourney, on_delete=models.PROTECT, related_name="closures")
    step = models.CharField(max_length=16, choices=ClosableStep.choices)
    outcome = models.CharField(max_length=8, choices=ClosureOutcome.choices)
    motivation = models.TextField()
    pieces = models.ManyToManyField(StepPiece, related_name="closures", db_table="pme_closure_pieces")
    snapshot = models.JSONField(default=dict, blank=True)
    validated_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "pme_step_closures"
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["journey", "step"], condition=models.Q(outcome="VALIDEE"), name="uniq_pme_validated_closure_per_step"
            )
        ]


class UpgradePlan(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    journey = models.OneToOneField(PmeJourney, on_delete=models.CASCADE, related_name="plan")
    # Diagnostic IVP d'origine (cle simple : l'evaluation appartient au moteur d'arbitrage).
    evaluation_id = models.UUIDField(null=True, blank=True)
    summary = models.TextField(blank=True, default="")
    target_class = models.CharField(max_length=1, blank=True, default="")
    established_on = models.DateField()
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "pme_upgrade_plans"


class UpgradeAction(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    plan = models.ForeignKey(UpgradePlan, on_delete=models.CASCADE, related_name="actions")
    order = models.PositiveIntegerField(default=1)
    title = models.CharField(max_length=220)
    area = models.CharField(max_length=16, choices=ActionArea.choices, default=ActionArea.AUTRE)
    due_date = models.DateField()
    status = models.CharField(max_length=12, choices=ActionStatus.choices, default=ActionStatus.A_FAIRE)
    done_on = models.DateField(null=True, blank=True)
    proof_document = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.PROTECT, related_name="pme_action_proofs")
    note = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "pme_upgrade_actions"
        ordering = ["order", "due_date"]


class TrainingAttendance(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    journey = models.ForeignKey(PmeJourney, on_delete=models.CASCADE, related_name="trainings")
    title = models.CharField(max_length=220)
    provider = models.CharField(max_length=200, blank=True, default="")
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    hours = models.PositiveIntegerField(null=True, blank=True)
    status = models.CharField(max_length=12, choices=TrainingStatus.choices, default=TrainingStatus.INSCRITE)
    certificate_document = models.ForeignKey(
        "documents.Document", null=True, blank=True, on_delete=models.PROTECT, related_name="pme_training_certificates"
    )
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "pme_trainings"
        ordering = ["start_date"]


class AnnualReview(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    journey = models.ForeignKey(PmeJourney, on_delete=models.CASCADE, related_name="annual_reviews")
    year = models.PositiveIntegerField()
    review_date = models.DateField()
    summary = models.TextField()
    recommendations = models.TextField(blank=True, default="")
    reviewed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "pme_annual_reviews"
        ordering = ["year"]
        constraints = [models.UniqueConstraint(fields=["journey", "year"], name="uniq_pme_annual_review")]


class Referral(models.Model):
    """Referencement aupres d'un donneur d'ordre (entite PRINCIPAL)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    journey = models.ForeignKey(PmeJourney, on_delete=models.CASCADE, related_name="referrals")
    principal = models.ForeignKey("arbitrage.EvaluatedEntity", null=True, blank=True, on_delete=models.SET_NULL, related_name="pme_referrals")
    principal_name = models.CharField(max_length=200)
    referred_on = models.DateField()
    status = models.CharField(max_length=12, choices=ReferralStatus.choices, default=ReferralStatus.TRANSMIS)
    note = models.TextField(blank=True, default="")
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "pme_referrals"
        ordering = ["referred_on"]


class DeclaredContract(models.Model):
    """Contrat de sous-traitance signe, declare par la MPME ou constate par le responsable du suivi."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    journey = models.ForeignKey(PmeJourney, on_delete=models.CASCADE, related_name="contracts")
    referral = models.ForeignKey(Referral, null=True, blank=True, on_delete=models.SET_NULL, related_name="contracts")
    principal = models.ForeignKey("arbitrage.EvaluatedEntity", null=True, blank=True, on_delete=models.SET_NULL, related_name="pme_contracts")
    principal_name = models.CharField(max_length=200)
    title = models.CharField(max_length=220)
    signed_on = models.DateField()
    amount = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, choices=Currency.choices, blank=True, default="")
    proof_document = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.PROTECT, related_name="pme_contract_proofs")
    declared_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "pme_contracts"
        ordering = ["signed_on"]


class DeclaredJobs(models.Model):
    """Emplois declares par la MPME pour une annee (une declaration par annee, remplacee si redeclaree)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    journey = models.ForeignKey(PmeJourney, on_delete=models.CASCADE, related_name="jobs")
    year = models.PositiveIntegerField()
    jobs_count = models.PositiveIntegerField()
    note = models.TextField(blank=True, default="")
    declared_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "pme_declared_jobs"
        ordering = ["year"]
        constraints = [models.UniqueConstraint(fields=["journey", "year"], name="uniq_pme_jobs_year")]


class AttestationDossier(models.Model):
    """
    Dossier d'Attestation GCL prepare par le responsable du suivi et soumis a la decision de
    l'Incubateur (`pme-followup:decide`). La personne qui l'a prepare, soumis ou qui en a verse
    une piece ne peut pas le decider (separation des taches).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    journey = models.ForeignKey(PmeJourney, on_delete=models.PROTECT, related_name="attestation_dossiers")
    status = models.CharField(max_length=10, choices=DossierStatus.choices, default=DossierStatus.PREPARE)
    summary = models.TextField(blank=True, default="")
    # Diagnostic de reference (instantane : l'evaluation appartient au moteur d'arbitrage).
    evaluation_id = models.UUIDField(null=True, blank=True)
    score = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    classification = models.CharField(max_length=16, blank=True, default="")
    renewal_of = models.ForeignKey("self", null=True, blank=True, on_delete=models.PROTECT, related_name="renewals")
    prepared_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    submitted_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    submitted_at = models.DateTimeField(null=True, blank=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    official_document = models.ForeignKey(
        "documents.OfficialDocument", null=True, blank=True, on_delete=models.PROTECT, related_name="pme_attestation_dossiers"
    )
    valid_until = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "pme_attestation_dossiers"
        ordering = ["-created_at"]


class AttestationPiece(models.Model):
    """Piece versee au dossier d'Attestation GCL. Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    dossier = models.ForeignKey(AttestationDossier, on_delete=models.PROTECT, related_name="pieces")
    document = models.ForeignKey("documents.Document", on_delete=models.PROTECT, related_name="pme_attestation_pieces")
    note = models.TextField(blank=True, default="")
    deposited_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "pme_attestation_pieces"
        ordering = ["created_at"]
        constraints = [models.UniqueConstraint(fields=["dossier", "document"], name="uniq_pme_attestation_piece")]


class AttestationDecision(models.Model):
    """Decision de l'Incubateur sur un dossier d'Attestation GCL (finale). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    dossier = models.OneToOneField(AttestationDossier, on_delete=models.PROTECT, related_name="decision")
    outcome = models.CharField(max_length=10, choices=DecisionOutcome.choices)
    motivation = models.TextField()
    decided_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "pme_attestation_decisions"


class JourneyEvent(models.Model):
    """Historique horodate du parcours (chaque action du suivi). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    journey = models.ForeignKey(PmeJourney, on_delete=models.PROTECT, related_name="events")
    kind = models.CharField(max_length=40)
    summary = models.CharField(max_length=300, blank=True, default="")
    payload = models.JSONField(default=dict, blank=True)
    actor = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "pme_journey_events"
        ordering = ["created_at"]


class AlertLog(models.Model):
    """Alerte deja notifiee (idempotence de la tache periodique) : une ligne par parcours, type et cle."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    journey = models.ForeignKey(PmeJourney, on_delete=models.CASCADE, related_name="alert_logs")
    kind = models.CharField(max_length=32, choices=AlertKind.choices)
    key = models.CharField(max_length=120)
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "pme_alert_logs"
        constraints = [models.UniqueConstraint(fields=["journey", "kind", "key"], name="uniq_pme_alert")]
