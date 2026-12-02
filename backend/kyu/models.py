"""
Modele de donnees du KYU Etudiant.

- `KyuDossier` : un dossier par tentative ; un compte etudiant peut en avoir
  plusieurs (rejet puis nouveau dossier, ou modification apres validation,
  KYU-DON-03). Le plus recent gouverne l'acces au compte (kyu.gate).
- Les noms et identifiants sont stockes tels que saisis ET normalises
  (majuscules, sans accents) pour les controles d'unicite (KYU-DON-01).
- Les pieces sont chiffrees dans le stockage objet ; seules les metadonnees
  sont en base (KYU-CAP-09/10).
"""

import uuid

from django.db import models
from django.db.models import Q

from kyu.enums import (
    AdminLevel,
    AlertCode,
    AppealStatus,
    CloseReason,
    DossierStatus,
    ExclusionKind,
    GridPoint,
    GridVerdict,
    PieceKind,
    Proposal,
    RejectReason,
    ScanVerdict,
    Sex,
)


class KyuParameter(models.Model):
    """Parametre de la section 12 modifie par l'administrateur ; absent = valeur par defaut (kyu.params)."""

    key = models.CharField(max_length=64, primary_key=True)
    value = models.JSONField(null=True)
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "kyu_parameters"


class AdminDivision(models.Model):
    """Referentiel administratif (section 5, Localisation), editable par l'administrateur."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    level = models.CharField(max_length=16, choices=AdminLevel.choices)
    name = models.CharField(max_length=120)
    code = models.CharField(max_length=40, null=True, blank=True)
    parent = models.ForeignKey("self", null=True, blank=True, on_delete=models.PROTECT, related_name="children")
    is_active = models.BooleanField(default=True)
    # Point ouvert §14 : referentiel a valider par l'autorite competente.
    to_validate = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "kyu_admin_divisions"
        constraints = [
            models.UniqueConstraint(fields=["parent", "level", "name"], name="uniq_kyu_division_name"),
            # PostgreSQL considere deux parents NULL comme distincts : contrainte dediee aux provinces.
            models.UniqueConstraint(fields=["level", "name"], condition=Q(parent__isnull=True), name="uniq_kyu_division_root_name"),
        ]
        indexes = [models.Index(fields=["parent", "is_active"])]


class KyuDossier(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=20, unique=True)
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="kyu_dossiers")
    status = models.CharField(max_length=32, choices=DossierStatus.choices, default=DossierStatus.DRAFT, db_index=True)
    previous_dossier = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    # --- Etape 1 : compte ---
    data_policy_accepted_at = models.DateTimeField(null=True, blank=True)
    phone = models.CharField(max_length=20, null=True, blank=True, db_index=True)
    phone_verified_at = models.DateTimeField(null=True, blank=True)
    email = models.CharField(max_length=255)
    registration_ip = models.CharField(max_length=64, null=True, blank=True, db_index=True)
    submit_ip = models.CharField(max_length=64, null=True, blank=True, db_index=True)
    # En-tete X-Device-Id (identifiant aleatoire genere par le front) : sha256 seul, jamais la valeur.
    device_id_hash = models.CharField(max_length=64, null=True, blank=True, db_index=True)
    # Empreinte de l'appareil = sha256(identifiant | user-agent) (KYU-EXC-01).
    device_fingerprint = models.CharField(max_length=64, null=True, blank=True, db_index=True)

    # --- Etape 2 : identite (saisie manuelle, aucune OCR) ---
    last_name = models.CharField(max_length=60, blank=True, default="")
    last_name_norm = models.CharField(max_length=60, blank=True, default="")
    post_name = models.CharField(max_length=60, blank=True, default="")
    post_name_norm = models.CharField(max_length=60, blank=True, default="")
    first_names = models.CharField(max_length=80, blank=True, default="")
    first_names_norm = models.CharField(max_length=80, blank=True, default="")
    sex = models.CharField(max_length=1, choices=Sex.choices, blank=True, default="")
    birth_date = models.DateField(null=True, blank=True)
    birth_place = models.CharField(max_length=80, blank=True, default="")
    birth_place_norm = models.CharField(max_length=80, blank=True, default="")
    nationality = models.CharField(max_length=2, blank=True, default="")
    province = models.ForeignKey(AdminDivision, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    city = models.ForeignKey(AdminDivision, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    commune = models.ForeignKey(AdminDivision, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    # Referentiel partiel (point ouvert §14) : saisie libre si la ville/territoire n'a aucune subdivision connue.
    commune_text = models.CharField(max_length=80, blank=True, default="")
    address = models.CharField(max_length=200, blank=True, default="")
    id_type = models.CharField(max_length=32, blank=True, default="")
    id_number = models.CharField(max_length=40, blank=True, default="")
    id_number_norm = models.CharField(max_length=40, blank=True, default="", db_index=True)
    id_issue_date = models.DateField(null=True, blank=True)
    id_expiry_date = models.DateField(null=True, blank=True)
    id_issuing_authority = models.CharField(max_length=120, blank=True, default="")
    id_issue_place = models.CharField(max_length=80, blank=True, default="")

    # --- Etape 5 : parcours ---
    university = models.ForeignKey("guichets.University", null=True, blank=True, on_delete=models.PROTECT, related_name="kyu_dossiers")
    faculty = models.CharField(max_length=150, blank=True, default="")
    department = models.CharField(max_length=150, blank=True, default="")
    level = models.CharField(max_length=32, blank=True, default="")
    student_number = models.CharField(max_length=40, blank=True, default="")
    student_number_norm = models.CharField(max_length=40, blank=True, default="", db_index=True)
    academic_year = models.CharField(max_length=9, blank=True, default="")

    # --- Soumission (T1) : declaration sur l'honneur signee (KYU-INS-08) ---
    declaration_version = models.CharField(max_length=20, blank=True, default="")
    declaration_signed_at = models.DateTimeField(null=True, blank=True)
    declaration_ip = models.CharField(max_length=64, null=True, blank=True)
    declaration_user_agent = models.CharField(max_length=255, null=True, blank=True)
    # sha256(texte de la declaration + instantane canonique du dossier et des empreintes des pieces).
    declaration_hash = models.CharField(max_length=64, blank=True, default="")
    submitted_at = models.DateTimeField(null=True, blank=True)
    control_results = models.JSONField(null=True, blank=True)

    # --- SLA (KYU-SLA-01 a 03) ---
    sla_consumed_seconds = models.IntegerField(default=0)
    sla_running_since = models.DateTimeField(null=True, blank=True)
    sla_deadline = models.DateTimeField(null=True, blank=True, db_index=True)
    escalated_at = models.DateTimeField(null=True, blank=True)
    sla_breached_at = models.DateTimeField(null=True, blank=True)
    sla_elapsed_at_decision = models.IntegerField(null=True, blank=True)

    # --- Revue ---
    supervisor_queue = models.BooleanField(default=False, db_index=True)
    assigned_supervisor = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    locked_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    locked_until = models.DateTimeField(null=True, blank=True)
    review_round = models.IntegerField(default=0)
    instructor = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    proposal = models.CharField(max_length=32, choices=Proposal.choices, blank=True, default="")
    reject_reason = models.CharField(max_length=32, choices=RejectReason.choices, blank=True, default="")
    reject_comment = models.TextField(blank=True, default="")
    is_fraud = models.BooleanField(default=False)
    proposed_at = models.DateTimeField(null=True, blank=True)
    returned_comment = models.TextField(blank=True, default="")
    # Reviseurs ecartes de ce dossier a la reouverture apres recours (« un autre verificateur »).
    excluded_reviewer_ids = models.JSONField(default=list, blank=True)

    # --- Complement (KYU-REV-08/09) ---
    complement_count = models.IntegerField(default=0)
    complement_pieces = models.JSONField(default=list, blank=True)
    complement_requested_at = models.DateTimeField(null=True, blank=True)
    complement_deadline = models.DateTimeField(null=True, blank=True)
    complement_mid_reminder_at = models.DateTimeField(null=True, blank=True)
    complement_eve_reminder_at = models.DateTimeField(null=True, blank=True)
    complement_history = models.JSONField(default=list, blank=True)

    # --- Decision ---
    decided_at = models.DateTimeField(null=True, blank=True)
    decided_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    resubmission_allowed_at = models.DateTimeField(null=True, blank=True)
    superseded_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoked_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    revoke_reason = models.TextField(blank=True, default="")
    closed_at = models.DateTimeField(null=True, blank=True)
    close_reason = models.CharField(max_length=32, choices=CloseReason.choices, blank=True, default="")
    draft_reminder_at = models.DateTimeField(null=True, blank=True)

    # --- Conservation (section 11) ---
    video_purged_at = models.DateTimeField(null=True, blank=True)
    data_purged_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "kyu_dossiers"
        indexes = [
            models.Index(fields=["user", "created_at"]),
            models.Index(fields=["status", "sla_deadline"]),
        ]
        constraints = [
            # KYU-DON-02 : une meme identite (numero de piece + date et lieu de naissance) n'est validee qu'une fois.
            models.UniqueConstraint(
                fields=["id_number_norm", "birth_date", "birth_place_norm"],
                condition=Q(status="VALIDATED", superseded_at__isnull=True),
                name="uniq_kyu_validated_identity",
            )
        ]

    @property
    def first_name(self) -> str:
        """Premier prenom : seule donnee nominative reprise dans les messages (KYU-NOT-01)."""
        return (self.first_names or "").split(" ")[0] or "Madame, Monsieur"


class KyuVideoChallenge(models.Model):
    """KYU-VID-01/06 : geste tire au sort par le serveur pour chaque tentative ; usage unique."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    dossier = models.ForeignKey(KyuDossier, on_delete=models.CASCADE, related_name="video_challenges")
    gesture = models.CharField(max_length=40)
    gesture_label = models.CharField(max_length=120)
    issued_at = models.DateTimeField()
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "kyu_video_challenges"


class KyuPiece(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    dossier = models.ForeignKey(KyuDossier, on_delete=models.CASCADE, related_name="pieces")
    kind = models.CharField(max_length=24, choices=PieceKind.choices)
    slot = models.IntegerField(default=1)
    academic_year = models.CharField(max_length=9, blank=True, default="")
    mime_type = models.CharField(max_length=40)
    size_bytes = models.IntegerField()
    # KYU-CAP-10 : empreinte du fichier tel que recu (avant neutralisation), et du contenu stocke.
    sha256_received = models.CharField(max_length=64, db_index=True)
    sha256_stored = models.CharField(max_length=64, blank=True, default="")
    storage_key = models.CharField(max_length=500, blank=True, default="")
    encryption_iv_base64 = models.CharField(max_length=64, blank=True, default="")
    scan_status = models.CharField(max_length=16, choices=ScanVerdict.choices)
    scan_detail = models.CharField(max_length=255, blank=True, default="")
    quarantined = models.BooleanField(default=False)
    # KYU-CAP-09 : metadonnees techniques extraites AVANT neutralisation, et indices de retouche.
    metadata = models.JSONField(default=dict, blank=True)
    retouch_flags = models.JSONField(default=list, blank=True)
    width = models.IntegerField(null=True, blank=True)
    height = models.IntegerField(null=True, blank=True)
    page_count = models.IntegerField(null=True, blank=True)
    # AUTO-08 : dHash 64 bits (entier signe pour tenir dans un bigint PostgreSQL).
    phash = models.BigIntegerField(null=True, blank=True)
    # KYU-VID-04 : geste demande enregistre avec la video.
    challenge = models.ForeignKey(KyuVideoChallenge, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    gesture = models.CharField(max_length=40, blank=True, default="")
    gesture_label = models.CharField(max_length=120, blank=True, default="")
    is_current = models.BooleanField(default=True)
    superseded_at = models.DateTimeField(null=True, blank=True)
    purged_at = models.DateTimeField(null=True, blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "kyu_pieces"
        indexes = [models.Index(fields=["dossier", "kind", "is_current"]), models.Index(fields=["phash"])]
        constraints = [
            models.UniqueConstraint(fields=["dossier", "kind", "slot"], condition=Q(is_current=True), name="uniq_kyu_current_piece_slot")
        ]


class KyuAlert(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    dossier = models.ForeignKey(KyuDossier, on_delete=models.CASCADE, related_name="alerts")
    code = models.CharField(max_length=32, choices=AlertCode.choices)
    control = models.CharField(max_length=8)
    explanation = models.TextField()
    details = models.JSONField(default=dict, blank=True)
    # Empeche de dupliquer la meme alerte lorsque les controles sont rejoues apres un complement.
    signature = models.CharField(max_length=64)
    review_comment = models.TextField(blank=True, default="")
    dismissed = models.BooleanField(null=True, blank=True)
    reviewed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "kyu_alerts"
        constraints = [models.UniqueConstraint(fields=["dossier", "signature"], name="uniq_kyu_alert_signature")]


class KyuGridEntry(models.Model):
    """KYU-REV-06 : un point de grille par tour de revue (un tour = une prise ou un renvoi T12)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    dossier = models.ForeignKey(KyuDossier, on_delete=models.CASCADE, related_name="grid_entries")
    review_round = models.IntegerField()
    point = models.CharField(max_length=2, choices=GridPoint.choices)
    verdict = models.CharField(max_length=16, choices=GridVerdict.choices)
    comment = models.TextField(blank=True, default="")
    reviewer = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "kyu_grid_entries"
        constraints = [models.UniqueConstraint(fields=["dossier", "review_round", "point"], name="uniq_kyu_grid_point")]


class KyuConflict(models.Model):
    """KYU-ACT-02 : un agent en conflit d'interets ne peut plus jamais acceder au dossier."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    dossier = models.ForeignKey(KyuDossier, on_delete=models.CASCADE, related_name="conflicts")
    agent = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    reason = models.TextField(blank=True, default="")
    declared_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "kyu_conflicts"
        constraints = [models.UniqueConstraint(fields=["dossier", "agent"], name="uniq_kyu_conflict")]


class KyuExclusionEntry(models.Model):
    """
    Liste d'exclusion (KYU-EXC-01/02). La valeur n'est conservee qu'en empreinte
    HMAC (rapprochement par egalite) et sous forme masquee pour l'affichage.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(max_length=20, choices=ExclusionKind.choices)
    value_hash = models.CharField(max_length=64, db_index=True)
    value_masked = models.CharField(max_length=80)
    source_dossier = models.ForeignKey(KyuDossier, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    reason = models.TextField()
    added_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    added_at = models.DateTimeField(auto_now_add=True)
    removed_at = models.DateTimeField(null=True, blank=True)
    removed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    removal_reason = models.TextField(blank=True, default="")

    class Meta:
        db_table = "kyu_exclusions"


class KyuAppeal(models.Model):
    """Recours ecrit apres un rejet : un seul par dossier, examine par un superviseur (ajout a la specification)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    dossier = models.OneToOneField(KyuDossier, on_delete=models.CASCADE, related_name="appeal")
    text = models.TextField()
    filed_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(max_length=16, choices=AppealStatus.choices, default=AppealStatus.PENDING, db_index=True)
    decided_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    decided_at = models.DateTimeField(null=True, blank=True)
    decision_comment = models.TextField(blank=True, default="")

    class Meta:
        db_table = "kyu_appeals"


class KyuRoleApproval(models.Model):
    """
    Un role KYU_VERIFIER / KYU_SUPERVISOR attribue par un administrateur reste
    inactif tant qu'un AUTRE superviseur approuve n'a pas valide l'attribution :
    un administrateur ne peut pas s'ouvrir seul l'acces aux pieces. Supprimer
    l'attribution supprime l'approbation (une reattribution doit etre reapprouvee).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    assignment = models.OneToOneField("accounts.UserRoleAssignment", on_delete=models.CASCADE, related_name="kyu_approval")
    approved_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    # Amorcage : premier superviseur cree en ligne de commande sur le serveur (kyu_bootstrap_supervisor).
    bootstrap = models.BooleanField(default=False)
    approved_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "kyu_role_approvals"


class WebAuthnCredential(models.Model):
    """KYU-SEC-05 : cle de securite enregistree par un verificateur ou un superviseur."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="webauthn_credentials")
    credential_id = models.CharField(max_length=512, unique=True)  # base64url
    public_key = models.TextField()  # base64url (COSE)
    sign_count = models.BigIntegerField(default=0)
    transports = models.JSONField(default=list, blank=True)
    aaguid = models.CharField(max_length=64, blank=True, default="")
    attachment = models.CharField(max_length=20, blank=True, default="")
    name = models.CharField(max_length=80, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "kyu_webauthn_credentials"
