"""
Registre des classeurs du Programme (specification GCL-CLS-2026-01-DEV).

- `Outil` : classeur telechargeable (code d'outil, ex. DTI-2026-01) et compteur des numeros d'exemplaires.
- `VersionModele` : version enregistree du modele (fichier de reference, empreinte de structure de reference). Aucun
  exemplaire n'est delivre a partir d'un modele non enregistre ; une seule version en vigueur par outil.
- `Exemplaire` : copie numerotee GCL-CLS-[outil]-[NNNNNN] (numero jamais reutilise : compteur verrouille, contrainte
  d'unicite, aucune suppression), titulaire, empreintes, statut, copie exacte du fichier delivre (stockage objet
  chiffre) et mot de passe de protection aleatoire chiffre au repos (`core.crypto`), jamais communique.
- `VersionExemplaire` : historique en AJOUT SEUL (declencheur PostgreSQL) ; version 0 = fichier delivre, puis une
  version par depot accepte qui modifie les donnees, avec ses empreintes, ses cellules et son rapport de comparaison.
- `Depot` : chaque depot rattache a un exemplaire (accepte, refuse, conforme, non conforme), en ajout seul.
- `Recalcul` : resultats recalcules par la plateforme pour une version (section 8), en ajout seul.
- `Delegation` : un titulaire autorise un autre compte a deposer son exemplaire (section 7.1, controle 3).
"""

import uuid

from django.db import models
from django.db.models import Q


class TypeExemplaire(models.TextChoices):
    MODELE = "MODELE", "Modèle"
    TRAVAIL = "TRAVAIL", "Exemplaire de travail"
    RESULTAT = "RESULTAT", "Résultat officiel"


class StatutVersionModele(models.TextChoices):
    EN_VIGUEUR = "EN_VIGUEUR", "En vigueur"
    REMPLACEE = "REMPLACEE", "Remplacée"
    RETIREE = "RETIREE", "Retirée"


class StatutExemplaire(models.TextChoices):
    DELIVRE = "DELIVRE", "Délivré"
    DEPOSE = "DEPOSE", "Déposé"
    CONFORME = "CONFORME", "Résultat officiel conforme"
    NON_CONFORME = "NON_CONFORME", "Non conforme"
    REVOQUE = "REVOQUE", "Révoqué"


class IssueDepot(models.TextChoices):
    NOUVELLE_VERSION = "NOUVELLE_VERSION", "Accepté : nouvelle version enregistrée"
    SANS_MODIFICATION = "SANS_MODIFICATION", "Accepté, sans modification"
    REFUSE_STRUCTURE = "REFUSE_STRUCTURE", "Refusé : structure modifiée"
    CONFORME = "CONFORME", "Conforme"
    NON_CONFORME = "NON_CONFORME", "Non conforme"


class StatutRecalcul(models.TextChoices):
    TERMINE = "TERMINE", "Recalculé par la plateforme"
    INDISPONIBLE = "INDISPONIBLE", "Moteur de recalcul non installé"
    ECHEC = "ECHEC", "Échec du recalcul"


class Outil(models.Model):
    code = models.CharField(max_length=40, unique=True, help_text="Code d'outil de l'identifiant, ex. DTI-2026-01.")
    reference = models.CharField(max_length=80, help_text="Reference du classeur, ex. GCL-DTI-2026-01-CLS.")
    libelle = models.CharField(max_length=200)
    # Roles autorises a obtenir un exemplaire depuis leur compte (en plus de la permission `classeur:use`).
    roles = models.JSONField(default=list)
    actif = models.BooleanField(default=True)
    # Dernier numero attribue : verrouille (SELECT ... FOR UPDATE) a chaque delivrance, jamais decremente.
    dernier_numero = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "classeurs_outils"
        ordering = ["code"]


class VersionModele(models.Model):
    API_HIDDEN_FIELDS = ("storage_key", "cellules", "deverrouillees", "maquette")

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    outil = models.ForeignKey(Outil, on_delete=models.PROTECT, related_name="versions")
    version = models.CharField(max_length=20)
    libelle_version = models.CharField(max_length=80)
    identifiant_modele = models.CharField(max_length=80, help_text="Identifiant porte par le modele (suffixe MODELE).")
    statut = models.CharField(max_length=12, choices=StatutVersionModele.choices, default=StatutVersionModele.EN_VIGUEUR, db_index=True)
    empreinte_structure = models.CharField(max_length=64)
    empreinte_donnees = models.CharField(max_length=64)
    sha256_fichier = models.CharField(max_length=64)
    taille_octets = models.PositiveIntegerField()
    nom_fichier = models.CharField(max_length=200)
    storage_key = models.CharField(max_length=255)
    feuilles = models.JSONField(default=list)
    # Cellules non vides du modele (comparaison) ; coordonnees de TOUTES ses cellules deverrouillees (vides comprises).
    cellules = models.JSONField(default=dict)
    deverrouillees = models.JSONField(default=dict)
    # Cellules de la feuille « Controle » a renseigner a la delivrance ({cle: cellule}).
    maquette = models.JSONField(default=dict)
    enregistree_par = models.ForeignKey("accounts.User", null=True, on_delete=models.PROTECT, related_name="+")
    mise_en_ligne_le = models.DateTimeField()
    remplacee_le = models.DateTimeField(null=True, blank=True)
    retiree_le = models.DateTimeField(null=True, blank=True)
    retiree_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    motif_retrait = models.TextField(blank=True, default="")

    class Meta:
        db_table = "classeurs_versions_modele"
        ordering = ["-mise_en_ligne_le"]
        constraints = [
            models.UniqueConstraint(fields=["outil", "version"], name="uniq_classeurs_version_outil"),
            models.UniqueConstraint(fields=["outil"], condition=Q(statut="EN_VIGUEUR"), name="uniq_classeurs_version_en_vigueur"),
        ]


class Exemplaire(models.Model):
    API_HIDDEN_FIELDS = ("storage_key", "mot_de_passe_chiffre")

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    identifiant = models.CharField(max_length=80, unique=True)
    outil = models.ForeignKey(Outil, on_delete=models.PROTECT, related_name="exemplaires")
    version_modele = models.ForeignKey(VersionModele, on_delete=models.PROTECT, related_name="exemplaires")
    numero = models.PositiveIntegerField()
    type = models.CharField(max_length=10, choices=TypeExemplaire.choices, default=TypeExemplaire.TRAVAIL)
    titulaire = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="classeurs")
    titulaire_nom = models.CharField(max_length=200, help_text="Nom inscrit en clair dans la feuille Controle.")
    delivre_le = models.DateTimeField()
    empreinte_structure = models.CharField(max_length=64)
    empreinte_donnees = models.CharField(max_length=64, help_text="Empreinte des donnees a la delivrance.")
    sha256_fichier = models.CharField(max_length=64)
    taille_octets = models.PositiveIntegerField()
    storage_key = models.CharField(max_length=255)
    mot_de_passe_chiffre = models.TextField()
    statut = models.CharField(max_length=14, choices=StatutExemplaire.choices, default=StatutExemplaire.DELIVRE, db_index=True)
    derniere_version = models.PositiveIntegerField(default=0)
    dernier_depot_le = models.DateTimeField(null=True, blank=True)
    revoque_le = models.DateTimeField(null=True, blank=True)
    revoque_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    motif_revocation = models.TextField(blank=True, default="")

    class Meta:
        db_table = "classeurs_exemplaires"
        ordering = ["-delivre_le"]
        constraints = [models.UniqueConstraint(fields=["outil", "numero"], name="uniq_classeurs_numero_outil")]


class OrigineVersion(models.TextChoices):
    DELIVRANCE = "DELIVRANCE", "Délivrance"
    DEPOT = "DEPOT", "Dépôt"


class VersionExemplaire(models.Model):
    """Historique en ajout seul (declencheur `classeurs_append_only`)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    exemplaire = models.ForeignKey(Exemplaire, on_delete=models.PROTECT, related_name="versions")
    numero = models.PositiveIntegerField()
    origine = models.CharField(max_length=12, choices=OrigineVersion.choices)
    auteur = models.ForeignKey("accounts.User", null=True, on_delete=models.PROTECT, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)
    empreinte_structure = models.CharField(max_length=64)
    empreinte_donnees = models.CharField(max_length=64)
    sha256_fichier = models.CharField(max_length=64)
    taille_octets = models.PositiveIntegerField()
    storage_key = models.CharField(max_length=255)
    cellules = models.JSONField(default=dict)
    saisies = models.JSONField(default=dict)
    valeurs_affichees = models.JSONField(default=dict)
    # Ecarts avec la version precedente (section 7.3).
    rapport = models.JSONField(default=list)

    class Meta:
        db_table = "classeurs_versions_exemplaire"
        ordering = ["exemplaire", "numero"]
        constraints = [models.UniqueConstraint(fields=["exemplaire", "numero"], name="uniq_classeurs_version_exemplaire")]


class Depot(models.Model):
    """Depot d'un fichier rattache a un exemplaire du registre (en ajout seul)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    exemplaire = models.ForeignKey(Exemplaire, on_delete=models.PROTECT, related_name="depots")
    deposant = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)
    nom_fichier = models.CharField(max_length=255)
    sha256_fichier = models.CharField(max_length=64)
    taille_octets = models.PositiveIntegerField()
    storage_key = models.CharField(max_length=255)
    analyse_antivirale = models.CharField(max_length=16)
    issue = models.CharField(max_length=20, choices=IssueDepot.choices)
    structure_conforme = models.BooleanField()
    donnees_identiques = models.BooleanField()
    empreinte_structure = models.CharField(max_length=64)
    empreinte_donnees = models.CharField(max_length=64)
    version = models.ForeignKey(VersionExemplaire, null=True, on_delete=models.PROTECT, related_name="+")
    # Version de reference de la comparaison (derniere version enregistree au moment du depot).
    version_comparee = models.PositiveIntegerField()
    rapport = models.JSONField(default=list)

    class Meta:
        db_table = "classeurs_depots"
        ordering = ["-cree_le"]


class Recalcul(models.Model):
    """Resultats recalcules par la plateforme pour une version (section 8), en ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    version = models.ForeignKey(VersionExemplaire, on_delete=models.PROTECT, related_name="recalculs")
    cree_le = models.DateTimeField(auto_now_add=True)
    moteur = models.CharField(max_length=40)
    statut = models.CharField(max_length=14, choices=StatutRecalcul.choices)
    message = models.TextField(blank=True, default="")
    resultats = models.JSONField(default=dict)
    # « Resultat affiche different du resultat recalcule » : [{cellule, affiche, recalcule}].
    ecarts = models.JSONField(default=list)

    class Meta:
        db_table = "classeurs_recalculs"
        ordering = ["-cree_le"]


class Delegation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    exemplaire = models.ForeignKey(Exemplaire, on_delete=models.PROTECT, related_name="delegations")
    delegataire = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)
    revoquee_le = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "classeurs_delegations"
        constraints = [
            models.UniqueConstraint(
                fields=["exemplaire", "delegataire"], condition=Q(revoquee_le__isnull=True), name="uniq_classeurs_delegation_active"
            )
        ]
