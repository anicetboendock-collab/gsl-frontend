"""
Pages publiques Elle Fournit (note GCL-SITE-2026-11-EF, chapitres 1 et 6, annexe C.5) : demandes « Je deviens
partenaire » et « Je suis acheteur, je veux participer », et canaux d'acces (?canal= des QR codes).

Modeles NOUVEAUX, distincts de la candidature (`ElleFournitApplication`, que ce module ne modifie pas) :

- `ElleFournitPartnerRequest` : une demande du formulaire public (type PARTENAIRE ou ACHETEUR), suivie en interne avec
  les statuts de l'annexe C.5 et des notes. La publication d'un logo exige les trois conditions du chapitre 6 et de
  l'annexe B (bloc 4 « Validation ») : statut « Convention signée » avec sa date, case « supports validés » cochee, logo
  joint (`logo_publishable`). Aucun logo n'est publie a ce jour (champ prevu, televersement en phase 2).
- `ElleFournitCanalVisit` : compteur agrege par canal, page et jour (aucune donnee personnelle, aucune adresse IP).
- `ElleFournitCanalAttribution` : canal par lequel une candidate est arrivee, rattache a son compte a l'ouverture du
  formulaire de candidature (premier canal retenu), pour suivre le canal jusqu'a la candidature validee.
"""

import uuid

from django.db import models


class PartnerRequestKind(models.TextChoices):
    PARTENAIRE = "PARTENAIRE", "Partenaire ou sponsor"
    ACHETEUR = "ACHETEUR", "Acheteur"


class PartnerRequestStatus(models.TextChoices):
    """Annexe C.5 de la note, dans l'ordre."""

    NOUVELLE = "NOUVELLE", "Nouvelle"
    CONTACTEE = "CONTACTEE", "Contactée"
    DOSSIER_ENVOYE = "DOSSIER_ENVOYE", "Dossier envoyé"
    EN_NEGOCIATION = "EN_NEGOCIATION", "En négociation"
    CONVENTION_SIGNEE = "CONVENTION_SIGNEE", "Convention signée"
    REFUSEE = "REFUSEE", "Refusée"


class ElleFournitPartnerRequest(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=24, unique=True)
    kind = models.CharField(max_length=12, choices=PartnerRequestKind.choices)
    campaign = models.CharField(max_length=8, default="2027")
    status = models.CharField(max_length=20, choices=PartnerRequestStatus.choices, default=PartnerRequestStatus.NOUVELLE)
    # Formulaire (chapitre 6).
    organization = models.CharField(max_length=200)
    sector = models.CharField(max_length=120)
    organization_type = models.CharField(max_length=20)
    contact_name = models.CharField(max_length=120)
    contact_function = models.CharField(max_length=120)
    phone = models.CharField(max_length=30)
    whatsapp = models.CharField(max_length=30, blank=True, default="")
    email = models.EmailField(max_length=255)
    formula = models.CharField(max_length=20, blank=True, default="")
    activity = models.CharField(max_length=20, blank=True, default="")
    message = models.TextField(blank=True, default="")
    lang = models.CharField(max_length=5, default="fr")
    canal = models.CharField(max_length=16, blank=True, default="")
    consent_at = models.DateTimeField()
    ip_hash = models.CharField(max_length=64, blank=True, default="")
    # Suivi interne.
    admin_notes = models.TextField(blank=True, default="")
    convention_signed_on = models.DateField(null=True, blank=True)
    convention_reference = models.CharField(max_length=120, blank=True, default="")
    supports_validated = models.BooleanField(default=False)
    supports_validated_at = models.DateTimeField(null=True, blank=True)
    public_name = models.CharField(max_length=200, blank=True, default="")
    logo = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="elle_fournit_partner_logos")
    status_changed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "elle_fournit_partner_requests"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["kind", "status"], name="ef_partner_kind_status_idx")]

    @property
    def logo_publishable(self) -> bool:
        """Chapitre 6 : « convention signée » (statut et date) ET « supports validés » ; un logo doit etre joint."""
        return (
            self.status == PartnerRequestStatus.CONVENTION_SIGNEE
            and self.convention_signed_on is not None
            and self.supports_validated
            and self.logo_id is not None
        )


class ElleFournitCanalPage(models.TextChoices):
    ACCUEIL = "ACCUEIL", "/elle-fournit"
    PARTENAIRES = "PARTENAIRES", "/elle-fournit/partenaires"
    ACHETEURS = "ACHETEURS", "/elle-fournit/acheteurs"
    INDICE = "INDICE", "/elle-fournit/indice"


class ElleFournitCanalVisit(models.Model):
    canal = models.CharField(max_length=16)
    page = models.CharField(max_length=12, choices=ElleFournitCanalPage.choices)
    day = models.DateField()
    count = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "elle_fournit_canal_visits"
        ordering = ["-day", "canal"]
        constraints = [models.UniqueConstraint(fields=["canal", "page", "day"], name="uniq_elle_fournit_canal_visit")]


class ElleFournitCanalAttribution(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="elle_fournit_canals")
    campaign = models.CharField(max_length=8)
    canal = models.CharField(max_length=16)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "elle_fournit_canal_attributions"
        constraints = [models.UniqueConstraint(fields=["user", "campaign"], name="uniq_elle_fournit_canal_user_campaign")]
