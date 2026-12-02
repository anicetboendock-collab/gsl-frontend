"""
Formulaires publics du site (dossier des contenus v1.8) : messages de contact
(B12), demandes des autres formulaires, abonnements par courriel (B1, B10) et
demandes d'invitation aux evenements (B10).

Conservation (B11, section 6) : « Formulaires de contact, d'invitation ou de
téléchargement : 2 ans après le dernier échange ». `last_activity_at` porte la
date du dernier echange ; la tache `contact.tasks.retention_purge` anonymise
ensuite l'enregistrement (on garde l'objet, le statut et les dates pour les
statistiques, jamais les donnees personnelles).
"""

import uuid

from django.db import models
from django.utils import timezone

from contact.catalog import (
    Audience,
    FormKind,
    InvitationStatus,
    MessageStatus,
    NewsletterList,
    RoutingScope,
    Subject,
    SubscriptionStatus,
)


class ContactMessage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=24, unique=True)
    audience = models.CharField(max_length=24, choices=Audience.choices)
    subject = models.CharField(max_length=24, choices=Subject.choices, db_index=True)
    full_name = models.CharField(max_length=120)
    organization = models.CharField(max_length=200, blank=True, default="")
    function = models.CharField(max_length=120, blank=True, default="")
    email = models.CharField(max_length=255)
    phone = models.CharField(max_length=30, blank=True, default="")
    message = models.TextField()
    consent_at = models.DateTimeField()
    ip_hash = models.CharField(max_length=64, blank=True, default="")
    status = models.CharField(max_length=16, choices=MessageStatus.choices, default=MessageStatus.NEW, db_index=True)
    routed_to = models.CharField(max_length=255, help_text="Adresse interne destinataire, issue de la table de routage.")
    assigned_to = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="assigned_contact_messages")
    admin_notes = models.TextField(blank=True, default="")
    closed_at = models.DateTimeField(null=True, blank=True)
    last_activity_at = models.DateTimeField(default=timezone.now, db_index=True)
    anonymized_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "contact_messages"
        ordering = ["-created_at"]


class FormSubmission(models.Model):
    """Demande issue d'un formulaire public ; `payload` est valide par le serializer strict de son `kind`."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=24, unique=True)
    kind = models.CharField(max_length=32, choices=FormKind.choices, db_index=True)
    full_name = models.CharField(max_length=120)
    email = models.CharField(max_length=255)
    payload = models.JSONField(default=dict)
    consent_at = models.DateTimeField()
    ip_hash = models.CharField(max_length=64, blank=True, default="")
    status = models.CharField(max_length=16, choices=MessageStatus.choices, default=MessageStatus.NEW, db_index=True)
    routed_to = models.CharField(max_length=255)
    admin_notes = models.TextField(blank=True, default="")
    # Pack Maturite 2027 : date d'envoi du PDF (null tant que le PDF n'est pas publie).
    document_sent_at = models.DateTimeField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    last_activity_at = models.DateTimeField(default=timezone.now, db_index=True)
    anonymized_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "contact_form_submissions"
        ordering = ["-created_at"]


class NewsletterSubscription(models.Model):
    """Double consentement : PENDING jusqu'au clic sur le lien de confirmation. Seuls l'adresse et le consentement sont gardes."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    list = models.CharField(max_length=16, choices=NewsletterList.choices)
    email = models.CharField(max_length=255)
    # Facultatifs, liste INDEX_LSO seulement (formulaire « Être averti de la publication »).
    full_name = models.CharField(max_length=120, blank=True, default="")
    organization = models.CharField(max_length=200, blank=True, default="")
    status = models.CharField(max_length=16, choices=SubscriptionStatus.choices, default=SubscriptionStatus.PENDING, db_index=True)
    consent_at = models.DateTimeField()
    confirmed_at = models.DateTimeField(null=True, blank=True)
    unsubscribed_at = models.DateTimeField(null=True, blank=True)
    confirmation_sent_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "contact_newsletter_subscriptions"
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["list", "email"], name="contact_newsletter_unique_list_email")]


class EventInvitationRequest(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=24, unique=True)
    event = models.ForeignKey("projects.Event", on_delete=models.CASCADE, related_name="invitation_requests")
    full_name = models.CharField(max_length=120)
    institution = models.CharField(max_length=200)
    function = models.CharField(max_length=120)
    motive = models.TextField()
    email = models.CharField(max_length=255)
    consent_at = models.DateTimeField()
    ip_hash = models.CharField(max_length=64, blank=True, default="")
    status = models.CharField(max_length=16, choices=InvitationStatus.choices, default=InvitationStatus.PENDING, db_index=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    decided_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    admin_notes = models.TextField(blank=True, default="")
    invitation_sent_at = models.DateTimeField(null=True, blank=True)
    last_activity_at = models.DateTimeField(default=timezone.now, db_index=True)
    anonymized_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "contact_event_invitation_requests"
        ordering = ["-created_at"]


class RoutingRule(models.Model):
    """Adresse interne de chaque objet ou formulaire, modifiable par l'administration."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    scope = models.CharField(max_length=16, choices=RoutingScope.choices)
    code = models.CharField(max_length=32)
    email = models.CharField(max_length=255)
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "contact_routing_rules"
        constraints = [models.UniqueConstraint(fields=["scope", "code"], name="contact_routing_unique_scope_code")]


class PackMaturityRelease(models.Model):
    """Version publiee du PDF « Pack Maturité 2027 » ; la plus recente fait foi."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    document = models.ForeignKey("documents.Document", on_delete=models.PROTECT, related_name="+")
    published_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    published_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "contact_pack_maturity_releases"
        ordering = ["-published_at"]


# --- Fiches d'enregistrement « soutiens » (octobre 2026) ------------------------------------------------------
# FE-GCL-CONTRIBUTEUR-SANTE-2026 et FE-GCL-PARTENAIRE-2026 : referentiels dans `contact.soutiens_catalog`,
# logique dans `contact.soutiens_services`. Colonnes reelles pour les champs cles (filtres, exports, cadre
# interne), JSON valide par le serializer strict pour le reste (`details`, `declarations`).


class SupportDossierCounter(models.Model):
    """Compteur du N° de dossier par prefixe et par annee (FE-SANTE-2026-000045), sous verrou de ligne."""

    prefix = models.CharField(max_length=12)
    year = models.PositiveIntegerField()
    value = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "contact_support_counters"
        constraints = [models.UniqueConstraint(fields=["prefix", "year"], name="contact_support_counter_unique")]


class SupportSettings(models.Model):
    """
    Parametres de la fiche Contributeur, modifiables par l'administration (ligne unique, id = 1).

    `contribution_thresholds` : seuil par devise ({"USD": "1000"}) au-dela duquel (montant egal ou
    superieur) les sections 4 et 5 deviennent obligatoires. Le seuil est « à confirmer » par GCL :
    vide par defaut, aucune devise n'est soumise au palier renforce tant qu'il n'est pas fixe.
    """

    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    contribution_thresholds = models.JSONField(default=dict, blank=True)
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "contact_support_settings"


class HealthContribution(models.Model):
    """Fiche FE-GCL-CONTRIBUTEUR-SANTE-2026 : enregistrement d'un contributeur et de son engagement (sans paiement)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=24, unique=True)
    source = models.CharField(max_length=16)
    source_other = models.CharField(max_length=200, blank=True, default="")
    # 1. Type de contributeur
    contributor_type = models.CharField(max_length=16, db_index=True)
    contributor_type_other = models.CharField(max_length=200, blank=True, default="")
    # 2. Identification
    full_name = models.CharField(max_length=200)
    country = models.CharField(max_length=120)
    city = models.CharField(max_length=120)
    phone = models.CharField(max_length=30, blank=True, default="")
    email = models.CharField(max_length=255)
    # 3. Montant et modalite (aucun paiement en ligne : montant declare)
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    currency = models.CharField(max_length=3)
    nature = models.CharField(max_length=16)
    periodicity = models.CharField(max_length=120, blank=True, default="")
    # Palier calcule a l'enregistrement : seuil en vigueur pour la devise (null : aucun seuil fixe).
    threshold_applied = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    enhanced_required = models.BooleanField(default=False, db_index=True)
    # 6. Affectation souhaitee
    allocation = models.CharField(max_length=16, db_index=True)
    allocation_other = models.CharField(max_length=200, blank=True, default="")
    # 7. Transparence et reconnaissance
    wants_report = models.BooleanField()
    wants_attestation = models.BooleanField()
    public_listing = models.BooleanField(db_index=True)
    # Sections 4 (origine des fonds) et suivantes : JSON valide par `HealthContributionInput`.
    details = models.JSONField(default=dict, blank=True)
    # 9. Declarations (codes et libelles exacts acceptes), validation electronique et date.
    declarations = models.JSONField(default=list)
    signature_name = models.CharField(max_length=200)
    signed_on = models.DateField()
    consent_at = models.DateTimeField()
    ip_hash = models.CharField(max_length=64, blank=True, default="")
    # Cadre reserve a GCL (usage interne)
    admissibility = models.CharField(max_length=16, blank=True, default="", db_index=True)
    review_tier = models.CharField(max_length=16, blank=True, default="")
    funds_check = models.CharField(max_length=16, blank=True, default="")
    attestation_issued = models.CharField(max_length=16, blank=True, default="")
    allocation_confirmed = models.CharField(max_length=300, blank=True, default="")
    follow_up = models.TextField(blank=True, default="")
    admin_notes = models.TextField(blank=True, default="")
    decided_at = models.DateTimeField(null=True, blank=True)
    decided_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    attestation = models.ForeignKey("documents.OfficialDocument", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    # Pieces (section 5) : lien signe envoye a la demande de l'administration ; `pieces_nonce` invalide l'ancien lien.
    pieces_requested_at = models.DateTimeField(null=True, blank=True)
    pieces_requested_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    pieces_nonce = models.CharField(max_length=32, blank=True, default="")
    routed_to = models.CharField(max_length=255)
    last_activity_at = models.DateTimeField(default=timezone.now, db_index=True)
    anonymized_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "contact_health_contributions"
        ordering = ["-created_at"]


class PartnerApplication(models.Model):
    """Fiche FE-GCL-PARTENAIRE-2026 : candidature d'un partenaire ou sponsor (Collège des Parrains et soutiens)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=24, unique=True)
    source = models.CharField(max_length=16)
    source_other = models.CharField(max_length=200, blank=True, default="")
    # 1. Type de partenaire
    partner_type = models.CharField(max_length=32, db_index=True)
    partner_type_other = models.CharField(max_length=200, blank=True, default="")
    # 2. Identification
    full_name = models.CharField(max_length=200)
    current_function = models.CharField(max_length=200, blank=True, default="")
    institution = models.CharField(max_length=200, blank=True, default="")
    phone = models.CharField(max_length=30, blank=True, default="")
    email = models.CharField(max_length=255)
    # 3. Nature du soutien (et formes combinees)
    support_nature = models.CharField(max_length=16, db_index=True)
    is_financial = models.BooleanField(default=False, db_index=True)
    # 4. Niveau d'engagement souhaite
    engagement_level = models.CharField(max_length=32, db_index=True)
    engagement_duration = models.CharField(max_length=200)
    # 5. Valeur du soutien, si financier ou en nature
    support_amount = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    support_currency = models.CharField(max_length=3, blank=True, default="")
    # 8. Conflits d'interets (reponses ; precisions dans `details`)
    has_financial_interest = models.BooleanField()
    has_public_function = models.BooleanField()
    # Sections 3 a 8 (precisions, contreparties, reputation) : JSON valide par `PartnerApplicationInput`.
    details = models.JSONField(default=dict, blank=True)
    # 9. Coordonnees de versement (soutien financier seulement) : chiffrees AES-256-GCM, jamais en clair.
    payment_method = models.CharField(max_length=16, blank=True, default="")
    payment_details_encrypted = models.TextField(blank=True, default="")
    account_last4 = models.CharField(max_length=4, blank=True, default="")
    # 11. Declarations
    declarations = models.JSONField(default=list)
    signature_name = models.CharField(max_length=200)
    signed_on = models.DateField()
    consent_at = models.DateTimeField()
    ip_hash = models.CharField(max_length=64, blank=True, default="")
    # Cadre reserve a GCL (usage interne)
    admissibility = models.CharField(max_length=16, blank=True, default="", db_index=True)
    engagement_confirmed = models.CharField(max_length=32, blank=True, default="")
    reputation_check = models.CharField(max_length=16, blank=True, default="")
    reputation_reserves = models.TextField(blank=True, default="")
    conflict_blocking = models.BooleanField(null=True, blank=True)
    follow_up = models.TextField(blank=True, default="")
    admin_notes = models.TextField(blank=True, default="")
    decided_at = models.DateTimeField(null=True, blank=True)
    decided_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    pieces_requested_at = models.DateTimeField(null=True, blank=True)
    pieces_requested_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    pieces_nonce = models.CharField(max_length=32, blank=True, default="")
    routed_to = models.CharField(max_length=255)
    last_activity_at = models.DateTimeField(default=timezone.now, db_index=True)
    anonymized_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "contact_partner_applications"
        ordering = ["-created_at"]


class SupportAttachment(models.Model):
    """
    Piece jointe d'un dossier (section 5 Contributeur, section 10 Partenaire). Le fichier est un `Document`
    (verification du type reel, neutralisation, chiffrement, antivirus) ; son proprietaire technique est
    l'administrateur qui a demande les pieces (ou qui les a ajoutees), le deposant n'ayant pas de compte.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    contribution = models.ForeignKey(HealthContribution, null=True, blank=True, on_delete=models.CASCADE, related_name="attachments")
    partner = models.ForeignKey(PartnerApplication, null=True, blank=True, on_delete=models.CASCADE, related_name="attachments")
    category = models.CharField(max_length=32)
    document = models.ForeignKey("documents.Document", on_delete=models.PROTECT, related_name="+")
    channel = models.CharField(max_length=8)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "contact_support_attachments"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(contribution__isnull=False, partner__isnull=True) | models.Q(contribution__isnull=True, partner__isnull=False)
                ),
                name="contact_support_attachment_one_parent",
            )
        ]


class SolicitationReport(models.Model):
    """
    Note GCL-SITE-2026-11-TRA (12 novembre 2026) : formulaire public « Signaler une sollicitation suspecte » (page
    Transparence et équité). Quelqu'un promet une aide du Programme contre de l'argent, ou se presente comme son
    representant pour en demander. Transmis a la Coordination Generale (comptes ADMIN, notification et liste de
    l'administration). Signalement anonyme possible : nom et coordonnees sont facultatifs et chiffres (AES-256-GCM).
    Conservation : 2 ans apres le dernier echange, comme les autres formulaires (B11) ; la piece jointe est alors
    supprimee du stockage.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=24, unique=True)
    # Facultatifs : nom et telephone ou adresse electronique pour etre recontacte, chiffres.
    reporter_name_encrypted = models.TextField(blank=True, default="")
    reporter_contact_encrypted = models.TextField(blank=True, default="")
    place = models.CharField(max_length=200)
    incident_date = models.DateField()
    description = models.TextField()
    # Nom ou numero utilise par la personne qui a sollicite.
    impersonator = models.CharField(max_length=200)
    # Capture d'ecran ou photo : `Document` chiffre, verifie et analyse par l'antivirus ; proprietaire technique :
    # le premier administrateur actif (le declarant n'a pas de compte).
    attachment = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    ip_hash = models.CharField(max_length=64, blank=True, default="")
    status = models.CharField(max_length=16, choices=MessageStatus.choices, default=MessageStatus.NEW, db_index=True)
    routed_to = models.CharField(max_length=255)
    admin_notes = models.TextField(blank=True, default="")
    closed_at = models.DateTimeField(null=True, blank=True)
    last_activity_at = models.DateTimeField(default=timezone.now, db_index=True)
    anonymized_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "contact_solicitation_reports"
        ordering = ["-created_at"]
