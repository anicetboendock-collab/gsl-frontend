"""
Modeles du Lot 3b : campagnes d'invitation a valider, liste d'opposition, observations du tableau de suivi
(GCL-SPEC-VAL-2026-01 §7.2 et §7.6 ; plan d'integration §6.2, §7.3 ; decision Q14 du 8 novembre 2026).

- `CampagneInvitation` : campagne preparee par l'Incubateur a partir d'un fichier de contacts (entreprises,
  federations, chambres, regies, administrations) televerse par l'administrateur, qui DECLARE la base legale du
  traitement (Loi n° 20/017 du 25 novembre 2020) et l'origine du fichier. Ciblage : sujets designes et/ou guichets,
  province facultative ; lien vers les sujets ou vers la liste du secteur.
- `InvitationCampagne` : un destinataire. Coordonnees CHIFFREES au repos (`core.crypto.encrypt_text`) ; seule une
  empreinte HMAC de l'adresse est en clair (doublons, liste d'opposition). Jeton personnel signe
  (`django.core.signing`), dont seule l'empreinte SHA-256 est stockee, valable 30 jours, a USAGE UNIQUE.
  Relances a J+7 et J+14 (tache Celery beat).
- `OppositionCampagne` : liste d'opposition (desinscription en un clic), PERMANENTE : aucune route ne la supprime ;
  une adresse inscrite n'est plus jamais contactee par une campagne, meme reimportee.
- `ObservationSuivi` : colonnes saisies a la main du tableau de suivi (Q « Observations », S « Porteur retenu »).
"""

from __future__ import annotations

import uuid

from django.db import models

__all__ = [
    "BaseLegale",
    "CampagneInvitation",
    "CampagneLien",
    "CampagneStatut",
    "InvitationCampagne",
    "InvitationCampagneStatut",
    "ObservationSuivi",
    "OppositionCampagne",
    "PorteurRetenu",
    "TypeContact",
]


class BaseLegale(models.TextChoices):
    """Fondement du traitement des coordonnees importees, declare par l'administrateur (Loi n° 20/017)."""

    CONSENTEMENT = "CONSENTEMENT", "Consentement des personnes concernées"
    INTERET_LEGITIME = "INTERET_LEGITIME", "Intérêt légitime (prospection professionnelle B2B)"
    MISSION_INTERET_PUBLIC = "MISSION_INTERET_PUBLIC", "Mission d'intérêt public du Programme"
    CONTRAT = "CONTRAT", "Exécution d'une convention ou d'un partenariat"


class CampagneLien(models.TextChoices):
    SUJETS = "SUJETS", "Lien direct vers chaque sujet"
    SECTEUR = "SECTEUR", "Lien vers la liste des sujets du secteur"


class CampagneStatut(models.TextChoices):
    BROUILLON = "BROUILLON", "Brouillon (contacts importés, non envoyée)"
    ENVOYEE = "ENVOYEE", "Envoyée (relances en cours)"
    ANNULEE = "ANNULEE", "Annulée"


class TypeContact(models.TextChoices):
    ENTREPRISE = "ENTREPRISE", "Entreprise"
    INSTITUTION = "INSTITUTION", "Institution ou administration"
    FEDERATION = "FEDERATION", "Fédération professionnelle"
    CHAMBRE = "CHAMBRE", "Chambre de commerce"
    REGIE = "REGIE", "Régie ou entreprise publique"
    AUTRE = "AUTRE", "Autre"


class InvitationCampagneStatut(models.TextChoices):
    A_ENVOYER = "A_ENVOYER", "À envoyer"
    ENVOYEE = "ENVOYEE", "Envoyée"
    ECHEC = "ECHEC", "Échec d'envoi"
    OPPOSITION = "OPPOSITION", "Non envoyée : adresse désinscrite"
    ANNULEE = "ANNULEE", "Annulée avec la campagne"


class PorteurRetenu(models.TextChoices):
    """Liste de validation de la colonne S du fichier 7 (libelles exacts)."""

    ETUDIANTS = "ETUDIANTS", "Étudiants-chercheurs"
    BINOME = "BINOME", "Binôme entreprise-étudiant"
    MPME = "MPME", "MPME"
    START_UP = "START_UP", "Start-up"
    CO_INCUBATION = "CO_INCUBATION", "Co-incubation"
    CO_RESEARCH = "CO_RESEARCH", "Co-Research & Tech Transfer"


class CampagneInvitation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    nom = models.CharField(max_length=200)
    statut = models.CharField(max_length=10, choices=CampagneStatut.choices, default=CampagneStatut.BROUILLON, db_index=True)
    # Loi n° 20/017 : base legale declaree et origine du fichier (obligatoires).
    base_legale = models.CharField(max_length=24, choices=BaseLegale.choices)
    base_legale_details = models.TextField()
    origine_fichier = models.CharField(max_length=300)
    fichier_empreinte = models.CharField(max_length=64)
    # Ciblage : codes de sujets designes, codes de guichets (GCL-MVCS, ou TRANSVERSAL), province facultative.
    sujets_codes = models.JSONField(default=list, blank=True)
    guichets = models.JSONField(default=list, blank=True)
    province = models.CharField(max_length=60, blank=True, default="")
    lien = models.CharField(max_length=8, choices=CampagneLien.choices, default=CampagneLien.SUJETS)
    relances_actives = models.BooleanField(default=True)
    # Sujets retenus au lancement (sujets publies, en ligne, en attente de validation).
    sujets = models.ManyToManyField("sujets.Sujet", blank=True, related_name="campagnes_invitation", db_table="sujets_campagnes_sujets")
    nb_lignes = models.PositiveIntegerField(default=0)
    rejets = models.JSONField(default=list, blank=True)
    cree_par = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)
    lancee_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    lancee_le = models.DateTimeField(null=True, blank=True)
    annulee_le = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "sujets_campagnes"
        ordering = ["-cree_le"]


class InvitationCampagne(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    campagne = models.ForeignKey(CampagneInvitation, on_delete=models.CASCADE, related_name="invitations")
    # Coordonnees chiffrees (JSON : email, nom, fonction, telephone, organisation) ; empreinte HMAC de l'adresse.
    contact_chiffre = models.TextField()
    email_empreinte = models.CharField(max_length=64, db_index=True)
    type_contact = models.CharField(max_length=12, choices=TypeContact.choices, default=TypeContact.ENTREPRISE)
    province = models.CharField(max_length=60, blank=True, default="")
    # Compte existant portant la meme adresse (lien a l'import), ou compte qui a utilise le jeton.
    user = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    statut = models.CharField(max_length=10, choices=InvitationCampagneStatut.choices, default=InvitationCampagneStatut.A_ENVOYER)
    jeton_empreinte = models.CharField(max_length=64, unique=True)
    expire_le = models.DateTimeField(null=True, blank=True)
    envoyee_le = models.DateTimeField(null=True, blank=True)
    relances = models.PositiveSmallIntegerField(default=0)
    derniere_relance_le = models.DateTimeField(null=True, blank=True)
    erreur = models.CharField(max_length=200, blank=True, default="")
    consultee_le = models.DateTimeField(null=True, blank=True)
    utilisee_le = models.DateTimeField(null=True, blank=True)
    utilisee_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_campagnes_invitations"
        ordering = ["cree_le"]
        constraints = [models.UniqueConstraint(fields=["campagne", "email_empreinte"], name="uniq_invitation_campagne_email")]
        indexes = [models.Index(fields=["statut", "envoyee_le"], name="sujets_camp_inv_relance_idx")]


class OppositionCampagne(models.Model):
    """Adresse desinscrite : AJOUT SEUL (declencheur `sujets_append_only`) ; empreinte HMAC seulement, jamais l'adresse."""

    email_empreinte = models.CharField(max_length=64, primary_key=True)
    # LIEN (page de desinscription), ENTETE (List-Unsubscribe-Post, RFC 8058).
    source = models.CharField(max_length=16, default="LIEN")
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_campagnes_oppositions"


class ObservationSuivi(models.Model):
    """Colonnes Q (Observations) et S (Porteur retenu, si saisi a la main) du tableau de suivi."""

    sujet = models.OneToOneField("sujets.Sujet", on_delete=models.CASCADE, primary_key=True, related_name="observation_suivi")
    observations = models.TextField(blank=True, default="")
    porteur_retenu = models.CharField(max_length=16, choices=PorteurRetenu.choices, blank=True, default="")
    modifie_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    modifie_le = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sujets_observations_suivi"
