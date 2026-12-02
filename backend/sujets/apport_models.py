"""
Modeles du Lot 3a (module Sujets) : comite technique et engagement de l'apport de l'Incubateur
(GCL-SPEC-VAL-2026-01 §3, §7.4, §7.5, §8, §10 ; GCL-SPEC-DASH-2026-01 §5 ; plan d'integration §5.5, §5.6, §7.2 ;
decisions Q5 et Q9 du 8 novembre 2026).

- `Exercice` : enveloppe de l'exercice, SAISIE par l'administrateur (Q9 : aucun montant par defaut ; tant qu'aucun
  exercice n'est ouvert, aucun financement n'est possible). Un seul exercice ouvert a la fois. Ligne budgetaire du
  module `finance` facultative : rapprochement en LECTURE seulement.
- `ApportEngagement` : reservation de programme pour un sujet (pas une depense). `montant` = part imputee sur
  l'enveloppe = apport du sujet moins le cofinancement enregistre. Un seul engagement actif (non annule) par sujet.
  Les depenses reelles restent celles du circuit existant (tranches du suivi -> `finance`) : elles CONSOMMENT la
  reservation, elles ne s'y ajoutent jamais (aucun double comptage, voir `sujets/apport.py`).
- `MouvementApport` : journal des saisies d'enveloppe et des etapes de chaque engagement, en AJOUT SEUL.
- `PreuveComite`, `DecisionComite` (ajout seul), `SaisineComite`, `AlertePlafond` (ajout seul) : comite technique.

Les recepteurs de signaux declares en fin de fichier sont ADDITIFS : ils lisent le journal des etats des sujets, les
candidatures et les dossiers de suivi, sans rien changer au comportement des modules `applications`, `followup` et
`juries` (traitement apres validation de la transaction, erreurs journalisees et jamais propagees).
"""

from __future__ import annotations

import logging
import uuid

from django.db import models, transaction
from django.db.models.signals import post_save
from django.dispatch import receiver

logger = logging.getLogger("sujets")

__all__ = [
    "AlertePlafond",
    "ApportEngagement",
    "DecisionComite",
    "DecisionComiteType",
    "EngagementApport",
    "EngagementStatut",
    "Exercice",
    "MouvementApport",
    "MouvementNature",
    "PreuveComite",
    "SaisineComite",
    "TypePreuve",
]


class Exercice(models.Model):
    """Exercice budgetaire du Programme : enveloppe des apports, saisie par l'administrateur (Q9)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    annee = models.PositiveSmallIntegerField(unique=True)
    enveloppe_usd = models.DecimalField(max_digits=14, decimal_places=2, help_text="Enveloppe des apports de l'exercice (USD).")
    # Ligne du dispositif MEMOIRE_PROJET qui porte l'enveloppe (facultative) : lecture seule des depenses hors sujets.
    budget_line = models.ForeignKey("finance.BudgetLine", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    ouvert = models.BooleanField(default=True)
    notes = models.TextField(blank=True, default="")
    cree_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)
    modifie_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    modifie_le = models.DateTimeField(auto_now=True)
    cloture_le = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "sujets_exercices"
        ordering = ["-annee"]
        constraints = [
            models.UniqueConstraint(fields=["ouvert"], condition=models.Q(ouvert=True), name="uniq_exercice_ouvert"),
            models.CheckConstraint(condition=models.Q(enveloppe_usd__gte=0), name="exercice_enveloppe_positive"),
        ]

    def __str__(self) -> str:
        return str(self.annee)


class EngagementStatut(models.TextChoices):
    PROPOSE = "PROPOSE", "Proposé : à confirmer par la gestion financière"
    EN_FILE = "EN_FILE", "En file d'attente : ouverture prévue sur l'exercice suivant"
    CONFIRME = "CONFIRME", "Confirmé : sujet financé et ouvert"
    ANNULE = "ANNULE", "Annulé : montant libéré"


ENGAGEMENT_ACTIFS = (EngagementStatut.PROPOSE, EngagementStatut.EN_FILE, EngagementStatut.CONFIRME)


class ApportEngagement(models.Model):
    """Reservation de l'apport d'un sujet sur l'enveloppe d'un exercice (jamais une depense)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sujet = models.ForeignKey("sujets.Sujet", on_delete=models.PROTECT, related_name="engagements_apport")
    # Exercice d'imputation : celui de la proposition (vide si aucun exercice n'etait ouvert), puis celui de la confirmation.
    exercice = models.ForeignKey(Exercice, null=True, blank=True, on_delete=models.PROTECT, related_name="engagements")
    statut = models.CharField(max_length=10, choices=EngagementStatut.choices, default=EngagementStatut.PROPOSE, db_index=True)
    apport_usd = models.DecimalField(max_digits=14, decimal_places=2, help_text="Apport du sujet (20 000, 30 000 ou 50 000 USD).")
    # Part de l'apport prise en charge par un cofinanceur : elle n'est pas imputee sur l'enveloppe (ouverture plus tot).
    cofinancement_usd = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    cofinancement_source = models.CharField(max_length=200, blank=True, default="")
    cofinancement_partner = models.ForeignKey("finance.Partner", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    montant = models.DecimalField(max_digits=14, decimal_places=2, help_text="Part imputée sur l'enveloppe (apport moins cofinancement).")
    # Date de validation du sujet : ordre de la file d'attente (« par ordre de validation »).
    valide_le = models.DateTimeField(db_index=True)
    propose_le = models.DateTimeField(auto_now_add=True)
    en_file_le = models.DateTimeField(null=True, blank=True)
    confirme_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    confirme_le = models.DateTimeField(null=True, blank=True)
    annule_par = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    annule_le = models.DateTimeField(null=True, blank=True)
    motif_annulation = models.TextField(blank=True, default="")
    # Date limite des candidatures, fixee a l'ouverture (parametre, 30 jours par defaut, decision Q13).
    date_limite_candidature = models.DateField(null=True, blank=True)
    rappel_envoye_le = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sujets_apport_engagements"
        ordering = ["valide_le"]
        constraints = [
            models.UniqueConstraint(fields=["sujet"], condition=~models.Q(statut="ANNULE"), name="uniq_engagement_actif_par_sujet"),
            models.CheckConstraint(
                condition=models.Q(montant__gte=0, cofinancement_usd__gte=0, apport_usd__gte=0), name="engagement_montants_positifs"
            ),
            models.CheckConstraint(
                condition=~models.Q(statut="CONFIRME") | models.Q(exercice__isnull=False), name="engagement_confirme_sur_un_exercice"
            ),
        ]
        indexes = [models.Index(fields=["exercice", "statut"])]


# Nom employe dans la consigne du Lot 3a ; le plan d'integration et le Lot 3b lisent `ApportEngagement`.
EngagementApport = ApportEngagement


class MouvementNature(models.TextChoices):
    EXERCICE_OUVERT = "EXERCICE_OUVERT", "Exercice ouvert, enveloppe saisie"
    ENVELOPPE_MODIFIEE = "ENVELOPPE_MODIFIEE", "Enveloppe modifiée"
    EXERCICE_CLOTURE = "EXERCICE_CLOTURE", "Exercice clôturé"
    PROPOSITION = "PROPOSITION", "Engagement proposé"
    MISE_EN_FILE = "MISE_EN_FILE", "Mise en file d'attente"
    COFINANCEMENT = "COFINANCEMENT", "Cofinancement enregistré"
    CONFIRMATION = "CONFIRMATION", "Engagement confirmé"
    ANNULATION = "ANNULATION", "Engagement annulé"


class MouvementApport(models.Model):
    """Journal de l'enveloppe et des engagements : AJOUT SEUL (declencheur `sujets_append_only`)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    exercice = models.ForeignKey(Exercice, null=True, blank=True, on_delete=models.PROTECT, related_name="mouvements")
    engagement = models.ForeignKey(ApportEngagement, null=True, blank=True, on_delete=models.PROTECT, related_name="mouvements")
    nature = models.CharField(max_length=20, choices=MouvementNature.choices)
    montant = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    avant = models.JSONField(default=dict, blank=True)
    apres = models.JSONField(default=dict, blank=True)
    motif = models.TextField(blank=True, default="")
    acteur = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "sujets_apport_mouvements"
        ordering = ["cree_le"]


# --- Comite technique -----------------------------------------------------------------------------------------------------


class TypePreuve(models.TextChoices):
    DONNEES_IMPORTATION = "DONNEES_IMPORTATION", "Données d'importation"
    AVIS_EXPERT = "AVIS_EXPERT", "Avis d'experts"
    ETUDE_MARCHE = "ETUDE_MARCHE", "Étude de marché"
    AUTRE = "AUTRE", "Autre pièce"


class PreuveComite(models.Model):
    """Piece deposee au dossier d'un sujet examine par le comite (document chiffre, analyse antivirale)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sujet = models.ForeignKey("sujets.Sujet", on_delete=models.PROTECT, related_name="preuves_comite")
    document = models.ForeignKey("documents.Document", on_delete=models.PROTECT, related_name="+")
    type = models.CharField(max_length=20, choices=TypePreuve.choices)
    description = models.TextField(blank=True, default="")
    depose_par = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_comite_preuves"
        ordering = ["cree_le"]


class DecisionComiteType(models.TextChoices):
    VALIDE_PROGRAMME = "VALIDE_PROGRAMME", "Validé par le Programme (sur preuves)"
    NON_CONFIRME = "NON_CONFIRME", "Non confirmé"
    AJOURNE = "AJOURNE", "Ajourné : examen reporté"


class DecisionComite(models.Model):
    """Decision motivee du comite technique, avec son proces-verbal (contenu fige) : AJOUT SEUL."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    numero = models.CharField(max_length=24, unique=True)
    sujet = models.ForeignKey("sujets.Sujet", on_delete=models.PROTECT, related_name="decisions_comite")
    version = models.ForeignKey("sujets.CahierVersion", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    decision = models.CharField(max_length=20, choices=DecisionComiteType.choices)
    motif = models.TextField()
    statut_avant = models.CharField(max_length=24)
    statut_apres = models.CharField(max_length=24)
    # Instantanes figes : pieces examinees, membres presents, etat du plafond de 20 % au moment de la decision.
    preuves = models.JSONField(default=list)
    membres = models.JSONField(default=list)
    plafond = models.JSONField(default=dict)
    empreinte = models.CharField(max_length=64, help_text="SHA-256 du contenu du procès-verbal.")
    decide_par = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "sujets_comite_decisions"
        ordering = ["cree_le"]


class SaisineComite(models.Model):
    """Sujet signale au comite au terme du delai de consultation (une seule notification par sujet)."""

    sujet = models.OneToOneField("sujets.Sujet", on_delete=models.CASCADE, primary_key=True, related_name="saisine_comite")
    premiere_invitation_le = models.DateTimeField()
    source = models.CharField(max_length=16)
    echeance_le = models.DateTimeField()
    notifie_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sujets_comite_saisines"


class AlertePlafond(models.Model):
    """Alerte envoyee au coordonnateur (part « validés par le Programme » a 18 % ou plus) : AJOUT SEUL."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    programme = models.PositiveIntegerField()
    finances = models.PositiveIntegerField()
    part = models.DecimalField(max_digits=6, decimal_places=4)
    cree_le = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "sujets_comite_alertes"
        ordering = ["-cree_le"]


# --- Recepteurs additifs (Lot 3a) -----------------------------------------------------------------------------------------
# Traitement APRES validation de la transaction (`robust=True` : une erreur est journalisee, jamais propagee a l'appelant) ;
# aucun module existant n'est modifie. Une tache periodique (`sujets.tasks.rapprocher`) rattrape tout evenement manque.


def _after_commit(func, *args) -> None:
    def run():
        try:
            func(*args)
        except Exception:  # noqa: BLE001 - jamais d'effet sur le module emetteur
            logger.exception("sujets.lot3a.hook_failed", extra={"hook": getattr(func, "__name__", "?")})

    transaction.on_commit(run, robust=True)


@receiver(post_save, sender="sujets.SujetHistorique", dispatch_uid="sujets_lot3a_historique")
def _historique_lot3a(sender, instance, created, **kwargs):
    """Sujet devenu « Validé » ou « Validé par le Programme » : la plateforme propose l'engagement de l'apport (§7.5).
    Retour a « Validé » apres l'annulation d'un engagement confirme : aucune nouvelle proposition automatique."""
    if created and instance.vers_statut in ("VALIDE", "VALIDE_PROGRAMME") and instance.de_statut not in (instance.vers_statut, "OUVERT"):
        from sujets import apport

        _after_commit(apport.proposer_auto, instance.sujet_id)


@receiver(post_save, sender="applications.Application", dispatch_uid="sujets_lot3a_application")
def _application_lot3a(sender, instance, created, **kwargs):
    """Candidature retenue sur un sujet : le sujet devient « Porté » (ATTRIBUE)."""
    if instance.sujet_id and instance.status == "VALIDATED":
        from sujets import sync_followup

        _after_commit(sync_followup.synchroniser, instance.sujet_id)


@receiver(post_save, sender="followup.FollowUp", dispatch_uid="sujets_lot3a_followup")
def _followup_lot3a(sender, instance, created, **kwargs):
    """Dossier de suivi d'un sujet : « Porté », puis « En cours », puis « Soutenu / clôturé » (Jury Special)."""
    sujet_id = instance.sujet_id
    if sujet_id is None and instance.application_id:
        from applications.models import Application

        sujet_id = Application.objects.filter(id=instance.application_id).values_list("sujet_id", flat=True).first()
    if sujet_id:
        from sujets import sync_followup

        _after_commit(sync_followup.depuis_suivi, instance.id)
