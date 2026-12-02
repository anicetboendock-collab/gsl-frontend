"""
Modeles du module Sujets reserves au Lot 2b (agent D) : cote MPME et start-up (GCL-SPEC-VAL-2026-01 §5 ;
GCL-SPEC-DASH-2026-01 §4.4 ; plan d'integration §4, §7.4 a §7.6).

- `ProfilCapacite` : declaration « Services et compétences » d'une MPME, remplie une fois, FACULTATIVE (aucune donnee
  existante n'est invalidee). Vocabulaire unique : domaines de `matching.domains`, codes des 12 guichets, provinces de
  `contact.catalog.PROVINCES`. Sert au routage `sujets.routing.for_sme`.
- `ManifestationCapacite` : « Nous pouvons réaliser ce sujet », signal de capacite AVANT la validation (§5.2).
- `SuiviSujet` : liste d'attente d'un sujet (« Suivre ce sujet ») ; les etudiants-chercheurs qui suivent un sujet sont
  ceux que la MPME peut inviter a former un binome (§5.4).
- `CandidatureEntreprise` : complement d'une candidature EXISTANTE (`applications.Application`, `sujet` renseigne) ;
  aucun circuit parallele : la candidature est evaluee par le circuit habituel. La participation de l'entreprise et la
  capacite de tresorerie sont CHIFFREES et ne sortent que vers l'entreprise et le responsable du suivi (§5.3).
- `InvitationBinome` : mise en relation MPME et jeune chercheur ; acceptee, elle ouvre une conversation `BINOME` dans la
  messagerie existante (decision Q10 du 8 novembre 2026).
"""

from __future__ import annotations

import uuid

from django.db import models
from django.db.models.signals import post_save
from django.dispatch import receiver


class ProfilCapacite(models.Model):
    """Services et competences declares par une MPME (un par compte)."""

    user = models.OneToOneField("accounts.User", on_delete=models.CASCADE, primary_key=True, related_name="profil_capacite")
    # Codes de `matching.domains` (memes codes que `Sujet.competences`).
    domaines = models.JSONField(default=list, blank=True)
    # Codes des guichets (GCL-MVCS...), hors guichet sensible.
    guichets = models.JSONField(default=list, blank=True)
    # Provinces d'implantation ou d'intervention ; vide : toutes provinces.
    provinces = models.JSONField(default=list, blank=True)
    services = models.TextField(blank=True, default="")
    equipements = models.TextField(blank=True, default="")
    effectif = models.PositiveIntegerField(null=True, blank=True)
    references = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sujets_profils_capacite"


class ManifestationStatut(models.TextChoices):
    ACTIVE = "ACTIVE", "Déclarée"
    RETIREE = "RETIREE", "Retirée par l'entreprise"


class ManifestationCapacite(models.Model):
    """« Nous pouvons réaliser ce sujet » : une par entreprise et par sujet (retrait possible, puis nouvelle declaration)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sujet = models.ForeignKey("sujets.Sujet", on_delete=models.PROTECT, related_name="manifestations_capacite")
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="manifestations_capacite")
    # Raison sociale au moment de la declaration (entite evaluee de la MPME, sinon nom du compte).
    entreprise_nom = models.CharField(max_length=200, blank=True, default="")
    description = models.TextField()
    equipements = models.TextField(blank=True, default="")
    personnel = models.TextField(blank=True, default="")
    references = models.TextField(blank=True, default="")
    pieces = models.ManyToManyField("documents.Document", blank=True, related_name="+", db_table="sujets_manifestation_pieces")
    # Accord de la MPME pour que l'Incubateur transmette son profil aux valideurs (§5.2).
    accord_transmission = models.BooleanField(default=False)
    statut = models.CharField(max_length=8, choices=ManifestationStatut.choices, default=ManifestationStatut.ACTIVE)
    # Notification d'ouverture deja envoyee (prevenue en premier, une seule fois).
    notifiee_ouverture_le = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sujets_manifestations_capacite"
        ordering = ["created_at"]
        constraints = [models.UniqueConstraint(fields=["sujet", "user"], name="uniq_manifestation_capacite")]
        indexes = [models.Index(fields=["sujet", "statut"])]


class SuiviSujet(models.Model):
    """Liste d'attente d'un sujet : le compte est prevenu a l'ouverture (§6, scenario 8)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sujet = models.ForeignKey("sujets.Sujet", on_delete=models.CASCADE, related_name="suivis")
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="sujets_suivis")
    notifie_ouverture_le = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_suivis"
        ordering = ["created_at"]
        constraints = [models.UniqueConstraint(fields=["sujet", "user"], name="uniq_suivi_sujet")]


class ParticipationNature(models.TextChoices):
    NUMERAIRE = "NUMERAIRE", "En numéraire"
    NATURE = "NATURE", "En nature"


class CandidatureEntreprise(models.Model):
    """
    Complement de la candidature d'une MPME porteuse (`applications.Application`, une ligne pour une ligne).
    Champs confidentiels (`*_chiffre`, `pieces_tresorerie`) : chiffres au repos, jamais rendus au Jury Special ni aux
    evaluateurs ; lisibles par l'entreprise et le responsable du suivi du sujet seulement.
    """

    application = models.OneToOneField(
        "applications.Application", on_delete=models.CASCADE, primary_key=True, related_name="candidature_entreprise"
    )
    sujet = models.ForeignKey("sujets.Sujet", on_delete=models.PROTECT, related_name="candidatures_entreprises")
    # Identite reprise du profil au depot (entite evaluee de la MPME).
    entreprise_nom = models.CharField(max_length=200, blank=True, default="")
    rccm = models.CharField(max_length=60, blank=True, default="")
    siege = models.CharField(max_length=200, blank=True, default="")
    capitaux_congolais = models.BooleanField(default=False)
    implantation_province = models.CharField(max_length=60, blank=True, default="")
    capacite_technique = models.TextField()
    programme_travail = models.TextField()
    laboratoire_essai = models.CharField(max_length=300, blank=True, default="")
    pieces_references = models.ManyToManyField("documents.Document", blank=True, related_name="+", db_table="sujets_candidature_references")
    # --- Confidentiel (facultatif ; n'entre ni dans l'eligibilite ni dans la selection) ---
    participation_montant_chiffre = models.TextField(blank=True, default="")
    participation_nature = models.CharField(max_length=10, choices=ParticipationNature.choices, blank=True, default="")
    tresorerie_chiffre = models.TextField(blank=True, default="")
    pieces_tresorerie = models.ManyToManyField("documents.Document", blank=True, related_name="+", db_table="sujets_candidature_tresorerie")
    # Jeunes chercheurs associes : invitations de binome ACCEPTEES au depot (au moins une, moins de 40 ans).
    chercheurs = models.ManyToManyField("sujets.InvitationBinome", related_name="candidatures", db_table="sujets_candidature_chercheurs")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_candidatures_entreprises"


class InvitationStatut(models.TextChoices):
    PENDING = "PENDING", "En attente de réponse"
    ACCEPTED = "ACCEPTED", "Acceptée"
    DECLINED = "DECLINED", "Refusée"
    CANCELLED = "CANCELLED", "Annulée par l'entreprise"


class InvitationBinome(models.Model):
    """Invitation d'une MPME a un etudiant-chercheur qui suit le sujet ; acceptee, elle ouvre une conversation BINOME."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sujet = models.ForeignKey("sujets.Sujet", on_delete=models.PROTECT, related_name="invitations_binome")
    entreprise = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="invitations_binome_envoyees")
    chercheur = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="invitations_binome_recues")
    message = models.TextField(blank=True, default="")
    statut = models.CharField(max_length=10, choices=InvitationStatut.choices, default=InvitationStatut.PENDING)
    conversation = models.ForeignKey("messagerie.Conversation", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    decided_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sujets_invitations_binome"
        ordering = ["-created_at"]
        constraints = [
            # Une seule invitation en cours ou acceptee par sujet, entreprise et chercheur.
            models.UniqueConstraint(
                fields=["sujet", "entreprise", "chercheur"],
                condition=models.Q(statut__in=["PENDING", "ACCEPTED"]),
                name="uniq_active_invitation_binome",
            )
        ]
        indexes = [models.Index(fields=["chercheur", "statut"]), models.Index(fields=["entreprise", "statut"])]


# Notification d'ouverture (scenario 8) : branchee sur le journal des etats (`SujetHistorique`, ajout seul), ecrit a
# chaque transition par `sujets.history.record` ; aucun couplage avec le module du circuit de validation (Lot 1a).
@receiver(post_save, sender="sujets.SujetHistorique", dispatch_uid="sujets_lot2b_historique")
def _historique_enregistre(sender, instance, created, **kwargs):
    if created:
        from sujets import capacite

        capacite.on_historique(instance)
