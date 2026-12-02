"""
Suivi et evaluation des boursiers (dossier des contenus v1.8, B5 p. 34-35 et modele D1 §8).

Un dossier de suivi (`FollowUp`) est ouvert par le Programme a partir d'une candidature retenue
(VALIDATED). Il porte la convention tripartite, le montant de la bourse d'amorcage et son plan
de livrables : chaque livrable (`Deliverable`) porte une tranche de la bourse, versee une fois
le livrable valide par le Programme.

Tables en ajout seul (declencheurs PostgreSQL, migration 0002) : versions deposees, avis,
decisions, versements et historique. Une erreur se corrige par une nouvelle ligne (nouvelle
version, nouvelle decision, contre-passation d'un versement), jamais par une modification.
"""

import uuid

from django.db import models


class FollowUpStatus(models.TextChoices):
    EN_PREPARATION = "EN_PREPARATION", "En préparation"
    CONVENTION_SIGNEE = "CONVENTION_SIGNEE", "Convention signée"
    EN_COURS = "EN_COURS", "En cours"
    SUSPENDU = "SUSPENDU", "Suspendu"
    TERMINE = "TERMINE", "Terminé"
    ABANDONNE = "ABANDONNE", "Abandonné"


class Currency(models.TextChoices):
    USD = "USD", "Dollar américain"
    CDF = "CDF", "Franc congolais"


class FunderKind(models.TextChoices):
    COMPANY = "COMPANY", "Entreprise"
    PROGRAMME = "PROGRAMME", "Programme"


class DeliverableType(models.TextChoices):
    PLAN_RECHERCHE = "PLAN_RECHERCHE", "Plan de recherche validé"
    RAPPORT_MI_PARCOURS = "RAPPORT_MI_PARCOURS", "Rapport à mi-parcours"
    MEMOIRE = "MEMOIRE", "Mémoire ou chapitre de thèse"
    LIVRABLE_TECHNIQUE = "LIVRABLE_TECHNIQUE", "Livrable technique pour l'entreprise"
    AUTRE = "AUTRE", "Autre livrable"


class DeliverableStatus(models.TextChoices):
    A_VENIR = "A_VENIR", "À venir"
    DEPOSE = "DEPOSE", "Déposé"
    EN_EVALUATION = "EN_EVALUATION", "En évaluation"
    A_CORRIGER = "A_CORRIGER", "À corriger"
    VALIDE = "VALIDE", "Validé"
    REJETE = "REJETE", "Rejeté"


class OpinionRole(models.TextChoices):
    ENCADREUR = "ENCADREUR", "Encadreur scientifique"
    TUTEUR = "TUTEUR", "Tuteur industriel"
    CENTRE = "CENTRE", "Laboratoire d'accueil"


class Recommendation(models.TextChoices):
    VALIDER = "VALIDER", "Valider"
    CORRIGER = "CORRIGER", "Demander une correction"
    REJETER = "REJETER", "Rejeter"


class DecisionOutcome(models.TextChoices):
    VALIDE = "VALIDE", "Validé"
    A_CORRIGER = "A_CORRIGER", "À corriger"
    REJETE = "REJETE", "Rejeté"


class PaymentMeans(models.TextChoices):
    VIREMENT = "VIREMENT", "Virement bancaire"
    MOBILE_MONEY = "MOBILE_MONEY", "Mobile money"
    AUTRE = "AUTRE", "Autre moyen"
    # Dossier v3.1 : paiement execute par le circuit de la depense (Partie E) et le logiciel comptable.
    CIRCUIT_DEPENSE = "CIRCUIT_DEPENSE", "Circuit de la dépense"


class PaymentSource(models.TextChoices):
    # Versements saisis a la main avant le dossier v3.1 : conserves comme historique.
    MANUEL = "MANUEL", "Saisie manuelle (historique)"
    FINANCE = "FINANCE", "Circuit de la dépense"


class Outcome(models.TextChoices):
    """Issue du projet decidee par le Jury Special (dossier v3.1, Partie C, section 1)."""

    CREATION_ENTREPRISE = "CREATION_ENTREPRISE", "Création d'entreprise"
    EMBAUCHE = "EMBAUCHE", "Embauche"
    BOOTCAMP = "BOOTCAMP", "Bootcamp de renforcement"


class MessageKind(models.TextChoices):
    MESSAGE = "MESSAGE", "Message"
    COMPTE_RENDU = "COMPTE_RENDU", "Compte rendu de réunion"
    RELANCE = "RELANCE", "Relance automatique"


class PaymentKind(models.TextChoices):
    VERSEMENT = "VERSEMENT", "Versement"
    CONTREPASSATION = "CONTREPASSATION", "Contre-passation"


class EvaluationGrid(models.Model):
    """
    Grille d'evaluation des livrables, versionnee : `criteria` = [{code, label, max}] (max 5 ou 20).
    Une version n'est jamais modifiee (seul `is_active` change) ; chaque dossier de suivi garde la
    version en vigueur a son ouverture, et chaque avis la version utilisee.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    version = models.PositiveIntegerField(unique=True)
    criteria = models.JSONField()
    note = models.CharField(max_length=300, blank=True, default="")
    is_active = models.BooleanField(default=False)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "followup_grids"
        ordering = ["-version"]


class FollowUp(models.Model):
    """Dossier de suivi d'un boursier (etudiant ou chercheur retenu)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    # SET_NULL : `seed_demo --reset-demo` supprime les candidatures de demonstration ; le dossier
    # (dont l'historique est en ajout seul) est conserve et rattache de nouveau au seed suivant.
    application = models.OneToOneField("applications.Application", null=True, blank=True, on_delete=models.SET_NULL, related_name="follow_up")
    scholar = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="follow_ups")
    guichet = models.ForeignKey("guichets.Guichet", on_delete=models.PROTECT, related_name="follow_ups")
    problem = models.ForeignKey("problems.Problem", null=True, blank=True, on_delete=models.SET_NULL, related_name="follow_ups")
    # Module Sujets : sujet du catalogue suivi (vide pour les suivis existants ; statuts Porte / En cours / Cloture lus ici).
    sujet = models.ForeignKey("sujets.Sujet", null=True, blank=True, on_delete=models.SET_NULL, related_name="follow_ups")
    project_title = models.CharField(max_length=300)
    technical_objective = models.TextField(blank=True, default="")
    funder_kind = models.CharField(max_length=16, choices=FunderKind.choices, default=FunderKind.PROGRAMME)
    funder_company = models.ForeignKey(
        "accounts.CompanyProfile", null=True, blank=True, on_delete=models.SET_NULL, related_name="funded_follow_ups"
    )
    supervisor = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="supervised_follow_ups")
    research_center = models.ForeignKey("research.ResearchCenter", null=True, blank=True, on_delete=models.SET_NULL, related_name="follow_ups")
    # Tuteur industriel : compte de la plateforme (facultatif) ou simple nom et e-mail.
    tutor = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="tutored_follow_ups")
    tutor_name = models.CharField(max_length=200, blank=True, default="")
    tutor_email = models.CharField(max_length=255, blank=True, default="")
    convention_reference = models.CharField(max_length=80, blank=True, default="")
    convention_document = models.ForeignKey(
        "documents.Document", null=True, blank=True, on_delete=models.PROTECT, related_name="follow_up_conventions"
    )
    convention_signed_at = models.DateField(null=True, blank=True)
    start_date = models.DateField(null=True, blank=True)
    planned_end_date = models.DateField(null=True, blank=True)
    total_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    currency = models.CharField(max_length=3, choices=Currency.choices, default=Currency.USD)
    # Montants caches a l'encadreur et au centre, sauf decision explicite du Programme.
    amounts_visible_to_supervision = models.BooleanField(default=False)
    status = models.CharField(max_length=20, choices=FollowUpStatus.choices, default=FollowUpStatus.EN_PREPARATION)
    grid = models.ForeignKey(EvaluationGrid, on_delete=models.PROTECT, related_name="follow_ups")
    # Dossier v3.1 : la tranche n'est payable qu'apres la validation du directeur de memoire et, si la
    # convention le prevoit, du tuteur industriel. Fige par la signature de la convention.
    tutor_validation_required = models.BooleanField(default=False)
    # Promotion (annee d'entree) : filtre de la vue d'ensemble du responsable du suivi.
    promotion = models.CharField(max_length=20, blank=True, default="")
    # Responsable du suivi attitre (facultatif) : droits par projet (seul lui valide les tranches).
    officer = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="officer_follow_ups")
    # Jury Special (module juries) : dossier inscrit a une session, puis issue publiee.
    jury_session_ref = models.CharField(max_length=64, blank=True, default="")
    jury_scheduled_at = models.DateTimeField(null=True, blank=True)
    outcome = models.CharField(max_length=24, choices=Outcome.choices, blank=True, default="")
    outcome_at = models.DateTimeField(null=True, blank=True)
    outcome_ref = models.CharField(max_length=64, blank=True, default="")
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    # Module Sujets : `sujet` n'est pas rendu par `model_dict` (contrat JSON du suivi inchange).
    API_HIDDEN_FIELDS = ("sujet",)

    class Meta:
        db_table = "followups"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["status"]), models.Index(fields=["scholar"])]


class Deliverable(models.Model):
    """Livrable du plan (jalon) et sa tranche de bourse ; statut tenu par followup.services."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    follow_up = models.ForeignKey(FollowUp, on_delete=models.CASCADE, related_name="deliverables")
    order = models.PositiveIntegerField()
    type = models.CharField(max_length=24, choices=DeliverableType.choices)
    title = models.CharField(max_length=220)
    expected_content = models.TextField(blank=True, default="")
    due_date = models.DateField()
    tranche_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    status = models.CharField(max_length=16, choices=DeliverableStatus.choices, default=DeliverableStatus.A_VENIR)
    correction_reason = models.TextField(blank=True, default="")
    validated_at = models.DateTimeField(null=True, blank=True)
    # Demande de paiement creee dans le circuit de la depense (finance) a la validation de la tranche.
    payment_request_id = models.CharField(max_length=64, blank=True, default="")
    payment_request_status = models.CharField(max_length=32, blank=True, default="")
    payment_requested_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "followup_deliverables"
        ordering = ["order", "due_date"]


class DeliverableVersion(models.Model):
    """Version deposee par le boursier (fichier verifie, chiffre et analyse par documents.services). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    deliverable = models.ForeignKey(Deliverable, on_delete=models.PROTECT, related_name="versions")
    number = models.PositiveIntegerField()
    document = models.ForeignKey("documents.Document", on_delete=models.PROTECT, related_name="deliverable_versions")
    note = models.TextField(blank=True, default="")
    deposited_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    deposited_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "followup_versions"
        ordering = ["number"]
        constraints = [models.UniqueConstraint(fields=["deliverable", "number"], name="uniq_deliverable_version")]


class DeliverableOpinion(models.Model):
    """Avis d'un evaluateur sur une version : grille, commentaire, recommandation. Un avis par role et par version. Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    deliverable = models.ForeignKey(Deliverable, on_delete=models.PROTECT, related_name="opinions")
    version = models.ForeignKey(DeliverableVersion, on_delete=models.PROTECT, related_name="opinions")
    role = models.CharField(max_length=16, choices=OpinionRole.choices)
    author = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    scores = models.JSONField(default=dict)
    grid_version = models.PositiveIntegerField()
    comment = models.TextField()
    recommendation = models.CharField(max_length=16, choices=Recommendation.choices)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "followup_opinions"
        ordering = ["created_at"]
        constraints = [models.UniqueConstraint(fields=["version", "role"], name="uniq_opinion_per_role_and_version")]


class DeliverableDecision(models.Model):
    """Decision du Programme sur une version (finale). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    deliverable = models.ForeignKey(Deliverable, on_delete=models.PROTECT, related_name="decisions")
    version = models.ForeignKey(DeliverableVersion, on_delete=models.PROTECT, related_name="decisions")
    outcome = models.CharField(max_length=16, choices=DecisionOutcome.choices)
    motivation = models.TextField()
    # Refus : corrections attendues, notifiees a l'etudiant et a son directeur de memoire.
    corrections = models.TextField(blank=True, default="")
    new_due_date = models.DateField(null=True, blank=True)
    # Validation de la tranche : demande de paiement creee dans le circuit de la depense.
    payment_request_id = models.CharField(max_length=64, blank=True, default="")
    decided_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "followup_decisions"
        ordering = ["created_at"]
        constraints = [models.UniqueConstraint(fields=["version"], name="uniq_decision_per_version")]


class Payment(models.Model):
    """
    Versement d'une tranche (montant positif) ou contre-passation d'un versement errone (montant
    negatif, `reverses` renseigne, motif obligatoire). Ajout seul : jamais modifie ni supprime.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    follow_up = models.ForeignKey(FollowUp, on_delete=models.PROTECT, related_name="payments")
    deliverable = models.ForeignKey(Deliverable, on_delete=models.PROTECT, related_name="payments")
    kind = models.CharField(max_length=16, choices=PaymentKind.choices, default=PaymentKind.VERSEMENT)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    currency = models.CharField(max_length=3, choices=Currency.choices)
    paid_on = models.DateField()
    means = models.CharField(max_length=16, choices=PaymentMeans.choices)
    reference = models.CharField(max_length=120, blank=True, default="")
    proof = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.PROTECT, related_name="follow_up_payments")
    reason = models.TextField(blank=True, default="")
    reverses = models.OneToOneField("self", null=True, blank=True, on_delete=models.PROTECT, related_name="reversal")
    # Versement execute par le circuit de la depense : pas d'auteur sur la plateforme (signal finance).
    recorded_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    source = models.CharField(max_length=16, choices=PaymentSource.choices, default=PaymentSource.MANUEL)
    payment_request_id = models.CharField(max_length=64, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "followup_payments"
        ordering = ["created_at"]
        constraints = [
            # Idempotence du signal `payment_executed` : un versement par demande de paiement.
            models.UniqueConstraint(
                fields=["payment_request_id"],
                condition=models.Q(kind="VERSEMENT") & ~models.Q(payment_request_id=""),
                name="uniq_followup_payment_per_request",
            )
        ]


class FollowUpEvent(models.Model):
    """Historique du dossier (ouverture, transitions, avenants au plan, ajustements) avec motif. Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    follow_up = models.ForeignKey(FollowUp, on_delete=models.PROTECT, related_name="events")
    kind = models.CharField(max_length=32)
    from_status = models.CharField(max_length=20, blank=True, default="")
    to_status = models.CharField(max_length=20, blank=True, default="")
    reason = models.TextField(blank=True, default="")
    payload = models.JSONField(default=dict, blank=True)
    actor = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "followup_events"
        ordering = ["created_at"]


class ReminderLog(models.Model):
    """Rappel deja envoye pour une echeance (idempotence de la tache periodique)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    deliverable = models.ForeignKey(Deliverable, on_delete=models.CASCADE, related_name="reminders")
    kind = models.CharField(max_length=16)
    due_date = models.DateField()
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "followup_reminders"
        constraints = [models.UniqueConstraint(fields=["deliverable", "kind", "due_date"], name="uniq_followup_reminder")]


class ProjectMessage(models.Model):
    """
    Fil d'echanges du projet (etudiant, directeur de memoire, tuteur, laboratoire, responsable du suivi) :
    messages, comptes rendus de reunion (piece jointe) et relances automatiques. Ajout seul.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    follow_up = models.ForeignKey(FollowUp, on_delete=models.PROTECT, related_name="messages")
    kind = models.CharField(max_length=16, choices=MessageKind.choices, default=MessageKind.MESSAGE)
    author = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    author_role = models.CharField(max_length=16, blank=True, default="")
    body = models.TextField()
    attachment = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.PROTECT, related_name="follow_up_messages")
    meeting_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "followup_messages"
        ordering = ["created_at"]
