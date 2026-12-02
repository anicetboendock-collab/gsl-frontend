import uuid

from django.db import models

from core.enums import GuichetStatus, HubStatus, UniversityStatus

# Colonnes historiques, seules exposees par la liste publique /universites (contrat inchange).
UNIVERSITY_PUBLIC_FIELDS = ("id", "name", "city", "province", "responsable", "contact_email", "faculties", "created_at", "updated_at")


class University(models.Model):
    """
    Fiche du referentiel des universites (specification KYU, section 9).

    Une fiche saisie par un demandeur KYU naît PENDING : invisible des autres
    demandeurs et de toute liste publique (KYU-UNI-02) tant qu'un verificateur
    ne l'a pas confirmee sur une source independante (KYU-UNI-03/04). Seul
    l'administrateur modifie une fiche VERIFIED, chaque modification tracee (UNI-05).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=200)
    city = models.CharField(max_length=120)
    province = models.CharField(max_length=120, db_index=True)
    responsable = models.CharField(max_length=200, null=True, blank=True)
    contact_email = models.CharField(max_length=255, null=True, blank=True)
    faculties = models.JSONField(null=True, blank=True)
    # --- Fiche KYU (section 9) ---
    status = models.CharField(max_length=16, choices=UniversityStatus.choices, default=UniversityStatus.VERIFIED, db_index=True)
    acronym = models.CharField(max_length=40, null=True, blank=True)
    official_code = models.CharField(max_length=80, null=True, blank=True)
    founded_year = models.IntegerField(null=True, blank=True)
    commune = models.CharField(max_length=120, null=True, blank=True)
    address = models.CharField(max_length=255, null=True, blank=True)
    official_email = models.CharField(max_length=255, null=True, blank=True)
    website = models.CharField(max_length=255, null=True, blank=True)
    phone = models.CharField(max_length=30, null=True, blank=True)
    # Forme normalisee du nom (majuscules, sans accents) pour la detection des fiches proches (UNI-07).
    normalized_name = models.CharField(max_length=200, blank=True, default="", db_index=True)
    # KYU-UNI-06 : contacts de la scolarite, saisis par l'administration ou le verificateur (jamais par le demandeur).
    registrar_contacts = models.JSONField(null=True, blank=True)
    proposed_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="proposed_universities"
    )
    verified_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="verified_universities"
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    verification_source = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "universities"

    def save(self, *args, **kwargs):
        from core.text import normalize_text

        self.normalized_name = normalize_text(self.name)[:200]
        if kwargs.get("update_fields") is not None:
            kwargs["update_fields"] = {*kwargs["update_fields"], "normalized_name"}
        super().save(*args, **kwargs)


class Hub(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    university = models.ForeignKey(University, on_delete=models.CASCADE, related_name="hubs")
    name = models.CharField(max_length=200)
    city = models.CharField(max_length=120)
    province = models.CharField(max_length=120, db_index=True)
    latitude = models.FloatField(null=True, blank=True)
    longitude = models.FloatField(null=True, blank=True)
    responsable = models.CharField(max_length=200, null=True, blank=True)
    equipment = models.JSONField(null=True, blank=True)
    status = models.CharField(max_length=16, choices=HubStatus.choices, default=HubStatus.DRAFT)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "hubs"


class GuichetCallStatus(models.TextChoices):
    """Statut de l'appel a candidatures d'un guichet (fiche B14 : « ouvert » ou « ferme »)."""

    OPEN = "OPEN", "Ouvert"
    CLOSED = "CLOSED", "Fermé"


class Guichet(models.Model):
    """
    Guichet sectoriel : point d'entree des candidatures, projets et problematiques.

    Dossier des contenus v1.8 (fiche B14) : 12 guichets exactement, sigle et nom
    francais en titre (`name`), nom anglais en sous-titre (`english_name`).

    `is_sensitive` (GCL-DSEC) : guichet a dispositions particulieres. Il est presente
    publiquement avec son texte (`special_provisions`), mais aucune candidature ni
    problematique n'y est deposee en ligne (contact prealable avec l'Incubateur), et
    il reste exclu des catalogues de problematiques et des agregats publics.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=200)
    slug = models.CharField(max_length=220, unique=True)
    description = models.TextField()
    objectives = models.TextField(null=True, blank=True)
    sector = models.CharField(max_length=200)
    status = models.CharField(max_length=16, choices=GuichetStatus.choices, default=GuichetStatus.DRAFT, db_index=True)
    order = models.IntegerField(default=0)
    is_sensitive = models.BooleanField(default=False)
    # Formulaire de candidature propre au guichet (13.1), interprete par applications/dynamic_form.py.
    application_form_schema = models.JSONField(null=True, blank=True)
    # --- Presentation publique (fiche B14) ---
    english_name = models.CharField(max_length=200, blank=True, default="")
    imports_text = models.TextField(blank=True, default="")
    subjects_text = models.TextField(blank=True, default="")
    disciplines_text = models.TextField(blank=True, default="")
    special_provisions = models.TextField(blank=True, default="")
    call_status = models.CharField(max_length=8, choices=GuichetCallStatus.choices, default=GuichetCallStatus.OPEN)
    # Periode de l'appel a candidatures, communiquee sur la plateforme (vide : rien n'est affiche).
    call_period = models.CharField(max_length=200, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "guichets"


class SubGuichet(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    guichet = models.ForeignKey(Guichet, on_delete=models.CASCADE, related_name="sub_guichets")
    name = models.CharField(max_length=200)
    description = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sub_guichets"


class GuichetResourceKind(models.TextChoices):
    """`TDR` : termes de reference officiels du guichet (bouton « Telecharger le TDR » de la fiche B14)."""

    TDR = "TDR", "Termes de référence"
    OTHER = "OTHER", "Autre document"


class GuichetResource(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    guichet = models.ForeignKey(Guichet, on_delete=models.CASCADE, related_name="resources")
    title = models.CharField(max_length=200)
    kind = models.CharField(max_length=8, choices=GuichetResourceKind.choices, default=GuichetResourceKind.OTHER)
    document = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="guichet_resources")
    # SHA-256 du fichier source charge par `load_guichet_tdr` (TDR officiels du pack v3.1) : rend la
    # commande idempotente. Vide pour une ressource televersee par l'administration.
    source_sha256 = models.CharField(max_length=64, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "guichet_resources"


class GuichetResponsible(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    guichet = models.ForeignKey(Guichet, on_delete=models.CASCADE, related_name="responsibles")
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="guichet_responsibles")
    role = models.CharField(max_length=100)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "guichet_responsibles"
        constraints = [models.UniqueConstraint(fields=["guichet", "user"], name="uniq_guichet_responsible")]
