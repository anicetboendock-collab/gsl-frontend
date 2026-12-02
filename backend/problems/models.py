import uuid

from django.db import models

from core.enums import ProblemConfidentiality, ProblemStatus


class Problem(models.Model):
    """
    Problematique industrielle d'une entreprise. `confidentiality` filtre la
    visibilite de cette problematique ; `Guichet.is_sensitive` masque le guichet entier.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    company = models.ForeignKey("accounts.CompanyProfile", on_delete=models.PROTECT, related_name="problems")
    guichet = models.ForeignKey("guichets.Guichet", on_delete=models.PROTECT, related_name="problems")
    title = models.CharField(max_length=220)
    description = models.TextField()
    challenge = models.TextField()
    constraints = models.TextField(null=True, blank=True)
    required_skills = models.JSONField(null=True, blank=True)
    deliverables = models.TextField(null=True, blank=True)
    location = models.CharField(max_length=200, null=True, blank=True)
    budget_indicative = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    deadline = models.DateTimeField(null=True, blank=True)
    confidentiality = models.CharField(max_length=16, choices=ProblemConfidentiality.choices, default=ProblemConfidentiality.PUBLIC)
    # « Publier sans le nom de l'entreprise » (B7, charte §2) : l'entreprise reste identifiee aupres du
    # Programme (proprietaire du verrou), mais son nom n'est jamais affiche hors administration et proprietaire.
    is_anonymous = models.BooleanField(default=False)
    # Dossier v3.1 (Partie C) : verrou depose par une institution publique (ministere, regulateur,
    # organisme ou entreprise publics) — case « institution publique » de la fiche
    # FE-GCL-DONNEUR-ORDRES-2026. Toujours vrai pour un compte INSTITUTION ; une entreprise publique
    # inscrite comme entreprise (COMPANY, PRINCIPAL) peut la cocher.
    is_public_institution = models.BooleanField(default=False)
    status = models.CharField(max_length=16, choices=ProblemStatus.choices, default=ProblemStatus.DRAFT)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "problems"
        indexes = [models.Index(fields=["guichet", "status"])]


class ProblemDocument(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    problem = models.ForeignKey(Problem, on_delete=models.CASCADE, related_name="documents")
    document = models.ForeignKey("documents.Document", on_delete=models.CASCADE, related_name="problem_documents")

    class Meta:
        db_table = "problem_documents"
        constraints = [models.UniqueConstraint(fields=["problem", "document"], name="uniq_problem_document")]


class ProblemIdentityUndertaking(models.Model):
    """
    Engagement de confidentialite signe avant d'acceder a l'identite d'une entreprise ayant
    publie un verrou anonyme (charte §2 et §4). Ajout seul (declencheur de la base) ;
    `problem_id` sans cle etrangere : l'engagement survit a la suppression du verrou.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="problem_identity_undertakings")
    problem_id = models.UUIDField(db_index=True)
    signature_name = models.CharField(max_length=200)
    text_version = models.CharField(max_length=40)
    accepted_at = models.DateTimeField()
    ip_hash = models.CharField(max_length=64, null=True, blank=True)

    class Meta:
        db_table = "problem_identity_undertakings"
        constraints = [
            models.UniqueConstraint(fields=["user", "problem_id", "text_version"], name="uniq_identity_undertaking")
        ]


class ProblemIdentityAccess(models.Model):
    """Chaque consultation de l'identite d'une entreprise anonyme (charte §3 : acces nominatifs et enregistres). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="problem_identity_accesses")
    problem_id = models.UUIDField(db_index=True)
    # Qualite de l'appelant au moment de l'acces : SUPERVISOR, RESEARCH_CENTER.
    capacity = models.CharField(max_length=32)
    accessed_at = models.DateTimeField()
    ip_hash = models.CharField(max_length=64, null=True, blank=True)

    class Meta:
        db_table = "problem_identity_accesses"
