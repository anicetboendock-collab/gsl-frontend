import uuid

from django.db import models

from core.enums import ApplicationStatus


class ApplicantProfile(models.TextChoices):
    STUDENT = "STUDENT"
    RESEARCHER = "RESEARCHER"
    # Lot 1 (Sujets) : candidature d'une MPME ou d'une start-up a un sujet (sujets/candidatures.py, Lot 2b).
    ENTREPRISE = "ENTREPRISE"


class EndorsementKind(models.TextChoices):
    SUPERVISOR = "SUPERVISOR"
    RESEARCH_CENTER = "RESEARCH_CENTER"


class EndorsementStatus(models.TextChoices):
    PENDING = "PENDING"
    ACCEPTED = "ACCEPTED"
    DECLINED = "DECLINED"
    # Remplacee par le candidat (autre encadreur ou autre centre) ou relancee apres un changement de problematique.
    CANCELLED = "CANCELLED"


class Application(models.Model):
    """Candidature a un guichet ; transitions appliquees par applications/services.py."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="applications")
    guichet = models.ForeignKey("guichets.Guichet", on_delete=models.PROTECT, related_name="applications")
    # Problematique d'entreprise a laquelle le memoire repond ; vide pour une « candidature libre ».
    problem = models.ForeignKey(
        "problems.Problem", null=True, blank=True, on_delete=models.PROTECT, related_name="applications"
    )
    # Module Sujets (livrable du 7 novembre 2026) : sujet du catalogue vise ; vide pour toutes les candidatures existantes
    # (libres ou sur problematique), dont le comportement ne change pas.
    sujet = models.ForeignKey("sujets.Sujet", null=True, blank=True, on_delete=models.PROTECT, related_name="applications")
    # Profil du candidat au depot (STUDENT ou RESEARCHER) : formulaire et encadrement exiges en dependent.
    applicant_profile = models.CharField(max_length=16, choices=ApplicantProfile.choices, default=ApplicantProfile.STUDENT)
    motivation = models.TextField(null=True, blank=True)
    form_data = models.JSONField(default=dict)
    status = models.CharField(max_length=16, choices=ApplicationStatus.choices, default=ApplicationStatus.DRAFT)
    score = models.IntegerField(null=True, blank=True)
    decision_comment = models.TextField(null=True, blank=True)
    decided_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    submitted_at = models.DateTimeField(null=True, blank=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    # Module Sujets : `sujet` n'est pas rendu par `model_dict` (contrat JSON des candidatures inchange) ; le Lot 2b
    # l'expose explicitement la ou il le faut.
    API_HIDDEN_FIELDS = ("sujet",)

    class Meta:
        db_table = "applications"
        indexes = [models.Index(fields=["guichet", "status"])]
        constraints = [
            # Une seule candidature non rejetee par etudiant et par problematique.
            models.UniqueConstraint(
                fields=["user", "problem"],
                condition=models.Q(problem__isnull=False) & ~models.Q(status="REJECTED"),
                name="uniq_active_application_per_problem",
            ),
            # Module Sujets : une seule candidature non rejetee par personne et par sujet (sans effet si `sujet` est vide).
            models.UniqueConstraint(
                fields=["user", "sujet"],
                condition=models.Q(sujet__isnull=False) & ~models.Q(status="REJECTED"),
                name="uniq_active_application_per_sujet",
            ),
        ]


class ApplicationDocument(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    application = models.ForeignKey(Application, on_delete=models.CASCADE, related_name="documents")
    document = models.ForeignKey("documents.Document", on_delete=models.CASCADE, related_name="application_documents")

    class Meta:
        db_table = "application_documents"
        constraints = [models.UniqueConstraint(fields=["application", "document"], name="uniq_application_document")]


class ApplicationEndorsement(models.Model):
    """
    Accord de l'encadreur (SUPERVISOR) ou du centre de recherche (RESEARCH_CENTER) pour
    un memoire en brouillon. Au plus une demande en cours (PENDING ou ACCEPTED) par type et
    par candidature ; la demande « courante » est la plus recente non annulee (un refus reste
    visible jusqu'au choix d'un autre encadreur ou centre). `user` / `research_center` restent
    vides tant que l'invite n'a pas rejoint la plateforme (`invitation`).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    application = models.ForeignKey(Application, on_delete=models.CASCADE, related_name="endorsements")
    kind = models.CharField(max_length=16, choices=EndorsementKind.choices)
    user = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="supervision_endorsements"
    )
    research_center = models.ForeignKey(
        "research.ResearchCenter", null=True, blank=True, on_delete=models.SET_NULL, related_name="endorsements"
    )
    invitation = models.ForeignKey(
        "research.PlatformInvitation", null=True, blank=True, on_delete=models.SET_NULL, related_name="endorsements"
    )
    status = models.CharField(max_length=16, choices=EndorsementStatus.choices, default=EndorsementStatus.PENDING)
    comment = models.TextField(null=True, blank=True)
    decided_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    decided_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "application_endorsements"
        indexes = [models.Index(fields=["kind", "status"])]
        constraints = [
            models.UniqueConstraint(
                fields=["application", "kind"],
                condition=models.Q(status__in=["PENDING", "ACCEPTED"]),
                name="uniq_active_endorsement_per_kind",
            )
        ]
