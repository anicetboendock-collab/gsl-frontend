"""
Candidatures en ligne au Bootcamp Elle Fournit (note GCL-SITE-2026-11-EF, chapitres 2, 3 et 9 ; annexe C.4).

- `ElleFournitApplication` : une candidature par compte et par campagne. Brouillon, puis « Soumettre » ; la candidate
  peut modifier son dossier soumis jusqu'a la cloture (chaque modification journalisee). Statuts de l'annexe C.4 ;
  l'equipe les change a la main, avec un motif (`ElleFournitStatusChange`). Les colonnes portent ce qui sert au tri et
  aux filtres du back-office ; `answers` porte les reponses non sensibles, validees par `elle_fournit.validation`.
  Handicap et appartenance a un peuple autochtone (donnees sensibles, chapitre 9) : `sensitive_data`, JSON chiffre
  (AES-256-GCM, `core.crypto.encrypt_text`), jamais dans `answers`.
  Doublons (contraintes partielles sur les dossiers soumis) : numeros RCCM, d'identification nationale et d'impot
  normalises, telephone et courriel normalises.
- `ElleFournitPiece` : pieces jointes (documents.Document : type reel verifie, neutralisation, chiffrement, antivirus).
- `ElleFournitCounter` : numerotation des dossiers par campagne (EF27-000001).
"""

import uuid

from django.db import models
from django.db.models import Q


class ApplicationStatus(models.TextChoices):
    """Annexe C.4 de la note GCL-SITE-2026-11-EF."""

    DRAFT = "DRAFT", "Brouillon"
    SUBMITTED = "SUBMITTED", "Soumise"
    INCOMPLETE = "INCOMPLETE", "Incomplète"
    ELIGIBLE = "ELIGIBLE", "Éligible"
    DIAGNOSED = "DIAGNOSED", "Diagnostiquée"
    SELECTED = "SELECTED", "Sélectionnée"
    WAITLIST = "WAITLIST", "Liste d’attente"
    NOT_RETAINED = "NOT_RETAINED", "Non retenue"
    EXCLUDED = "EXCLUDED", "Exclue"


class Category(models.TextChoices):
    A = "A", "Catégorie A"
    B = "B", "Catégorie B"


class Edition(models.TextChoices):
    KOLWEZI = "KOLWEZI", "Kolwezi (8 au 12 mars 2027)"
    KINSHASA = "KINSHASA", "Kinshasa (29 au 31 mars 2027)"
    LES_DEUX = "LES_DEUX", "Les deux"


# Dossiers pris en compte : tout sauf les brouillons (les brouillons non soumis ne comptent pas, chapitre 2).
_SUBMITTED = ~Q(status="DRAFT")


class ElleFournitApplication(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="elle_fournit_applications")
    campaign = models.CharField(max_length=8)
    status = models.CharField(max_length=20, choices=ApplicationStatus.choices, default=ApplicationStatus.DRAFT)
    reference = models.CharField(max_length=30, unique=True, null=True, blank=True)
    category = models.CharField(max_length=1, choices=Category.choices, null=True, blank=True)
    edition = models.CharField(max_length=10, choices=Edition.choices, null=True, blank=True)
    answers = models.JSONField(default=dict, blank=True)
    # Resume pour la liste du comite (fige a la validation).
    leader_name = models.CharField(max_length=200, blank=True, default="")
    company_name = models.CharField(max_length=200, blank=True, default="")
    province = models.CharField(max_length=60, blank=True, default="")
    sector = models.CharField(max_length=40, blank=True, default="")
    rccm_key = models.CharField(max_length=80, blank=True, default="")
    idnat_key = models.CharField(max_length=80, blank=True, default="")
    nif_key = models.CharField(max_length=80, blank=True, default="")
    phone_key = models.CharField(max_length=20, blank=True, default="")
    email_key = models.CharField(max_length=255, blank=True, default="")
    # Profil d'inclusion non sensible, copie pour les filtres et les compteurs (riveraine, cooperative_miniere, zone_rurale).
    inclusion = models.JSONField(default=list, blank=True)
    # {"handicap": bool, "autochtone": bool} chiffre ; vide si aucune reponse.
    sensitive_data = models.TextField(blank=True, default="")
    status_reason = models.TextField(blank=True, default="")
    status_changed_at = models.DateTimeField(null=True, blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "elle_fournit_applications"
        ordering = ["-submitted_at", "-created_at"]
        indexes = [models.Index(fields=["campaign", "status", "category"]), models.Index(fields=["campaign", "status", "edition"])]
        constraints = [
            # Une seule candidature par candidate et par campagne.
            models.UniqueConstraint(fields=["user", "campaign"], name="uniq_elle_fournit_user_campaign"),
            # Une seule candidature validee par entreprise (numeros normalises, quand ils sont renseignes).
            models.UniqueConstraint(fields=["campaign", "rccm_key"], condition=_SUBMITTED & ~Q(rccm_key=""), name="uniq_elle_fournit_rccm"),
            models.UniqueConstraint(fields=["campaign", "idnat_key"], condition=_SUBMITTED & ~Q(idnat_key=""), name="uniq_elle_fournit_idnat"),
            models.UniqueConstraint(fields=["campaign", "nif_key"], condition=_SUBMITTED & ~Q(nif_key=""), name="uniq_elle_fournit_nif"),
            models.UniqueConstraint(fields=["campaign", "phone_key"], condition=_SUBMITTED & ~Q(phone_key=""), name="uniq_elle_fournit_phone"),
            models.UniqueConstraint(fields=["campaign", "email_key"], condition=_SUBMITTED & ~Q(email_key=""), name="uniq_elle_fournit_email"),
        ]


class ElleFournitPiece(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    application = models.ForeignKey(ElleFournitApplication, on_delete=models.CASCADE, related_name="pieces")
    document = models.ForeignKey("documents.Document", on_delete=models.CASCADE, related_name="elle_fournit_links")
    slot = models.CharField(max_length=30)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "elle_fournit_pieces"
        ordering = ["created_at"]
        constraints = [models.UniqueConstraint(fields=["application", "document"], name="uniq_elle_fournit_piece")]


class ElleFournitStatusChange(models.Model):
    """Changement de statut par l'equipe (ou soumission par la candidate), avec son motif : historique du dossier."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    application = models.ForeignKey(ElleFournitApplication, on_delete=models.CASCADE, related_name="status_changes")
    from_status = models.CharField(max_length=20, choices=ApplicationStatus.choices)
    to_status = models.CharField(max_length=20, choices=ApplicationStatus.choices)
    reason = models.TextField(blank=True, default="")
    changed_by = models.ForeignKey("accounts.User", on_delete=models.SET_NULL, null=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "elle_fournit_status_changes"
        ordering = ["created_at"]


class ElleFournitCounter(models.Model):
    campaign = models.CharField(max_length=8, primary_key=True)
    value = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "elle_fournit_counters"


# Pages publiques Elle Fournit : demandes partenaires et acheteurs, canaux d'acces (modeles distincts, voir le module).
from elle_fournit.partenariats import (  # noqa: E402, F401
    ElleFournitCanalAttribution,
    ElleFournitCanalVisit,
    ElleFournitPartnerRequest,
)
