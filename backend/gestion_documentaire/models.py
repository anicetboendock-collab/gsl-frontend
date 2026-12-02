"""
Module « Documents » de la plateforme (note au développeur GCL-SITE-2026-11-DOC, chapitres 2 à 6).

Une fiche par document (`FicheDocument`), identifiée par sa référence GCL-… ; chaque fiche a une ou plusieurs versions
(`VersionDocument`) ; chaque version a un PDF obligatoire et, au plus, une source Word. Les fichiers sont des pièces
`documents.Document` (type réel vérifié, PDF reconstruit, empreinte SHA-256, chiffrement AES-256-GCM, antivirus) :
le fichier est stocké une seule fois, les espaces ne sont que des vues.

Règles imposées par la base (migration 0002, déclencheurs PostgreSQL) :
- une fiche n'est jamais supprimée et sa référence n'est jamais modifiée : une référence, même abrogée, reste réservée ;
- une version n'est jamais supprimée ; son numéro, son PDF, sa source et son empreinte ne changent jamais (un fichier
  publié n'est jamais écrasé : toute correction est une nouvelle version) ;
- un seul « adopté » par fiche à un instant donné (index unique partiel).
"""

import uuid

from django.db import models


class Niveau(models.TextChoices):
    PUBLIC = "PUBLIC", "Public"
    INTERNE = "INTERNE", "Interne"
    CONFIDENTIEL = "CONFIDENTIEL", "Confidentiel"
    STRICT = "STRICT", "Strictement confidentiel"


class Statut(models.TextChoices):
    BROUILLON = "BROUILLON", "Brouillon"
    PROJET = "PROJET", "Projet"
    ADOPTE = "ADOPTE", "Adopté"
    REMPLACE = "REMPLACE", "Remplacé"
    ABROGE = "ABROGE", "Abrogé"


class Famille(models.TextChoices):
    REFERENCE = "REFERENCE", "Document de référence"
    PROCEDURE = "PROCEDURE", "Procédure"
    CHARTE = "CHARTE", "Charte"
    REFERENTIEL = "REFERENTIEL", "Référentiel"
    PLAN_ANNUEL = "PLAN_ANNUEL", "Plan annuel"
    CONTENU_SITE = "CONTENU_SITE", "Contenu du site"
    APPEL = "APPEL", "Appel"
    NOTE = "NOTE", "Note"
    FORMULAIRE = "FORMULAIRE", "Formulaire"
    PROCES_VERBAL = "PROCES_VERBAL", "Procès-verbal"
    DELIBERATION = "DELIBERATION", "Délibération"
    CONVENTION = "CONVENTION", "Convention"


class Rubrique(models.TextChoices):
    GOUVERNANCE = "01", "01 Gouvernance"
    FINANCES = "02", "02 Finances et comptabilité"
    RH = "03", "03 Ressources humaines"
    ACHATS = "04", "04 Achats"
    PROGRAMME = "05", "05 Programme"
    PARTENARIATS = "06", "06 Partenariats"
    COMMUNICATION = "07", "07 Communication"
    JURIDIQUE = "08", "08 Juridique"
    SI = "09", "09 Systèmes d'information"
    SUIVI = "10", "10 Suivi-évaluation et risques"


class Espace(models.TextChoices):
    SITE_PUBLIC = "SITE_PUBLIC", "Site public (Ressources)"
    BENEFICIAIRES = "BENEFICIAIRES", "Espace bénéficiaires"
    PARTENAIRES = "PARTENAIRES", "Espace partenaires"
    INTRANET = "INTRANET", "Intranet"
    RESERVE = "RESERVE", "Espace réservé"
    ADMINISTRATEURS = "ADMINISTRATEURS", "Espace des administrateurs"


class Instance(models.TextChoices):
    AG = "AG", "Assemblée générale"
    CA = "CA", "Conseil d'Administration"
    CG = "CG", "Coordination Générale"


class Profil(models.TextChoices):
    """Profils de la matrice du chapitre 3.2 ; `gestion_documentaire.access.ROLE_PROFILS` les relie aux rôles."""

    VISITEUR = "VISITEUR", "Visiteur"
    USAGER = "USAGER", "Usager (MPME, étudiant, citoyen, communauté)"
    PARTENAIRE = "PARTENAIRE", "Partenaire"
    PIONNIER = "PIONNIER", "Pionnier, volontaire, stagiaire"
    AGENT = "AGENT", "Agent"
    DIRECTION = "DIRECTION", "Direction (CG, VC, SG, TG)"
    ADMINISTRATEUR = "ADMINISTRATEUR", "Administrateur (Conseil d'Administration)"
    SECRETARIAT = "SECRETARIAT", "Secrétariat Général (gestionnaire)"
    COMMUNICATION = "COMMUNICATION", "Pôle communication"
    F4 = "F4", "F4 (administrateur technique)"
    AUDIT = "AUDIT", "Audit interne, Référent protection des données"


class EffetNominatif(models.TextChoices):
    LECTEUR = "LECTEUR", "Lecteur désigné (complément des droits)"
    RELECTEUR = "RELECTEUR", "Relecteur désigné (statut « projet »)"
    EXCLU = "EXCLU", "Exclu (restriction des droits)"


class FicheDocument(models.Model):
    """Fiche d'un document (chapitre 5). `reference` : unique, jamais réutilisée, non modifiable (déclencheur)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=60, unique=True)
    titre = models.CharField(max_length=300)
    famille = models.CharField(max_length=20, choices=Famille.choices)
    rubrique = models.CharField(max_length=2, choices=Rubrique.choices)
    niveau = models.CharField(max_length=16, choices=Niveau.choices)
    # Espaces de destination (vues) ; l'espace des administrateurs s'applique en plus à toute version « projet ».
    espaces = models.JSONField(default=list, blank=True)
    # Complément ou restriction des droits par défaut de la matrice (valeurs de `Profil`).
    profils_autorises = models.JSONField(default=list, blank=True)
    profils_exclus = models.JSONField(default=list, blank=True)
    # Fonction responsable (ex. « Trésorier Général »), pas une personne ; les comptes titulaires de la fonction
    # voient les brouillons et la source Word.
    proprietaire = models.CharField(max_length=160)
    titulaires = models.ManyToManyField("accounts.User", blank=True, related_name="fiches_documentaires_titulaire")
    instance_adoption = models.CharField(max_length=4, choices=Instance.choices)
    resume_public = models.TextField(blank=True, default="")
    mots_cles = models.JSONField(default=list, blank=True)
    prochaine_revision = models.DateField(null=True, blank=True)
    revision_alerte_le = models.DateField(null=True, blank=True)
    lecture_obligatoire = models.BooleanField(default=False)
    lecture_profils = models.JSONField(default=list, blank=True)
    # PDF de 10 Mo au plus ; 40 Mo pour un document illustré, sur décision du Secrétariat Général (motif enregistré).
    taille_max_mo = models.PositiveSmallIntegerField(default=10)
    decision_taille = models.CharField(max_length=300, blank=True, default="")
    # Chargement initial (chapitre 12) : version annoncée par le tableau et fichier encore attendu du Secrétariat Général.
    version_prevue = models.CharField(max_length=20, blank=True, default="")
    fichier_attendu = models.BooleanField(default=False)
    cree_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)
    modifie_le = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "gd_fiches"
        ordering = ["rubrique", "reference"]

    def __str__(self) -> str:
        return self.reference


class DesignationNominative(models.Model):
    """Liste nominative d'une fiche : complément (lecteur, relecteur) ou restriction (exclu) des droits par profil."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    fiche = models.ForeignKey(FicheDocument, on_delete=models.CASCADE, related_name="designations")
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="designations_documentaires")
    effet = models.CharField(max_length=12, choices=EffetNominatif.choices)
    designe_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "gd_designations"
        constraints = [models.UniqueConstraint(fields=["fiche", "user"], name="gd_designation_unique")]


class VersionDocument(models.Model):
    """Version d'une fiche (chapitre 5.1). Numéro, fichiers et empreinte figés par la base (déclencheur)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    fiche = models.ForeignKey(FicheDocument, on_delete=models.PROTECT, related_name="versions")
    numero = models.CharField(max_length=20)
    # Clé de tri croissante (X * 1000 + Y ; « Projet » = 0) : un nouveau numéro doit dépasser les précédents.
    ordre = models.PositiveIntegerField()
    statut = models.CharField(max_length=10, choices=Statut.choices)
    date_adoption = models.DateField(null=True, blank=True)
    deliberation = models.CharField(max_length=80, blank=True, default="")
    date_entree_vigueur = models.DateField(null=True, blank=True)
    remplace = models.ForeignKey("self", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    remplacee_par = models.ForeignKey("self", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    pdf = models.ForeignKey("documents.Document", on_delete=models.PROTECT, related_name="+")
    source = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    empreinte = models.CharField(max_length=64)
    pages = models.PositiveIntegerField()
    taille = models.PositiveIntegerField()
    notes_de_version = models.TextField(blank=True, default="")
    # Texte extrait du PDF au dépôt : recherche plein texte réservée aux profils qui peuvent lire la version.
    texte = models.TextField(blank=True, default="")
    depose_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    depose_le = models.DateTimeField(auto_now_add=True)
    statut_modifie_le = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "gd_versions"
        ordering = ["fiche", "-ordre"]
        constraints = [
            models.UniqueConstraint(fields=["fiche", "numero"], name="gd_version_numero_unique"),
            models.UniqueConstraint(fields=["fiche"], condition=models.Q(statut="ADOPTE"), name="gd_un_seul_adopte_par_fiche"),
        ]

    def __str__(self) -> str:
        return f"{self.fiche_id} v{self.numero}"

    @property
    def code_verification(self) -> str:
        """10 premiers caractères de l'empreinte SHA-256 (chapitre 7.2)."""
        return self.empreinte[:10]


class AccuseLecture(models.Model):
    """« J'ai lu et j'accepte » (chapitre 10) : personne, date et heure, version. En ajout seul (déclencheur)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    version = models.ForeignKey(VersionDocument, on_delete=models.PROTECT, related_name="accuses")
    # Sans contrainte ni cascade (comme le journal d'audit) : la preuve de lecture survit à la suppression d'un compte.
    user = models.ForeignKey("accounts.User", on_delete=models.DO_NOTHING, db_constraint=False, related_name="accuses_lecture")
    accepte_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "gd_accuses_lecture"
        constraints = [models.UniqueConstraint(fields=["version", "user"], name="gd_accuse_unique")]


class RelanceLecture(models.Model):
    """Relance automatique (sept jours) d'un accusé de lecture attendu : une seule par personne et par version."""

    id = models.BigAutoField(primary_key=True)
    version = models.ForeignKey(VersionDocument, on_delete=models.CASCADE, related_name="+")
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="+")
    envoyee_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "gd_relances_lecture"
        constraints = [models.UniqueConstraint(fields=["version", "user"], name="gd_relance_unique")]
