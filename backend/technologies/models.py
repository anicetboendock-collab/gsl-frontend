"""
Guichet international : detenteurs de technologies et de brevets (dossier des contenus
v1.8, B3 et Partie C).

- `TechHolderProfile` : organisation du detenteur (role TECH_HOLDER).
- `NdaVersion` / `NdaAcceptance` : accord de confidentialite versionne, signe avant
  tout echange detaille ; l'acceptation est en ajout seul (declencheur de la base).
- `Technology` : fiche « Detenteur de technologie » (FE-GCL-BREVET-2026), revue par
  l'administration, rapprochee manuellement des verrous publies (`TechnologyMatch`)
  et completee par la proposition de conditions de licence du detenteur.
"""
import uuid

from django.db import models


class HolderType(models.TextChoices):
    INDUSTRIAL_COMPANY = "INDUSTRIAL_COMPANY", "Entreprise industrielle"
    INVENTOR = "INVENTOR", "Inventeur ou titulaire de brevet"
    FOREIGN_RESEARCH = "FOREIGN_RESEARCH", "Université ou centre de recherche étranger"
    TRANSFER_AGENCY = "TRANSFER_AGENCY", "Agence de transfert de technologie ou organisme de coopération"


class Sector(models.TextChoices):
    """Les six filieres prioritaires du Guichet international (B3)."""

    MINES_METALLURGIE = "MINES_METALLURGIE", "Mines et métallurgie"
    AGRO_INDUSTRIE = "AGRO_INDUSTRIE", "Agro-industrie"
    PECHE_AQUACULTURE = "PECHE_AQUACULTURE", "Pêche et aquaculture"
    ENERGIE_ENVIRONNEMENT = "ENERGIE_ENVIRONNEMENT", "Énergie et environnement"
    CHIMIE_PROCEDES = "CHIMIE_PROCEDES", "Chimie et procédés"
    ELECTRONIQUE_AUTOMATISATION = "ELECTRONIQUE_AUTOMATISATION", "Électronique et automatisation"


class PatentStatus(models.TextChoices):
    GRANTED = "GRANTED", "Brevet délivré"
    PENDING = "PENDING", "Demande de brevet déposée"
    NONE = "NONE", "Pas de brevet (savoir-faire, procédé)"


class TechnologyStatus(models.TextChoices):
    DRAFT = "DRAFT", "Brouillon"
    SUBMITTED = "SUBMITTED", "Soumise"
    UNDER_REVIEW = "UNDER_REVIEW", "En cours d'examen"
    MATCHED = "MATCHED", "Appariée"
    REJECTED = "REJECTED", "Non retenue"


class ReviewDecision(models.TextChoices):
    UNDER_REVIEW = "UNDER_REVIEW", "Mise en examen"
    CHANGES_REQUESTED = "CHANGES_REQUESTED", "Compléments demandés (retour en brouillon)"
    REJECTED = "REJECTED", "Non retenue"
    COMMENT = "COMMENT", "Commentaire"


class DocumentKind(models.TextChoices):
    PATENT = "PATENT", "Titre ou demande de brevet"
    TECHNICAL_SHEET = "TECHNICAL_SHEET", "Fiche technique et preuves de maturité"
    LICENCE_TERMS = "LICENCE_TERMS", "Conditions de licence envisagées"
    COMPANY = "COMPANY", "Documents de la société"
    OTHER = "OTHER", "Autre pièce"


class LicenceType(models.TextChoices):
    EXCLUSIVE = "EXCLUSIVE", "Licence exclusive"
    NON_EXCLUSIVE = "NON_EXCLUSIVE", "Licence non exclusive"
    ASSIGNMENT = "ASSIGNMENT", "Cession"
    TO_DISCUSS = "TO_DISCUSS", "À définir avec le Programme"


class TechHolderProfile(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField("accounts.User", on_delete=models.CASCADE, related_name="tech_holder_profile")
    organization = models.CharField(max_length=200)
    holder_type = models.CharField(max_length=24, choices=HolderType.choices, null=True, blank=True)
    country = models.CharField(max_length=100, null=True, blank=True)
    website = models.CharField(max_length=255, null=True, blank=True)
    function = models.CharField(max_length=150, null=True, blank=True)
    description = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "tech_holder_profiles"


class NdaVersion(models.Model):
    """
    Texte de l'accord de confidentialite. Une version publiee n'est jamais modifiee :
    changer le texte revient a publier une nouvelle version, que chaque detenteur
    doit accepter avant de poursuivre ses depots.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    version = models.PositiveIntegerField(unique=True)
    title = models.CharField(max_length=200)
    body = models.TextField()
    note = models.CharField(max_length=300, null=True, blank=True)
    is_current = models.BooleanField(default=False)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "technology_nda_versions"
        constraints = [
            models.UniqueConstraint(fields=["is_current"], condition=models.Q(is_current=True), name="uniq_current_nda_version")
        ]


class NdaAcceptance(models.Model):
    """Signature electronique simple de l'accord : nom saisi, date, empreinte de l'IP. Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="nda_acceptances")
    nda_version = models.ForeignKey(NdaVersion, on_delete=models.PROTECT, related_name="acceptances")
    signature_name = models.CharField(max_length=200)
    organization = models.CharField(max_length=200, null=True, blank=True)
    accepted_at = models.DateTimeField()
    ip_hash = models.CharField(max_length=64, null=True, blank=True)
    user_agent = models.CharField(max_length=255, null=True, blank=True)

    class Meta:
        db_table = "technology_nda_acceptances"
        constraints = [models.UniqueConstraint(fields=["user", "nda_version"], name="uniq_nda_acceptance_per_version")]


class Technology(models.Model):
    """Fiche « Detenteur de technologie » (FE-GCL-BREVET-2026)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="technologies")
    reference = models.CharField(max_length=40, unique=True, null=True, blank=True)
    title = models.CharField(max_length=220)
    description = models.TextField(blank=True, default="")
    trl = models.PositiveSmallIntegerField(null=True, blank=True, help_text="Niveau de maturité technologique (TRL 1 à 9).")
    maturity_evidence = models.TextField(blank=True, default="")
    applications = models.TextField(blank=True, default="")
    sectors = models.JSONField(default=list, blank=True)
    industrial_references = models.TextField(blank=True, default="")
    patent_status = models.CharField(max_length=16, choices=PatentStatus.choices, null=True, blank=True)
    patent_title = models.CharField(max_length=300, null=True, blank=True)
    patent_number = models.CharField(max_length=100, null=True, blank=True)
    patent_countries = models.JSONField(default=list, blank=True)
    licence_conditions = models.TextField(blank=True, default="")
    transfer_support = models.TextField(blank=True, default="")
    status = models.CharField(max_length=16, choices=TechnologyStatus.choices, default=TechnologyStatus.DRAFT)
    nda_acceptance = models.ForeignKey(NdaAcceptance, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    submitted_at = models.DateTimeField(null=True, blank=True)
    review_comment = models.TextField(null=True, blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # Rapport d'appariement : publie par l'administration, visible du detenteur une fois publie.
    match_summary = models.TextField(null=True, blank=True)
    match_published_at = models.DateTimeField(null=True, blank=True)
    match_published_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "technologies"
        indexes = [models.Index(fields=["status"]), models.Index(fields=["owner", "status"])]


class TechnologyDocument(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    technology = models.ForeignKey(Technology, on_delete=models.CASCADE, related_name="documents")
    document = models.ForeignKey("documents.Document", on_delete=models.CASCADE, related_name="technology_documents")
    kind = models.CharField(max_length=20, choices=DocumentKind.choices, default=DocumentKind.OTHER)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "technology_documents"
        constraints = [models.UniqueConstraint(fields=["technology", "document"], name="uniq_technology_document")]


class TechnologyReview(models.Model):
    """Historique des decisions et commentaires de l'administration (visibles du detenteur)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    technology = models.ForeignKey(Technology, on_delete=models.CASCADE, related_name="reviews")
    reviewer = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")
    decision = models.CharField(max_length=20, choices=ReviewDecision.choices)
    comment = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "technology_reviews"


class TechnologyMatch(models.Model):
    """Rapprochement manuel d'une technologie et d'un verrou publie, avec sa justification."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    technology = models.ForeignKey(Technology, on_delete=models.CASCADE, related_name="matches")
    problem = models.ForeignKey("problems.Problem", on_delete=models.CASCADE, related_name="technology_matches")
    rationale = models.TextField()
    created_by = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "technology_matches"
        constraints = [models.UniqueConstraint(fields=["technology", "problem"], name="uniq_technology_problem_match")]


class LicenceProposal(models.Model):
    """« Proposition de conditions de licence » du detenteur, une par technologie."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    technology = models.OneToOneField(Technology, on_delete=models.CASCADE, related_name="licence_proposal")
    licence_type = models.CharField(max_length=16, choices=LicenceType.choices, default=LicenceType.TO_DISCUSS)
    territory = models.CharField(max_length=200, blank=True, default="")
    duration = models.CharField(max_length=200, blank=True, default="")
    upfront_fee = models.CharField(max_length=200, blank=True, default="")
    royalties = models.CharField(max_length=300, blank=True, default="")
    technical_assistance = models.TextField(blank=True, default="")
    training = models.TextField(blank=True, default="")
    other_conditions = models.TextField(blank=True, default="")
    submitted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "technology_licence_proposals"


# --- Guichet Co-Research & Tech Transfer (note de presentation, fiche 13 d'octobre 2026) -------------
#
# « Binome d'Innovation & Co-Creation de MPME Technologiques » : un detenteur de technologie (chercheur
# etranger, titulaire de brevet) est associe par l'administration a un jeune chercheur ou diplome congolais
# (compte STUDENT ou RESEARCHER) pour fonder une MPME de droit congolais qualifiee pour la sous-traitance.
# Le binome fait partie du Guichet international (ce n'est pas un guichet sectoriel).


class BinomeStep(models.TextChoices):
    """Les cinq etapes du parcours d'incubation du binome (section 3 de la note)."""

    SOURCING = "SOURCING", "Sourcing des verrous"
    MATCHING = "MATCHING", "Appel à candidatures international & matching"
    IMMERSION = "IMMERSION", "Immersion & co-création"
    PME_CREATION = "PME_CREATION", "Création de la MPME & bourse R&D"
    SUBCONTRACTING = "SUBCONTRACTING", "Passation du contrat de sous-traitance"


class BinomeStatus(models.TextChoices):
    ACTIVE = "ACTIVE", "En cours"
    COMPLETED = "COMPLETED", "Parcours achevé"
    ABANDONED = "ABANDONED", "Abandonné"


class LocalCoOwner(models.TextChoices):
    """Copropriete eventuelle de la part congolaise (51 % minimum)."""

    NONE = "NONE", "Aucune (part détenue par le seul membre congolais)"
    INCUBATOR = "INCUBATOR", "Incubateur"
    FONDS_RD = "FONDS_RD", "Fonds R&D"


class BinomeManagement(models.TextChoices):
    CONGOLESE_GENERAL_MANAGEMENT = "CONGOLESE_GENERAL_MANAGEMENT", "Direction générale / gérance assurée par le membre congolais"
    FOREIGN_TECHNICAL_DIRECTION = "FOREIGN_TECHNICAL_DIRECTION", "Direction technique assurée par le chercheur étranger"
    BOTH = "BOTH", "Direction générale congolaise et direction technique étrangère"


class TechContribution(models.TextChoices):
    EXCLUSIVE_LICENCE = "EXCLUSIVE_LICENCE", "Contrat de licence d'exploitation exclusive au profit de la MPME"
    INDUSTRY_CONTRIBUTION = "INDUSTRY_CONTRIBUTION", "Apport en industrie valorisé au capital (dans la limite des 49 %)"


class MemoirStatus(models.TextChoices):
    NOT_STARTED = "NOT_STARTED", "Non commencé"
    IN_PROGRESS = "IN_PROGRESS", "En rédaction"
    SUBMITTED = "SUBMITTED", "Remis"
    VALIDATED = "VALIDATED", "Validé"


class MilestoneStatus(models.TextChoices):
    PLANNED = "PLANNED", "Prévu"
    IN_PROGRESS = "IN_PROGRESS", "En cours"
    DONE = "DONE", "Atteint"
    CANCELLED = "CANCELLED", "Abandonné"


class GrantStatus(models.TextChoices):
    NONE = "NONE", "Non instruite"
    PROPOSED = "PROPOSED", "Proposée"
    GRANTED = "GRANTED", "Octroyée"
    PAID = "PAID", "Versée"


class CashflowStatus(models.TextChoices):
    """Escompte du bon a payer : simple orientation vers Cash-Flow Direct (aucun produit financier ici)."""

    NOT_REQUESTED = "NOT_REQUESTED", "Non demandé"
    ELIGIBLE = "ELIGIBLE", "Éligible"
    REFERRED = "REFERRED", "Orienté vers Cash-Flow Direct"


class PackageStatus(models.TextChoices):
    NOT_STARTED = "NOT_STARTED", "À engager"
    IN_PROGRESS = "IN_PROGRESS", "En cours"
    GRANTED = "GRANTED", "Accordé"
    NOT_APPLICABLE = "NOT_APPLICABLE", "Sans objet"


class CoResearchConfig(models.Model):
    """
    Parametres du guichet (ligne unique, pk=1). Bornes de la bourse de R&D : 2 500 a 10 000 USD selon
    la note de presentation (Fonds ICL-ASBL), A CONFIRMER par la direction (`bourse_bounds_confirmed`).
    """

    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    bourse_min_usd = models.DecimalField(max_digits=12, decimal_places=2, default=2500)
    bourse_max_usd = models.DecimalField(max_digits=12, decimal_places=2, default=10000)
    bourse_bounds_confirmed = models.BooleanField(default=False)
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "coresearch_config"


class Binome(models.Model):
    """Binome d'innovation : detenteur de technologie + jeune chercheur ou diplome congolais."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=40, unique=True)
    # Technologie appariee et verrou d'origine (etape 1) ; detaches si supprimes (historique conserve).
    technology = models.ForeignKey(Technology, null=True, blank=True, on_delete=models.SET_NULL, related_name="binomes")
    problem = models.ForeignKey("problems.Problem", null=True, blank=True, on_delete=models.SET_NULL, related_name="binomes")
    holder = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="binomes_as_holder")
    candidate = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="binomes_as_candidate")
    step = models.CharField(max_length=16, choices=BinomeStep.choices, default=BinomeStep.MATCHING)
    status = models.CharField(max_length=12, choices=BinomeStatus.choices, default=BinomeStatus.ACTIVE)
    selection_note = models.TextField(blank=True, default="")
    # Engagement de confidentialite du membre congolais (prealable a toute information sur la technologie).
    candidate_confidentiality_at = models.DateTimeField(null=True, blank=True)
    candidate_confidentiality_name = models.CharField(max_length=200, null=True, blank=True)
    # Dates des etapes.
    matched_at = models.DateTimeField(null=True, blank=True)
    immersion_started_at = models.DateTimeField(null=True, blank=True)
    pme_step_at = models.DateTimeField(null=True, blank=True)
    subcontracting_step_at = models.DateTimeField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    # Etape 3 : immersion (bootcamp) et memoire d'entreprise applique, redige en commun.
    immersion_location = models.CharField(max_length=150, blank=True, default="")
    immersion_start_date = models.DateField(null=True, blank=True)
    immersion_end_date = models.DateField(null=True, blank=True)
    memoir_title = models.CharField(max_length=300, blank=True, default="")
    memoir_status = models.CharField(max_length=12, choices=MemoirStatus.choices, default=MemoirStatus.NOT_STARTED)
    # Architecture de conformite : capital et gouvernance de la future MPME (en pourcentage).
    candidate_share = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    local_coowner = models.CharField(max_length=12, choices=LocalCoOwner.choices, default=LocalCoOwner.NONE)
    local_coowner_share = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    foreign_share = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    management = models.CharField(max_length=32, choices=BinomeManagement.choices, null=True, blank=True)
    contribution_type = models.CharField(max_length=24, choices=TechContribution.choices, null=True, blank=True)
    contribution_value_usd = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    contribution_description = models.TextField(blank=True, default="")
    capital_validated_at = models.DateTimeField(null=True, blank=True)
    # Plan de compagnonnage technique (12 a 24 mois) ; jalons dans `BinomeMilestone`.
    plan_duration_months = models.PositiveSmallIntegerField(null=True, blank=True)
    plan_start_date = models.DateField(null=True, blank=True)
    plan_objectives = models.TextField(blank=True, default="")
    # Etape 4 : MPME immatriculee.
    pme_name = models.CharField(max_length=200, blank=True, default="")
    pme_legal_form = models.CharField(max_length=60, blank=True, default="")
    pme_rccm = models.CharField(max_length=80, blank=True, default="")
    pme_nif = models.CharField(max_length=80, blank=True, default="")
    pme_arsp = models.CharField(max_length=80, blank=True, default="")
    pme_registered_on = models.DateField(null=True, blank=True)
    # Bourse de R&D (bornes : CoResearchConfig) — subvention simplement enregistree.
    grant_status = models.CharField(max_length=12, choices=GrantStatus.choices, default=GrantStatus.NONE)
    grant_amount_usd = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    grant_reference = models.CharField(max_length=120, blank=True, default="")
    grant_decided_on = models.DateField(null=True, blank=True)
    grant_paid_on = models.DateField(null=True, blank=True)
    # Etape 5 : contrat de sous-traitance (enregistrement seul).
    contract_principal = models.CharField(max_length=200, blank=True, default="")
    contract_reference = models.CharField(max_length=120, blank=True, default="")
    contract_object = models.TextField(blank=True, default="")
    contract_signed_on = models.DateField(null=True, blank=True)
    contract_amount_usd = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    cashflow_status = models.CharField(max_length=16, choices=CashflowStatus.choices, default=CashflowStatus.NOT_REQUESTED)
    # « Welcoming Package » : {MOBILITY|VISA|FINANCING: {status, note, updated_at}}.
    welcome_package = models.JSONField(default=dict, blank=True)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "coresearch_binomes"
        indexes = [models.Index(fields=["status", "step"]), models.Index(fields=["holder"]), models.Index(fields=["candidate"])]
        constraints = [
            # Un membre congolais ne mene qu'un binome a la fois.
            models.UniqueConstraint(
                fields=["candidate"], condition=models.Q(status="ACTIVE"), name="uniq_active_binome_per_candidate"
            ),
            # Regle des 51 / 49 (Loi n° 26/018), verifiee aussi par la base : part etrangere de 49 % au plus,
            # part congolaise (membre + copropriete eventuelle) de 51 % au moins, total de 100 %.
            models.CheckConstraint(
                condition=models.Q(foreign_share__isnull=True) | models.Q(foreign_share__gte=0, foreign_share__lte=49),
                name="binome_foreign_share_max_49",
            ),
            models.CheckConstraint(
                condition=models.Q(candidate_share__isnull=True)
                | models.Q(candidate_share__gt=0, candidate_share__gte=51 - models.F("local_coowner_share")),
                name="binome_congolese_share_min_51",
            ),
            models.CheckConstraint(
                condition=models.Q(candidate_share__isnull=True)
                | models.Q(foreign_share__isnull=True)
                | models.Q(foreign_share=100 - models.F("candidate_share") - models.F("local_coowner_share")),
                name="binome_capital_total_100",
            ),
        ]


class BinomeMilestone(models.Model):
    """Jalon du plan de compagnonnage technique."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    binome = models.ForeignKey(Binome, on_delete=models.CASCADE, related_name="milestones")
    title = models.CharField(max_length=220)
    description = models.TextField(blank=True, default="")
    month = models.PositiveSmallIntegerField(help_text="Mois du plan (1 à la durée du plan).")
    status = models.CharField(max_length=12, choices=MilestoneStatus.choices, default=MilestoneStatus.PLANNED)
    completed_on = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "coresearch_milestones"
        ordering = ["month", "created_at"]


class BinomeEvent(models.Model):
    """Historique du binome, en ajout seul (declencheur de la base), visible des deux membres."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    binome = models.ForeignKey(Binome, on_delete=models.PROTECT, related_name="events")
    actor = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    kind = models.CharField(max_length=40)
    step = models.CharField(max_length=16, choices=BinomeStep.choices)
    message = models.TextField()
    payload = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "coresearch_events"
        ordering = ["created_at"]
