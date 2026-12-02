"""
Centres de recherche et invitations a rejoindre la plateforme (parcours memoire).

Un memoire depose sur la plateforme doit etre accepte par son encadreur et par
le centre de recherche qui l'accueille (applications.ApplicationEndorsement).
Lorsque l'encadreur ou le centre n'a pas encore de compte, le candidat l'invite
par e-mail ; les comptes « Institutions » ne s'obtiennent que par une invitation
de l'administration : `PlatformInvitation` porte le lien d'inscription (seule l'empreinte
SHA-256 du jeton est stockee, comme les jetons de reinitialisation).
"""
import uuid

from django.db import models

from core.text import normalize_text


class ResearchCenterStatus(models.TextChoices):
    # Verifie par l'administrateur : visible dans la recherche des candidats.
    ACTIVE = "ACTIVE"
    # Cree par invitation ou en attente de verification : peut deja repondre aux demandes recues.
    PENDING = "PENDING"


class ResearchCenter(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=200)
    acronym = models.CharField(max_length=40, null=True, blank=True)
    university = models.ForeignKey(
        "guichets.University", null=True, blank=True, on_delete=models.SET_NULL, related_name="research_centers"
    )
    city = models.CharField(max_length=120, null=True, blank=True)
    province = models.CharField(max_length=120, null=True, blank=True)
    contact_email = models.CharField(max_length=255, null=True, blank=True)
    description = models.TextField(null=True, blank=True)
    # Fiche FE-GCL-LABORATOIRE-2026, section 1 : adresse complete du site et annee de creation.
    address = models.CharField(max_length=255, null=True, blank=True)
    founded_year = models.PositiveSmallIntegerField(null=True, blank=True)
    status = models.CharField(max_length=16, choices=ResearchCenterStatus.choices, default=ResearchCenterStatus.PENDING)
    # Forme normalisee (majuscules, sans accents) pour la recherche par nom.
    normalized_name = models.CharField(max_length=260, blank=True, default="", db_index=True)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    verified_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "research_centers"
        indexes = [models.Index(fields=["status"])]

    def save(self, *args, **kwargs):
        self.normalized_name = normalize_text(f"{self.name} {self.acronym or ''}")[:260]
        if kwargs.get("update_fields") is not None:
            kwargs["update_fields"] = list({*kwargs["update_fields"], "normalized_name"})
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class ResearchCenterMember(models.Model):
    """Compte habilite a repondre au nom du centre (role RESEARCH_CENTER)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    center = models.ForeignKey(ResearchCenter, on_delete=models.CASCADE, related_name="members")
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="research_center_memberships")
    role_label = models.CharField(max_length=80, default="Responsable")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "research_center_members"
        constraints = [models.UniqueConstraint(fields=["center", "user"], name="uniq_research_center_member")]


class InvitationKind(models.TextChoices):
    SUPERVISOR = "SUPERVISOR"
    RESEARCH_CENTER = "RESEARCH_CENTER"
    # Compte « Institutions » (dossier v3.1, Partie C) : cree uniquement par l'administration, sur invitation.
    INSTITUTION = "INSTITUTION"
    # College des Parrains institutionnels (dossier v7.5) : designe par le CA, compte ouvert par l'administration.
    PARRAIN = "PARRAIN"


class PlatformInvitation(models.Model):
    """
    Invitation nominative a rejoindre la plateforme : jeton opaque a usage unique,
    valable 30 jours, dont seule l'empreinte est stockee. Le compte cree avec le
    lien doit porter l'adresse invitee.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(max_length=16, choices=InvitationKind.choices)
    email = models.CharField(max_length=255, db_index=True)
    invited_name = models.CharField(max_length=200)
    # Invitation d'un centre : nom propose par le candidat (le centre est cree a l'acceptation).
    center_name = models.CharField(max_length=200, null=True, blank=True)
    center_acronym = models.CharField(max_length=40, null=True, blank=True)
    # Invitation d'une institution (ministere, regulateur, organisme public) : nom de l'institution, qui
    # devient celui de son profil d'organisation, et fonction de la personne de contact invitee.
    organization_name = models.CharField(max_length=200, null=True, blank=True)
    contact_title = models.CharField(max_length=120, null=True, blank=True)
    # Institution (dossier v7.5, p. 165) : « autorite » ou « acheteur public », choisi a l'invitation.
    institution_type = models.CharField(max_length=16, null=True, blank=True)
    # Invitation a rejoindre un centre deja enregistre (cree par l'administrateur).
    research_center = models.ForeignKey(
        ResearchCenter, null=True, blank=True, on_delete=models.CASCADE, related_name="invitations"
    )
    token_hash = models.CharField(max_length=128, unique=True)
    invited_by = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="sent_platform_invitations")
    application = models.ForeignKey(
        "applications.Application", null=True, blank=True, on_delete=models.CASCADE, related_name="platform_invitations"
    )
    expires_at = models.DateTimeField()
    accepted_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    accepted_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "platform_invitations"


class InstitutionType(models.TextChoices):
    """Dossier v7.5, p. 157-158 et 165 : deux profils d'institutions."""

    AUTORITE = "AUTORITE", "Autorité (ministère, régulateur, organisme de contrôle)"
    ACHETEUR_PUBLIC = "ACHETEUR_PUBLIC", "Acheteur public (entreprise ou établissement public)"


class InstitutionClassification(models.Model):
    """
    Type d'institution d'un compte INSTITUTION, choisi a l'invitation et valide par l'Incubateur. Les autorites
    n'ont pas acces aux classeurs ISF et IIAC ; un acheteur public valide recoit le role PUBLIC_BUYER (outils
    d'achat du donneur d'ordre, pour ses propres achats).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField("accounts.User", on_delete=models.CASCADE, related_name="institution_classification")
    institution_type = models.CharField(max_length=16, choices=InstitutionType.choices)
    validated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    validated_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "institution_classifications"
