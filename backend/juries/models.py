"""
Organisation des jurys du Programme et suivi-evaluation consolide (dossier v3.1, Partie C, section 3).

Une session (`JurySession`) reunit un jury : Jury Special (issue des memoires-projets), jury de
selection des candidatures ou jury du Bootcamp industriel NMVF. Elle porte sa composition
(`Member`, par college), ses dossiers (`SessionDossier`), les convocations et leurs accuses de
reception, l'engagement de confidentialite et la declaration de conflit d'interets de chaque membre
(prealables a tout acces aux dossiers), les notes individuelles sur la grille de la session, la
deliberation (une decision par dossier), le proces-verbal signe electroniquement, la publication et
le suivi de la certification des resultats par le cabinet independant.

Tables en ajout seul (declencheurs PostgreSQL, migration 0002) : convocations, accuses, engagements,
declarations, retraits, evaluations et notes, decisions, proces-verbaux et signatures, historique de
la certification, rapports d'activite. Une erreur se corrige par une nouvelle ligne, jamais par une
modification.
"""

import uuid

from django.db import models


class SessionKind(models.TextChoices):
    JURY_SPECIAL = "JURY_SPECIAL", "Jury Spécial"
    SELECTION_CANDIDATURES = "SELECTION_CANDIDATURES", "Sélection des candidatures"
    BOOTCAMP_NMVF = "BOOTCAMP_NMVF", "Bootcamp industriel NMVF"


class SessionMode(models.TextChoices):
    PRESENTIEL = "PRESENTIEL", "Présentiel"
    VISIO = "VISIO", "Visioconférence"


class SessionStatus(models.TextChoices):
    PLANIFIEE = "PLANIFIEE", "Planifiée"
    CONVOQUEE = "CONVOQUEE", "Convocations envoyées"
    EN_EVALUATION = "EN_EVALUATION", "En évaluation"
    PV_EN_SIGNATURE = "PV_EN_SIGNATURE", "Procès-verbal en signature"
    PV_SIGNE = "PV_SIGNE", "Procès-verbal signé"
    PUBLIEE = "PUBLIEE", "Décisions publiées"
    ANNULEE = "ANNULEE", "Annulée"


class College(models.TextChoices):
    REFERENT_SCIENTIFIQUE = "REFERENT_SCIENTIFIQUE", "Référent scientifique"
    ENTREPRISE_PARTENAIRE = "ENTREPRISE_PARTENAIRE", "Entreprise partenaire"
    INVESTISSEUR = "INVESTISSEUR", "Investisseur"
    REGULATEUR = "REGULATEUR", "Régulateur"
    PROGRAMME = "PROGRAMME", "Représentant du Programme"


class DecisionOutcome(models.TextChoices):
    # Jury Special : issue du memoire-projet (followup.models.Outcome).
    CREATION_ENTREPRISE = "CREATION_ENTREPRISE", "Création d'entreprise"
    EMBAUCHE = "EMBAUCHE", "Embauche"
    BOOTCAMP = "BOOTCAMP", "Bootcamp de renforcement"
    # Selection des candidatures.
    RETENU = "RETENU", "Retenu"
    LISTE_ATTENTE = "LISTE_ATTENTE", "Liste d'attente"
    NON_RETENU = "NON_RETENU", "Non retenu"
    # Bootcamp industriel NMVF.
    ADMIS = "ADMIS", "Admis"
    AJOURNE = "AJOURNE", "Ajourné"


class CertificationStatus(models.TextChoices):
    A_TRANSMETTRE = "A_TRANSMETTRE", "À transmettre"
    TRANSMIS = "TRANSMIS", "Transmis au cabinet"
    EN_COURS = "EN_COURS", "Vérification en cours"
    CERTIFIE = "CERTIFIE", "Certifié"
    CERTIFIE_RESERVES = "CERTIFIE_RESERVES", "Certifié avec réserves"
    REFUSE = "REFUSE", "Certification refusée"


class EvaluationGrid(models.Model):
    """
    Grille d'evaluation d'un type de jury, versionnee : `criteria` = [{code, label, max}].
    Une version n'est jamais modifiee (seul `is_active` change) ; chaque session garde la version
    en vigueur a sa creation.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(max_length=24, choices=SessionKind.choices)
    version = models.PositiveIntegerField()
    criteria = models.JSONField()
    note = models.CharField(max_length=300, blank=True, default="")
    is_active = models.BooleanField(default=False)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "juries_grids"
        ordering = ["kind", "-version"]
        constraints = [models.UniqueConstraint(fields=["kind", "version"], name="uniq_jury_grid_version")]


class JurySession(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=24, unique=True)
    kind = models.CharField(max_length=24, choices=SessionKind.choices)
    title = models.CharField(max_length=220)
    scheduled_at = models.DateTimeField()
    ends_at = models.DateTimeField(null=True, blank=True)
    mode = models.CharField(max_length=16, choices=SessionMode.choices, default=SessionMode.PRESENTIEL)
    place = models.CharField(max_length=300, blank=True, default="")
    video_link = models.CharField(max_length=500, blank=True, default="")
    notes = models.TextField(blank=True, default="")
    status = models.CharField(max_length=20, choices=SessionStatus.choices, default=SessionStatus.PLANIFIEE)
    grid = models.ForeignKey(EvaluationGrid, on_delete=models.PROTECT, related_name="sessions")
    cancelled_reason = models.TextField(blank=True, default="")
    published_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "juries_sessions"
        ordering = ["scheduled_at"]
        indexes = [models.Index(fields=["status"]), models.Index(fields=["scheduled_at"])]


class Member(models.Model):
    """Membre d'une session : college, voix deliberative ; retire (et non supprime) apres convocation."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    session = models.ForeignKey(JurySession, on_delete=models.CASCADE, related_name="members")
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="jury_memberships")
    college = models.CharField(max_length=24, choices=College.choices)
    has_vote = models.BooleanField(default=True)
    organisation = models.CharField(max_length=200, blank=True, default="")
    is_president = models.BooleanField(default=False)
    withdrawn_at = models.DateTimeField(null=True, blank=True)
    withdrawn_reason = models.TextField(blank=True, default="")
    added_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "juries_members"
        ordering = ["college", "created_at"]
        constraints = [models.UniqueConstraint(fields=["session", "user"], name="uniq_jury_member")]


class SessionDossier(models.Model):
    """
    Dossier soumis au jury : dossier de suivi (Jury Special), candidature (selection) ou participant
    du Bootcamp NMVF (compte et/ou libelle libre). Libelle et nom du candidat figes a l'inscription.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    session = models.ForeignKey(JurySession, on_delete=models.CASCADE, related_name="dossiers")
    order = models.PositiveIntegerField(default=0)
    follow_up = models.ForeignKey("followup.FollowUp", null=True, blank=True, on_delete=models.PROTECT, related_name="jury_dossiers")
    # SET_NULL : `seed_demo --reset-demo` supprime les candidatures de demonstration.
    application = models.ForeignKey("applications.Application", null=True, blank=True, on_delete=models.SET_NULL, related_name="jury_dossiers")
    participant = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="jury_dossiers")
    title = models.CharField(max_length=300)
    candidate_name = models.CharField(max_length=200, blank=True, default="")
    summary = models.TextField(blank=True, default="")
    document = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.PROTECT, related_name="jury_dossiers")
    added_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "juries_dossiers"
        ordering = ["order", "created_at"]
        constraints = [
            models.UniqueConstraint(fields=["session", "follow_up"], condition=models.Q(follow_up__isnull=False), name="uniq_jury_followup"),
            models.UniqueConstraint(
                fields=["session", "application"], condition=models.Q(application__isnull=False), name="uniq_jury_application"
            ),
        ]


class Convocation(models.Model):
    """Convocation envoyee a un membre (une nouvelle a chaque replanification). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    session = models.ForeignKey(JurySession, on_delete=models.PROTECT, related_name="convocations")
    member = models.ForeignKey(Member, on_delete=models.PROTECT, related_name="convocations")
    number = models.PositiveIntegerField(default=1)
    scheduled_at = models.DateTimeField()
    mode = models.CharField(max_length=16, choices=SessionMode.choices)
    place = models.CharField(max_length=500, blank=True, default="")
    sent_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "juries_convocations"
        ordering = ["sent_at"]
        constraints = [models.UniqueConstraint(fields=["member", "number"], name="uniq_jury_convocation")]


class Acknowledgement(models.Model):
    """Accuse de reception d'une convocation par le membre. Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    convocation = models.OneToOneField(Convocation, on_delete=models.PROTECT, related_name="acknowledgement")
    member = models.ForeignKey(Member, on_delete=models.PROTECT, related_name="acknowledgements")
    acknowledged_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "juries_acknowledgements"


class ConfidentialityUndertaking(models.Model):
    """Engagement de confidentialite du membre pour la session (texte et empreinte figes). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    member = models.OneToOneField(Member, on_delete=models.PROTECT, related_name="confidentiality")
    text_version = models.CharField(max_length=20)
    text_hash = models.CharField(max_length=64)
    accepted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "juries_confidentiality"


class ConflictDeclaration(models.Model):
    """
    Declaration de conflit d'interets. `dossier` vide : declaration d'ensemble sur les dossiers de la
    session a sa date (« aucun autre conflit ») ; renseigne : conflit declare sur ce dossier (retrait
    automatique du membre de son evaluation). Ajout seul : un conflit declare ne se retire pas.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    session = models.ForeignKey(JurySession, on_delete=models.PROTECT, related_name="conflict_declarations")
    member = models.ForeignKey(Member, on_delete=models.PROTECT, related_name="conflict_declarations")
    dossier = models.ForeignKey(SessionDossier, null=True, blank=True, on_delete=models.PROTECT, related_name="conflict_declarations")
    has_conflict = models.BooleanField(default=False)
    nature = models.TextField(blank=True, default="")
    declared_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "juries_conflicts"
        ordering = ["declared_at"]


class Recusal(models.Model):
    """Retrait d'un membre de l'evaluation d'un dossier (conflit declare ou lien direct detecte). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    member = models.ForeignKey(Member, on_delete=models.PROTECT, related_name="recusals")
    dossier = models.ForeignKey(SessionDossier, on_delete=models.PROTECT, related_name="recusals")
    declaration = models.ForeignKey(ConflictDeclaration, null=True, blank=True, on_delete=models.PROTECT, related_name="recusals")
    reason = models.CharField(max_length=300)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "juries_recusals"
        constraints = [models.UniqueConstraint(fields=["member", "dossier"], name="uniq_jury_recusal")]


class Evaluation(models.Model):
    """Evaluation d'un dossier par un membre votant : note sur 20 et commentaire. Une par membre et dossier. Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    member = models.ForeignKey(Member, on_delete=models.PROTECT, related_name="evaluations")
    dossier = models.ForeignKey(SessionDossier, on_delete=models.PROTECT, related_name="evaluations")
    grid_version = models.PositiveIntegerField()
    total = models.DecimalField(max_digits=5, decimal_places=2)
    comment = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "juries_evaluations"
        ordering = ["created_at"]
        constraints = [models.UniqueConstraint(fields=["member", "dossier"], name="uniq_jury_evaluation")]


class Score(models.Model):
    """Note individuelle d'un critere de la grille. Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    evaluation = models.ForeignKey(Evaluation, on_delete=models.PROTECT, related_name="scores")
    member = models.ForeignKey(Member, on_delete=models.PROTECT, related_name="scores")
    dossier = models.ForeignKey(SessionDossier, on_delete=models.PROTECT, related_name="scores")
    criterion = models.CharField(max_length=40)
    value = models.PositiveIntegerField()
    max = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "juries_scores"
        constraints = [models.UniqueConstraint(fields=["member", "dossier", "criterion"], name="uniq_jury_score")]


class Decision(models.Model):
    """Decision du jury sur un dossier a l'issue de la deliberation. Une par dossier. Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    session = models.ForeignKey(JurySession, on_delete=models.PROTECT, related_name="decisions")
    dossier = models.OneToOneField(SessionDossier, on_delete=models.PROTECT, related_name="decision")
    outcome = models.CharField(max_length=24, choices=DecisionOutcome.choices)
    average = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    evaluations_count = models.PositiveIntegerField(default=0)
    votes_for = models.PositiveIntegerField(null=True, blank=True)
    votes_against = models.PositiveIntegerField(null=True, blank=True)
    abstentions = models.PositiveIntegerField(null=True, blank=True)
    motivation = models.TextField()
    recorded_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "juries_decisions"
        ordering = ["created_at"]


class Minutes(models.Model):
    """
    Proces-verbal de la session : contenu fige (JSON canonique) et son empreinte SHA-256. Les
    signatures portent l'empreinte signee. Ajout seul : un PV ne se modifie pas.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    session = models.OneToOneField(JurySession, on_delete=models.PROTECT, related_name="minutes")
    number = models.CharField(max_length=32, unique=True)
    content = models.JSONField()
    content_hash = models.CharField(max_length=64)
    prepared_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "juries_minutes"


class MinutesSignature(models.Model):
    """Signature electronique du PV par un membre : signataire, horodatage, empreinte signee. Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    minutes = models.ForeignKey(Minutes, on_delete=models.PROTECT, related_name="signatures")
    member = models.ForeignKey(Member, on_delete=models.PROTECT, related_name="signatures")
    signer = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    signer_name = models.CharField(max_length=200)
    signed_hash = models.CharField(max_length=64)
    signed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "juries_minutes_signatures"
        ordering = ["signed_at"]
        constraints = [models.UniqueConstraint(fields=["minutes", "member"], name="uniq_jury_minutes_signature")]


class Certification(models.Model):
    """Suivi de la certification des resultats d'une session par le cabinet independant (etat courant)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    session = models.OneToOneField(JurySession, on_delete=models.PROTECT, related_name="certification")
    firm = models.CharField(max_length=200)
    status = models.CharField(max_length=20, choices=CertificationStatus.choices, default=CertificationStatus.A_TRANSMETTRE)
    due_date = models.DateField()
    transmitted_at = models.DateTimeField(null=True, blank=True)
    certified_at = models.DateTimeField(null=True, blank=True)
    report_document = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    comment = models.TextField(blank=True, default="")
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "juries_certifications"


class CertificationEvent(models.Model):
    """Historique de la certification (chaque changement d'etat avec son commentaire). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    certification = models.ForeignKey(Certification, on_delete=models.PROTECT, related_name="events")
    status = models.CharField(max_length=20, choices=CertificationStatus.choices)
    comment = models.TextField(blank=True, default="")
    actor = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "juries_certification_events"
        ordering = ["created_at"]


class ResultTarget(models.Model):
    """Cible d'un indicateur du cadre de resultats pour une periode (annee), modifiable avec `me:configure`."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    indicator = models.CharField(max_length=40)
    period = models.CharField(max_length=16)
    target = models.DecimalField(max_digits=14, decimal_places=2)
    note = models.CharField(max_length=300, blank=True, default="")
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "juries_result_targets"
        ordering = ["period", "indicator"]
        constraints = [models.UniqueConstraint(fields=["indicator", "period"], name="uniq_result_target")]


class ActivityReport(models.Model):
    """Rapport d'activite periodique (PDF chiffre dans le stockage, empreinte du fichier et des donnees). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    period_start = models.DateField()
    period_end = models.DateField()
    title = models.CharField(max_length=220)
    document = models.ForeignKey("documents.Document", on_delete=models.PROTECT, related_name="+")
    file_hash = models.CharField(max_length=64)
    data = models.JSONField(default=dict)
    data_hash = models.CharField(max_length=64)
    generated_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "juries_activity_reports"
        ordering = ["-created_at"]


class ReminderLog(models.Model):
    """Rappel deja envoye (idempotence de `juries.tasks.send_reminders`)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(max_length=24)
    object_id = models.UUIDField()
    key = models.CharField(max_length=64)
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "juries_reminders"
        constraints = [models.UniqueConstraint(fields=["kind", "object_id", "key"], name="uniq_jury_reminder")]
