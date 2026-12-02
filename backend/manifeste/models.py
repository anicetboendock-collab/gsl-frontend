"""
Signatures du Manifeste des Transformateurs et Pionniers Industriels du Congo (GCL-MAN-2026-01).

Parcours : formulaire public -> lien de confirmation envoye a l'adresse donnee (usage unique, 72 heures) ->
validation par l'Incubateur (administration) -> publication. Seuls le nom, la qualite, l'organisation, la
categorie, la province et la date de validation sont publies ; le courriel et le telephone sont chiffres
(AES-256-GCM, `core.crypto.encrypt_text`) et ne sortent jamais par une route publique. Le doublon est detecte
par une empreinte HMAC du courriel (`email_hash`), jamais par l'adresse en clair.

La premiere signature (Henrys ZAWADI ZAGABE, President du Conseil d'Administration) n'est pas un enregistrement :
c'est une constante (`manifeste.catalog.FOUNDER`), toujours affichee et comptee, impossible a supprimer.
"""

import uuid

from django.db import models
from django.db.models import Q


class SignatureCategory(models.TextChoices):
    CITOYEN = "CITOYEN", "Citoyen"
    MPME_ATTESTATION = "MPME_ATTESTATION", "MPME titulaire de l'Attestation GCL"
    UNIVERSITE = "UNIVERSITE", "Université ou centre de recherche"
    ENTREPRISE_PUBLIQUE = "ENTREPRISE_PUBLIQUE", "Entreprise publique"
    MULTINATIONALE = "MULTINATIONALE", "Multinationale ou donneur d'ordres"
    CONFESSION = "CONFESSION", "Confession religieuse"
    INSTITUTION_FINANCIERE = "INSTITUTION_FINANCIERE", "Institution financière"
    INSTITUTION_PUBLIQUE = "INSTITUTION_PUBLIQUE", "Institution publique partenaire"


class SignatureStatus(models.TextChoices):
    PENDING_EMAIL = "PENDING_EMAIL", "En attente de confirmation du courriel"
    CONFIRMED = "CONFIRMED", "Courriel confirmé, à valider"
    VALIDATED = "VALIDATED", "Validée et publiée"
    REJECTED = "REJECTED", "Refusée"


class ManifestoSignature(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    full_name = models.CharField(max_length=160)
    quality = models.CharField(max_length=160)
    organisation = models.CharField(max_length=200, blank=True, default="")
    category = models.CharField(max_length=32, choices=SignatureCategory.choices)
    province = models.CharField(max_length=40)
    # Coordonnees chiffrees : jamais publiees, jamais renvoyees par une route publique.
    email_encrypted = models.TextField()
    phone_encrypted = models.TextField()
    email_hash = models.CharField(max_length=64, db_index=True)
    status = models.CharField(max_length=16, choices=SignatureStatus.choices, default=SignatureStatus.PENDING_EMAIL, db_index=True)
    # Les trois cases (quatre serments, publication du nom et de la qualite, Politique de confidentialite).
    consents_at = models.DateTimeField()
    # Lien de confirmation : seule l'empreinte SHA-256 du jeton est gardee ; effacee a l'usage (usage unique).
    confirm_token_hash = models.CharField(max_length=64, blank=True, default="", db_index=True)
    confirm_token_expires_at = models.DateTimeField(null=True, blank=True)
    confirmation_sent_at = models.DateTimeField(null=True, blank=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    # Decision de l'Incubateur : verification d'identite (organisations), note, motif de refus.
    identity_verified = models.BooleanField(default=False)
    verification_note = models.TextField(blank=True, default="")
    attestation_check = models.JSONField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True, default="")
    decided_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    decided_at = models.DateTimeField(null=True, blank=True)
    validated_at = models.DateTimeField(null=True, blank=True)
    ip_hash = models.CharField(max_length=64, blank=True, default="")
    # Signature de demonstration (seed_demo seulement), libellee « (démonstration) ».
    is_demo = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "manifesto_signatures"
        ordering = ["-created_at"]
        constraints = [
            # Une seule signature active par courriel (une signature refusee peut etre deposee de nouveau).
            models.UniqueConstraint(fields=["email_hash"], condition=~Q(status="REJECTED"), name="uniq_manifesto_signature_email"),
        ]
