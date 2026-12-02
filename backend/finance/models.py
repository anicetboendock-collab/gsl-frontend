"""
Transparence financiere de l'Incubateur (dossier v3.1, Partie E ; Protocole PTF-GCL-2026).

La plateforme ne tient pas la comptabilite : celle-ci reste dans le logiciel comptable retenu par
la direction (solution locale d'Achile), joint par `finance.accounting`. Elle porte en revanche :

- les referentiels (E1) : partenaires, conventions et leur fiche de parametrage (seuils, niveau
  d'acces), dispositifs, projets, natures de depense, comptes de tresorerie ;
- le budget (E2) : lignes par convention, versions successives conservees, reaffectations ;
- les recettes (E3) et le circuit de la depense (E4) : engagement, validation, paiement ;
- le journal financier chaine (E11).

Montants : toujours dans la devise d'origine (USD ou CDF) avec, conserves avec l'operation, le
taux indicatif BCC du jour (`tco_exchange_rates`), la contre-valeur USD, la contre-valeur CDF et le
montant dans la devise de la convention, arrondis au centime une fois pour toutes a la saisie :
tous les totaux sont des sommes de ces montants enregistres et concordent donc au centime.

Ajout seul (declencheurs PostgreSQL, migration 0002) : une operation validee ne se modifie
jamais ; une erreur se corrige par une contre-passation (nouvelle ligne de signe oppose).
Conservation : au moins dix ans (Partie E §4) ; aucune tache de purge, `on_delete=PROTECT`.
"""

import uuid
from decimal import Decimal

from django.db import models
from django.db.models import Q

# --- Enumerations -------------------------------------------------------------------------------------------


class Currency(models.TextChoices):
    USD = "USD", "Dollar américain"
    CDF = "CDF", "Franc congolais"


class PartnerKind(models.TextChoices):
    ENTREPRISE = "ENTREPRISE", "Entreprise"
    INSTITUTION = "INSTITUTION", "Institution"
    FONDATION = "FONDATION", "Fondation"
    FONDS_PROPRES = "FONDS_PROPRES", "Fonds propres de l'Incubateur"


class ConventionStatus(models.TextChoices):
    ACTIVE = "ACTIVE", "En cours"
    CLOSED = "CLOSED", "Clôturée"


class AccessLevel(models.IntegerChoices):
    SYNTHESE = 1, "Niveau 1 : Synthèse"
    DETAIL = 2, "Niveau 2 : Détail budgétaire"
    OPERATIONS = 3, "Niveau 3 : Opérations et pièces"


class DispositifCode(models.TextChoices):
    MEMOIRE_PROJET = "MEMOIRE_PROJET", "Mémoire-projet d'entreprise"
    PARCOURS_PME = "PARCOURS_PME", "Parcours MPME"
    TRANSVERSAL = "TRANSVERSAL", "Fonctionnement et frais de gestion"


class ProjectKind(models.TextChoices):
    RESEARCH = "RESEARCH", "Projet de recherche"
    PME = "PME", "MPME accompagnée"
    COHORT = "COHORT", "Cohorte"
    TRANSVERSAL = "TRANSVERSAL", "Activité transversale"


class AccountKind(models.TextChoices):
    BANK = "BANK", "Compte bancaire"
    MOBILE_MONEY = "MOBILE_MONEY", "Compte Mobile Money"
    CASH = "CASH", "Caisse"


class BudgetVersionStatus(models.TextChoices):
    DRAFT = "DRAFT", "Projet"
    ACTIVE = "ACTIVE", "En vigueur"
    SUPERSEDED = "SUPERSEDED", "Remplacée"
    ABANDONED = "ABANDONED", "Abandonnée"


class ReallocationStatus(models.TextChoices):
    PENDING_PARTNER = "PENDING_PARTNER", "En attente de l'accord du partenaire"
    APPLIED = "APPLIED", "Appliquée"
    REJECTED = "REJECTED", "Refusée"


class ReceiptOrigin(models.TextChoices):
    MANUAL = "MANUAL", "Saisie manuelle"
    STATEMENT = "STATEMENT", "Relevé importé"


class ExpenseStatus(models.TextChoices):
    ENGAGEE = "ENGAGEE", "Engagée"
    A_CONTRESIGNER = "A_CONTRESIGNER", "En attente de la seconde signature"
    VALIDEE = "VALIDEE", "Validée"
    PAYEE = "PAYEE", "Payée"
    REJETEE = "REJETEE", "Rejetée"
    CONTREPASSEE = "CONTREPASSEE", "Contre-passée"


# Depenses qui consomment le budget de leur ligne (controle de disponibilite).
CONSUMING_STATUSES = (ExpenseStatus.ENGAGEE, ExpenseStatus.A_CONTRESIGNER, ExpenseStatus.VALIDEE, ExpenseStatus.PAYEE)
# Depenses validees : seules visibles du partenaire (« engagees » au sens du protocole, article 8).
VALIDATED_STATUSES = (ExpenseStatus.VALIDEE, ExpenseStatus.PAYEE)
PENDING_STATUSES = (ExpenseStatus.ENGAGEE, ExpenseStatus.A_CONTRESIGNER)


class PaymentMeans(models.TextChoices):
    VIREMENT = "VIREMENT", "Virement bancaire"
    MOBILE_MONEY = "MOBILE_MONEY", "Mobile Money tracé"
    CHEQUE = "CHEQUE", "Chèque"
    ESPECES = "ESPECES", "Espèces"


class ExpenseDocumentKind(models.TextChoices):
    FACTURE = "FACTURE", "Facture"
    CONTRAT = "CONTRAT", "Contrat"
    ETAT_PAIEMENT = "ETAT_PAIEMENT", "État de paiement signé"
    MISE_EN_CONCURRENCE = "MISE_EN_CONCURRENCE", "Preuve de mise en concurrence"
    PREUVE_PAIEMENT = "PREUVE_PAIEMENT", "Preuve de paiement"
    AUTRE = "AUTRE", "Autre pièce"


# Pieces justificatives au sens de l'article 6 du protocole (facture, contrat, etat de paiement signe).
SUPPORTING_KINDS = (ExpenseDocumentKind.FACTURE, ExpenseDocumentKind.CONTRAT, ExpenseDocumentKind.ETAT_PAIEMENT)


class SignatureStep(models.TextChoices):
    VALIDATION = "VALIDATION", "Validation"
    SECOND_SIGNATURE = "SECOND_SIGNATURE", "Seconde signature (direction)"


class SignatureDecision(models.TextChoices):
    APPROVE = "APPROVE", "Approuvée"
    REJECT = "REJECT", "Rejetée"


class PaymentKind(models.TextChoices):
    VERSEMENT = "VERSEMENT", "Paiement"
    CONTREPASSATION = "CONTREPASSATION", "Contre-passation"


class EntryDirection(models.TextChoices):
    ENCAISSEMENT = "ENCAISSEMENT", "Encaissement"
    DECAISSEMENT = "DECAISSEMENT", "Décaissement"
    AUTRE = "AUTRE", "Autre écriture"


class SyncStatus(models.TextChoices):
    RUNNING = "RUNNING", "En cours"
    SUCCESS = "SUCCESS", "Réussie"
    PARTIAL = "PARTIAL", "Partielle"
    FAILED = "FAILED", "En échec"


class ConcordanceStatus(models.TextChoices):
    CONCORDANT = "CONCORDANT", "Concordant"
    ECART = "ECART", "Écart détecté"
    INDISPONIBLE = "INDISPONIBLE", "Logiciel comptable indisponible"


class PushStatus(models.TextChoices):
    SENT = "SENT", "Transmise"
    QUEUED = "QUEUED", "En file (échange de fichiers)"
    FAILED = "FAILED", "En échec"


# --- Referentiels (E1) --------------------------------------------------------------------------------------


class Partner(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=200, unique=True)
    kind = models.CharField(max_length=16, choices=PartnerKind.choices, default=PartnerKind.ENTREPRISE)
    # Article 12 du protocole : nom et montant publies seulement avec l'accord ecrit du partenaire.
    publish_name_amount = models.BooleanField(default=False)
    # Jeu d'essai fictif (Partie E, note pour l'integration web) : toujours marque « EXEMPLE ».
    is_example = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "finance_partners"
        ordering = ["name"]


class PartnerMember(models.Model):
    """Utilisateur autorise dans l'espace partenaire (fiche de parametrage) ; revocation immediate."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    partner = models.ForeignKey(Partner, on_delete=models.PROTECT, related_name="members")
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="finance_partner_memberships")
    function = models.CharField(max_length=120, blank=True, default="")
    granted_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    granted_at = models.DateTimeField(auto_now_add=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "finance_partner_members"
        constraints = [models.UniqueConstraint(fields=["user"], condition=Q(revoked_at__isnull=True), name="uniq_active_partner_member")]


class Dispositif(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=24, choices=DispositifCode.choices, unique=True)
    name = models.CharField(max_length=120)

    class Meta:
        db_table = "finance_dispositifs"
        ordering = ["code"]


class ExpenseNature(models.Model):
    """Axe « nature » de la codification analytique (article 5 du protocole)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=24, unique=True)
    label = models.CharField(max_length=120)
    # Remunerations individuelles (bourse, indemnite, personnel) : toujours agregees pour le partenaire.
    aggregated_for_partner = models.BooleanField(default=False)
    syscohada_account = models.CharField(max_length=12, blank=True, default="")
    order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "finance_natures"
        ordering = ["order", "code"]


class TreasuryAccount(models.Model):
    """Compte bancaire, Mobile Money ou caisse ; le numero complet n'est jamais stocke en clair."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=24, unique=True)
    name = models.CharField(max_length=160)
    kind = models.CharField(max_length=16, choices=AccountKind.choices)
    institution = models.CharField(max_length=120, blank=True, default="")
    number_masked = models.CharField(max_length=40, blank=True, default="")
    currency = models.CharField(max_length=3, choices=Currency.choices, default=Currency.USD)
    # Compte de tresorerie SYSCOHADA (classe 5 : 521 banques, 57 caisse...), cle de rapprochement des ecritures.
    syscohada_account = models.CharField(max_length=12, blank=True, default="")
    is_example = models.BooleanField(default=False)
    active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "finance_accounts"
        ordering = ["code"]


class Convention(models.Model):
    """Convention de partenariat et sa fiche de parametrage (annexe du protocole PTF-GCL-2026)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    partner = models.ForeignKey(Partner, on_delete=models.PROTECT, related_name="conventions")
    reference = models.CharField(max_length=60, unique=True)
    title = models.CharField(max_length=240)
    # Axe « source » de la codification analytique (rattachement des ecritures du logiciel comptable).
    analytic_code = models.CharField(max_length=24, unique=True)
    signed_on = models.DateField(null=True, blank=True)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    total_amount = models.DecimalField(max_digits=16, decimal_places=2)
    currency = models.CharField(max_length=3, choices=Currency.choices, default=Currency.USD)
    access_level = models.PositiveSmallIntegerField(choices=AccessLevel.choices, default=AccessLevel.SYNTHESE)
    dispositifs = models.ManyToManyField(Dispositif, related_name="conventions", blank=True)
    dedicated_account = models.ForeignKey(TreasuryAccount, null=True, blank=True, on_delete=models.PROTECT, related_name="conventions")
    # Seuils (USD, contre-valeur au taux BCC du jour) ; `thresholds_provisional` tant que la direction ne les a pas fournis.
    double_signature_threshold_usd = models.DecimalField(max_digits=14, decimal_places=2)
    competition_threshold_usd = models.DecimalField(max_digits=14, decimal_places=2)
    cash_ceiling_usd = models.DecimalField(max_digits=14, decimal_places=2)
    alert_threshold_pct = models.DecimalField(max_digits=5, decimal_places=2)
    reallocation_threshold_pct = models.DecimalField(max_digits=5, decimal_places=2)
    management_fee_rate_pct = models.DecimalField(max_digits=5, decimal_places=2)
    thresholds_provisional = models.BooleanField(default=True)
    committee_frequency = models.CharField(max_length=80, blank=True, default="Trimestrielle")
    financial_contact = models.CharField(max_length=160, blank=True, default="")
    status = models.CharField(max_length=12, choices=ConventionStatus.choices, default=ConventionStatus.ACTIVE)
    is_example = models.BooleanField(default=False)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "finance_conventions"
        ordering = ["reference"]


class ConventionInstalment(models.Model):
    """Echeancier des versements du partenaire (etat de la mobilisation des fonds)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    convention = models.ForeignKey(Convention, on_delete=models.PROTECT, related_name="instalments")
    due_date = models.DateField()
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    label = models.CharField(max_length=160, blank=True, default="")

    class Meta:
        db_table = "finance_instalments"
        ordering = ["due_date"]


class FinanceProject(models.Model):
    """Projet de l'axe « dispositif et projet » : projet de recherche, MPME, cohorte ou activite transversale."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=240)
    dispositif = models.ForeignKey(Dispositif, on_delete=models.PROTECT, related_name="projects")
    kind = models.CharField(max_length=16, choices=ProjectKind.choices, default=ProjectKind.RESEARCH)
    guichet = models.ForeignKey("guichets.Guichet", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    active = models.BooleanField(default=True)
    is_example = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "finance_projects"
        ordering = ["code"]


class ProjectAssignment(models.Model):
    """Affectation d'un chef de projet a SON projet (droits par projet) ; revocation immediate."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.ForeignKey(FinanceProject, on_delete=models.PROTECT, related_name="assignments")
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="finance_project_assignments")
    assigned_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    assigned_at = models.DateTimeField(auto_now_add=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "finance_project_assignments"
        constraints = [
            models.UniqueConstraint(fields=["project", "user"], condition=Q(revoked_at__isnull=True), name="uniq_active_project_assignment")
        ]


class AuditorAccess(models.Model):
    """Fenetre d'acces de l'auditeur (Partie E §2 : « pendant une periode limitee »)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="finance_auditor_accesses")
    valid_from = models.DateTimeField()
    valid_until = models.DateTimeField()
    note = models.CharField(max_length=300, blank=True, default="")
    granted_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    granted_at = models.DateTimeField(auto_now_add=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "finance_auditor_accesses"
        ordering = ["-valid_until"]


# --- Budget (E2) --------------------------------------------------------------------------------------------


class BudgetLine(models.Model):
    """Ligne du budget valide avec le partenaire ; son montant est porte par chaque version (ajout seul)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    convention = models.ForeignKey(Convention, on_delete=models.PROTECT, related_name="budget_lines")
    code = models.CharField(max_length=24)
    label = models.CharField(max_length=200)
    # Grande rubrique (niveau 1 du partenaire).
    rubrique = models.CharField(max_length=120)
    dispositif = models.ForeignKey(Dispositif, on_delete=models.PROTECT, related_name="budget_lines")
    project = models.ForeignKey(FinanceProject, null=True, blank=True, on_delete=models.PROTECT, related_name="budget_lines")
    nature = models.ForeignKey(ExpenseNature, null=True, blank=True, on_delete=models.PROTECT, related_name="budget_lines")
    syscohada_account = models.CharField(max_length=12, blank=True, default="")
    order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "finance_budget_lines"
        ordering = ["convention", "order", "code"]
        constraints = [models.UniqueConstraint(fields=["convention", "code"], name="uniq_budget_line_code")]


class BudgetVersion(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    convention = models.ForeignKey(Convention, on_delete=models.PROTECT, related_name="budget_versions")
    number = models.PositiveIntegerField()
    status = models.CharField(max_length=12, choices=BudgetVersionStatus.choices, default=BudgetVersionStatus.DRAFT)
    reason = models.TextField(blank=True, default="")
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    activated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    activated_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "finance_budget_versions"
        ordering = ["convention", "-number"]
        constraints = [
            models.UniqueConstraint(fields=["convention", "number"], name="uniq_budget_version_number"),
            models.UniqueConstraint(fields=["convention"], condition=Q(status="ACTIVE"), name="uniq_active_budget_version"),
        ]


class BudgetAmount(models.Model):
    """Montant d'une ligne dans une version (devise de la convention). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    version = models.ForeignKey(BudgetVersion, on_delete=models.PROTECT, related_name="amounts")
    line = models.ForeignKey(BudgetLine, on_delete=models.PROTECT, related_name="amounts")
    amount = models.DecimalField(max_digits=16, decimal_places=2)

    class Meta:
        db_table = "finance_budget_amounts"
        constraints = [models.UniqueConstraint(fields=["version", "line"], name="uniq_budget_amount")]


class Reallocation(models.Model):
    """Reaffectation entre lignes ; au-dela du seuil, l'accord du partenaire est enregistre avant prise d'effet."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    convention = models.ForeignKey(Convention, on_delete=models.PROTECT, related_name="reallocations")
    from_line = models.ForeignKey(BudgetLine, on_delete=models.PROTECT, related_name="+")
    to_line = models.ForeignKey(BudgetLine, on_delete=models.PROTECT, related_name="+")
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    reason = models.TextField()
    requires_partner_agreement = models.BooleanField(default=False)
    status = models.CharField(max_length=16, choices=ReallocationStatus.choices)
    requested_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    requested_at = models.DateTimeField(auto_now_add=True)
    partner_agreement_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    partner_agreement_document = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    partner_agreement_note = models.TextField(blank=True, default="")
    partner_agreement_at = models.DateTimeField(null=True, blank=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    resulting_version = models.ForeignKey(BudgetVersion, null=True, blank=True, on_delete=models.PROTECT, related_name="+")

    class Meta:
        db_table = "finance_reallocations"
        ordering = ["-requested_at"]


# --- Recettes (E3) ------------------------------------------------------------------------------------------


class RateFields(models.Model):
    """Taux indicatif BCC du jour conserve avec l'operation, et contre-valeurs arrondies au centime."""

    amount = models.DecimalField(max_digits=16, decimal_places=2)
    currency = models.CharField(max_length=3, choices=Currency.choices)
    # Copie du taux (CDF pour 1 USD) : l'operation reste lisible meme si le referentiel evolue.
    rate_id = models.UUIDField(null=True, blank=True)
    rate_value = models.DecimalField(max_digits=18, decimal_places=6)
    rate_date = models.DateField()
    amount_usd = models.DecimalField(max_digits=16, decimal_places=2)
    amount_cdf = models.DecimalField(max_digits=20, decimal_places=2)
    amount_convention = models.DecimalField(max_digits=20, decimal_places=2)

    class Meta:
        abstract = True


class Receipt(RateFields):
    """Versement recu (montant positif) ou contre-passation (montant negatif). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=24, unique=True)
    convention = models.ForeignKey(Convention, on_delete=models.PROTECT, related_name="receipts")
    account = models.ForeignKey(TreasuryAccount, on_delete=models.PROTECT, related_name="receipts")
    received_on = models.DateField()
    label = models.CharField(max_length=240)
    payer_reference = models.CharField(max_length=120, blank=True, default="")
    proof = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    origin = models.CharField(max_length=12, choices=ReceiptOrigin.choices, default=ReceiptOrigin.MANUAL)
    statement_line = models.OneToOneField("StatementLine", null=True, blank=True, on_delete=models.PROTECT, related_name="receipt")
    reverses = models.OneToOneField("self", null=True, blank=True, on_delete=models.PROTECT, related_name="reversal")
    reason = models.TextField(blank=True, default="")
    recorded_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    is_example = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "finance_receipts"
        ordering = ["-received_on", "-created_at"]
        indexes = [models.Index(fields=["convention", "received_on"])]


class StatementImport(models.Model):
    """Releve bancaire ou Mobile Money importe (CSV ou Excel). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    account = models.ForeignKey(TreasuryAccount, on_delete=models.PROTECT, related_name="statements")
    # Fichier d'origine chiffre au repos (conserve dix ans) ; CSV et Excel ne passent pas par `documents`.
    original_name = models.CharField(max_length=255)
    storage_key = models.CharField(max_length=500)
    file_sha256 = models.CharField(max_length=64)
    row_count = models.PositiveIntegerField(default=0)
    imported_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    imported_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "finance_statement_imports"
        ordering = ["-imported_at"]
        constraints = [models.UniqueConstraint(fields=["account", "file_sha256"], name="uniq_statement_file_per_account")]


class StatementLine(models.Model):
    """Ligne d'un releve : un credit est affecte a une convention (cree une recette). Base du rapprochement (E5)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    statement = models.ForeignKey(StatementImport, on_delete=models.PROTECT, related_name="lines")
    account = models.ForeignKey(TreasuryAccount, on_delete=models.PROTECT, related_name="statement_lines")
    line_date = models.DateField()
    label = models.CharField(max_length=240)
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    currency = models.CharField(max_length=3, choices=Currency.choices)
    reference = models.CharField(max_length=120, blank=True, default="")
    row_number = models.PositiveIntegerField()

    class Meta:
        db_table = "finance_statement_lines"
        ordering = ["line_date", "row_number"]


# --- Circuit de la depense (E4) -----------------------------------------------------------------------------


class Expense(RateFields):
    """
    Depense (ou demande de paiement venant d'un autre module : `origin`, `origin_id`).
    Engagement -> validation (-> seconde signature au-dela du seuil) -> paiement. Une fois sortie de
    l'etat ENGAGEE, ses colonnes financieres sont figees par la base (migration 0002).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=24, unique=True)
    convention = models.ForeignKey(Convention, on_delete=models.PROTECT, related_name="expenses")
    budget_line = models.ForeignKey(BudgetLine, on_delete=models.PROTECT, related_name="expenses")
    project = models.ForeignKey(FinanceProject, null=True, blank=True, on_delete=models.PROTECT, related_name="expenses")
    nature = models.ForeignKey(ExpenseNature, on_delete=models.PROTECT, related_name="expenses")
    label = models.CharField(max_length=240)
    # Fournisseur ou beneficiaire : jamais montre au partenaire.
    beneficiary_label = models.CharField(max_length=200, blank=True, default="")
    beneficiary_user = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    payment_means = models.CharField(max_length=16, choices=PaymentMeans.choices, default=PaymentMeans.VIREMENT)
    competition_offers = models.PositiveSmallIntegerField(null=True, blank=True)
    origin = models.CharField(max_length=60, blank=True, default="")
    origin_id = models.UUIDField(null=True, blank=True)
    project_ref = models.CharField(max_length=80, blank=True, default="")
    status = models.CharField(max_length=16, choices=ExpenseStatus.choices, default=ExpenseStatus.ENGAGEE)
    committed_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    committed_at = models.DateTimeField(auto_now_add=True)
    rejection_reason = models.TextField(blank=True, default="")
    is_example = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "finance_expenses"
        ordering = ["-committed_at"]
        indexes = [models.Index(fields=["convention", "status"]), models.Index(fields=["budget_line", "status"])]
        constraints = [models.UniqueConstraint(fields=["origin", "origin_id"], condition=Q(origin_id__isnull=False), name="uniq_expense_origin")]


# Contrat avec les autres modules (suivi des boursiers) : une demande de paiement EST une depense.
PaymentRequest = Expense


class ExpenseSignature(models.Model):
    """Validation, rejet ou seconde signature, avec la declaration de conflit d'interets. Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    expense = models.ForeignKey(Expense, on_delete=models.PROTECT, related_name="signatures")
    step = models.CharField(max_length=20, choices=SignatureStep.choices)
    decision = models.CharField(max_length=8, choices=SignatureDecision.choices)
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    roles = models.JSONField(default=list)
    # Declaration a chaque validation : « je n'ai aucun interet dans cette depense ».
    no_conflict_declared = models.BooleanField()
    conflict_statement = models.TextField(blank=True, default="")
    comment = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "finance_expense_signatures"
        ordering = ["created_at"]


class ExpenseDocument(models.Model):
    """Piece rattachee (PDF ou image) avec son empreinte SHA-256. Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    expense = models.ForeignKey(Expense, on_delete=models.PROTECT, related_name="documents")
    document = models.ForeignKey("documents.Document", on_delete=models.PROTECT, related_name="+")
    kind = models.CharField(max_length=24, choices=ExpenseDocumentKind.choices)
    sha256 = models.CharField(max_length=64)
    mime_type = models.CharField(max_length=120)
    original_name = models.CharField(max_length=255)
    attached_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    attached_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "finance_expense_documents"
        ordering = ["attached_at"]


class ExpensePayment(models.Model):
    """Paiement (positif) ou contre-passation (negatif, `reverses`). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    expense = models.ForeignKey(Expense, on_delete=models.PROTECT, related_name="payments")
    kind = models.CharField(max_length=16, choices=PaymentKind.choices, default=PaymentKind.VERSEMENT)
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    currency = models.CharField(max_length=3, choices=Currency.choices)
    amount_usd = models.DecimalField(max_digits=16, decimal_places=2)
    amount_cdf = models.DecimalField(max_digits=20, decimal_places=2)
    amount_convention = models.DecimalField(max_digits=20, decimal_places=2)
    paid_on = models.DateField()
    means = models.CharField(max_length=16, choices=PaymentMeans.choices)
    account = models.ForeignKey(TreasuryAccount, on_delete=models.PROTECT, related_name="payments")
    reference = models.CharField(max_length=120, blank=True, default="")
    reverses = models.OneToOneField("self", null=True, blank=True, on_delete=models.PROTECT, related_name="reversal")
    reason = models.TextField(blank=True, default="")
    paid_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "finance_expense_payments"
        ordering = ["created_at"]


class PaymentRoute(models.Model):
    """
    Routage des demandes de paiement venant d'un module (ex. `followup`) vers une ligne budgetaire :
    d'abord la regle propre au projet (`project_ref`), sinon la regle par defaut du module (vide).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    origin = models.CharField(max_length=60)
    project_ref = models.CharField(max_length=80, blank=True, default="")
    budget_line = models.ForeignKey(BudgetLine, on_delete=models.PROTECT, related_name="routes")
    nature = models.ForeignKey(ExpenseNature, on_delete=models.PROTECT, related_name="+")
    active = models.BooleanField(default=True)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "finance_payment_routes"
        constraints = [models.UniqueConstraint(fields=["origin", "project_ref"], condition=Q(active=True), name="uniq_active_payment_route")]


class Counter(models.Model):
    """Numerotation continue des references (DEP-2026-0001, REC-2026-0001)."""

    key = models.CharField(max_length=24, primary_key=True)
    value = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "finance_counters"


# --- Integration du logiciel comptable ----------------------------------------------------------------------


class ConnectorState(models.Model):
    """Etat de synchronisation d'un connecteur : curseur et derniere synchronisation (affichee partout)."""

    connector = models.CharField(max_length=24, primary_key=True)
    cursor = models.CharField(max_length=200, blank=True, default="")
    last_run_at = models.DateTimeField(null=True, blank=True)
    last_success_at = models.DateTimeField(null=True, blank=True)
    last_status = models.CharField(max_length=12, choices=SyncStatus.choices, blank=True, default="")
    last_error = models.TextField(blank=True, default="")

    class Meta:
        db_table = "finance_connector_states"


class SyncRun(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    connector = models.CharField(max_length=24)
    trigger = models.CharField(max_length=12, default="SCHEDULED")
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=12, choices=SyncStatus.choices, default=SyncStatus.RUNNING)
    cursor_before = models.CharField(max_length=200, blank=True, default="")
    cursor_after = models.CharField(max_length=200, blank=True, default="")
    pulled = models.PositiveIntegerField(default=0)
    pushed = models.PositiveIntegerField(default=0)
    errors = models.JSONField(default=list, blank=True)
    triggered_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")

    class Meta:
        db_table = "finance_sync_runs"
        ordering = ["-started_at"]


class AccountingEntry(models.Model):
    """
    Ecriture lue dans le logiciel comptable. `platform_ref` renseigne : echo d'une operation de la
    plateforme (rapprochee, jamais comptee deux fois) ; vide : ecriture saisie dans le logiciel. Ajout seul.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    connector = models.CharField(max_length=24)
    external_id = models.CharField(max_length=80)
    entry_date = models.DateField()
    journal_code = models.CharField(max_length=12, blank=True, default="")
    account_code = models.CharField(max_length=12)
    counterpart_account_code = models.CharField(max_length=12, blank=True, default="")
    label = models.CharField(max_length=240)
    direction = models.CharField(max_length=14, choices=EntryDirection.choices)
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    currency = models.CharField(max_length=3, choices=Currency.choices)
    rate_value = models.DecimalField(max_digits=18, decimal_places=6, null=True, blank=True)
    amount_convention = models.DecimalField(max_digits=20, decimal_places=2, null=True, blank=True)
    amount_usd = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    amount_cdf = models.DecimalField(max_digits=20, decimal_places=2, null=True, blank=True)
    # Les quatre axes analytiques tels que transmis, puis resolus.
    source_code = models.CharField(max_length=24, blank=True, default="")
    project_code = models.CharField(max_length=32, blank=True, default="")
    budget_line_code = models.CharField(max_length=24, blank=True, default="")
    nature_code = models.CharField(max_length=24, blank=True, default="")
    piece_reference = models.CharField(max_length=120, blank=True, default="")
    status_label = models.CharField(max_length=40, blank=True, default="")
    platform_ref = models.CharField(max_length=24, blank=True, default="")
    convention = models.ForeignKey(Convention, null=True, blank=True, on_delete=models.PROTECT, related_name="accounting_entries")
    budget_line = models.ForeignKey(BudgetLine, null=True, blank=True, on_delete=models.PROTECT, related_name="accounting_entries")
    project = models.ForeignKey(FinanceProject, null=True, blank=True, on_delete=models.PROTECT, related_name="accounting_entries")
    nature = models.ForeignKey(ExpenseNature, null=True, blank=True, on_delete=models.PROTECT, related_name="accounting_entries")
    sync_run = models.ForeignKey(SyncRun, null=True, blank=True, on_delete=models.PROTECT, related_name="entries")
    raw = models.JSONField(default=dict, blank=True)
    is_example = models.BooleanField(default=False)
    imported_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "finance_accounting_entries"
        ordering = ["-entry_date", "external_id"]
        constraints = [models.UniqueConstraint(fields=["connector", "external_id"], name="uniq_accounting_entry")]
        indexes = [models.Index(fields=["convention", "direction"]), models.Index(fields=["platform_ref"])]


class AccountingPush(models.Model):
    """Transmission d'une operation validee de la plateforme au logiciel comptable (une ligne par tentative). Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    connector = models.CharField(max_length=24)
    object_type = models.CharField(max_length=24)
    object_id = models.UUIDField()
    reference = models.CharField(max_length=24)
    payload = models.JSONField(default=dict)
    status = models.CharField(max_length=8, choices=PushStatus.choices)
    external_id = models.CharField(max_length=80, blank=True, default="")
    error = models.TextField(blank=True, default="")
    attempted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "finance_accounting_pushes"
        ordering = ["-attempted_at"]
        indexes = [models.Index(fields=["connector", "object_type", "object_id"])]


class AccountingImportFile(models.Model):
    """Fichier d'ecritures importe (echange de fichiers) : une empreinte n'est jamais importee deux fois. Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    connector = models.CharField(max_length=24)
    sha256 = models.CharField(max_length=64)
    filename = models.CharField(max_length=255)
    storage_key = models.CharField(max_length=500, blank=True, default="")
    row_count = models.PositiveIntegerField(default=0)
    errors = models.JSONField(default=list, blank=True)
    imported_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    imported_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "finance_accounting_import_files"
        ordering = ["-imported_at"]
        constraints = [models.UniqueConstraint(fields=["connector", "sha256"], name="uniq_accounting_import_file")]


class ConcordanceReport(models.Model):
    """Rapport quotidien de concordance plateforme / logiciel comptable, par convention. Ajout seul."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    connector = models.CharField(max_length=24)
    report_date = models.DateField()
    run_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(max_length=14, choices=ConcordanceStatus.choices)
    lines = models.JSONField(default=list)
    max_gap = models.DecimalField(max_digits=20, decimal_places=2, default=Decimal("0"))
    message = models.TextField(blank=True, default="")
    triggered_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")

    class Meta:
        db_table = "finance_concordance_reports"
        ordering = ["-run_at"]


# --- Journal d'audit infalsifiable (E11) --------------------------------------------------------------------


class JournalEntry(models.Model):
    """
    Journal financier en ajout seul : `entry_hash = HMAC-SHA256(cle, prev_hash || forme canonique)`.
    Modifier ou supprimer une ligne casse la chaine a partir de ce point (verification par l'auditeur).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sequence = models.BigIntegerField(unique=True)
    created_at = models.DateTimeField()
    actor = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.DO_NOTHING, db_constraint=False, related_name="+")
    actor_roles = models.JSONField(default=list)
    action = models.CharField(max_length=60)
    object_type = models.CharField(max_length=40)
    object_id = models.CharField(max_length=36, blank=True, default="")
    convention_id = models.CharField(max_length=36, blank=True, default="")
    payload = models.JSONField(default=dict)
    prev_hash = models.CharField(max_length=64)
    entry_hash = models.CharField(max_length=64, unique=True)

    class Meta:
        db_table = "finance_journal"
        ordering = ["sequence"]
        indexes = [models.Index(fields=["object_type", "object_id"]), models.Index(fields=["convention_id"])]


class JournalVerification(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    verified_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    verified_at = models.DateTimeField(auto_now_add=True)
    intact = models.BooleanField()
    broken_at_sequence = models.BigIntegerField(null=True, blank=True)
    entries_count = models.PositiveIntegerField()

    class Meta:
        db_table = "finance_journal_verifications"
        ordering = ["-verified_at"]
