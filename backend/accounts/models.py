import uuid

from django.db import models

from core.enums import InvestorType, MentorType, RoleName, StudyLevel, UserStatus


class User(models.Model):
    """Compte utilisateur. Independant de django.contrib.auth : l'identite est portee par des JWT RS256."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.CharField(max_length=255, unique=True)
    password_hash = models.CharField(max_length=255)
    full_name = models.CharField(max_length=200)
    phone = models.CharField(max_length=30, null=True, blank=True)
    status = models.CharField(max_length=32, choices=UserStatus.choices, default=UserStatus.PENDING_VERIFICATION)
    email_verified_at = models.DateTimeField(null=True, blank=True)
    mfa_enabled = models.BooleanField(default=False)
    # Secret TOTP chiffre AES-256-GCM, jamais en clair meme si la base fuit.
    mfa_secret_encrypted = models.TextField(null=True, blank=True)
    # AUTH-03 : remis a zero a chaque connexion reussie ; a 5, le compte est verrouille.
    failed_login_attempts = models.IntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    last_login_at = models.DateTimeField(null=True, blank=True)
    last_login_ip = models.CharField(max_length=64, null=True, blank=True)
    # AUTH-13 : duree de vie du compte, verifiee au login.
    expires_at = models.DateTimeField(null=True, blank=True)
    disabled_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "users"
        indexes = [models.Index(fields=["status"])]

    def __str__(self):
        return self.email


class UserRoleAssignment(models.Model):
    """Role global (`guichet` nul) ou restreint a un guichet (AUTH-06)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="roles")
    role = models.CharField(max_length=32, choices=RoleName.choices)
    guichet = models.ForeignKey("guichets.Guichet", null=True, blank=True, on_delete=models.CASCADE, related_name="role_assignments")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "user_role_assignments"
        constraints = [models.UniqueConstraint(fields=["user", "role", "guichet"], name="uniq_user_role_guichet")]
        indexes = [models.Index(fields=["role"])]


class RefreshToken(models.Model):
    """API-06 : rotation obligatoire ; la reutilisation d'un jeton consomme revoque toute sa `family`."""

    id = models.UUIDField(primary_key=True, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="refresh_tokens")
    token_hash = models.CharField(max_length=128, unique=True)
    family = models.UUIDField(db_index=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    replaced_by = models.UUIDField(null=True, blank=True)
    ip_address = models.CharField(max_length=64, null=True, blank=True)
    user_agent = models.CharField(max_length=255, null=True, blank=True)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "refresh_tokens"


class PasswordResetToken(models.Model):
    """AUTH-04 : jeton opaque a usage unique, 15 min ; seul son hash est stocke."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="password_reset_tokens")
    token_hash = models.CharField(max_length=128, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "password_reset_tokens"


class EmailVerificationToken(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="email_verify_tokens")
    token_hash = models.CharField(max_length=128, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "email_verification_tokens"


class AdminElevation(models.Model):
    """AUTH-11 : elevation administrateur a double validation et expiration forcee."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="requested_elevations")
    ticket_ref = models.CharField(max_length=64)
    reason = models.TextField()
    approved_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="approved_elevations")
    granted_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "admin_elevations"


class StudentProfile(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="student_profile")
    university = models.ForeignKey("guichets.University", null=True, blank=True, on_delete=models.SET_NULL, related_name="student_profiles")
    faculty = models.CharField(max_length=150, null=True, blank=True)
    program = models.CharField(max_length=150, null=True, blank=True)
    level = models.CharField(max_length=16, choices=StudyLevel.choices, null=True, blank=True)
    skills = models.JSONField(null=True, blank=True)
    bio = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "student_profiles"


class ResearcherGrade(models.TextChoices):
    ASSISTANT = "ASSISTANT"
    CHEF_DE_TRAVAUX = "CHEF_DE_TRAVAUX"
    PROFESSEUR = "PROFESSEUR"
    CHERCHEUR = "CHERCHEUR"
    CHERCHEUR_INDEPENDANT = "CHERCHEUR_INDEPENDANT"
    AUTRE = "AUTRE"


class ResearcherDegree(models.TextChoices):
    LICENCE = "LICENCE"
    MASTER = "MASTER"
    DEA = "DEA"
    DOCTORAT = "DOCTORAT"
    POST_DOCTORAT = "POST_DOCTORAT"


class ResearcherProfile(models.Model):
    """Chercheur : affiliation et parcours scientifique (jamais d'inscription universitaire ni de KYU)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="researcher_profile")
    institution = models.CharField(max_length=200, null=True, blank=True)
    research_center = models.ForeignKey(
        "research.ResearchCenter", null=True, blank=True, on_delete=models.SET_NULL, related_name="researchers"
    )
    grade = models.CharField(max_length=32, choices=ResearcherGrade.choices, null=True, blank=True)
    highest_degree = models.CharField(max_length=16, choices=ResearcherDegree.choices, null=True, blank=True)
    research_domains = models.JSONField(null=True, blank=True)
    orcid = models.CharField(max_length=19, null=True, blank=True)
    years_of_experience = models.PositiveSmallIntegerField(null=True, blank=True)
    bio = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "researcher_profiles"


class MentorProfile(models.Model):
    """Professeur et expert fusionnes (discriminant `type`) : meme perimetre de mentorat."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="mentor_profile")
    type = models.CharField(max_length=16, choices=MentorType.choices)
    organization = models.CharField(max_length=200, null=True, blank=True)
    department = models.CharField(max_length=150, null=True, blank=True)
    title = models.CharField(max_length=150, null=True, blank=True)
    expertise_areas = models.JSONField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "mentor_profiles"


class CompanyOwnership(models.TextChoices):
    PRIVEE = "PRIVEE", "Entreprise privée"
    PUBLIQUE = "PUBLIQUE", "Entreprise publique"
    PARAETATIQUE = "PARAETATIQUE", "Établissement paraétatique"


class CompanyProfile(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="company_profile")
    name = models.CharField(max_length=200)
    rccm = models.CharField(max_length=60, null=True, blank=True)
    nif = models.CharField(max_length=60, null=True, blank=True)
    sector = models.CharField(max_length=120, null=True, blank=True)
    address = models.CharField(max_length=255, null=True, blank=True)
    website = models.CharField(max_length=255, null=True, blank=True)
    description = models.TextField(null=True, blank=True)
    # Fiche FE-GCL-DONNEUR-ORDRES-2026, section 1 : forme juridique et statut (privee, publique, paraetatique).
    legal_form = models.CharField(max_length=120, null=True, blank=True)
    ownership = models.CharField(max_length=16, choices=CompanyOwnership.choices, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "company_profiles"


class InvestorProfile(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="investor_profile")
    name = models.CharField(max_length=200)
    type = models.CharField(max_length=16, choices=InvestorType.choices)
    focus_sectors = models.JSONField(null=True, blank=True)
    ticket_min = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    ticket_max = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "investor_profiles"


class PartnerProfile(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="partner_profile")
    organization_name = models.CharField(max_length=200)
    type = models.CharField(max_length=120, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "partner_profiles"


class UserConsent(models.Model):
    """
    Journal en ajout seul des consentements (Conditions d'utilisation et Politique de
    confidentialite) : une ligne par acceptation, avec la version des textes acceptes.
    Aucune ligne n'est jamais modifiee ni supprimee (declencheur de la base).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.PROTECT, related_name="consents")
    terms_version = models.CharField(max_length=40)
    privacy_version = models.CharField(max_length=40)
    # Contexte de recueil : inscription (formulaire standard, invitation, KYU) ou nouvelle version.
    context = models.CharField(max_length=40)
    accepted_at = models.DateTimeField()
    # Empreinte HMAC de l'adresse IP (jamais l'adresse en clair).
    ip_hash = models.CharField(max_length=64, null=True, blank=True)
    user_agent = models.CharField(max_length=255, null=True, blank=True)

    class Meta:
        db_table = "user_consents"
        indexes = [models.Index(fields=["user", "accepted_at"])]
