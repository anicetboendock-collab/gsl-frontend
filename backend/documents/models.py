import uuid

from django.db import models

from core.enums import DocumentConfidentiality, ScanStatus


class Document(models.Model):
    """
    Metadonnees d'une piece ; le contenu, chiffre AES-256-GCM, est dans le
    stockage objet. Cree exclusivement par `documents.services.upload_document`
    (verification MIME, neutralisation, chiffrement, analyse antivirale).

    Une piece dont `scan_status` n'est pas CLEAN ni NOT_SCANNED ne peut pas
    etre telechargee ni rattachee a un dossier.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="uploaded_documents")
    original_name = models.CharField(max_length=255)
    mime_type = models.CharField(max_length=120)
    size_bytes = models.IntegerField()
    storage_key = models.CharField(max_length=500)
    checksum_sha256 = models.CharField(max_length=64)
    encryption_iv_base64 = models.CharField(max_length=64)
    confidentiality = models.CharField(max_length=16, choices=DocumentConfidentiality.choices, default=DocumentConfidentiality.INTERNAL)
    scan_status = models.CharField(max_length=16, choices=ScanStatus.choices, default=ScanStatus.PENDING)
    scan_detail = models.CharField(max_length=255, null=True, blank=True)
    scanned_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "documents"

    @property
    def is_usable(self) -> bool:
        return self.scan_status in (ScanStatus.CLEAN, ScanStatus.NOT_SCANNED)


# --- Espace « Mes documents » (Partie C du dossier des contenus) -------------------------------------


class LibraryDocument(models.Model):
    """
    Document du Programme mis a disposition dans la rubrique « A consulter » (guides, manuels,
    note methodologique...). `code` relie la fiche a une ligne du catalogue des tableaux de bord
    (`dashboards.catalog`) ; une fiche sans code est un document supplementaire, affiche aux
    espaces de `audiences`. Le fichier est une piece `Document` televersee par l'administration
    (verification du type reel, neutralisation, chiffrement, antivirus).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=60, blank=True, default="", db_index=True)
    title = models.CharField(max_length=220)
    description = models.TextField(blank=True, default="")
    # Espaces concernes (`dashboards.spaces.SPACES`) ; vide = tous les espaces connectes.
    audiences = models.JSONField(default=list, blank=True)
    document = models.ForeignKey(Document, null=True, blank=True, on_delete=models.PROTECT, related_name="library_entries")
    version = models.CharField(max_length=40, blank=True, default="")
    is_published = models.BooleanField(default=False)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "library_documents"
        ordering = ["title"]


class OfficialDocumentKind(models.TextChoices):
    ACCUSE_RECEPTION = "ACCUSE_RECEPTION", "Accusé de réception de candidature"
    CONVENTION_TRIPARTITE = "CONVENTION_TRIPARTITE", "Convention tripartite signée"
    DECISION_JURY = "DECISION_JURY", "Décision du Jury Spécial"
    CERTIFICAT_BOOTCAMP = "CERTIFICAT_BOOTCAMP", "Attestation du Bootcamp de renforcement des capacités"
    ATTESTATION_PARTICIPATION = "ATTESTATION_PARTICIPATION", "Attestation de participation au Programme"
    RAPPORT_DIAGNOSTIC_IVP = "RAPPORT_DIAGNOSTIC_IVP", "Rapport de diagnostic IVP-MPME avec la classe obtenue"
    PLAN_MISE_A_NIVEAU = "PLAN_MISE_A_NIVEAU", "Plan de mise à niveau"
    ATTESTATION_GCL = "ATTESTATION_GCL", "Attestation GCL"
    DOSSIER_REFERENCEMENT = "DOSSIER_REFERENCEMENT", "Dossier de référencement fournisseur"
    RAPPORT_SUIVI = "RAPPORT_SUIVI", "Rapport de suivi annuel"
    RAPPORT_DIAGNOSTIC_PREVENTIF = "RAPPORT_DIAGNOSTIC_PREVENTIF", "Rapport de diagnostic préventif"
    RAPPORT_TCO = "RAPPORT_TCO", "Rapport TCO"
    RAPPORT_SCORE = "RAPPORT_SCORE", "Rapport Score GCL / IVP"
    PLAN_TRIENNAL = "PLAN_TRIENNAL", "Plan triennal de localisation"
    CONVENTION_COINCUBATION = "CONVENTION_COINCUBATION", "Convention de co-incubation et pacte d'impact"
    ATTESTATION_ENCADREMENT = "ATTESTATION_ENCADREMENT", "Attestation d'encadrement"
    CONVENTION_ACCUEIL = "CONVENTION_ACCUEIL", "Convention d'accueil d'un étudiant-chercheur"
    ATTESTATION_LABORATOIRE = "ATTESTATION_LABORATOIRE", "Attestation de laboratoire partenaire"
    ACCORD_CONFIDENTIALITE = "ACCORD_CONFIDENTIALITE", "Accord de confidentialité contresigné"
    RAPPORT_APPARIEMENT = "RAPPORT_APPARIEMENT", "Rapport d'appariement avec les verrous"
    PROPOSITION_LICENCE = "PROPOSITION_LICENCE", "Proposition de conditions de licence"
    # Suivi des boursiers : un livrable valide par le Programme, puis la fin du parcours.
    ATTESTATION_LIVRABLE = "ATTESTATION_LIVRABLE", "Attestation de validation de livrable"
    ATTESTATION_FIN_PARCOURS = "ATTESTATION_FIN_PARCOURS", "Attestation de fin de parcours"
    # Campagne « Soutenir la Santé » (fiche FE-GCL-CONTRIBUTEUR-SANTE-2026) : jamais de montant sur /verifier.
    ATTESTATION_DON = "ATTESTATION_DON", "Attestation de don"
    # Dossier v7.5 : Label Generation Contenu Local et documents Cash-Flow Direct (MPME, donneur d'ordre).
    LABEL_GCL = "LABEL_GCL", "Label Génération Contenu Local"
    CASH_FLOW_DIRECT_PME = "CASH_FLOW_DIRECT_PME", "Cash-Flow Direct : offre, avis de financement et décompte d'une facture préfinancée"
    CASH_FLOW_DIRECT_DO = "CASH_FLOW_DIRECT_DO", "Cash-Flow Direct : convention, relevé des factures cédées et échéancier de paiement"
    AUTRE = "AUTRE", "Autre document officiel"


class OfficialDocument(models.Model):
    """
    Document delivre par l'Incubateur via la plateforme : numerote, date, non modifiable
    (declencheur PostgreSQL : ni UPDATE ni DELETE, migration 0003). La revocation est un
    evenement distinct, lui aussi en ajout seul (`OfficialDocumentRevocation`).

    Le PDF est regenere a la demande a partir de cet enregistrement fige (et, pour un rapport
    TCO, de la version figee du dossier) ; `content_hash` scelle les donnees imprimees.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    number = models.CharField(max_length=40, unique=True)
    verification_code = models.CharField(max_length=20, unique=True)
    kind = models.CharField(max_length=40, choices=OfficialDocumentKind.choices)
    title = models.CharField(max_length=220)
    object = models.TextField()
    holder = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="official_documents")
    holder_name = models.CharField(max_length=220)
    issued_at = models.DateTimeField()
    valid_until = models.DateField(null=True, blank=True)
    # Origine d'un document delivre automatiquement (candidature, version TCO acceptee...).
    source_type = models.CharField(max_length=40, blank=True, default="")
    source_id = models.CharField(max_length=64, blank=True, default="")
    # Piece signee jointe par l'administration (convention scannee...), facultative.
    attachment = models.ForeignKey(Document, null=True, blank=True, on_delete=models.PROTECT, related_name="official_documents")
    metadata = models.JSONField(default=dict, blank=True)
    content_hash = models.CharField(max_length=64)
    issued_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "official_documents"
        ordering = ["-issued_at"]
        indexes = [models.Index(fields=["holder", "kind"]), models.Index(fields=["source_type", "source_id"])]
        constraints = [
            # Un seul document automatique par origine et par type (idempotence des declencheurs).
            models.UniqueConstraint(
                fields=["kind", "source_type", "source_id"],
                condition=~models.Q(source_type=""),
                name="uniq_official_document_per_source",
            )
        ]


class OfficialDocumentRevocation(models.Model):
    """Revocation d'un document officiel ; en ajout seul. Le document reste verifiable, au statut « revoque »."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    document = models.OneToOneField(OfficialDocument, on_delete=models.PROTECT, related_name="revocation")
    reason = models.TextField()
    revoked_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    revoked_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "official_document_revocations"


class OfficialDocumentCounter(models.Model):
    """Compteur de numerotation par prefixe et par annee (GCL-ATT-2026-000123)."""

    prefix = models.CharField(max_length=8)
    year = models.PositiveIntegerField()
    value = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "official_document_counters"
        constraints = [models.UniqueConstraint(fields=["prefix", "year"], name="uniq_official_counter")]


class ReferenceDocumentStatus(models.TextChoices):
    IN_FORCE = "IN_FORCE", "En vigueur"
    SUPERSEDED = "SUPERSEDED", "Remplacé"


class ReferenceDocument(models.Model):
    """
    Document de reference publie par l'Incubateur (note technique, manifeste...), numerote (GCL-NT-2026-01) et
    verifiable publiquement par ce numero (QR code et code-barres du document : /verification?ref=...).

    Memes regles que les documents officiels : numero, titre, version, date et empreinte SHA-256 du fichier
    authentique sont figes a l'enregistrement (declencheur PostgreSQL, migration 0007 : ni DELETE, ni UPDATE de ces
    champs). Seul le remplacement par une nouvelle version est possible, une seule fois (`superseded_by`).
    Chargement idempotent : `python manage.py load_reference_documents` (release.sh).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ref = models.CharField(max_length=40, unique=True)
    title = models.CharField(max_length=220)
    version = models.CharField(max_length=40)
    date_label = models.CharField(max_length=40)
    status = models.CharField(max_length=16, choices=ReferenceDocumentStatus.choices, default=ReferenceDocumentStatus.IN_FORCE)
    superseded_by = models.ForeignKey("self", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    # Fichier authentique publie (`public/telechargements/`), son adresse publique et son empreinte.
    file_name = models.CharField(max_length=255)
    public_path = models.CharField(max_length=300)
    size_bytes = models.BigIntegerField()
    sha256 = models.CharField(max_length=64)
    registered_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "reference_documents"
        ordering = ["ref"]
