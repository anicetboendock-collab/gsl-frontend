"""
Profil « Parrains » (College des Parrains institutionnels, dossier v7.5 p. 139-140, 151-152, 158-159, 162).

Cree uniquement par l'equipe du Programme apres la designation du parrain par le Conseil d'administration
(invitation `research.PlatformInvitation` de type PARRAIN). Acces limite aux donnees agregees, aux documents du
College et a son propre dossier. A la fin du mandat, le compte passe en lecture seule, puis est archive.
"""

import uuid

from django.db import models


class MandateStatus(models.TextChoices):
    ACTIVE = "ACTIVE", "Mandat en cours"
    READ_ONLY = "READ_ONLY", "Fin de mandat : lecture seule"
    ARCHIVED = "ARCHIVED", "Archivé"


class ParrainMandate(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    invitation = models.OneToOneField(
        "research.PlatformInvitation", null=True, blank=True, on_delete=models.SET_NULL, related_name="parrain_mandate"
    )
    user = models.OneToOneField("accounts.User", null=True, blank=True, on_delete=models.CASCADE, related_name="parrain_mandate")
    title = models.CharField(max_length=80, help_text="Titre (S. E., Professeur, Monseigneur...).")
    full_name = models.CharField(max_length=200)
    email = models.CharField(max_length=255)
    designation_date = models.DateField(help_text="Date de la designation par le Conseil d'administration.")
    start_date = models.DateField()
    end_date = models.DateField()
    fronts = models.JSONField(default=list, help_text="Fronts d'engagement.")
    status = models.CharField(max_length=10, choices=MandateStatus.choices, default=MandateStatus.ACTIVE)
    acceptance_signed_at = models.DateTimeField(null=True, blank=True, help_text="Acte d'acceptation signe en ligne.")
    created_by = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "parrain_mandates"


class CollegeMeeting(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=200)
    starts_at = models.DateTimeField()
    location = models.CharField(max_length=200)
    created_by = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "parrain_college_meetings"
        ordering = ["starts_at"]


class CollegeDocumentKind(models.TextChoices):
    AGENDA = "AGENDA", "Ordre du jour"
    MINUTES = "MINUTES", "Compte rendu"
    OPINION = "OPINION", "Avis du Collège"
    BOARD_REPLY = "BOARD_REPLY", "Réponse écrite du Conseil d'Administration"
    CHARTER = "CHARTER", "Charte et textes du Collège"
    ACTIVITY_REPORT = "ACTIVITY_REPORT", "Rapport d'activité"


class CollegeDocument(models.Model):
    """Documents du College, deposes par l'administration (ordres du jour, comptes rendus, avis et reponses du CA)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(max_length=16, choices=CollegeDocumentKind.choices)
    title = models.CharField(max_length=200)
    meeting = models.ForeignKey(CollegeMeeting, null=True, blank=True, on_delete=models.SET_NULL, related_name="documents")
    document = models.ForeignKey("documents.Document", on_delete=models.PROTECT, related_name="+")
    uploaded_by = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")
    published_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "parrain_college_documents"


class EngagementReport(models.Model):
    """Compte rendu de ses actions par front d'engagement (contribution au rapport annuel)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    mandate = models.ForeignKey(ParrainMandate, on_delete=models.CASCADE, related_name="engagement_reports")
    front = models.CharField(max_length=200)
    period = models.CharField(max_length=60)
    actions = models.TextField()
    document = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "parrain_engagement_reports"


class InterestDeclaration(models.Model):
    """Declaration d'interets (a l'entree en fonction, puis chaque annee) et signalement d'un conflit d'interets."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    mandate = models.ForeignKey(ParrainMandate, on_delete=models.CASCADE, related_name="declarations")
    year = models.PositiveSmallIntegerField()
    interests = models.TextField(help_text="Fonctions, mandats, participations et liens d'interets.")
    conflict = models.TextField(blank=True, default="", help_text="Conflit d'interets signale, s'il y a lieu.")
    declared_at = models.DateTimeField()

    class Meta:
        db_table = "parrain_interest_declarations"


class ExpenseStatus(models.TextChoices):
    SUBMITTED = "SUBMITTED", "Soumis"
    APPROVED = "APPROVED", "Approuvé"
    REIMBURSED = "REIMBURSED", "Remboursé"
    REJECTED = "REJECTED", "Refusé"


class ExpenseClaim(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    mandate = models.ForeignKey(ParrainMandate, on_delete=models.CASCADE, related_name="expenses")
    spent_on = models.DateField()
    nature = models.CharField(max_length=200)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    currency = models.CharField(max_length=3, default="USD")
    document = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    status = models.CharField(max_length=10, choices=ExpenseStatus.choices, default=ExpenseStatus.SUBMITTED)
    admin_note = models.TextField(blank=True, default="")
    decided_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    decided_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "parrain_expense_claims"
