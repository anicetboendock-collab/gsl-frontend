"""
Module Sujets (livrable du 7 novembre 2026 ; plan d'integration, option B, Lot 0).

Un sujet est un objet UNIQUE, identifie par son code (ex. MPE-BOI-02) : il est projete dans plusieurs tableaux de
bord, jamais copie (GCL-SPEC-DASH-2026-01 §2). Il n'a pas d'entreprise proprietaire et n'est pas une problematique
(`problems.Problem`) : un verrou peut seulement lui etre rapproche ou donner naissance a un sujet (`SujetProblemLink`).

- `Sujet` : cles de routage (filiere, disciplines, niveaux admis, guichet, niveau d'investissement, nature, porteurs,
  domaines, competences MPME, validation institutionnelle) et etat (`statut` = codes de GCL-SPEC-VAL-2026-01 §3,
  `publie`, `phase` = etat affiche de GCL-SPEC-DASH-2026-01 §5, deduite par `sujets.states.phase_for`).
  Les cles derivees sont recalculees par `sujets.derive` : rien n'est saisi deux fois.
- `CahierVersion` : contenu du cahier des charges, en AJOUT SEUL (declencheur PostgreSQL : aucune modification ni
  suppression). Un re-import ne cree une version que si le contenu a change ; une validation reference sa version.
- `SujetHistorique` : journal des changements d'etat (qui, quand, quelle version), en ajout seul.
- Tables d'administration : `FiliereGuichet` (rattachement des sujets TRANSVERSAL), `RegleInstitutionnelle`,
  `ResponsableGuichet` (responsable de suivi et validation = compte FOLLOWUP_OFFICER affecte a un guichet),
  `SujetPartenaire` (partenaires associes), `SujetProblemLink` (verrou rapproche ou transforme).
"""

from __future__ import annotations

import uuid

from django.db import models


class Recueil(models.TextChoices):
    R189 = "R189", "Recueil des 189 sujets"
    R275 = "R275", "Recueil complémentaire (275 sujets)"
    PROPOSITION = "PROPOSITION", "Sujet proposé en ligne"


class Nature(models.TextChoices):
    ETUDE = "ETUDE", "Étude"
    PROTOTYPE_PILOTE = "PROTOTYPE_PILOTE", "Prototype ou pilote"


class NiveauInvestissement(models.TextChoices):
    LEGER = "LEGER", "Léger"
    MOYEN = "MOYEN", "Moyen"
    LOURD = "LOURD", "Lourd"


class Porteurs(models.TextChoices):
    ETUDIANTS = "ETUDIANTS", "Étudiants-chercheurs"
    MIXTE = "MIXTE", "Mixte (étudiants-chercheurs, ou MPME et start-up en binôme avec un jeune chercheur)"
    ENTREPRISES_PRIORITAIRES = "ENTREPRISES_PRIORITAIRES", "MPME et start-up prioritaires, avec au moins un jeune chercheur"


class SujetStatut(models.TextChoices):
    """Statut machine (GCL-SPEC-VAL-2026-01 §3). Les transitions permises sont dans `sujets.states.TRANSITIONS`."""

    A_VALIDER = "A_VALIDER", "Financé et ouvert dès sa validation : à valider"
    PROPOSE_ENTREPRISE = "PROPOSE_ENTREPRISE", "Sujet proposé par une entreprise ou une institution : en revue"
    VALIDATION_RECUE = "VALIDATION_RECUE", "Validation reçue : en vérification"
    A_MODIFIER = "A_MODIFIER", "Validé avec modifications : cahier en cours de mise à jour"
    VALIDE = "VALIDE", "Validé"
    VALIDE_PROGRAMME = "VALIDE_PROGRAMME", "Validé par le Programme"
    NON_CONFIRME = "NON_CONFIRME", "Non confirmé"
    OUVERT = "OUVERT", "Financé et ouvert aux candidatures"
    OUVERTURE_PROGRAMMEE = "OUVERTURE_PROGRAMMEE", "Validé : ouverture prévue sur l'exercice suivant"
    ATTRIBUE = "ATTRIBUE", "Attribué"
    EN_COURS = "EN_COURS", "En cours"
    TERMINE = "TERMINE", "Terminé"


class SujetPhase(models.TextChoices):
    """Etat affiche du circuit (GCL-SPEC-DASH-2026-01 §5), deduit du statut et de la publication."""

    PROPOSE = "PROPOSE", "Proposé"
    PUBLIE = "PUBLIE", "Publié"
    EN_VALIDATION = "EN_VALIDATION", "En validation"
    VALIDE = "VALIDE", "Validé"
    NON_CONFIRME = "NON_CONFIRME", "Non confirmé"
    FINANCE_OUVERT = "FINANCE_OUVERT", "Financé et ouvert"
    PORTE = "PORTE", "Porté"
    EN_COURS = "EN_COURS", "En cours / suivi"
    CLOTURE = "CLOTURE", "Soutenu / clôturé"


class SourceDerivee(models.TextChoices):
    """Origine d'une cle de routage derivee : calculee (donnees ou table), ou corrigee par l'administrateur."""

    DONNEES = "DONNEES", "Données du catalogue"
    TABLE = "TABLE", "Table de correspondance"
    ADMIN = "ADMIN", "Correction de l'administrateur"


class Sujet(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=40, unique=True)
    recueil = models.CharField(max_length=16, choices=Recueil.choices)
    # Libelle d'origine des donnees (decision Q7 : repris tel quel).
    recueil_libelle = models.CharField(max_length=120, blank=True, default="")
    # Page du sujet dans le PDF de son recueil (calculee une fois sur les recueils livres).
    recueil_page = models.PositiveIntegerField(null=True, blank=True)
    lot5_detaille = models.BooleanField(default=False)
    lot5_document = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # Filiere des donnees (code `matching.domains.FILIERES`) ; vide pour le recueil complementaire.
    filiere = models.CharField(max_length=32, null=True, blank=True, db_index=True)
    # Sujets TRANSVERSAL : filiere deduite du titre (ou TRANSVERSAL), cle de la table `FiliereGuichet`.
    filiere_rattachement = models.CharField(max_length=32, null=True, blank=True)
    # Code guichet des donnees, sans prefixe : MVCS... ou TRANSVERSAL (conserve pour l'affichage et l'export).
    guichet_code = models.CharField(max_length=20, db_index=True)
    # Guichet de suivi : GCL-<code>, ou rattachement par filiere pour TRANSVERSAL, ou correction de l'administrateur.
    guichet = models.ForeignKey("guichets.Guichet", null=True, blank=True, on_delete=models.PROTECT, related_name="sujets")
    guichet_source = models.CharField(max_length=8, choices=SourceDerivee.choices, default=SourceDerivee.DONNEES)
    # Guichet sensible (GCL-DSEC, decision Q4) : fiche visible, validation et candidature hors ligne seulement.
    hors_ligne = models.BooleanField(default=False, db_index=True)
    province = models.CharField(max_length=60, blank=True, default="", help_text="Vide : toutes provinces.")
    nature = models.CharField(max_length=20, choices=Nature.choices)
    niveau = models.CharField(max_length=8, choices=NiveauInvestissement.choices, db_index=True)
    apport_usd = models.PositiveIntegerField()
    porteurs_code = models.CharField(max_length=32, choices=Porteurs.choices)
    # Derives de `profil_candidats` (recalcules a chaque import).
    disciplines = models.JSONField(default=list)
    niveaux_admis = models.JSONField(default=list)
    niveaux_chef_equipe = models.JSONField(default=list)
    licence_conditionnelle = models.BooleanField(default=False)
    # Domaines de recherche et competences MPME : codes de `matching.domains`, derives ou surcharges.
    domaines = models.JSONField(default=list)
    domaines_override = models.JSONField(null=True, blank=True)
    competences = models.JSONField(default=list)
    competences_override = models.JSONField(null=True, blank=True)
    # Validation institutionnelle requise (decision Q2) : regle de `RegleInstitutionnelle` ou correction.
    institution_requise = models.BooleanField(default=False, db_index=True)
    institution_label = models.CharField(max_length=200, blank=True, default="")
    institution_source = models.CharField(max_length=8, choices=SourceDerivee.choices, default=SourceDerivee.TABLE)
    institutions = models.ManyToManyField("accounts.User", blank=True, related_name="sujets_institution", db_table="sujets_institutions")
    # Responsable de suivi : par defaut celui du guichet (`ResponsableGuichet`) ; surcharge par sujet.
    responsable_override = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # Etat.
    statut = models.CharField(max_length=24, choices=SujetStatut.choices, default=SujetStatut.A_VALIDER, db_index=True)
    publie = models.BooleanField(default=False, db_index=True)
    phase = models.CharField(max_length=16, choices=SujetPhase.choices, default=SujetPhase.PROPOSE, db_index=True)
    publie_le = models.DateTimeField(null=True, blank=True)
    version_courante = models.ForeignKey("sujets.CahierVersion", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    # Valeurs initiales du fichier (statut_validation, statut_financement), conservees pour la tracabilite.
    statut_import = models.JSONField(default=dict)
    auteur = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="sujets_proposes")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sujets"
        ordering = ["code"]
        indexes = [models.Index(fields=["guichet", "phase"]), models.Index(fields=["publie", "phase"])]

    def __str__(self) -> str:
        return self.code

    @property
    def filiere_effective(self) -> str | None:
        return self.filiere or self.filiere_rattachement


class VersionSource(models.TextChoices):
    IMPORT = "IMPORT", "Import du catalogue"
    INCUBATEUR = "INCUBATEUR", "Mise à jour par l'Incubateur"
    AUTEUR = "AUTEUR", "Rédigé par l'auteur du sujet"


class CahierVersion(models.Model):
    """Version du cahier des charges : AJOUT SEUL (declencheur `sujets_append_only`, migration 0002)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sujet = models.ForeignKey(Sujet, on_delete=models.PROTECT, related_name="versions")
    rang = models.PositiveIntegerField()
    numero = models.CharField(max_length=12)
    titre = models.CharField(max_length=400)
    verrou = models.TextField(blank=True, default="")
    specifications = models.TextField(blank=True, default="")
    criteres_trl = models.TextField(blank=True, default="")
    nomenclature_bom = models.TextField(blank=True, default="")
    protocole_essai = models.TextField(blank=True, default="")
    problematique = models.TextField(blank=True, default="")
    livrable = models.TextField(blank=True, default="")
    methode_terrain = models.TextField(blank=True, default="")
    profil_candidats = models.TextField(blank=True, default="")
    porteurs_admis = models.TextField(blank=True, default="")
    # Empreinte SHA-256 du contenu canonique (affichee au valideur).
    empreinte = models.CharField(max_length=64)
    source = models.CharField(max_length=12, choices=VersionSource.choices, default=VersionSource.IMPORT)
    changements = models.TextField(blank=True, default="")
    cree_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_cahier_versions"
        ordering = ["sujet", "rang"]
        constraints = [
            models.UniqueConstraint(fields=["sujet", "rang"], name="uniq_sujet_cahier_rang"),
            models.UniqueConstraint(fields=["sujet", "numero"], name="uniq_sujet_cahier_numero"),
        ]


class Evenement(models.TextChoices):
    IMPORT = "IMPORT", "Import du catalogue"
    PUBLICATION = "PUBLICATION", "Publication"
    TRANSITION = "TRANSITION", "Changement de statut"
    NOUVELLE_VERSION = "NOUVELLE_VERSION", "Nouvelle version du cahier des charges"
    CORRECTION = "CORRECTION", "Correction d'une clé de routage"
    # Lot 1 : circuit de validation (une ligne par evenement, en plus d'une ligne par changement de statut).
    VALIDATION = "VALIDATION", "Validation reçue"
    VERIFICATION = "VERIFICATION", "Vérification d'une validation"
    CONFIRMATION = "CONFIRMATION", "Réponse à une nouvelle version du cahier"
    PROPOSITION = "PROPOSITION", "Proposition de sujet (revue de recevabilité)"
    RELANCE = "RELANCE", "Relance d'une validation en attente"
    VERROU = "VERROU", "Verrou rapproché ou transformé"


class SujetHistorique(models.Model):
    """Journal des etats d'un sujet : AJOUT SEUL (declencheur, migration 0002). Lu par le tableau de suivi."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sujet = models.ForeignKey(Sujet, on_delete=models.PROTECT, related_name="historique")
    evenement = models.CharField(max_length=20, choices=Evenement.choices)
    de_statut = models.CharField(max_length=24, blank=True, default="")
    vers_statut = models.CharField(max_length=24)
    de_phase = models.CharField(max_length=16, blank=True, default="")
    vers_phase = models.CharField(max_length=16)
    publie = models.BooleanField()
    version = models.ForeignKey(CahierVersion, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    acteur = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    motif = models.TextField(blank=True, default="")
    details = models.JSONField(default=dict, blank=True)
    cree_le = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "sujets_historique"
        ordering = ["cree_le"]


class FiliereGuichet(models.Model):
    """Filiere (ou cle TRANSVERSAL) -> guichet de rattachement des sujets TRANSVERSAL (decision Q3)."""

    filiere = models.CharField(max_length=32, primary_key=True)
    guichet = models.ForeignKey("guichets.Guichet", on_delete=models.PROTECT, related_name="+")
    modifie_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    modifie_le = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sujets_filiere_guichet"
        ordering = ["filiere"]


class PorteeRegle(models.TextChoices):
    FILIERE = "FILIERE", "Filière"
    GUICHET = "GUICHET", "Guichet"


class RegleInstitutionnelle(models.Model):
    """Sujets a validation institutionnelle requise : par filiere ou par guichet (decision Q2), liste modifiable."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    portee = models.CharField(max_length=8, choices=PorteeRegle.choices)
    valeur = models.CharField(max_length=32)
    institution_label = models.CharField(max_length=200, blank=True, default="")
    active = models.BooleanField(default=True)
    modifie_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    modifie_le = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sujets_regles_institutionnelles"
        ordering = ["portee", "valeur"]
        constraints = [models.UniqueConstraint(fields=["portee", "valeur"], name="uniq_regle_institutionnelle")]


class ResponsableGuichet(models.Model):
    """Responsable de suivi et validation d'un guichet : compte FOLLOWUP_OFFICER existant (aucun role nouveau)."""

    guichet = models.OneToOneField("guichets.Guichet", on_delete=models.CASCADE, primary_key=True, related_name="responsable_sujets")
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="guichets_sujets_suivis")
    assigne_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    assigne_le = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sujets_responsables_guichet"


class SujetPartenaire(models.Model):
    """Partenaire associe a un sujet, a un guichet ou a une filiere (routage de l'espace partenaire)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    partner = models.ForeignKey("finance.Partner", on_delete=models.CASCADE, related_name="sujets_associes")
    portee = models.CharField(max_length=8, choices=[("SUJET", "Sujet"), ("GUICHET", "Guichet"), ("FILIERE", "Filière")])
    sujet = models.ForeignKey(Sujet, null=True, blank=True, on_delete=models.CASCADE, related_name="partenaires")
    guichet = models.ForeignKey("guichets.Guichet", null=True, blank=True, on_delete=models.CASCADE, related_name="+")
    filiere = models.CharField(max_length=32, null=True, blank=True)
    cree_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_partenaires"
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(portee="SUJET", sujet__isnull=False, guichet__isnull=True, filiere__isnull=True)
                    | models.Q(portee="GUICHET", sujet__isnull=True, guichet__isnull=False, filiere__isnull=True)
                    | models.Q(portee="FILIERE", sujet__isnull=True, guichet__isnull=True, filiere__isnull=False)
                ),
                name="sujet_partenaire_portee_coherente",
            )
        ]


class LienVerrou(models.TextChoices):
    RAPPROCHE = "RAPPROCHE", "Verrou rapproché d'un sujet existant"
    TRANSFORME = "TRANSFORME", "Verrou transformé en cahier des charges"


class SujetProblemLink(models.Model):
    """Verrou (problematique) rapproche d'un sujet ou transforme en sujet (GCL-SPEC-VAL-2026-01, voie 2)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sujet = models.ForeignKey(Sujet, on_delete=models.PROTECT, related_name="verrous")
    problem = models.ForeignKey("problems.Problem", on_delete=models.PROTECT, related_name="sujets_lies")
    kind = models.CharField(max_length=12, choices=LienVerrou.choices)
    cree_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_verrous"
        constraints = [models.UniqueConstraint(fields=["sujet", "problem"], name="uniq_sujet_verrou")]


# --- Modeles des lots suivants : un module par sous-lot, un seul proprietaire par fichier (plan, « Lot 0 : réalisé ») ---
from sujets.apport_models import *  # noqa: E402,F403  (Lot 3a)
from sujets.campagne_models import *  # noqa: E402,F403  (Lot 3b)
from sujets.capacite_models import *  # noqa: E402,F403  (Lot 2b)
from sujets.routage_models import *  # noqa: E402,F403  (Lot 2a)
from sujets.validation_models import *  # noqa: E402,F403  (Lot 1a)
