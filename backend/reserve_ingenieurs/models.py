"""
Reserve des ingenieurs du transfert technologique (note GCL-SITE-2026-11-RIT, chapitres 3, 4 et 7).

- `EngineerDossier` : un dossier par compte « Ingenieur, Reserve du transfert ». Brouillon en huit etapes enregistrables,
  puis soumission (statut « Inscrit »). `answers` porte les reponses de la fiche FE-GCL-INGENIEUR-2026, validees par
  `reserve_ingenieurs.validation` ; les colonnes de resume (province, sexe, secteurs, fonctions, niveau d'anglais,
  situation, passeport...) servent aux filtres et aux recherches (chapitre 5), indexees pour 100 000 inscrits.
  Tous les statuts du chapitre 4 sont modelises ; ce lot ne pose que la soumission (« Inscrit »).
- `EngineerStatusChange` : journal de chaque changement de statut (qui, quand, pourquoi).
- `EngineerPiece` : pieces jointes (documents.Document : type reel verifie, neutralisation, chiffrement, antivirus).
- `ReservePme` : fiche PME unique par RCCM normalise, compteur de recommandations, liste des PME exclues (chapitre 3.1).
- `PmeRecommendation` : la recommandation d'un dossier (champs du chapitre 3.1), rattachee a la fiche PME a la soumission ;
  confirmation par l'agent et alertes preparees pour le circuit de verification (15 janvier 2027).
- `EngineerDataRequest` : demandes de suppression des donnees (droits de l'ingenieur, chapitre 7).
"""

import uuid

from django.contrib.postgres.indexes import GinIndex
from django.db import models


class EngineerStatus(models.TextChoices):
    """Note, chapitre 4 (et le brouillon avant la soumission)."""

    DRAFT = "DRAFT", "Brouillon"
    INSCRIT = "INSCRIT", "Inscrit"
    VERIFIE = "VERIFIE", "Vérifié"
    QUALIFIE = "QUALIFIE", "Qualifié"
    MOBILISABLE = "MOBILISABLE", "Mobilisable"
    EN_MISSION = "EN_MISSION", "En mission"
    REFERENT = "REFERENT", "Référent"
    SUSPENDU = "SUSPENDU", "Suspendu"
    EXCLU = "EXCLU", "Exclu"


class RecommendationConfirmation(models.TextChoices):
    """Note, chapitre 3.1 : l'agent appelle la PME puis coche « confirmée » ou « non confirmée » avec un motif."""

    EN_ATTENTE = "EN_ATTENTE", "À confirmer"
    CONFIRMEE = "CONFIRMEE", "Recommandation confirmée"
    NON_CONFIRMEE = "NON_CONFIRMEE", "Recommandation non confirmée"


class EngineerDossier(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField("accounts.User", on_delete=models.CASCADE, related_name="engineer_dossier")
    status = models.CharField(max_length=20, choices=EngineerStatus.choices, default=EngineerStatus.DRAFT)
    reference = models.CharField(max_length=20, unique=True, null=True, blank=True)
    answers = models.JSONField(default=dict, blank=True)
    # Canal d'arrivee (?canal= des QR codes, note chapitre 1.1) : le premier canal recu est conserve.
    canal = models.CharField(max_length=16, blank=True, default="")
    # Resume pour les filtres et la recherche (recalcule a chaque enregistrement).
    full_name = models.CharField(max_length=300, blank=True, default="")
    sex = models.CharField(max_length=6, blank=True, default="")
    province = models.CharField(max_length=60, blank=True, default="")
    diploma_level = models.CharField(max_length=30, blank=True, default="")
    diploma_institution = models.CharField(max_length=200, blank=True, default="")
    sectors = models.JSONField(default=list, blank=True)
    functions = models.JSONField(default=list, blank=True)
    english_level = models.CharField(max_length=15, blank=True, default="")
    situation = models.CharField(max_length=15, blank=True, default="")
    has_passport = models.BooleanField(null=True, blank=True)
    laureate = models.BooleanField(default=False, help_text="Lauréat du Mémoire-projet d'entreprise ou du NMVF.")
    # Circuit de verification (15 janvier 2027) : agent en charge, entreprise de rattachement (obligatoire pour « En mission »).
    assigned_agent = models.ForeignKey("accounts.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    host_pme = models.ForeignKey("ReservePme", on_delete=models.SET_NULL, null=True, blank=True, related_name="hosted_engineers")
    status_reason = models.TextField(blank=True, default="")
    status_changed_at = models.DateTimeField(null=True, blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "rit_engineer_dossiers"
        ordering = ["-submitted_at", "-created_at"]
        indexes = [
            models.Index(fields=["status", "-submitted_at"], name="rit_dossier_status_sub_idx"),
            models.Index(fields=["province", "status"], name="rit_dossier_province_idx"),
            models.Index(fields=["sex", "status"], name="rit_dossier_sex_idx"),
            models.Index(fields=["english_level", "status"], name="rit_dossier_english_idx"),
            models.Index(fields=["situation", "status"], name="rit_dossier_situation_idx"),
            models.Index(fields=["canal"], name="rit_dossier_canal_idx"),
            GinIndex(fields=["sectors"], name="rit_dossier_sectors_gin"),
            GinIndex(fields=["functions"], name="rit_dossier_functions_gin"),
        ]


class EngineerStatusChange(models.Model):
    """Chapitre 4 : chaque changement de statut est journalise (qui, quand, pourquoi)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    dossier = models.ForeignKey(EngineerDossier, on_delete=models.CASCADE, related_name="status_changes")
    from_status = models.CharField(max_length=20, choices=EngineerStatus.choices)
    to_status = models.CharField(max_length=20, choices=EngineerStatus.choices)
    reason = models.TextField(blank=True, default="")
    changed_by = models.ForeignKey("accounts.User", on_delete=models.SET_NULL, null=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rit_status_changes"
        ordering = ["created_at"]
        indexes = [models.Index(fields=["dossier", "created_at"], name="rit_status_dossier_idx")]


class EngineerPiece(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    dossier = models.ForeignKey(EngineerDossier, on_delete=models.CASCADE, related_name="pieces")
    document = models.ForeignKey("documents.Document", on_delete=models.CASCADE, related_name="engineer_pieces")
    slot = models.CharField(max_length=20)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rit_pieces"
        ordering = ["created_at"]
        constraints = [models.UniqueConstraint(fields=["dossier", "document"], name="rit_uniq_piece")]


class ReservePme(models.Model):
    """Fiche PME unique (meme RCCM normalise) ; exclusion valable pour tous les parcours du Programme (chapitre 3.1)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    rccm_key = models.CharField(max_length=60, unique=True)
    rccm = models.CharField(max_length=60)
    name = models.CharField(max_length=200)
    id_nat = models.CharField(max_length=60, blank=True, default="")
    tax_number = models.CharField(max_length=60, blank=True, default="")
    # Recommandations soumises qui la designent (visible par l'agent ; alerte au-dela d'un seuil, 15 janvier 2027).
    recommendations_count = models.PositiveIntegerField(default=0)
    # Dirigeants signataires declares dans les recommandations (rapprochement avec le nom du candidat).
    signatories = models.JSONField(default=list, blank=True)
    excluded = models.BooleanField(default=False)
    excluded_reason = models.TextField(blank=True, default="")
    excluded_at = models.DateTimeField(null=True, blank=True)
    excluded_by = models.ForeignKey("accounts.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "rit_pmes"
        ordering = ["name"]
        indexes = [
            models.Index(fields=["excluded"], name="rit_pme_excluded_idx"),
            models.Index(fields=["-recommendations_count"], name="rit_pme_count_idx"),
        ]


class PmeRecommendation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    dossier = models.OneToOneField(EngineerDossier, on_delete=models.CASCADE, related_name="recommendation")
    pme = models.ForeignKey(ReservePme, on_delete=models.PROTECT, related_name="recommendations")
    company_name = models.CharField(max_length=200)
    rccm = models.CharField(max_length=60)
    id_nat = models.CharField(max_length=60)
    tax_number = models.CharField(max_length=60)
    signatory_name = models.CharField(max_length=200)
    signatory_function = models.CharField(max_length=200)
    phone = models.CharField(max_length=30)
    email = models.EmailField(max_length=255)
    relationship = models.CharField(max_length=20)
    host_willing = models.BooleanField()
    # Alertes calculees a la soumission, pour l'agent (nom du candidat = dirigeant ; nombre inhabituel de recommandations).
    alerts = models.JSONField(default=list, blank=True)
    confirmation = models.CharField(max_length=20, choices=RecommendationConfirmation.choices, default=RecommendationConfirmation.EN_ATTENTE)
    confirmation_reason = models.TextField(blank=True, default="")
    confirmed_by = models.ForeignKey("accounts.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    confirmed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "rit_pme_recommendations"
        indexes = [models.Index(fields=["confirmation"], name="rit_reco_confirmation_idx")]


class EngineerCounter(models.Model):
    """Numerotation des dossiers soumis (RIT-000001)."""

    key = models.CharField(max_length=10, primary_key=True)
    value = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "rit_counters"


class DataRequestStatus(models.TextChoices):
    TRANSMISE = "TRANSMISE", "Transmise à la protection des données"
    TRAITEE = "TRAITEE", "Traitée"


class EngineerDataRequest(models.Model):
    """Demande de suppression des donnees (chapitre 7), transmise a protection.donnees@ ; traitee par le Programme."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="engineer_data_requests")
    kind = models.CharField(max_length=20, default="SUPPRESSION")
    message = models.TextField(blank=True, default="")
    status = models.CharField(max_length=20, choices=DataRequestStatus.choices, default=DataRequestStatus.TRANSMISE)
    handled_at = models.DateTimeField(null=True, blank=True)
    handled_by = models.ForeignKey("accounts.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rit_data_requests"
        ordering = ["-created_at"]
