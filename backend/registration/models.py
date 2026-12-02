"""
Fiches d'enregistrement des profils (FE-GCL-ETUDIANT-2026, FE-GCL-ENCADREUR-2026,
FE-GCL-LABORATOIRE-2026, FE-GCL-DONNEUR-ORDRES-2026).

- `RegistrationFiche` : une fiche par candidature. Les colonnes portent les donnees cles
  (type, version, statut, N° de dossier, statut du candidat, source et type de candidature,
  signataire, decision du « Cadre réservé à GCL ») ; `answers` porte la longue traine des
  reponses, validee par le serializer strict de la version de la fiche (registration.validation).
  L'identite et les coordonnees deja portees par le compte, le profil, le centre de recherche ou
  le KYU ne sont jamais copiees dans `answers` (champs `source` des definitions).
- `RegistrationFicheDocument` : pieces jointes (documents.Document : type reel verifie,
  chiffrement, antivirus), rangees par rubrique de la section « Documents à joindre ».
- `RegistrationReview` : historique en ajout seul des decisions de l'administration.
- `RegistrationCounter` : numerotation des dossiers par prefixe et par annee (FE-ETU-2026-000123).
- `RegistrationParameter` : valeurs « à confirmer » des fiches, arbitrees par la direction.
"""

import uuid

from django.db import models
from django.db.models import Q


class FicheKind(models.TextChoices):
    ETUDIANT = "ETUDIANT", "FE-GCL-ETUDIANT-2026"
    ENCADREUR = "ENCADREUR", "FE-GCL-ENCADREUR-2026"
    LABORATOIRE = "LABORATOIRE", "FE-GCL-LABORATOIRE-2026"
    DONNEUR_ORDRES = "DONNEUR_ORDRES", "FE-GCL-DONNEUR-ORDRES-2026"


class FicheStatus(models.TextChoices):
    DRAFT = "DRAFT", "Brouillon"
    SUBMITTED = "SUBMITTED", "Soumise, en cours d'examen"
    RECEVABLE = "RECEVABLE", "Recevable"
    AJOURNEE = "AJOURNEE", "Ajournée"
    REJETEE = "REJETEE", "Rejetée"


class Decision(models.TextChoices):
    """« Recevabilité » du Cadre réservé à GCL."""

    RECEVABLE = "RECEVABLE", "Recevable"
    AJOURNEE = "AJOURNEE", "Ajournée"
    REJETEE = "REJETEE", "Rejetée"


class CandidateStatus(models.TextChoices):
    """Section 1 de FE-GCL-ETUDIANT-2026, deduit du role du compte."""

    ETUDIANT = "ETUDIANT", "Étudiant actuellement inscrit dans une université partenaire"
    INDEPENDANT = "INDEPENDANT", "Chercheur indépendant, sans affiliation universitaire active au moment de la candidature"


class ApplicationType(models.TextChoices):
    FIRST = "FIRST", "Première soumission"
    RESUBMISSION = "RESUBMISSION", "Resoumission après ajournement"


OPEN_STATUSES = (FicheStatus.DRAFT, FicheStatus.SUBMITTED)


class RegistrationFiche(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="registration_fiches")
    kind = models.CharField(max_length=16, choices=FicheKind.choices)
    form_code = models.CharField(max_length=40)
    schema_version = models.CharField(max_length=20)
    status = models.CharField(max_length=12, choices=FicheStatus.choices, default=FicheStatus.DRAFT)
    # N° de dossier (réservé GCL) : attribue a la premiere soumission.
    reference = models.CharField(max_length=30, unique=True, null=True, blank=True)
    candidate_status = models.CharField(max_length=12, choices=CandidateStatus.choices, null=True, blank=True)
    # En-tete de la fiche : « Source de la candidature » (confirmable par l'administration) et « Type de candidature ».
    source = models.CharField(max_length=40, null=True, blank=True)
    source_precision = models.CharField(max_length=200, null=True, blank=True)
    application_type = models.CharField(max_length=12, choices=ApplicationType.choices, default=ApplicationType.FIRST)
    previous_fiche = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    previous_reference = models.CharField(max_length=40, null=True, blank=True)
    # Resume des reponses pour la liste de l'administration (nom du candidat ou de la structure, domaine ou secteur).
    display_name = models.CharField(max_length=200, blank=True, default="")
    domain = models.CharField(max_length=40, blank=True, default="")
    research_center = models.ForeignKey(
        "research.ResearchCenter", null=True, blank=True, on_delete=models.SET_NULL, related_name="registration_fiches"
    )
    answers = models.JSONField(default=dict, blank=True)
    progress = models.PositiveSmallIntegerField(default=0)
    # Signature electronique simple : nom (et fonction) saisis ; la date est celle de la soumission.
    signatory_name = models.CharField(max_length=200, blank=True, default="")
    signatory_function = models.CharField(max_length=200, blank=True, default="")
    submitted_at = models.DateTimeField(null=True, blank=True)
    # --- Cadre réservé à GCL (usage interne) ---
    decision = models.CharField(max_length=12, choices=Decision.choices, null=True, blank=True)
    review_answers = models.JSONField(default=dict, blank=True)
    follow_up = models.TextField(blank=True, default="", help_text="« Suite donnée » (interne).")
    applicant_message = models.TextField(blank=True, default="", help_text="Message transmis au candidat avec la décision.")
    decided_at = models.DateTimeField(null=True, blank=True)
    decided_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "registration_fiches"
        indexes = [models.Index(fields=["kind", "status"]), models.Index(fields=["user", "kind", "created_at"])]
        constraints = [
            # Une seule fiche ouverte (brouillon ou en examen) par compte et par type de fiche.
            models.UniqueConstraint(fields=["user", "kind"], condition=Q(status__in=["DRAFT", "SUBMITTED"]), name="uniq_open_registration_fiche")
        ]


class RegistrationFicheDocument(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    fiche = models.ForeignKey(RegistrationFiche, on_delete=models.CASCADE, related_name="documents")
    document = models.ForeignKey("documents.Document", on_delete=models.CASCADE, related_name="registration_links")
    slot = models.CharField(max_length=40)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "registration_fiche_documents"
        constraints = [models.UniqueConstraint(fields=["fiche", "document"], name="uniq_registration_fiche_document")]


class RegistrationReview(models.Model):
    """Une ligne par decision ou mise a jour du Cadre réservé : jamais modifiee."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    fiche = models.ForeignKey(RegistrationFiche, on_delete=models.CASCADE, related_name="reviews")
    reviewer = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")
    decision = models.CharField(max_length=12, choices=Decision.choices)
    review_answers = models.JSONField(default=dict, blank=True)
    follow_up = models.TextField(blank=True, default="")
    applicant_message = models.TextField(blank=True, default="")
    notified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "registration_reviews"
        ordering = ["created_at"]


class RegistrationCounter(models.Model):
    prefix = models.CharField(max_length=12)
    year = models.PositiveIntegerField()
    value = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "registration_counters"
        constraints = [models.UniqueConstraint(fields=["prefix", "year"], name="uniq_registration_counter")]


class RegistrationParameter(models.Model):
    """Valeur arbitree par la direction ; absente, la valeur par defaut (signalee comme telle) s'applique."""

    key = models.CharField(max_length=64, primary_key=True)
    value = models.TextField()
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "registration_parameters"
