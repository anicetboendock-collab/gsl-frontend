"""
Projets Memoire-Projet d'Entreprise, sPME, financement et Campus Tour.

Structures de donnees pretes pour la phase matching/incubation ; aucune route
API ne les expose encore (perimetre MVP Annexe C). `Donation` et
`InvestmentInterest` sont declaratifs : aucune transaction financiere reelle.
"""
import uuid

from django.db import models

from core.enums import (
    DonationStatus,
    EvaluationDecision,
    EventStatus,
    FundingRequestStatus,
    InvestmentInterestStatus,
    ProjectDocumentType,
    ProjectStatus,
)


class Project(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=220)
    description = models.TextField()
    student = models.ForeignKey("accounts.StudentProfile", on_delete=models.PROTECT, related_name="projects")
    guichet = models.ForeignKey("guichets.Guichet", on_delete=models.PROTECT, related_name="projects")
    hub = models.ForeignKey("guichets.Hub", null=True, blank=True, on_delete=models.SET_NULL, related_name="projects")
    problem = models.ForeignKey("problems.Problem", null=True, blank=True, on_delete=models.SET_NULL, related_name="projects")
    status = models.CharField(max_length=32, choices=ProjectStatus.choices, default=ProjectStatus.DRAFT)
    maturity_level = models.IntegerField(default=1)
    technologies = models.JSONField(null=True, blank=True)
    funding_need = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "projects"
        indexes = [models.Index(fields=["guichet", "status"])]


class ProjectMentor(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="mentors")
    mentor = models.ForeignKey("accounts.MentorProfile", on_delete=models.PROTECT, related_name="projects")
    mentor_user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="mentored_projects")
    assigned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "project_mentors"
        constraints = [models.UniqueConstraint(fields=["project", "mentor"], name="uniq_project_mentor")]


class ProjectDocument(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="documents")
    document = models.ForeignKey("documents.Document", on_delete=models.CASCADE, related_name="project_documents")
    type = models.CharField(max_length=16, choices=ProjectDocumentType.choices, default=ProjectDocumentType.AUTRE)

    class Meta:
        db_table = "project_documents"
        constraints = [models.UniqueConstraint(fields=["project", "document"], name="uniq_project_document")]


class ProjectEvaluation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="evaluations")
    evaluator = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="evaluations")
    score = models.IntegerField(null=True, blank=True)
    comment = models.TextField(null=True, blank=True)
    decision = models.CharField(max_length=20, choices=EvaluationDecision.choices)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "project_evaluations"


class ProjectStatusHistory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="status_history")
    from_status = models.CharField(max_length=32, choices=ProjectStatus.choices, null=True, blank=True)
    to_status = models.CharField(max_length=32, choices=ProjectStatus.choices)
    changed_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="changed_project_status")
    comment = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "project_status_history"


class SME(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.OneToOneField(Project, on_delete=models.PROTECT, related_name="sme")
    name = models.CharField(max_length=200)
    rccm = models.CharField(max_length=60, null=True, blank=True)
    nif = models.CharField(max_length=60, null=True, blank=True)
    capital = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    address = models.CharField(max_length=255, null=True, blank=True)
    description = models.TextField(null=True, blank=True)
    employees_count = models.IntegerField(null=True, blank=True, default=0)
    funding_need = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "smes"


class FundingRequest(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sme = models.ForeignKey(SME, on_delete=models.CASCADE, related_name="funding_requests")
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    purpose = models.TextField()
    status = models.CharField(max_length=16, choices=FundingRequestStatus.choices, default=FundingRequestStatus.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "funding_requests"


class InvestmentInterest(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    investor = models.ForeignKey("accounts.InvestorProfile", on_delete=models.PROTECT, related_name="interests")
    sme = models.ForeignKey(SME, null=True, blank=True, on_delete=models.SET_NULL, related_name="interests")
    project = models.ForeignKey(Project, null=True, blank=True, on_delete=models.SET_NULL, related_name="investment_interests")
    message = models.TextField(null=True, blank=True)
    status = models.CharField(max_length=16, choices=InvestmentInterestStatus.choices, default=InvestmentInterestStatus.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "investment_interests"


class Donation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="donations")
    donor = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="donations")
    donor_name = models.CharField(max_length=200, null=True, blank=True)
    amount = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    message = models.TextField(null=True, blank=True)
    status = models.CharField(max_length=16, choices=DonationStatus.choices, default=DonationStatus.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "donations"


class Event(models.Model):
    """
    Evenement du Programme (fiche B10 « Agenda des evenements »).

    Regles de publication : un evenement n'apparait sur le site que s'il est publie
    (`is_published`) ET date (`start_date` renseignee, date confirmee) ; un evenement annule
    n'apparait jamais. Il bascule automatiquement dans les archives une fois passe. Seuls les
    intervenants marques confirmes sont publies ; aucun chiffre de participation n'est expose.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    hub = models.ForeignKey("guichets.Hub", null=True, blank=True, on_delete=models.SET_NULL, related_name="events")
    name = models.CharField(max_length=200)
    type = models.CharField(max_length=100)
    location = models.CharField(max_length=255, null=True, blank=True)
    # Vide tant que la date n'est pas confirmee : l'evenement n'est alors jamais publie.
    start_date = models.DateTimeField(db_index=True, null=True, blank=True)
    end_date = models.DateTimeField(null=True, blank=True)
    description = models.TextField(null=True, blank=True)
    status = models.CharField(max_length=16, choices=EventStatus.choices, default=EventStatus.PLANNED)
    # --- Agenda public (fiche B10) ---
    city = models.CharField(max_length=120, blank=True, default="")
    # Publics vises, pour le filtre de l'agenda : ETUDIANTS, PME, ENTREPRISES.
    audiences = models.JSONField(default=list, blank=True)
    # Colonne « Public » de l'agenda, telle qu'affichee (ex. « Sur invitation », « PME »).
    audience_label = models.CharField(max_length=200, blank=True, default="")
    programme = models.TextField(blank=True, default="")
    # [{"name": ..., "role": ..., "confirmed": bool}] : seuls les intervenants confirmes sont publies.
    speakers = models.JSONField(default=list, blank=True)
    # Compte rendu publie dans les archives une fois l'evenement passe.
    report = models.TextField(blank=True, default="")
    is_published = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "events"


class EventParticipant(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="participants")
    user = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="event_registrations")
    full_name = models.CharField(max_length=200)
    email = models.CharField(max_length=255)
    phone = models.CharField(max_length=30, null=True, blank=True)
    registered_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "event_participants"
