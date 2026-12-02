"""
Dispositif d'ecoute et de soutien (dossier v7.5, Partie C, section 4, p. 212-214).

Regles de confidentialite, non negociables :
- cloisonnement total : seuls les comptes nominatifs du role LISTENING_TEAM (double authentification)
  lisent ces tables ; aucun autre module ne les importe (evaluation, livrables, bourse, administration) ;
- le contenu (coordonnees, message, notes d'entretien, plan d'accompagnement, notes de rappel et
  d'orientation) est chiffre au repos (AES-256-GCM, `core.crypto`) : un administrateur technique qui lit
  la base n'y voit que du chiffre ;
- l'identite du demandeur n'est pas une cle etrangere vers `accounts.User` : elle est chiffree
  (`requester_encrypted`), et seule une empreinte HMAC (`requester_lookup`) permet au demandeur de
  retrouver ses propres demandes. Aucune jointure depuis le compte ne revele donc qu'une demande existe.
"""

import uuid

from django.db import models


class RequestStatus(models.TextChoices):
    NEW = "NEW", "Nouvelle"
    IN_PROGRESS = "IN_PROGRESS", "En cours"
    REFERRED = "REFERRED", "Orientée"
    CLOSED = "CLOSED", "Close"


class ContactChannel(models.TextChoices):
    CALLBACK = "CALLBACK", "Rappel téléphonique"
    MESSAGE = "MESSAGE", "Message"


class PreferredTime(models.TextChoices):
    MORNING = "MORNING", "Le matin"
    AFTERNOON = "AFTERNOON", "L'après-midi"
    EVENING = "EVENING", "Le soir"
    ANY = "ANY", "Indifférent"


class RequestPurpose(models.TextChoices):
    SELF = "SELF", "Un soutien pour moi-même"
    ADVICE = "ADVICE", "Un conseil pour accompagner un étudiant"


class RequesterSpace(models.TextChoices):
    ETUDIANT = "ETUDIANT", "Étudiants et chercheurs"
    ENCADREUR = "ENCADREUR", "Encadreurs"
    LABORATOIRE = "LABORATOIRE", "Laboratoires et centres de recherche"


class Theme(models.TextChoices):
    """Themes principaux (statistiques anonymes) : renseignes par l'equipe, jamais par le demandeur."""

    STRESS = "STRESS", "Stress, fatigue, surcharge"
    ANXIETY = "ANXIETY", "Anxiété, découragement, humeur"
    STUDIES = "STUDIES", "Difficultés liées à la recherche ou à l'encadrement"
    FINANCIAL = "FINANCIAL", "Difficultés matérielles ou financières"
    FAMILY = "FAMILY", "Famille, relations"
    VIOLENCE = "VIOLENCE", "Violences, harcèlement"
    HEALTH = "HEALTH", "Santé"
    OTHER = "OTHER", "Autre"


class SupportRequest(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=16, unique=True)
    requester_encrypted = models.TextField()
    requester_lookup = models.CharField(max_length=64, db_index=True)
    space = models.CharField(max_length=12, choices=RequesterSpace.choices)
    purpose = models.CharField(max_length=8, choices=RequestPurpose.choices, default=RequestPurpose.SELF)
    contact_encrypted = models.TextField()
    preferred_time = models.CharField(max_length=10, choices=PreferredTime.choices, default=PreferredTime.ANY)
    channel = models.CharField(max_length=10, choices=ContactChannel.choices)
    message_encrypted = models.TextField(blank=True, default="")
    status = models.CharField(max_length=12, choices=RequestStatus.choices, default=RequestStatus.NEW)
    theme = models.CharField(max_length=12, choices=Theme.choices, blank=True, default="")
    assigned_to = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # Prise en charge : premier rappel ou passage « en cours » (delai de prise en charge des statistiques).
    taken_in_charge_at = models.DateTimeField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "ecoute_support_requests"
        indexes = [models.Index(fields=["status", "created_at"])]


class CallbackOutcome(models.TextChoices):
    REACHED = "REACHED", "Personne jointe"
    NO_ANSWER = "NO_ANSWER", "Pas de réponse"
    MESSAGE_SENT = "MESSAGE_SENT", "Message envoyé"


class Callback(models.Model):
    """Rappel de la personne (traçabilite des tentatives)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    request = models.ForeignKey(SupportRequest, on_delete=models.CASCADE, related_name="callbacks")
    by = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")
    outcome = models.CharField(max_length=14, choices=CallbackOutcome.choices)
    note_encrypted = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "ecoute_callbacks"


class NoteKind(models.TextChoices):
    INTERVIEW = "INTERVIEW", "Note d'entretien"
    PLAN = "PLAN", "Plan d'accompagnement"


class FollowNote(models.Model):
    """Dossier de suivi : notes d'entretien et plan d'accompagnement, rediges et lus par l'equipe seule."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    request = models.ForeignKey(SupportRequest, on_delete=models.CASCADE, related_name="notes")
    author = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")
    kind = models.CharField(max_length=10, choices=NoteKind.choices)
    content_encrypted = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "ecoute_follow_notes"


class ResourceKind(models.TextChoices):
    HEALTH = "HEALTH", "Structure de santé"
    EMERGENCY = "EMERGENCY", "Service d'urgences"
    SOCIAL = "SOCIAL", "Service social"
    OTHER = "OTHER", "Autre"


class OrientationResource(models.Model):
    """Annuaire des structures de sante, services d'urgences et services sociaux par province."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    province = models.CharField(max_length=60, db_index=True)
    city = models.CharField(max_length=120, blank=True, default="")
    name = models.CharField(max_length=200)
    kind = models.CharField(max_length=10, choices=ResourceKind.choices)
    phone = models.CharField(max_length=60, blank=True, default="")
    email = models.CharField(max_length=255, blank=True, default="")
    address = models.CharField(max_length=255, blank=True, default="")
    notes = models.TextField(blank=True, default="")
    active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "ecoute_orientation_resources"
        ordering = ["province", "name"]


class Referral(models.Model):
    """Orientation d'une personne vers une structure de l'annuaire (traçabilite)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    request = models.ForeignKey(SupportRequest, on_delete=models.CASCADE, related_name="referrals")
    resource = models.ForeignKey(OrientationResource, on_delete=models.PROTECT, related_name="referrals")
    by = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")
    note_encrypted = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "ecoute_referrals"


class WorkshopKind(models.TextChoices):
    WORKSHOP = "WORKSHOP", "Atelier"
    TALK_GROUP = "TALK_GROUP", "Groupe de parole"


class WorkshopStatus(models.TextChoices):
    PLANNED = "PLANNED", "Programmé"
    CANCELLED = "CANCELLED", "Annulé"
    DONE = "DONE", "Tenu"


class Workshop(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(max_length=10, choices=WorkshopKind.choices)
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    starts_at = models.DateTimeField()
    duration_minutes = models.PositiveIntegerField(default=90)
    location = models.CharField(max_length=200, help_text="Lieu ou « Visioconférence ».")
    capacity = models.PositiveIntegerField(default=15)
    status = models.CharField(max_length=10, choices=WorkshopStatus.choices, default=WorkshopStatus.PLANNED)
    created_by = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "ecoute_workshops"
        ordering = ["starts_at"]


class WorkshopRegistration(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workshop = models.ForeignKey(Workshop, on_delete=models.CASCADE, related_name="registrations")
    participant_encrypted = models.TextField()
    participant_lookup = models.CharField(max_length=64)
    attended = models.BooleanField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "ecoute_workshop_registrations"
        constraints = [models.UniqueConstraint(fields=["workshop", "participant_lookup"], name="ecoute_uniq_workshop_participant")]
