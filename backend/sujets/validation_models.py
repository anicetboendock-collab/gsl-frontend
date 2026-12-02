"""
Modeles du Lot 1 (catalogue et circuit de validation) : GCL-SPEC-VAL-2026-01 §4 et §7, GCL-VAL-CDC-2026-01 §3 et §4,
GCL-SPEC-DASH-2026-01 §4.5, §4.6 et §5.

Regles de conservation :
- Tout ce qui engage quelqu'un est en AJOUT SEUL (declencheur PostgreSQL `sujets_append_only`, migration 0003) :
  affichage du cahier au valideur, validation, complement de validation, decision de verification, invitation a
  confirmer une nouvelle version et reponse, lettre d'interet signee, relance. Une validation n'est jamais modifiee :
  son statut de verification est la DERNIERE decision enregistree, ses reponses facultatives completees plus tard
  sont des complements dates.
- Le brouillon (`ValidationBrouillon`) et la proposition de sujet (`PropositionSujet`, revue de recevabilite) sont
  les seules tables modifiables ; chacune de leurs etapes est ecrite a l'historique du sujet et au journal d'audit.
- Les reponses des blocs C et D (volumes, prix, delais, agrement, paiement, freins) et le volume et le prix d'une
  proposition sont chiffres au repos (`core.crypto.encrypt_text`) : jamais rendus au Jury Special, aux autres
  entreprises ni au public (`sujets.validation.can_read_confidential`).
"""

from __future__ import annotations

import uuid

from django.db import models

__all__ = [
    "AVIS_POSITIFS",
    "AffichageCahier",
    "Avis",
    "ConfirmationVersion",
    "DecisionVerification",
    "LettreInteret",
    "OrigineValidation",
    "PropositionStatut",
    "PropositionSujet",
    "RelanceValidation",
    "ReponseConfirmation",
    "TypeValidation",
    "Validation",
    "ValidationBrouillon",
    "ValidationComplement",
    "VerificationValidation",
    "VersionAConfirmer",
]


class TypeValidation(models.TextChoices):
    DONNEUR_ORDRE = "DONNEUR_ORDRE", "Validation du donneur d'ordre"
    INSTITUTIONNELLE = "INSTITUTIONNELLE", "Validation institutionnelle"
    AUTEUR = "AUTEUR", "Validation par l'auteur du sujet proposé"


class Avis(models.TextChoices):
    VALIDE = "VALIDE", "Validé"
    VALIDE_AVEC_MODIFICATIONS = "VALIDE_AVEC_MODIFICATIONS", "Validé avec modifications"
    NON_CONFIRME = "NON_CONFIRME", "Non confirmé"
    ACCORDEE = "ACCORDEE", "Validation institutionnelle accordée"
    REFUSEE = "REFUSEE", "Validation institutionnelle refusée"


AVIS_POSITIFS = (Avis.VALIDE, Avis.VALIDE_AVEC_MODIFICATIONS, Avis.ACCORDEE)


class OrigineValidation(models.TextChoices):
    FORMULAIRE = "FORMULAIRE", "Formulaire en ligne"
    GROUPEE = "GROUPEE", "Validation groupée"
    AUTEUR = "AUTEUR", "Sujet déclaré recevable"


class DecisionVerification(models.TextChoices):
    CONFIRMEE = "CONFIRMEE", "Validation confirmée"
    PRECISION_DEMANDEE = "PRECISION_DEMANDEE", "Précision demandée"
    REJETEE = "REJETEE", "Validation rejetée"


class AffichageCahier(models.Model):
    """Le cahier des charges complet d'une version a ete presente a cet utilisateur, a cette heure (ajout seul)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sujet = models.ForeignKey("sujets.Sujet", on_delete=models.PROTECT, related_name="affichages")
    version = models.ForeignKey("sujets.CahierVersion", on_delete=models.PROTECT, related_name="affichages")
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    contexte = models.CharField(max_length=16, default="VALIDATION")
    affiche_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_affichages_cahier"
        indexes = [models.Index(fields=["user", "sujet"])]


class ValidationBrouillon(models.Model):
    """Brouillon du formulaire, enregistre automatiquement (un par compte, sujet et type) ; supprime a l'envoi."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sujet = models.ForeignKey("sujets.Sujet", on_delete=models.CASCADE, related_name="brouillons")
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="+")
    type = models.CharField(max_length=16, choices=TypeValidation.choices, default=TypeValidation.DONNEUR_ORDRE)
    reponses = models.JSONField(default=dict, blank=True)
    confidentiel_chiffre = models.TextField(blank=True, default="")
    modifie_le = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sujets_validation_brouillons"
        constraints = [models.UniqueConstraint(fields=["sujet", "user", "type"], name="uniq_validation_brouillon")]


class Validation(models.Model):
    """
    Validation envoyee : AJOUT SEUL. Rattachee a la version exacte du cahier presentee (FK `PROTECT`, empreinte
    recopiee) et a l'affichage qui l'a precedee ; horodatee par le serveur. `compte_verifie` : etat du compte a
    l'envoi (la validation d'un compte en cours de verification est conservee et ne compte qu'apres verification).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    numero = models.CharField(max_length=20, unique=True)
    sujet = models.ForeignKey("sujets.Sujet", on_delete=models.PROTECT, related_name="validations")
    version = models.ForeignKey("sujets.CahierVersion", on_delete=models.PROTECT, related_name="validations")
    empreinte = models.CharField(max_length=64)
    affichage = models.ForeignKey(AffichageCahier, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    affiche_le = models.DateTimeField(null=True, blank=True)
    type = models.CharField(max_length=16, choices=TypeValidation.choices)
    avis = models.CharField(max_length=28, choices=Avis.choices)
    origine = models.CharField(max_length=12, choices=OrigineValidation.choices, default=OrigineValidation.FORMULAIRE)
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="validations_sujets")
    roles = models.JSONField(default=list)
    organisation = models.CharField(max_length=200, blank=True, default="")
    secteur = models.CharField(max_length=200, blank=True, default="")
    compte_verifie = models.BooleanField(default=False)
    # Reponses non confidentielles (blocs A, B, E, F et en-tete) ; blocs C et D chiffres.
    reponses = models.JSONField(default=dict)
    confidentiel_chiffre = models.TextField(blank=True, default="")
    nom_autorise = models.BooleanField(default=False)
    signataire_nom = models.CharField(max_length=200)
    signataire_fonction = models.CharField(max_length=200)
    absence_conflit_declaree = models.BooleanField(default=False)
    # Texte d'engagement affiche et accepte (fige avec la validation).
    engagement_texte = models.TextField(blank=True, default="")
    remplace = models.ForeignKey("self", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "sujets_validations"
        ordering = ["cree_le"]
        indexes = [models.Index(fields=["sujet", "type"]), models.Index(fields=["user", "sujet"])]


class ValidationComplement(models.Model):
    """Reponses facultatives completees apres l'envoi (GCL-SPEC-VAL-2026-01 §4.2) : AJOUT SEUL, la plus recente l'emporte."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    validation = models.ForeignKey(Validation, on_delete=models.PROTECT, related_name="complements")
    reponses = models.JSONField(default=dict)
    confidentiel_chiffre = models.TextField(blank=True, default="")
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_validation_complements"
        ordering = ["cree_le"]


class VerificationValidation(models.Model):
    """Decision de l'Incubateur sur une validation (GCL-SPEC-VAL-2026-01 §7.3) : AJOUT SEUL ; la derniere fait foi."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    validation = models.ForeignKey(Validation, on_delete=models.PROTECT, related_name="verifications")
    decision = models.CharField(max_length=20, choices=DecisionVerification.choices)
    motif = models.TextField(blank=True, default="")
    acteur = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_validation_verifications"
        ordering = ["cree_le"]


class VersionAConfirmer(models.Model):
    """Invitation d'un valideur a confirmer une nouvelle version du cahier (doc 2 §7.1) ; acceptation tacite a l'echeance."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    validation = models.ForeignKey(Validation, on_delete=models.PROTECT, related_name="versions_a_confirmer")
    version = models.ForeignKey("sujets.CahierVersion", on_delete=models.PROTECT, related_name="+")
    echeance = models.DateTimeField()
    motif = models.CharField(max_length=300, blank=True, default="")
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_versions_a_confirmer"
        constraints = [models.UniqueConstraint(fields=["validation", "version"], name="uniq_version_a_confirmer")]


class ReponseConfirmation(models.TextChoices):
    ACCEPTEE = "ACCEPTEE", "Nouvelle version acceptée"
    REFUSEE = "REFUSEE", "Nouvelle version refusée"
    TACITE = "TACITE", "Acceptation tacite (sans réponse sous sept jours)"


class ConfirmationVersion(models.Model):
    """Reponse a une invitation (une seule) : AJOUT SEUL. `affichage` : la version a ete presentee avant la reponse."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    invitation = models.OneToOneField(VersionAConfirmer, on_delete=models.PROTECT, related_name="reponse")
    reponse = models.CharField(max_length=10, choices=ReponseConfirmation.choices)
    commentaire = models.TextField(blank=True, default="")
    affichage = models.ForeignKey(AffichageCahier, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    acteur = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_confirmations_version"


class LettreInteret(models.Model):
    """Lettre d'interet signee electroniquement (nom, fonction, confirmation, code a usage unique) : AJOUT SEUL."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    numero = models.CharField(max_length=24, unique=True)
    validation = models.OneToOneField(Validation, on_delete=models.PROTECT, related_name="lettre")
    contenu = models.JSONField()
    empreinte = models.CharField(max_length=64)
    signataire_nom = models.CharField(max_length=200)
    signataire_fonction = models.CharField(max_length=200)
    canal = models.CharField(max_length=8)
    signe_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_lettres_interet"


class PropositionStatut(models.TextChoices):
    EN_REVUE = "EN_REVUE", "En revue de recevabilité"
    AJUSTEMENTS_PROPOSES = "AJUSTEMENTS_PROPOSES", "Ajustements proposés à l'auteur"
    RECEVABLE = "RECEVABLE", "Déclaré recevable"
    NON_RECEVABLE = "NON_RECEVABLE", "Non recevable"


class PropositionSujet(models.Model):
    """
    Sujet redige par une entreprise ou une institution (voie 1 de GCL-SPEC-VAL-2026-01 §4.3). Le cahier lui-meme est
    la version 1.0 (source AUTEUR) du `Sujet` cree au statut PROPOSE_ENTREPRISE, non publie ; cette fiche porte la
    revue de recevabilite (dix jours ouvres), les ajustements proposes et la reponse de l'auteur.
    """

    sujet = models.OneToOneField("sujets.Sujet", on_delete=models.PROTECT, primary_key=True, related_name="proposition")
    auteur = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="propositions_sujets")
    qualite = models.CharField(max_length=12, default="ENTREPRISE")
    organisation = models.CharField(max_length=200, blank=True, default="")
    anonyme = models.BooleanField(default=False)
    produit_actuel = models.TextField(blank=True, default="")
    engagements = models.JSONField(default=list, blank=True)
    confidentiel_chiffre = models.TextField(blank=True, default="")
    statut = models.CharField(max_length=24, choices=PropositionStatut.choices, default=PropositionStatut.EN_REVUE)
    echeance_revue = models.DateField()
    ajustements = models.JSONField(null=True, blank=True)
    ajustements_message = models.TextField(blank=True, default="")
    reponse_auteur = models.TextField(blank=True, default="")
    motif = models.TextField(blank=True, default="")
    code_provisoire = models.CharField(max_length=40)
    examine_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    examine_le = models.DateTimeField(null=True, blank=True)
    cree_le = models.DateTimeField(auto_now_add=True)
    modifie_le = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sujets_propositions"
        ordering = ["cree_le"]


class RelanceValidation(models.Model):
    """Relance d'une validation en attente par courriel (texte de doc 2 §9.4) : AJOUT SEUL."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sujet = models.ForeignKey("sujets.Sujet", on_delete=models.PROTECT, related_name="relances")
    acteur = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    destinataires = models.JSONField(default=list)
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_relances"
        ordering = ["cree_le"]


# Tables en ajout seul ajoutees par le Lot 1 (declencheur `sujets_append_only`, migration 0003).
LOT1_APPEND_ONLY_TABLES = (
    "sujets_affichages_cahier",
    "sujets_validations",
    "sujets_validation_complements",
    "sujets_validation_verifications",
    "sujets_versions_a_confirmer",
    "sujets_confirmations_version",
    "sujets_lettres_interet",
    "sujets_relances",
)
