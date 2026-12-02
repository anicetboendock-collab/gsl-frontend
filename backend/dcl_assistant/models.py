"""
Assistant plan d'affaires du parcours Foi et Prospérité (document de conception, version 2 du 29 octobre 2026).

- `Metier` / `MetierFamily` : les 27 métiers en 7 familles (section 9) et leurs listes types, chargés par
  migration depuis `data/metiers.json`, modifiables ensuite par l'administration. Aucune liste ne porte de prix.
- `BusinessPlan` : le plan d'un fidèle. Brouillon enregistré après chaque réponse (reprise là où il s'est arrêté),
  puis plan finalisé, figé et identifié par un UUID stable : c'est la référence que le dépôt du projet (module
  `dcl`) joint au dossier. Les réponses sont des données personnelles (section 8.4) : chiffrées AES-256-GCM
  (`answers_sealed`) ; seuls les chiffres calculés (`computed`) restent en clair pour l'étude.
- `PlanRevision` : historique en ajout seul des modifications (section 8.2 : l'analyste voit les réponses brutes
  « avec l'historique des modifications »), chaque ligne rattachée à la séance d'accompagnement éventuelle.
- `Accompaniment` : mode accompagné (section 7). Le fidèle reste connecté sur son propre compte ; l'accompagnateur
  est enregistré comme « aide à la rédaction » (nom dans le dossier, jamais sur le plan) ; le fidèle approuve les
  réponses de la séance avant de la clore.
- `PlanAttachment` : pièces jointes (promesse de commande à l'étape 2, devis ou photos du matériel à l'étape 5).
- `Rewording` : propositions de l'aide automatique à la rédaction (section 8.1), chacune vue et approuvée par le
  fidèle avant d'entrer dans son plan. Désactivée tant qu'aucun service n'est choisi (DCL_ASSISTANT_REWORDING_ENABLED).
- `PlanReview` : retour « à retravailler » de l'analyste GCL, section par section (section 8.3).
- `AssistantParameter` : bornes du montant demandé, taux du jour CDF/USD, seuils (valeurs fixées par GCL).
"""

import uuid

from django.db import models
from django.db.models import Q


class PlanStatus(models.TextChoices):
    DRAFT = "DRAFT", "Brouillon"
    FINALISE = "FINALISE", "Finalisé"
    A_RETRAVAILLER = "A_RETRAVAILLER", "À retravailler"
    REMPLACE = "REMPLACE", "Remplacé par une nouvelle version"


class Currency(models.TextChoices):
    USD = "USD", "USD"
    CDF = "CDF", "CDF"


class AccompanistQuality(models.TextChoices):
    AMBASSADEUR = "AMBASSADEUR", "Ambassadeur GCL"
    VOLONTAIRE = "VOLONTAIRE", "Volontaire formé"


class AttachmentSlot(models.TextChoices):
    COMMANDE = "COMMANDE", "Promesse ou bon de commande (étape 2)"
    DEVIS = "DEVIS", "Devis ou photos du matériel (étape 5)"


class RewordingStatus(models.TextChoices):
    PROPOSEE = "PROPOSEE", "Proposée"
    ACCEPTEE = "ACCEPTEE", "Acceptée par le fidèle"
    REFUSEE = "REFUSEE", "Refusée par le fidèle"


class MetierFamily(models.Model):
    code = models.CharField(max_length=8, primary_key=True)
    label = models.CharField(max_length=120)
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = "dcl_assistant_metier_families"
        ordering = ["sort_order", "code"]


class Metier(models.Model):
    code = models.CharField(max_length=12, primary_key=True)
    family = models.ForeignKey(MetierFamily, on_delete=models.PROTECT, related_name="metiers")
    label = models.CharField(max_length=200)
    # Listes types (postes seulement, jamais de prix).
    equipment = models.JSONField(default=list, blank=True)
    stock = models.JSONField(default=list, blank=True)
    monthly_costs = models.JSONField(default=list, blank=True)
    sale_units = models.JSONField(default=list, blank=True)
    vigilance = models.TextField(blank=True, default="")
    # « Proposé aux » : traditions (DIMANCHE, VENDREDI, SABBAT) et texte du document.
    offered_to = models.JSONField(default=list, blank=True)
    offered_to_text = models.CharField(max_length=120, blank=True, default="")
    active = models.BooleanField(default=True)
    sort_order = models.PositiveSmallIntegerField(default=0)
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "dcl_assistant_metiers"
        ordering = ["sort_order", "code"]


class BusinessPlan(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="business_plans")
    status = models.CharField(max_length=16, choices=PlanStatus.choices, default=PlanStatus.DRAFT)
    version = models.PositiveSmallIntegerField(default=1)
    previous_plan = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="next_versions")
    language = models.CharField(max_length=8, default="fr")
    # Réponses du fidèle (JSON chiffré AES-256-GCM, core.crypto) ; jamais en clair en base.
    answers_sealed = models.TextField(blank=True, default="")
    # Résultat des calculettes (serveur) : repris tel quel dans le modèle financier de l'étude (section 8.2).
    computed = models.JSONField(default=dict, blank=True)
    currency = models.CharField(max_length=3, choices=Currency.choices, default=Currency.USD)
    metier_code = models.CharField(max_length=12, blank=True, default="")
    # Reprise « là où il s'est arrêté » : étape (1 à 8, 9 = relecture) et question en cours.
    current_step = models.PositiveSmallIntegerField(default=1)
    current_question = models.CharField(max_length=40, blank=True, default="")
    progress = models.PositiveSmallIntegerField(default=0)
    # Chiffres clés en clair pour les listes de l'étude et la fiche-projet.
    requested_amount = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    requested_amount_usd = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    amount_band = models.CharField(max_length=20, blank=True, default="")
    jobs_created = models.PositiveIntegerField(null=True, blank=True)
    engagements = models.JSONField(default=dict, blank=True)
    finalized_at = models.DateTimeField(null=True, blank=True)
    # Empreinte SHA-256 des réponses et calculs figés à la finalisation (intégrité du PDF régénéré).
    content_hash = models.CharField(max_length=64, blank=True, default="")
    # Contrôle anti-copie (section 8.2) : signature MinHash non réversible du texte, et plans trop semblables.
    text_signature = models.JSONField(default=list, blank=True)
    similar_plans = models.JSONField(default=list, blank=True)
    # Rattachement au dépôt du projet (module dcl) : référence libre fournie par ce module.
    linked_project_ref = models.CharField(max_length=80, blank=True, default="")
    linked_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "dcl_assistant_plans"
        indexes = [models.Index(fields=["owner", "status"]), models.Index(fields=["status", "finalized_at"])]
        constraints = [models.UniqueConstraint(fields=["owner"], condition=Q(status="DRAFT"), name="uniq_dcl_assistant_open_draft")]


class Accompaniment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    plan = models.ForeignKey(BusinessPlan, on_delete=models.CASCADE, related_name="accompaniments")
    accompanist_name = models.CharField(max_length=200)
    quality = models.CharField(max_length=12, choices=AccompanistQuality.choices)
    # Coordonnées facultatives de l'accompagnateur (chiffrées) et son compte GCL s'il en a un (même adresse).
    contact_sealed = models.TextField(blank=True, default="")
    accompanist_user = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # Conflit d'intérêts (Charte) : l'accompagnateur déclaré proche ne valide pas la qualité de membre du fidèle.
    is_relative = models.BooleanField(default=False)
    free_help_acknowledged = models.BooleanField(default=False)
    started_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    answers_changed = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "dcl_assistant_accompaniments"
        ordering = ["started_at"]
        constraints = [
            models.UniqueConstraint(fields=["plan"], condition=Q(ended_at__isnull=True), name="uniq_dcl_assistant_open_accompaniment")
        ]


class PlanRevision(models.Model):
    """Une ligne par enregistrement automatique : jamais modifiée ni supprimée (déclencheur en base, migration 0003).

    Clés étrangères en PROTECT : une suppression en cascade ou une mise à NULL serait refusée par le déclencheur.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    plan = models.ForeignKey(BusinessPlan, on_delete=models.PROTECT, related_name="revisions")
    author = models.ForeignKey("accounts.User", null=True, on_delete=models.PROTECT, related_name="+")
    accompaniment = models.ForeignKey(Accompaniment, null=True, blank=True, on_delete=models.PROTECT, related_name="revisions")
    step = models.PositiveSmallIntegerField(default=0)
    keys = models.JSONField(default=list, blank=True)
    # Nouvelles valeurs des réponses modifiées (chiffrées).
    values_sealed = models.TextField(blank=True, default="")
    kind = models.CharField(max_length=20, default="answers")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_assistant_revisions"
        ordering = ["created_at"]


class PlanAttachment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    plan = models.ForeignKey(BusinessPlan, on_delete=models.CASCADE, related_name="attachments")
    document = models.ForeignKey("documents.Document", on_delete=models.CASCADE, related_name="business_plan_links")
    slot = models.CharField(max_length=12, choices=AttachmentSlot.choices)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_assistant_attachments"
        constraints = [models.UniqueConstraint(fields=["plan", "document"], name="uniq_dcl_assistant_attachment")]


class Rewording(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    plan = models.ForeignKey(BusinessPlan, on_delete=models.CASCADE, related_name="rewordings")
    field = models.CharField(max_length=40)
    original_sealed = models.TextField()
    proposal_sealed = models.TextField()
    original_hash = models.CharField(max_length=64)
    status = models.CharField(max_length=10, choices=RewordingStatus.choices, default=RewordingStatus.PROPOSEE)
    backend = models.CharField(max_length=200, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "dcl_assistant_rewordings"
        ordering = ["created_at"]


class PlanReview(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    plan = models.ForeignKey(BusinessPlan, on_delete=models.CASCADE, related_name="reviews")
    reviewer = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")
    # Remarques par section du plan (« 1 » à « 10 », « fiche ») : texte destiné au fidèle.
    remarks = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_assistant_reviews"
        ordering = ["created_at"]


class AssistantParameter(models.Model):
    """Valeur fixée par GCL ; absente, la valeur par défaut (signalée comme telle) s'applique."""

    key = models.CharField(max_length=64, primary_key=True)
    value = models.JSONField()
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "dcl_assistant_parameters"
