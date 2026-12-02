"""
Profil « Particuliers » (dossier v7.5, p. 207-209) et fiche d'inscription FE-GCL-PARTICULIER-2026.

Regles propres au profil : aucune offre de placement (un don n'est pas un investissement), aucun compte au
nom d'un mineur (le Guichet Adolescent passe par le compte du parent ou du tuteur ; les donnees de l'enfant
sont chiffrees), donnees minimales, gratuite.
"""

import uuid

from django.db import models


class Usage(models.TextChoices):
    DONATEUR = "DONATEUR", "Donateur citoyen"
    FOI_PROSPERITE = "FOI_PROSPERITE", "Fidèle Foi et Prospérité"
    PORTEUR_IDEE = "PORTEUR_IDEE", "Porteur d'idée"
    MENTOR = "MENTOR", "Expert ou mentor bénévole"
    PARENT = "PARENT", "Parent ou tuteur (Guichet Adolescent)"


class Sex(models.TextChoices):
    FEMME = "FEMME", "Femme"
    HOMME = "HOMME", "Homme"


class AgeRange(models.TextChoices):
    A18_35 = "18_35", "18-35 ans"
    A36_50 = "36_50", "36-50 ans"
    A50_PLUS = "50_PLUS", "Plus de 50 ans"


class Language(models.TextChoices):
    FR = "FR", "Français"
    EN = "EN", "Anglais"
    LN = "LN", "Lingala"
    SW = "SW", "Swahili"
    KG = "KG", "Kikongo"
    LU = "LU", "Tshiluba"


class IdeaStage(models.TextChoices):
    IDEE = "IDEE", "Idée"
    PROTOTYPE = "PROTOTYPE", "Prototype"
    INFORMELLE = "INFORMELLE", "Activité informelle"


class NamePublication(models.TextChoices):
    ACCEPT = "ACCEPT", "J'accepte que mon nom soit publié parmi les donateurs."
    REFUSE = "REFUSE", "Je refuse."


class ParticulierProfile(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField("accounts.User", on_delete=models.CASCADE, related_name="particulier_profile")
    reference = models.CharField(max_length=40, unique=True)
    # 1. Identite
    full_name = models.CharField(max_length=200)
    sex = models.CharField(max_length=6, choices=Sex.choices)
    age_range = models.CharField(max_length=8, choices=AgeRange.choices)
    nationality = models.CharField(max_length=120)
    residence = models.CharField(max_length=200)
    # 2. Contact (courriel : celui du compte)
    phone = models.CharField(max_length=30)
    preferred_language = models.CharField(max_length=2, choices=Language.choices)
    # 3. Usages (au moins un)
    usages = models.JSONField(default=list)
    # 4.1 Foi et Prosperite
    faith_community = models.CharField(max_length=200, blank=True, default="")
    worship_place = models.CharField(max_length=200, blank=True, default="")
    # 4.2 Idee de projet
    idea_sector_province = models.CharField(max_length=200, blank=True, default="")
    idea_description = models.TextField(blank=True, default="")
    idea_stage = models.CharField(max_length=10, choices=IdeaStage.choices, blank=True, default="")
    # 4.3 Mentorat
    mentor_domains = models.CharField(max_length=300, blank=True, default="")
    mentor_experience = models.CharField(max_length=300, blank=True, default="")
    mentor_availability_languages = models.CharField(max_length=300, blank=True, default="")
    mentor_company_link = models.CharField(max_length=300, blank=True, default="")
    # 4.4 Parent ou tuteur : donnees de l'enfant chiffrees (nom et prenom, age et etablissement, lien de parente).
    child_encrypted = models.TextField(blank=True, default="")
    # 5. Consentements
    terms_accepted_at = models.DateTimeField()
    name_publication = models.CharField(max_length=6, choices=NamePublication.choices, blank=True, default="")
    newsletter = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "particulier_profiles"


class IdeaStatus(models.TextChoices):
    SUBMITTED = "SUBMITTED", "Soumise, en attente d'orientation"
    ORIENTED = "ORIENTED", "Orientée"


class Orientation(models.TextChoices):
    PARCOURS_MPME = "PARCOURS_MPME", "Parcours MPME"
    GUICHET = "GUICHET", "Guichet sectoriel"
    BOOTCAMP = "BOOTCAMP", "Bootcamp"
    AUTRE = "AUTRE", "Autre orientation"


class ProjectIdea(models.Model):
    """« Mon idée » : presentation de l'idee, orientee par l'Incubateur vers le bon parcours."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="particulier_ideas")
    sector_province = models.CharField(max_length=200)
    description = models.TextField()
    stage = models.CharField(max_length=10, choices=IdeaStage.choices)
    document = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    status = models.CharField(max_length=10, choices=IdeaStatus.choices, default=IdeaStatus.SUBMITTED)
    orientation = models.CharField(max_length=14, choices=Orientation.choices, blank=True, default="")
    orientation_note = models.TextField(blank=True, default="")
    oriented_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    oriented_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "particulier_ideas"


class OfferStatus(models.TextChoices):
    SUBMITTED = "SUBMITTED", "En examen"
    ACCEPTED = "ACCEPTED", "Retenue"
    DECLINED = "DECLINED", "Non retenue"


class MentorOffer(models.Model):
    """« Mon mentorat » : competences proposees, engagement de confidentialite signe avant tout acces."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField("accounts.User", on_delete=models.CASCADE, related_name="particulier_mentor_offer")
    domains = models.CharField(max_length=300)
    experience = models.CharField(max_length=300)
    availability_languages = models.CharField(max_length=300)
    company_link = models.CharField(max_length=300, blank=True, default="")
    confidentiality_signed_at = models.DateTimeField()
    no_fee_accepted_at = models.DateTimeField()
    status = models.CharField(max_length=10, choices=OfferStatus.choices, default=OfferStatus.SUBMITTED)
    decided_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    decided_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "particulier_mentor_offers"


class AuthorizationStatus(models.TextChoices):
    SUBMITTED = "SUBMITTED", "En vérification"
    VALIDATED = "VALIDATED", "Validée"
    CORRECTION = "CORRECTION", "À corriger"


class ParentalAuthorization(models.Model):
    """« Mon enfant » : autorisation ecrite de participation au Guichet Adolescent « Imagine Ton Congo 2035 »."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="parental_authorizations")
    child_encrypted = models.TextField()
    signed_at = models.DateTimeField()
    document = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    status = models.CharField(max_length=10, choices=AuthorizationStatus.choices, default=AuthorizationStatus.SUBMITTED)
    decision_note = models.TextField(blank=True, default="")
    decided_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    decided_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "particulier_parental_authorizations"


class CashFlowInterest(models.Model):
    """Bouton « Être informé » de Cash-Flow Direct : enregistre seulement l'interet (aucune offre)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField("accounts.User", on_delete=models.CASCADE, related_name="cash_flow_interest")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "particulier_cash_flow_interests"
