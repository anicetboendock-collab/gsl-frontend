"""
Collecte citoyenne du barometre IAC (MoU chapitre 12, tableau 12 ; Cahier V3.6 §2.1).

Une campagne n'est recevable que si toutes les regles de la chaine de preuve
sont respectees : position GPS precise a moins de 10 m et situee dans le
polygone de la concession, heure serveur retenue, au moins deux photos prises
dans l'application, un seul formulaire par menage, et un quorum d'au moins cent
menages distincts repartis sur au moins trois chefferies.
"""
import uuid
from decimal import Decimal

from django.db import models


class Campaign(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT"
        OPEN = "OPEN"
        CLOSED = "CLOSED"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    entity = models.ForeignKey("arbitrage.EvaluatedEntity", on_delete=models.PROTECT, related_name="campaigns")
    title = models.CharField(max_length=220)
    period = models.CharField(max_length=16)
    territory = models.CharField(max_length=200, blank=True, default="")
    # Polygone GeoJSON (type Polygon, coordonnees [lon, lat]) de la concession ciblee.
    polygon = models.JSONField()
    chefferies = models.JSONField(default=list)
    min_households = models.PositiveIntegerField(default=100)
    min_chefferies = models.PositiveIntegerField(default=3)
    max_gps_accuracy_m = models.DecimalField(max_digits=6, decimal_places=2, default=10)
    max_clock_skew_minutes = models.PositiveIntegerField(default=24 * 60)
    min_photos = models.PositiveIntegerField(default=2)
    # Doublon par position (MoU tableau 12) : un formulaire a moins de ce rayon d'un
    # formulaire deja accepte de la meme chefferie est ecarte. 0 desactive le controle.
    duplicate_radius_m = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("3"))
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    ussd_code = models.CharField(max_length=16, default="*404#")
    # Organisme superviseur independant de la collecte (classeur IAC, section methodologie).
    supervisor_organization = models.CharField(max_length=200, blank=True, default="")
    created_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "col_campaigns"


class SurveyorAssignment(models.Model):
    """Brigade (enqueteur benevole certifie) affectee a une campagne."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    campaign = models.ForeignKey(Campaign, on_delete=models.CASCADE, related_name="assignments")
    surveyor = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="survey_assignments")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "col_surveyor_assignments"
        constraints = [models.UniqueConstraint(fields=["campaign", "surveyor"], name="uniq_campaign_surveyor")]


class SurveySubmission(models.Model):
    class Status(models.TextChoices):
        ACCEPTED = "ACCEPTED"
        REJECTED = "REJECTED"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    # Identifiant genere par l'application : rend la synchronisation idempotente.
    client_submission_id = models.UUIDField(unique=True)
    campaign = models.ForeignKey(Campaign, on_delete=models.PROTECT, related_name="submissions")
    surveyor = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="survey_submissions")
    household_id = models.CharField(max_length=80)
    chefferie = models.CharField(max_length=120)
    latitude = models.DecimalField(max_digits=9, decimal_places=6)
    longitude = models.DecimalField(max_digits=9, decimal_places=6)
    gps_accuracy_m = models.DecimalField(max_digits=7, decimal_places=2)
    device_captured_at = models.DateTimeField()
    server_received_at = models.DateTimeField()
    # Reponses par critere IAC : {"AC2.1": 0..4, ...} (echelle de Likert a 5 niveaux).
    answers = models.JSONField()
    # MoU chapitre 26 : le menage est informe de l'objet de l'enquete et y consent.
    informed_consent = models.BooleanField(default=False)
    photos = models.ManyToManyField("documents.Document", blank=True, related_name="survey_submissions", db_table="col_submission_photos")
    content_hash = models.CharField(max_length=64)
    photo_hashes = models.JSONField(default=list)
    status = models.CharField(max_length=16, choices=Status.choices)
    rejection_reasons = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "col_submissions"
        indexes = [models.Index(fields=["campaign", "status"]), models.Index(fields=["campaign", "household_id"])]


class SurveyPhoto(models.Model):
    """
    Photo prise dans l'application. Le stockage neutralise l'image (metadonnees
    retirees, re-encodage), ce qui change son empreinte : on conserve donc ici
    l'empreinte des octets d'origine, celle que l'application a calculee.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    document = models.OneToOneField("documents.Document", on_delete=models.PROTECT, related_name="survey_photo")
    surveyor = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    original_sha256 = models.CharField(max_length=64)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "col_survey_photos"
