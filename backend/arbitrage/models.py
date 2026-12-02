"""
Moteur d'evaluation et d'arbitrage (MoU Partie III, Cahier d'Orientation V3.6).

Principes structurants :
- Les grilles sont des donnees, pas du code (MoU §9) : criteres, baremes et
  pondérations sont versionnes ; une grille publiee n'est jamais modifiee, une
  revision cree une nouvelle version.
- Les seuils du moteur sont eux aussi versionnes (`ThresholdSet`).
- Chaque decision conserve les versions de grilles et de seuils qui l'ont
  produite : une revision ulterieure ne modifie jamais une decision passee.
- Non-repudiation : une note soumise n'est jamais modifiee en place ; toute
  correction cree une nouvelle evaluation (`revision_of`) motivee et tracee.
"""
import uuid

from django.db import models

from contact.catalog import PROVINCES


class GridCode(models.TextChoices):
    IVP = "IVP", "Indice de Valeur Partagee (MPME)"
    PCL = "PCL", "Plan de Conformite au Contenu Local (donneur d'ordre)"
    IAC = "IAC", "Barometre citoyen d'acceptabilite communautaire"
    IIAC = "IIAC", "Indice d'integrite et anti-corruption"
    SIC = "SIC", "Score international complementaire"


class GridStatus(models.TextChoices):
    DRAFT = "DRAFT"
    PUBLISHED = "PUBLISHED"
    RETIRED = "RETIRED"


class GridTemplate(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=8, choices=GridCode.choices)
    version = models.PositiveIntegerField()
    title = models.CharField(max_length=255)
    status = models.CharField(max_length=16, choices=GridStatus.choices, default=GridStatus.DRAFT)
    max_total = models.DecimalField(max_digits=6, decimal_places=2)
    # Regles de grille : minimum par pilier (ex. IVP v2 : Pilier 2 >= 15, veto social ; 12 en v1).
    pillar_minimums = models.JSONField(default=dict, blank=True)
    source_url = models.CharField(max_length=500, blank=True, default="")
    source_date = models.DateField(null=True, blank=True)
    change_note = models.TextField(blank=True, default="")
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "arb_grid_templates"
        constraints = [models.UniqueConstraint(fields=["code", "version"], name="uniq_grid_code_version")]
        ordering = ["code", "-version"]


class Pillar(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    grid = models.ForeignKey(GridTemplate, on_delete=models.CASCADE, related_name="pillars")
    code = models.CharField(max_length=8)
    kind = models.CharField(max_length=16, default="PILIER")
    title = models.CharField(max_length=300)
    max_points = models.DecimalField(max_digits=6, decimal_places=2)
    order = models.PositiveIntegerField()

    class Meta:
        db_table = "arb_pillars"
        ordering = ["order"]


class Criterion(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    grid = models.ForeignKey(GridTemplate, on_delete=models.CASCADE, related_name="criteria")
    pillar = models.ForeignKey(Pillar, on_delete=models.CASCADE, related_name="criteria")
    ref = models.CharField(max_length=16)
    label = models.TextField()
    scale = models.TextField()
    max_points = models.DecimalField(max_digits=6, decimal_places=2)
    proof = models.TextField(blank=True, default="")
    control_body = models.TextField(blank=True, default="")
    # Ligne du critere dans le classeur source : sert a la somme de controle
    # SUMPRODUCT(note, ROW()) pour comparer avec la version Excel signee.
    sheet_row = models.PositiveIntegerField()
    # Critere verrou : une note nulle disqualifie la grille entiere.
    is_lock = models.BooleanField(default=False)
    order = models.PositiveIntegerField()

    class Meta:
        db_table = "arb_criteria"
        ordering = ["order"]
        constraints = [models.UniqueConstraint(fields=["grid", "ref"], name="uniq_grid_criterion_ref")]


class ThresholdSet(models.Model):
    """Seuils du moteur (paliers unifies 35/60/85 du MoU et des classeurs), versionnes."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    version = models.PositiveIntegerField(unique=True)
    is_active = models.BooleanField(default=False)
    class_a_min = models.DecimalField(max_digits=5, decimal_places=2, default=85)
    class_b_min = models.DecimalField(max_digits=5, decimal_places=2, default=60)
    class_c_min = models.DecimalField(max_digits=5, decimal_places=2, default=35)
    iiac_reject_below = models.DecimalField(max_digits=5, decimal_places=2, default=35)
    iiac_clear_from = models.DecimalField(max_digits=5, decimal_places=2, default=60)
    iac_veto_below = models.DecimalField(max_digits=5, decimal_places=2, default=35)
    discordance_min_gap = models.DecimalField(max_digits=5, decimal_places=2, default=30)
    lso_weight_pcl = models.DecimalField(max_digits=4, decimal_places=3, default=0.5)
    lso_weight_iac = models.DecimalField(max_digits=4, decimal_places=3, default=0.5)
    rse_max_delay_months = models.PositiveIntegerField(default=6)
    # Le Cahier V3.6 vise « le Pilier 4 PCL » ; parametrable car ce pilier porte
    # aujourd'hui sur les delais de paiement (ecart signale a la Coordination).
    rse_zeroed_pcl_pillar = models.CharField(max_length=8, default="P4")
    note = models.TextField(blank=True, default="")
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "arb_threshold_sets"
        ordering = ["-version"]


class EntityKind(models.TextChoices):
    SME = "SME", "MPME / sous-traitant"
    PRINCIPAL = "PRINCIPAL", "Donneur d'ordre / concessionnaire"


class EvaluatedEntity(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(max_length=16, choices=EntityKind.choices)
    name = models.CharField(max_length=200)
    rccm = models.CharField(max_length=60, blank=True, default="")
    nif = models.CharField(max_length=60, blank=True, default="")
    arsp_number = models.CharField(max_length=60, blank=True, default="")
    sector = models.CharField(max_length=200, blank=True, default="")
    territory = models.CharField(max_length=200, blank=True, default="")
    owner = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="evaluated_entities")
    # Blocage du compte (sas d'integrite IIAC < 35) : aucune transaction possible.
    is_blocked = models.BooleanField(default=False)
    blocked_reason = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "arb_entities"


class BeneficialOwner(models.Model):
    """Registre des beneficiaires effectifs (IIAC AC1.1, controle des prete-noms)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    entity = models.ForeignKey(EvaluatedEntity, on_delete=models.CASCADE, related_name="beneficial_owners")
    full_name = models.CharField(max_length=200)
    nationality = models.CharField(max_length=80)
    share_percent = models.DecimalField(max_digits=5, decimal_places=2)
    is_pep = models.BooleanField(default=False)
    verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "arb_beneficial_owners"


class EvaluationStatus(models.TextChoices):
    DRAFT = "DRAFT"
    SUBMITTED = "SUBMITTED"
    UNDER_AUDIT = "UNDER_AUDIT"
    VALIDATED = "VALIDATED"
    CONTESTED = "CONTESTED"
    SUPERSEDED = "SUPERSEDED"


class Evaluation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    entity = models.ForeignKey(EvaluatedEntity, on_delete=models.PROTECT, related_name="evaluations")
    grid = models.ForeignKey(GridTemplate, on_delete=models.PROTECT, related_name="evaluations")
    period = models.CharField(max_length=16)
    status = models.CharField(max_length=16, choices=EvaluationStatus.choices, default=EvaluationStatus.DRAFT)
    total_score = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    classification = models.CharField(max_length=16, blank=True, default="")
    is_disqualified = models.BooleanField(default=False)
    lock_reasons = models.JSONField(default=list, blank=True)
    pillar_scores = models.JSONField(default=dict, blank=True)
    sumproduct_checksum = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    content_hash = models.CharField(max_length=64, blank=True, default="")
    # Campagne IAC recevable qui a produit cette evaluation (grille IAC uniquement).
    campaign = models.ForeignKey("collecte.Campaign", null=True, blank=True, on_delete=models.PROTECT, related_name="evaluations")
    revision_of = models.ForeignKey("self", null=True, blank=True, on_delete=models.PROTECT, related_name="revisions")
    revision_reason = models.TextField(blank=True, default="")
    created_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    submitted_at = models.DateTimeField(null=True, blank=True)
    validated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    validated_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "arb_evaluations"
        indexes = [models.Index(fields=["entity", "grid", "period"])]


class CriterionScore(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    evaluation = models.ForeignKey(Evaluation, on_delete=models.CASCADE, related_name="scores")
    criterion = models.ForeignKey(Criterion, on_delete=models.PROTECT, related_name="+")
    score = models.DecimalField(max_digits=6, decimal_places=2)
    comment = models.TextField(blank=True, default="")
    evidence = models.ManyToManyField("documents.Document", blank=True, related_name="criterion_scores", db_table="arb_score_evidence")

    class Meta:
        db_table = "arb_criterion_scores"
        constraints = [models.UniqueConstraint(fields=["evaluation", "criterion"], name="uniq_evaluation_criterion")]


class Contestation(models.Model):
    class Status(models.TextChoices):
        OPEN = "OPEN"
        ACCEPTED = "ACCEPTED"
        REJECTED = "REJECTED"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    evaluation = models.ForeignKey(Evaluation, on_delete=models.PROTECT, related_name="contestations")
    raised_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    reason = models.TextField()
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OPEN)
    resolution = models.TextField(blank=True, default="")
    resolved_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    resolved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "arb_contestations"


class RseDotation(models.Model):
    """Dotation RSE de 0,3 % du chiffre d'affaires (Art. 258 bis, Code minier) due par un donneur d'ordre."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    entity = models.ForeignKey(EvaluatedEntity, on_delete=models.PROTECT, related_name="rse_dotations")
    period = models.CharField(max_length=16)
    amount_due = models.DecimalField(max_digits=16, decimal_places=2)
    due_date = models.DateField()
    amount_paid = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    paid_at = models.DateField(null=True, blank=True)
    proof = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "arb_rse_dotations"


class DecisionOutcome(models.TextChoices):
    LICENSED = "LICENSED", "LSO validée"
    INTEGRITY_REJECTED = "INTEGRITY_REJECTED", "Rejet : disjoncteur d'intégrité"
    PCL_DISQUALIFIED = "PCL_DISQUALIFIED", "Rejet : verrou contenu local"
    COMMUNITY_VETO = "COMMUNITY_VETO", "Veto communautaire"
    DISCORDANCE = "DISCORDANCE", "Discordance majeure"


class LsoStage(models.TextChoices):
    DRAFT = "DRAFT", "Brouillon"
    NOTIFIED = "NOTIFIED", "Projet notifié"
    DECIDED = "DECIDED", "Décision rendue"
    PUBLISHED = "PUBLISHED", "Publiée"


class AttestationStatus(models.TextChoices):
    IN_FORCE = "IN_FORCE", "En vigueur"
    EXPIRED = "EXPIRED", "Expirée"
    UNDER_REVIEW = "UNDER_REVIEW", "En réévaluation"
    WITHDRAWN = "WITHDRAWN", "Retirée"
    REPLACED = "REPLACED", "Remplacée"


class LsoSector(models.TextChoices):
    MINES = "MINES", "Mines et carrières"
    HYDROCARBURES = "HYDROCARBURES", "Hydrocarbures"
    ENERGIE = "ENERGIE", "Énergie"
    AGRO_INDUSTRIE = "AGRO_INDUSTRIE", "Agro-industrie et plantations"
    FORETS = "FORETS", "Forêts"
    INFRASTRUCTURES = "INFRASTRUCTURES", "Infrastructures"
    INDUSTRIE = "INDUSTRIE", "Industrie"
    AUTRE = "AUTRE", "Autre"


PROVINCE_CHOICES = [(p, p) for p in PROVINCES]


class Decision(models.Model):
    """Decision LSO motivee pour un donneur d'ordre et une periode."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    entity = models.ForeignKey(EvaluatedEntity, on_delete=models.PROTECT, related_name="decisions")
    period = models.CharField(max_length=16)
    threshold_set = models.ForeignKey(ThresholdSet, on_delete=models.PROTECT, related_name="decisions")
    iiac_evaluation = models.ForeignKey(Evaluation, on_delete=models.PROTECT, related_name="+")
    pcl_evaluation = models.ForeignKey(Evaluation, on_delete=models.PROTECT, related_name="+")
    iac_evaluation = models.ForeignKey(Evaluation, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    iiac_score = models.DecimalField(max_digits=6, decimal_places=2)
    pcl_score = models.DecimalField(max_digits=6, decimal_places=2)
    pcl_score_effective = models.DecimalField(max_digits=6, decimal_places=2)
    iac_score = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    lso_score = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    classification = models.CharField(max_length=2)
    outcome = models.CharField(max_length=24, choices=DecisionOutcome.choices)
    integrity_gate = models.CharField(max_length=16)
    forensic_audit_required = models.BooleanField(default=False)
    locks = models.JSONField(default=list)
    # Histogramme bi-axial (Cahier V3.6 §3.2) : pour chaque axe, % declare (PCL) et % constate (IAC).
    axes = models.JSONField(default=list, blank=True)
    rationale = models.TextField()
    content_hash = models.CharField(max_length=64)
    decided_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    decided_at = models.DateTimeField()
    # Document PDF de la decision motivee, remis a l'entreprise (jamais public ; ce n'est pas une attestation).
    decision_document = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    # --- Dossier LSO et index public (specification GCL-LSO-2026-01-DEV, sections 5 et 6) ---------------------
    # Donnees d'evaluation du site, saisies par le Comite d'evaluation LSO du Programme a l'etat brouillon.
    site = models.CharField(max_length=200, blank=True, default="")
    province = models.CharField(max_length=40, blank=True, default="", choices=PROVINCE_CHOICES)
    lso_sector = models.CharField(max_length=24, blank=True, default="", choices=LsoSector.choices)
    eliminatory_clause = models.BooleanField(default=False)
    total_note = models.PositiveSmallIntegerField(null=True, blank=True)
    pillar_notes = models.JSONField(default=list, blank=True)
    indicator_notes = models.JSONField(default=list, blank=True)
    gcl_group_link = models.BooleanField(default=False)
    # Cycle : brouillon -> projet notifie (contradiction de 30 jours) -> decision rendue -> publiee.
    stage = models.CharField(max_length=16, choices=LsoStage.choices, default=LsoStage.DRAFT)
    project_notified_on = models.DateField(null=True, blank=True)
    committee_decided_on = models.DateField(null=True, blank=True)
    committee_reasons = models.TextField(blank=True, default="")
    committee_validated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    committee_validated_at = models.DateTimeField(null=True, blank=True)
    # Reevaluation : la nouvelle decision remplace (classes A, B) ou fait retirer (classes C, D) l'attestation publiee.
    supersedes = models.ForeignKey("self", null=True, blank=True, on_delete=models.PROTECT, related_name="superseded_by")
    # Attestation LSO : attribuee par le systeme a la publication, classes A et B seulement.
    attestation_number = models.CharField(max_length=20, null=True, blank=True, unique=True)
    published_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    valid_until = models.DateField(null=True, blank=True)
    attestation_status = models.CharField(max_length=16, blank=True, default="", choices=AttestationStatus.choices)
    withdrawn_at = models.DateTimeField(null=True, blank=True)
    withdrawal_reason = models.TextField(blank=True, default="")

    class Meta:
        db_table = "arb_decisions"
        ordering = ["-decided_at"]
        constraints = [
            # Les classes C et D ne recoivent jamais de numero d'attestation (ni de publication).
            models.CheckConstraint(
                condition=models.Q(attestation_number__isnull=True)
                | (models.Q(classification__in=["A", "B"]) & models.Q(eliminatory_clause=False)),
                name="arb_decision_attestation_ab_only",
            ),
        ]

    @property
    def file_number(self) -> str:
        """Reference interne du dossier d'evaluation (toutes classes), jamais publiee."""
        return f"DOS-LSO-{self.decided_at:%Y}-{str(self.id)[:8].upper()}"


class DecisionObservation(models.Model):
    """Observations de l'entreprise pendant la contradiction de 30 jours (deposees par elle ou enregistrees par le Comite)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    decision = models.ForeignKey(Decision, on_delete=models.PROTECT, related_name="observations")
    author = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "arb_decision_observations"
        ordering = ["created_at"]


class HistoryKind(models.TextChoices):
    PUBLICATION = "PUBLICATION", "Publication"
    CORRECTION = "CORRECTION", "Correction"
    WITHDRAWAL = "WITHDRAWAL", "Retrait"
    REEVALUATION = "REEVALUATION", "Réévaluation"
    REPLACEMENT = "REPLACEMENT", "Remplacement"
    EXPIRY = "EXPIRY", "Expiration"


class DecisionHistory(models.Model):
    """Historique public d'une attestation (corrections, retraits, reevaluations) : ajout seul, jamais modifie."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    decision = models.ForeignKey(Decision, on_delete=models.PROTECT, related_name="history")
    kind = models.CharField(max_length=16, choices=HistoryKind.choices)
    summary = models.TextField()
    reason = models.TextField(blank=True, default="")
    before = models.JSONField(default=dict, blank=True)
    after = models.JSONField(default=dict, blank=True)
    actor = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "arb_decision_history"
        ordering = ["created_at"]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ValueError("L'historique d'une attestation LSO n'est jamais modifie.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValueError("L'historique d'une attestation LSO n'est jamais supprime.")


class AttestationCounter(models.Model):
    """Compteur annuel des numeros d'attestation GCL-LSO-AAAA-NNNNN (verrouille a chaque attribution)."""

    year = models.PositiveSmallIntegerField(primary_key=True)
    last = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "arb_attestation_counters"


class IndexAction(models.TextChoices):
    ACTIVATE = "ACTIVATE", "Activation de l'index"
    DEACTIVATE = "DEACTIVATE", "Désactivation de l'index"
    REHEARSAL_START = "REHEARSAL_START", "Début de la répétition"
    REHEARSAL_END = "REHEARSAL_END", "Fin de la répétition"


class IndexActionStatus(models.TextChoices):
    PENDING = "PENDING", "En attente de la seconde validation"
    CONFIRMED = "CONFIRMED", "Exécutée"
    CANCELLED = "CANCELLED", "Annulée"
    EXPIRED = "EXPIRED", "Expirée"


class IndexActivation(models.Model):
    """
    Journal des actions sur l'index public LSO (activation, desactivation, repetition), a double validation :
    un compte de la Coordination Generale demande, un second compte distinct confirme. Jamais d'activation automatique.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    action = models.CharField(max_length=16, choices=IndexAction.choices)
    status = models.CharField(max_length=16, choices=IndexActionStatus.choices, default=IndexActionStatus.PENDING)
    reason = models.TextField(blank=True, default="")
    requested_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    requested_at = models.DateTimeField()
    expires_at = models.DateTimeField()
    confirmed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    confirmed_at = models.DateTimeField(null=True, blank=True)
    closed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "arb_index_activations"
        ordering = ["-requested_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(confirmed_by__isnull=True) | ~models.Q(confirmed_by=models.F("requested_by")),
                name="arb_index_activation_two_accounts",
            ),
            models.UniqueConstraint(fields=["status"], condition=models.Q(status="PENDING"), name="arb_index_activation_one_pending"),
        ]


class AuditorInvitation(models.Model):
    """Invitation nominative d'un auditeur, emise par la Coordination ou l'ARSP, jamais par l'entite auditee (MoU §13.1)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    auditor = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="audit_invitations")
    entity = models.ForeignKey(EvaluatedEntity, on_delete=models.PROTECT, related_name="auditor_invitations")
    issued_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    mission = models.TextField()
    starts_at = models.DateTimeField()
    expires_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "arb_auditor_invitations"


class AuditCertification(models.Model):
    """Avis d'audit signe par un auditeur invite sur une evaluation."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    invitation = models.ForeignKey(AuditorInvitation, on_delete=models.PROTECT, related_name="certifications")
    evaluation = models.ForeignKey(Evaluation, on_delete=models.PROTECT, related_name="certifications")
    opinion = models.CharField(max_length=24)
    report = models.TextField()
    report_document = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    signed_hash = models.CharField(max_length=64)
    signed_at = models.DateTimeField()

    class Meta:
        db_table = "arb_audit_certifications"


class PlatformSetting(models.Model):
    """Parametres de gouvernance modifiables par l'administration (ex. activation de l'index public)."""

    key = models.CharField(max_length=64, primary_key=True)
    value = models.JSONField()
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "arb_platform_settings"
