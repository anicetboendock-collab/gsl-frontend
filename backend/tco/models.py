"""
Calculateurs TCO : dossiers d'hypotheses versionnes, signes et partages avec le Jury Special.

- Chaque enregistrement cree une nouvelle `TcoVersion` : rien n'est jamais modifie ni
  supprime (declencheurs PostgreSQL, migration 0002). L'historique « qui, quand, ancienne
  valeur, nouvelle valeur » se lit dans `TcoVersion.changes`.
- Une version soumise est figee par sa `TcoSignature` (empreinte SHA-256 recalculee).
- Les parametres de reference (fourchettes f1-f10 et r1-r4, seuil IVP, coefficient,
  retenue...) sont versionnes dans `ReferenceParameterSet` ; chaque version de dossier
  indique le jeu utilise.
"""

import uuid

from django.db import models


class TcoTool(models.TextChoices):
    DO = "DO", "Calculateur TCO : donneur d'ordre"
    PME = "PME", "Argumentaire TCO : MPME"
    ETU = "ETU", "Calculateur de viabilité : étudiants-chercheurs"


class TcoTab(models.TextChoices):
    EQUIP = "equip", "Équipement"
    INTRANT = "intrant", "Intrant ou fourniture récurrente"
    SERVICE = "service", "Service ou consultance"
    IMP = "imp", "MPME importatrice"
    ETU = "etu", "Fiche de viabilité"


class DossierStatus(models.TextChoices):
    DRAFT = "DRAFT", "Brouillon"
    SUBMITTED = "SUBMITTED", "Soumis au Jury Spécial"
    CHANGES_REQUESTED = "CHANGES_REQUESTED", "Correction demandée"
    ACCEPTED = "ACCEPTED", "Accepté"


class Currency(models.TextChoices):
    USD = "USD", "Dollar américain"
    CDF = "CDF", "Franc congolais"


class RateSource(models.TextChoices):
    BCC_MANUAL = "BCC_MANUAL", "BCC, saisi par l'administration"
    BCC_AUTO = "BCC_AUTO", "BCC, mise à jour automatique"


class ReviewDecision(models.TextChoices):
    REQUEST_CHANGES = "REQUEST_CHANGES", "Correction demandée"
    ACCEPT = "ACCEPT", "Accepté"


class ReferenceParameterSet(models.Model):
    """Jeu de parametres de reference ; une nouvelle version remplace l'active, l'ancienne reste consultable."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    version = models.PositiveIntegerField(unique=True)
    values = models.JSONField()
    note = models.TextField(blank=True, default="")
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    is_active = models.BooleanField(default=False)

    class Meta:
        db_table = "tco_parameter_sets"
        ordering = ["-version"]
        constraints = [models.UniqueConstraint(fields=["is_active"], condition=models.Q(is_active=True), name="uniq_active_tco_parameter_set")]


class ExchangeRate(models.Model):
    """Taux de change BCC date : CDF pour 1 USD. Il sert a la conversion et a l'affichage, jamais au calcul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    date = models.DateField()
    rate = models.DecimalField(max_digits=18, decimal_places=6)
    source = models.CharField(max_length=16, choices=RateSource.choices, default=RateSource.BCC_MANUAL)
    note = models.CharField(max_length=300, blank=True, default="")
    entered_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "tco_exchange_rates"
        ordering = ["-date", "-created_at"]
        constraints = [models.UniqueConstraint(fields=["date", "source"], name="uniq_tco_exchange_rate_per_day_and_source")]


class TcoDossier(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="tco_dossiers")
    tool = models.CharField(max_length=4, choices=TcoTool.choices)
    tab = models.CharField(max_length=8, choices=TcoTab.choices)
    title = models.CharField(max_length=200)
    status = models.CharField(max_length=20, choices=DossierStatus.choices, default=DossierStatus.DRAFT)
    # Fiche de viabilite rattachee a une candidature (memoire) ; seul le titulaire de la candidature peut la lier.
    application = models.ForeignKey("applications.Application", null=True, blank=True, on_delete=models.SET_NULL, related_name="tco_dossiers")
    submitted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "tco_dossiers"
        ordering = ["-updated_at"]
        indexes = [models.Index(fields=["owner", "status"]), models.Index(fields=["status"])]


class TcoVersion(models.Model):
    """Version figee des hypotheses et de leurs resultats ; en ajout seul (UPDATE et DELETE refuses par la base)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    dossier = models.ForeignKey(TcoDossier, on_delete=models.PROTECT, related_name="versions")
    number = models.PositiveIntegerField()
    hypotheses = models.JSONField()
    finances = models.JSONField()
    currency = models.CharField(max_length=3, choices=Currency.choices, default=Currency.USD)
    exchange_rate = models.ForeignKey(ExchangeRate, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    exchange_rate_value = models.DecimalField(max_digits=18, decimal_places=6, null=True, blank=True)
    exchange_rate_date = models.DateField(null=True, blank=True)
    exchange_rate_source = models.CharField(max_length=16, blank=True, default="")
    parameter_set = models.ForeignKey(ReferenceParameterSet, on_delete=models.PROTECT, related_name="+")
    params_version = models.PositiveIntegerField()
    results = models.JSONField()
    fingerprint = models.CharField(max_length=64, unique=True)
    changes = models.JSONField(default=list)
    note = models.CharField(max_length=500, blank=True, default="")
    author_name = models.CharField(max_length=200)
    author_organisation = models.CharField(max_length=200, blank=True, default="")
    created_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "tco_versions"
        ordering = ["dossier", "number"]
        constraints = [models.UniqueConstraint(fields=["dossier", "number"], name="uniq_tco_version_number")]


class TcoSignature(models.Model):
    """Signature d'une version a la soumission ; en ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    version = models.OneToOneField(TcoVersion, on_delete=models.PROTECT, related_name="signature")
    signer = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    signer_name = models.CharField(max_length=200)
    signer_organisation = models.CharField(max_length=200, blank=True, default="")
    signed_at = models.DateTimeField(auto_now_add=True)
    fingerprint = models.CharField(max_length=64)
    declaration = models.TextField()

    class Meta:
        db_table = "tco_signatures"


class TcoComment(models.Model):
    """Echange entre le porteur, l'encadrement et le Jury Special ; en ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    dossier = models.ForeignKey(TcoDossier, on_delete=models.PROTECT, related_name="comments")
    version = models.ForeignKey(TcoVersion, null=True, blank=True, on_delete=models.PROTECT, related_name="comments")
    author = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    author_role_label = models.CharField(max_length=60)
    body = models.TextField()
    field_path = models.CharField(max_length=120, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "tco_comments"
        ordering = ["created_at"]


class TcoReview(models.Model):
    """Decision du Jury Special sur une version soumise ; en ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    dossier = models.ForeignKey(TcoDossier, on_delete=models.PROTECT, related_name="reviews")
    version = models.ForeignKey(TcoVersion, on_delete=models.PROTECT, related_name="reviews")
    decided_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    decision = models.CharField(max_length=16, choices=ReviewDecision.choices)
    comment = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "tco_reviews"
        ordering = ["created_at"]


class TcoShare(models.Model):
    """
    Partage explicite d'un dossier par son porteur (MPME) avec une entreprise donneuse d'ordre :
    « une entreprise donneuse d'ordre ne voit les resultats d'une MPME que si celle-ci les lui
    partage » (dossier des contenus, Partie C). Revocable ; chaque partage et chaque revocation
    sont journalises. Le destinataire lit le dossier et peut le commenter, sans le modifier.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    dossier = models.ForeignKey(TcoDossier, on_delete=models.PROTECT, related_name="shares")
    recipient = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="tco_shares_received")
    recipient_name = models.CharField(max_length=200)
    shared_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoked_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")

    class Meta:
        db_table = "tco_shares"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["dossier", "recipient"], condition=models.Q(revoked_at__isnull=True), name="uniq_active_tco_share"
            )
        ]
