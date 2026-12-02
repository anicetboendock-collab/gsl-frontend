"""
Doleances citoyennes, devenues les signalements du Barometre citoyen de l'acceptabilite (note GCL-SITE-2026-11-BAR du
14 novembre 2026, rubrique publique /barometre ; MoU tableau 13 : « saisie des doleances » pour les citoyens et
la societe civile ; grille IAC, critere AC5.1 « traitement des doleances villageoises »).

Depot sans compte, protege par preuve de travail et limite de debit ; le citoyen
recoit un code de suivi. Le contact eventuel est chiffre (AES-256-GCM) et n'est
jamais renvoye par l'API. Distinct du portail de signalement (corruption,
lanceurs d'alerte), qui reste une instance GlobaLeaks isolee.
"""
import uuid

from django.db import models


class GrievanceCategory(models.TextChoices):
    """
    Les dix categories du Barometre citoyen de l'acceptabilite (note GCL-SITE-2026-11-BAR, section 2), libelles mot pour
    mot. Les codes EMPLOI, TERRES, SECURITE et AUTRE sont ceux de l'ancienne liste (libelles elargis) ; les anciens codes
    EAU, NUISANCES et INFRASTRUCTURES ont ete reportes par la migration 0004 (voir LEGACY_CATEGORIES).
    """

    EMPLOI = "EMPLOI", "Emploi local"
    SALAIRES = "SALAIRES", "Salaires et conditions de travail"
    SOUS_TRAITANCE = "SOUS_TRAITANCE", "Sous-traitance et achats locaux"
    PRETE_NOM = "PRETE_NOM", "Prête-nom"
    ENGAGEMENTS = "ENGAGEMENTS", "Engagements envers la communauté"
    ENVIRONNEMENT = "ENVIRONNEMENT", "Environnement et santé"
    TERRES = "TERRES", "Terres et ressources"
    SECURITE = "SECURITE", "Sécurité et respect des personnes"
    BONNE_PRATIQUE = "BONNE_PRATIQUE", "Bonne pratique à saluer"
    AUTRE = "AUTRE", "Autre"


# Anciens codes (liste d'avant le 14 novembre 2026) -> nouveaux. Utilise par la migration 0004 et, a l'entree de l'API,
# pour les depots encore en file d'attente dans l'application des brigades (anciennes versions de l'application).
LEGACY_CATEGORIES = {
    "EAU": GrievanceCategory.ENVIRONNEMENT,
    "NUISANCES": GrievanceCategory.ENVIRONNEMENT,
    "INFRASTRUCTURES": GrievanceCategory.ENGAGEMENTS,
}


class GrievanceStatus(models.TextChoices):
    """Etapes montrees au citoyen (section 4) : reception, transmission, reponse de l'entreprise, cloture."""

    RECEIVED = "RECEIVED", "Réception"
    ACKNOWLEDGED = "ACKNOWLEDGED", "Pris en compte par l'entreprise"
    IN_PROGRESS = "IN_PROGRESS", "En traitement"
    RESOLVED = "RESOLVED", "Clôture : résolu"
    REJECTED = "REJECTED", "Clôture : non recevable"


class GrievanceChannel(models.TextChoices):
    WEB = "WEB", "Page publique"
    APP = "APP", "Application de collecte"


class Grievance(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tracking_code = models.CharField(max_length=16, unique=True)
    # Identifiant genere par l'application des brigades : un renvoi apres coupure ne cree pas de doublon.
    client_grievance_id = models.UUIDField(null=True, blank=True, unique=True)
    # Concession ou donneur d'ordre enregistre (lien avec le moteur d'arbitrage et la LSO) ; vide quand le citoyen vise
    # une entreprise ou un site hors de la liste (« Autre entreprise ou site », supermarche, commerce en ville...).
    entity = models.ForeignKey(
        "arbitrage.EvaluatedEntity", null=True, blank=True, on_delete=models.PROTECT, related_name="grievances"
    )
    other_entity = models.CharField(max_length=200, blank=True, default="")
    # « Province, ville ou territoire, commune, quartier, chefferie ou village » (nom de colonne historique).
    chefferie = models.CharField(max_length=200)
    category = models.CharField(max_length=16, choices=GrievanceCategory.choices)
    description = models.TextField()
    # Photo facultative (JPEG, PNG ou PDF) : televersement securise des pieces (type reel, neutralisation, chiffrement,
    # antivirus). Lue par le Programme seulement.
    photo = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    contact_encrypted = models.TextField(blank=True, default="")
    channel = models.CharField(max_length=8, choices=GrievanceChannel.choices)
    submitted_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    status = models.CharField(max_length=16, choices=GrievanceStatus.choices, default=GrievanceStatus.RECEIVED)
    response = models.TextField(blank=True, default="")
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    handled_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "grievances"
        indexes = [models.Index(fields=["entity", "status"])]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(entity__isnull=False) | ~models.Q(other_entity=""), name="grievance_entity_or_other"
            )
        ]

    @property
    def entity_label(self) -> str:
        return self.entity.name if self.entity_id else self.other_entity


# --- Registre unique des plaintes et signalements (RUP, GCL-RUP-2026-01) --------------------------------------
#
# Rubrique « Signaler » de chaque tableau de bord (dossier v7.5, p. 162 et cartes RUP de « Vos outils »). Le
# registre unique regroupe ces signalements et, pour son bilan annuel anonymise, les doleances citoyennes
# ci-dessus (origine « Communautés »). Aucun nom n'apparait dans le registre : l'identite d'un signalement
# nominatif, le pseudonyme et tout contenu sont chiffres (AES-256-GCM) ; seul l'organe competent les lit.


class ReportCategory(models.TextChoices):
    HARASSMENT = "HARASSMENT", "Harcèlement"
    CORRUPTION = "CORRUPTION", "Corruption, prête-nom ou fraude"
    LATE_PAYMENT = "LATE_PAYMENT", "Retard de paiement"
    NUISANCE = "NUISANCE", "Nuisance"
    QUALITY = "QUALITY", "Qualité"
    DATA = "DATA", "Données personnelles"


class ReportOrgan(models.TextChoices):
    ETHICS = "ETHICS", "Cellule Éthique et Équité"
    ANTICORRUPTION = "ANTICORRUPTION", "Cellule anticorruption"
    INCUBATOR = "INCUBATOR", "Incubateur Génération Contenu Local"


class IdentityMode(models.TextChoices):
    NOMINATIVE = "NOMINATIVE", "Nominatif"
    PSEUDONYM = "PSEUDONYM", "Sous pseudonyme"
    ANONYMOUS = "ANONYMOUS", "Anonyme"


class ReportStatus(models.TextChoices):
    RECEIVED = "RECEIVED", "Reçu"
    ACKNOWLEDGED = "ACKNOWLEDGED", "Accusé de réception envoyé"
    IN_PROGRESS = "IN_PROGRESS", "En traitement"
    CLOSED = "CLOSED", "Clos"


class Report(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tracking_code = models.CharField(max_length=16, unique=True)
    category = models.CharField(max_length=14, choices=ReportCategory.choices)
    organ = models.CharField(max_length=16, choices=ReportOrgan.choices, db_index=True)
    identity_mode = models.CharField(max_length=10, choices=IdentityMode.choices)
    # Nominatif : {user_id, full_name, email} ; pseudonyme : {pseudonym} ; anonyme : vide.
    reporter_encrypted = models.TextField(blank=True, default="")
    # Empreinte HMAC du compte (nominatif ou pseudonyme) : « Mes signalements ». Vide si anonyme.
    reporter_lookup = models.CharField(max_length=64, blank=True, default="", db_index=True)
    # Origine large (bilan « par origine ») : famille de tableau de bord, jamais le compte.
    origin = models.CharField(max_length=24)
    description_encrypted = models.TextField()
    contact_encrypted = models.TextField(blank=True, default="")
    concerns_minor = models.BooleanField(default=False)
    status = models.CharField(max_length=14, choices=ReportStatus.choices, default=ReportStatus.RECEIVED)
    acknowledge_due_at = models.DateTimeField()
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    # Reponse a l'auteur (suivi par code ou « Mes signalements »), chiffree.
    response_encrypted = models.TextField(blank=True, default="")
    handled_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "rup_reports"
        indexes = [models.Index(fields=["organ", "status"])]


class ReportNote(models.Model):
    """Notes de traitement de l'organe competent (chiffrees)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    report = models.ForeignKey(Report, on_delete=models.CASCADE, related_name="notes")
    author = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")
    content_encrypted = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rup_report_notes"
