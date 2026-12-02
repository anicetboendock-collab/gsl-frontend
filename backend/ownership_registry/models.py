"""
Registre GCL de la propriete reelle des MPME (dossier v7.5, Partie F ; reglement GCL-RPR-2026-01, version 1.1).

Outil prive du Programme GCL : jamais presente comme un registre officiel ou un service de l'Etat.
Modele de donnees minimum de la section 13 du cahier des charges :

- `RegistryCompany` (entreprise), `Declaration` (versions), `SectorThreshold` (seuils_art22, historise) ;
- graphe de detention : `ChainEntity` (entite), `Person` (personne), `Holding` (detention) ;
- `OtherControl` (controle_autre), `RelatedFlow` (flux_lie), `EmployeeShareholder` / `Dividend` ;
- `Piece` (fichier chiffre, empreinte, controle ; pieces d'identite dans un espace et sous une cle distincts) ;
- `Signature` (declaration sur l'honneur et consentements), `ConsentLink` (lien a usage unique) ;
- `Instruction`, `SignalCheck`, `InfoRequest`, `Decision`, `Measure`, `Appeal` ;
- `Consultation` / `ConfidentialityEngagement`, `AuthorityTransmission` ;
- `JournalEntry` : journal en ajout seul, chaine (declencheur PostgreSQL, migration 0002).
"""

import uuid

from django.db import models

PCT = {"max_digits": 9, "decimal_places": 4}


def _uuid():
    return models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)


# --- Enumerations ------------------------------------------------------------------------------------------


class Nature(models.TextChoices):
    INITIALE = "INITIALE", "Déclaration initiale"
    MISE_A_JOUR = "MISE_A_JOUR", "Mise à jour (Art. 12)"
    RENOUVELLEMENT = "RENOUVELLEMENT", "Renouvellement de l'Attestation GCL"


class Status(models.TextChoices):
    """Cycle de vie (Partie F §5.1)."""

    BROUILLON = "BROUILLON", "Brouillon"
    DEPOSEE = "DEPOSEE", "Déposé"
    INCOMPLETE = "INCOMPLETE", "Incomplet"
    EN_INSTRUCTION = "EN_INSTRUCTION", "En instruction"
    EN_ATTENTE = "EN_ATTENTE", "En attente"
    PROPOSITION = "PROPOSITION", "Proposition de décision"
    DECISION_NOTIFIEE = "DECISION_NOTIFIEE", "Décision notifiée"
    EN_RECOURS = "EN_RECOURS", "En recours"


OPEN_STATUSES = (
    Status.BROUILLON,
    Status.DEPOSEE,
    Status.INCOMPLETE,
    Status.EN_INSTRUCTION,
    Status.EN_ATTENTE,
    Status.PROPOSITION,
    Status.EN_RECOURS,
)
EDITABLE_STATUSES = (Status.BROUILLON, Status.INCOMPLETE)


class Outcome(models.TextChoices):
    """Issues de la verification (reglement, Art. 17)."""

    VERIFIEE = "VERIFIEE", "Vérifiée"
    VERIFIEE_RESERVES = "VERIFIEE_RESERVES", "Vérifiée avec réserves"
    EN_ATTENTE = "EN_ATTENTE", "En attente"
    NON_VERIFIEE = "NON_VERIFIEE", "Non vérifiée"
    REJETEE = "REJETEE", "Rejetée"


PROPOSABLE_OUTCOMES = (Outcome.VERIFIEE, Outcome.VERIFIEE_RESERVES, Outcome.NON_VERIFIEE, Outcome.REJETEE)
ATTESTATION_OUTCOMES = (Outcome.VERIFIEE, Outcome.VERIFIEE_RESERVES)


class InterestKind(models.TextChoices):
    CAPITAL = "CAPITAL", "Capital"
    VOTES = "VOTES", "Droits de vote"
    CONTROLE = "CONTROLE", "Contrôle par d'autres moyens"
    DIRIGEANT = "DIRIGEANT", "Dirigeant (à défaut)"


class ControlKind(models.TextChoices):
    PACTE = "PACTE", "Pacte d'associés"
    PROCURATION = "PROCURATION", "Procuration"
    NOMINATION = "NOMINATION", "Droit de nomination des dirigeants"
    FINANCEMENT = "FINANCEMENT", "Financement conditionnel"
    CONTRAT_GESTION = "CONTRAT_GESTION", "Contrat de gestion"
    AUTRE = "AUTRE", "Autre accord conférant un pouvoir de décision"


class FlowKind(models.TextChoices):
    FRAIS_GESTION = "FRAIS_GESTION", "Frais de gestion, redevances ou honoraires"
    CONTRAT_LIE = "CONTRAT_LIE", "Contrat de sous-traitance ou de fourniture avec un associé ou une société liée"
    PRET_ASSOCIE = "PRET_ASSOCIE", "Prêt d'associé"


class ScanState(models.TextChoices):
    CLEAN = "CLEAN", "Analysée, saine"
    NOT_SCANNED = "NOT_SCANNED", "Non analysée (antivirus désactivé)"


class PieceControl(models.TextChoices):
    A_CONTROLER = "A_CONTROLER", "À contrôler"
    CONFORME = "CONFORME", "Conforme"
    NON_CONFORME = "NON_CONFORME", "Non conforme"


class SignerKind(models.TextChoices):
    DECLARANT = "DECLARANT", "Représentant légal (déclaration sur l'honneur)"
    BENEFICIAIRE = "BENEFICIAIRE", "Bénéficiaire effectif (consentement)"
    CONFIRMATION = "CONFIRMATION", "Confirmation annuelle"


class OtpChannel(models.TextChoices):
    SMS = "SMS", "SMS"
    EMAIL = "EMAIL", "Courriel"


class TextCode(models.TextChoices):
    DECLARATION = "DECLARATION", "Déclaration sur l'honneur (section I)"
    CONSENTEMENT = "CONSENTEMENT", "Consentement du bénéficiaire effectif"
    CONFIRMATION = "CONFIRMATION", "Confirmation annuelle"
    ENGAGEMENT = "ENGAGEMENT", "Engagement de confidentialité du donneur d'ordres (Art. 19)"


class RequestKind(models.TextChoices):
    PIECES = "PIECES", "Demande de pièces"
    EXPLICATIONS = "EXPLICATIONS", "Demande d'explications"
    ENTRETIEN = "ENTRETIEN", "Invitation à l'entretien"


class MeasureKind(models.TextChoices):
    """Mesures de l'Art. 24 ; les points 3 a 5 exigent la procedure contradictoire (Art. 25)."""

    RAPPEL = "RAPPEL", "Rappel avec délai de régularisation"
    STATUT = "STATUT", "Passage au statut « Vérifiée avec réserves » ou « En attente »"
    SUSPENSION = "SUSPENSION", "Suspension de l'Attestation GCL et du référencement fournisseur"
    RETRAIT = "RETRAIT", "Retrait de l'Attestation GCL et statut « Rejetée »"
    EXCLUSION = "EXCLUSION", "Exclusion des services du Programme (3 ans au plus)"


CONTRADICTORY_MEASURES = (MeasureKind.SUSPENSION, MeasureKind.RETRAIT, MeasureKind.EXCLUSION)


class MeasureStep(models.TextChoices):
    FAITS_NOTIFIES = "FAITS_NOTIFIES", "Faits notifiés, délai d'observations ouvert"
    OBSERVATIONS_RECUES = "OBSERVATIONS_RECUES", "Observations reçues"
    DECIDEE = "DECIDEE", "Décision motivée prononcée"
    CLASSEE = "CLASSEE", "Procédure close sans mesure"


class AppealStatus(models.TextChoices):
    DEPOSE = "DEPOSE", "Recours déposé"
    DECIDE = "DECIDE", "Décision du Comité de recours"


class AppealOutcome(models.TextChoices):
    CONFIRMEE = "CONFIRMEE", "Décision confirmée"
    REFORMEE = "REFORMEE", "Décision réformée"


# --- Parametrage --------------------------------------------------------------------------------------------


class SectorThreshold(models.Model):
    """
    Table « seuils_art22 » (Annexe 5 du reglement) : une ligne par rubrique et par periode de validite.
    Une modification ferme la ligne en vigueur (`valid_to`) et en cree une nouvelle (historique complet).
    `natural_person_threshold` vide avec `sector_legislation` : « seuil fixé par la législation sectorielle ».
    """

    id = _uuid()
    code = models.CharField(max_length=60, db_index=True)
    label = models.CharField(max_length=200)
    group = models.CharField(max_length=80, blank=True, default="")
    order = models.PositiveSmallIntegerField(default=0)
    natural_person_threshold = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    worker_threshold = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    worker_general_rule = models.BooleanField(default=False, help_text="« règle générale » : la loi ne répète pas les 5 %.")
    sector_legislation = models.BooleanField(default=False, help_text="Hors grille de l'Art. 22 (secteur minier : Code minier).")
    valid_from = models.DateField()
    valid_to = models.DateField(null=True, blank=True)
    change_reason = models.TextField(blank=True, default="")
    changed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rpr_sector_thresholds"
        ordering = ["order", "code", "-valid_from"]


class AlertSignal(models.Model):
    """Grille des signaux d'alerte (Annexe 3), plus les signaux calcules du cahier des charges."""

    code = models.CharField(max_length=60, primary_key=True)
    label = models.CharField(max_length=400)
    checks = models.CharField(max_length=300, blank=True, default="", help_text="Ce que la Cellule vérifie.")
    order = models.PositiveSmallIntegerField(default=0)
    automatic = models.BooleanField(default=False)
    annex3 = models.BooleanField(default=True)
    active = models.BooleanField(default=True)

    class Meta:
        db_table = "rpr_alert_signals"
        ordering = ["order"]


class TextVersion(models.Model):
    """Textes affiches et acceptes (declaration, consentement, engagement) ; la version acceptee est enregistree."""

    id = _uuid()
    code = models.CharField(max_length=20, choices=TextCode.choices)
    version = models.CharField(max_length=20)
    body = models.TextField()
    provisional = models.BooleanField(default=False, help_text="Texte provisoire, à valider par la direction (Partie F §17).")
    active = models.BooleanField(default=True)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rpr_text_versions"
        constraints = [models.UniqueConstraint(fields=["code", "version"], name="rpr_uniq_text_version")]


class Parameter(models.Model):
    key = models.CharField(max_length=60, primary_key=True)
    value = models.CharField(max_length=60)
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "rpr_parameters"


class AgentProfile(models.Model):
    """Liens declares par chaque membre de la Cellule (Art. 18) et marquage « sans lien avec les investissements »."""

    user = models.OneToOneField("accounts.User", primary_key=True, on_delete=models.CASCADE, related_name="registry_profile")
    independent_of_investments = models.BooleanField(default=False)
    declared_links = models.JSONField(default=list, blank=True)
    links_updated_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "rpr_agent_profiles"


# --- Entreprise et declarations ----------------------------------------------------------------------------


class RegistryCompany(models.Model):
    """Entreprise declarante (MPME) ; rattachee a son entite du Parcours MPME quand elle existe."""

    id = _uuid()
    owner = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="registry_companies")
    entity = models.ForeignKey("arbitrage.EvaluatedEntity", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    name = models.CharField(max_length=200)
    rccm = models.CharField(max_length=60, blank=True, default="")
    sector_code = models.CharField(max_length=60, blank=True, default="")
    file_number = models.CharField(max_length=30, unique=True, help_text="N° de dossier GCL (réservé).")
    suspended_at = models.DateTimeField(null=True, blank=True)
    excluded_until = models.DateField(null=True, blank=True)
    next_annual_confirmation = models.DateField(null=True, blank=True)
    renewal_due = models.DateField(null=True, blank=True)
    late_flagged_at = models.DateTimeField(null=True, blank=True)
    relationship_ended_on = models.DateField(null=True, blank=True)
    anonymized_at = models.DateTimeField(null=True, blank=True)
    is_example = models.BooleanField(default=False, help_text="Donnée fictive de démonstration (« EXEMPLE »).")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "rpr_companies"
        constraints = [models.UniqueConstraint(fields=["owner"], name="rpr_one_company_per_owner")]


class Declaration(models.Model):
    id = _uuid()
    company = models.ForeignKey(RegistryCompany, on_delete=models.CASCADE, related_name="declarations")
    version = models.PositiveIntegerField()
    nature = models.CharField(max_length=20, choices=Nature.choices, default=Nature.INITIALE)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.BROUILLON)
    outcome = models.CharField(max_length=20, choices=Outcome.choices, blank=True, default="")
    previous = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # Section A (et reponses Oui/Non des sections D, F) : formulaire DBE-GCL, Annexe 1.
    company_data = models.JSONField(default=dict, blank=True)
    answers = models.JSONField(default=dict, blank=True)
    sector_code = models.CharField(max_length=60, blank=True, default="")
    sector_codes = models.JSONField(default=list, blank=True, help_text="Activités multiples : le seuil le plus élevé s'applique.")
    sector_override_code = models.CharField(max_length=60, blank=True, default="")
    sector_override_reason = models.TextField(blank=True, default="")
    # Indicateurs calcules (fige au depot et a la decision) et detail du calcul.
    indicator1 = models.DecimalField(**PCT, null=True, blank=True)
    indicator2_pcr = models.DecimalField(**PCT, null=True, blank=True)
    indicator3_workers = models.DecimalField(**PCT, null=True, blank=True)
    computation = models.JSONField(default=dict, blank=True)
    content_hash = models.CharField(max_length=64, blank=True, default="")
    missing_items = models.JSONField(default=list, blank=True)
    signatory = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    assigned_agent = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    reserve_text = models.TextField(blank=True, default="")
    reserve_deadline = models.DateField(null=True, blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    admissible_at = models.DateTimeField(null=True, blank=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    notified_at = models.DateTimeField(null=True, blank=True)
    is_current = models.BooleanField(default=False, help_text="Dernière version décidée, qui fait foi.")
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "rpr_declarations"
        ordering = ["company", "-version"]
        constraints = [models.UniqueConstraint(fields=["company", "version"], name="rpr_uniq_declaration_version")]


class StatusChange(models.Model):
    """Historique des statuts : base du delai indicatif (30 jours ouvres hors « En attente »)."""

    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="status_changes")
    from_status = models.CharField(max_length=20, blank=True, default="")
    to_status = models.CharField(max_length=20)
    at = models.DateTimeField()
    by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    note = models.TextField(blank=True, default="")

    class Meta:
        db_table = "rpr_status_changes"
        ordering = ["at"]


class ChainEntity(models.Model):
    """Entite : l'entreprise declarante (`is_subject`) ou une societe de la chaine de detention."""

    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="entities")
    is_subject = models.BooleanField(default=False)
    name = models.CharField(max_length=200)
    country = models.CharField(max_length=2, default="CD", help_text="Pays d'immatriculation (ISO 3166-1 alpha-2).")
    registration_number = models.CharField(max_length=80, blank=True, default="")
    is_gcl_group = models.BooleanField(default=False, help_text="GCL Group SAS (Art. 5 et 18).")

    class Meta:
        db_table = "rpr_entities"


class Person(models.Model):
    """Personne physique (Art. 7) : seules les donnees du formulaire DBE-GCL (minimisation)."""

    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="persons")
    last_name = models.CharField(max_length=120)
    middle_name = models.CharField(max_length=120, blank=True, default="", help_text="Post-nom.")
    first_name = models.CharField(max_length=120, blank=True, default="")
    birth_date = models.DateField(null=True, blank=True)
    birth_place = models.CharField(max_length=120, blank=True, default="")
    nationalities = models.JSONField(default=list, blank=True, help_text="Codes ISO 3166-1 alpha-2 ; « CD » = congolaise.")
    address = models.CharField(max_length=300, blank=True, default="")
    id_document_type = models.CharField(max_length=40, blank=True, default="")
    id_document_number = models.CharField(max_length=60, blank=True, default="")
    id_document_expiry = models.DateField(null=True, blank=True)
    function = models.CharField(max_length=120, blank=True, default="", help_text="Fonction dans l'entreprise.")
    interests = models.JSONField(default=list, blank=True)
    beneficial_owner_since = models.DateField(null=True, blank=True)
    is_pep = models.BooleanField(null=True, blank=True)
    pep_function = models.CharField(max_length=200, blank=True, default="")
    pep_period = models.CharField(max_length=100, blank=True, default="")
    is_effective_manager = models.BooleanField(default=False)
    declared_by_default = models.BooleanField(default=False)
    # Coordonnees du lien de consentement (jamais affichees aux donneurs d'ordres).
    email = models.CharField(max_length=255, blank=True, default="")
    phone = models.CharField(max_length=30, blank=True, default="")
    nominee_established = models.BooleanField(default=False, help_text="« prête-nom établi » par la Cellule (Art. 16).")
    nominee_motivation = models.TextField(blank=True, default="")
    nominee_marked_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    nominee_marked_at = models.DateTimeField(null=True, blank=True)
    anonymized = models.BooleanField(default=False)

    class Meta:
        db_table = "rpr_persons"

    @property
    def full_name(self) -> str:
        return " ".join(p for p in (self.last_name, self.middle_name, self.first_name) if p)

    @property
    def is_congolese(self) -> bool:
        return "CD" in (self.nationalities or [])


class Holding(models.Model):
    """Detention : detenteur (personne ou entite) -> entite detenue, % du capital et % des droits de vote."""

    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="holdings")
    holder_person = models.ForeignKey(Person, null=True, blank=True, on_delete=models.CASCADE, related_name="holdings")
    holder_entity = models.ForeignKey(ChainEntity, null=True, blank=True, on_delete=models.CASCADE, related_name="holdings_as_holder")
    held_entity = models.ForeignKey(ChainEntity, on_delete=models.CASCADE, related_name="holders")
    capital_pct = models.DecimalField(**PCT)
    votes_pct = models.DecimalField(**PCT)
    start_date = models.DateField(null=True, blank=True)

    class Meta:
        db_table = "rpr_holdings"


class OtherControl(models.Model):
    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="other_controls")
    kind = models.CharField(max_length=20, choices=ControlKind.choices)
    beneficiary = models.ForeignKey(Person, null=True, blank=True, on_delete=models.SET_NULL, related_name="controls")
    parties = models.CharField(max_length=400, blank=True, default="")
    powers = models.TextField(blank=True, default="")
    piece = models.ForeignKey("Piece", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        db_table = "rpr_other_controls"


class RelatedFlow(models.Model):
    """Section F : frais de gestion, contrats et prets avec des associes ou societes liees."""

    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="flows")
    kind = models.CharField(max_length=20, choices=FlowKind.choices)
    counterparty = models.CharField(max_length=200)
    counterparty_country = models.CharField(max_length=2, blank=True, default="")
    counterparty_is_shareholder = models.BooleanField(default=False)
    nature = models.CharField(max_length=300, blank=True, default="")
    annual_amount = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, blank=True, default="USD")
    conditions = models.TextField(blank=True, default="")

    class Meta:
        db_table = "rpr_flows"


class EmployeeShareholder(models.Model):
    """Section F bis : travailleurs actionnaires (liste distincte, Art. 6 dernier alinea)."""

    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="employee_shareholders")
    person = models.ForeignKey(Person, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    full_name = models.CharField(max_length=200)
    function = models.CharField(max_length=120, blank=True, default="")
    nationalities = models.JSONField(default=list, blank=True)
    capital_pct = models.DecimalField(**PCT)

    class Meta:
        db_table = "rpr_employee_shareholders"


class Dividend(models.Model):
    """Section F ter : dividendes des trois derniers exercices (Art. 9 bis, Loi n° 26/017)."""

    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="dividends")
    fiscal_year = models.PositiveSmallIntegerField()
    distributed = models.BooleanField(default=False)
    total_amount = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    congolese_amount = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, blank=True, default="USD")
    paid_in_rdc_accounts = models.BooleanField(null=True, blank=True)
    no_distribution_reason = models.CharField(max_length=20, blank=True, default="", help_text="PERTE ou REINVESTISSEMENT.")

    class Meta:
        db_table = "rpr_dividends"


class Piece(models.Model):
    """
    Piece justificative (Annexe 2) : contenu verifie, neutralise, analyse (antivirus) puis chiffre.
    Les pieces d'identite sont deposees dans un espace (`bucket` + prefixe) et sous une cle de chiffrement distincts.
    """

    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="pieces")
    kind = models.CharField(max_length=40)
    person = models.ForeignKey(Person, null=True, blank=True, on_delete=models.SET_NULL, related_name="pieces")
    entity = models.ForeignKey(ChainEntity, null=True, blank=True, on_delete=models.SET_NULL, related_name="pieces")
    fiscal_year = models.PositiveSmallIntegerField(null=True, blank=True)
    original_name = models.CharField(max_length=255)
    mime_type = models.CharField(max_length=60)
    size_bytes = models.IntegerField()
    bucket = models.CharField(max_length=100)
    storage_key = models.CharField(max_length=300)
    key_scope = models.CharField(max_length=10, default="GENERAL", help_text="GENERAL ou IDENTITE (clé distincte).")
    checksum_sha256 = models.CharField(max_length=64)
    scan_status = models.CharField(max_length=16, choices=ScanState.choices)
    control_status = models.CharField(max_length=16, choices=PieceControl.choices, default=PieceControl.A_CONTROLER)
    control_note = models.TextField(blank=True, default="")
    uploaded_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    uploaded_at = models.DateTimeField(auto_now_add=True)
    destroyed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "rpr_pieces"
        ordering = ["uploaded_at"]


class Signature(models.Model):
    """Signature electronique simple : texte exact accepte, code a usage unique, horodatage, IP, empreinte."""

    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="signatures")
    signer_kind = models.CharField(max_length=20, choices=SignerKind.choices)
    person = models.ForeignKey(Person, null=True, blank=True, on_delete=models.SET_NULL, related_name="signatures")
    user = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    signer_name = models.CharField(max_length=250)
    text = models.ForeignKey(TextVersion, on_delete=models.PROTECT, related_name="+")
    text_hash = models.CharField(max_length=64)
    document_hash = models.CharField(max_length=64)
    channel = models.CharField(max_length=10, choices=OtpChannel.choices)
    signed_at = models.DateTimeField()
    ip_address = models.CharField(max_length=64, blank=True, default="")
    user_agent = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "rpr_signatures"
        ordering = ["signed_at"]


class ConsentLink(models.Model):
    """Lien securise a usage unique envoye a un beneficiaire effectif (pas de compte)."""

    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="consent_links")
    person = models.ForeignKey(Person, on_delete=models.CASCADE, related_name="consent_links")
    token_hash = models.CharField(max_length=64, unique=True)
    channel = models.CharField(max_length=10, choices=OtpChannel.choices)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rpr_consent_links"


class AnnualConfirmation(models.Model):
    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="confirmations")
    signature = models.OneToOneField(Signature, on_delete=models.PROTECT, related_name="+")
    for_due_date = models.DateField(null=True, blank=True)
    confirmed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rpr_annual_confirmations"


# --- Instruction et decisions --------------------------------------------------------------------------------


class Instruction(models.Model):
    declaration = models.OneToOneField(Declaration, primary_key=True, on_delete=models.CASCADE, related_name="instruction")
    interview_report = models.TextField(blank=True, default="")
    visit_report = models.TextField(blank=True, default="")
    documentary_review = models.TextField(blank=True, default="")
    cross_checks = models.TextField(blank=True, default="")
    proposal = models.CharField(max_length=20, choices=Outcome.choices, blank=True, default="")
    proposal_motivation = models.TextField(blank=True, default="")
    proposal_reserve_deadline = models.DateField(null=True, blank=True)
    proposed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    proposed_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "rpr_instructions"


class ConflictConfirmation(models.Model):
    """Confirmation d'absence de lien avant l'ouverture d'un dossier (Art. 18), journalisee."""

    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="conflict_confirmations")
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="+")
    confirmed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rpr_conflict_confirmations"
        constraints = [models.UniqueConstraint(fields=["declaration", "user"], name="rpr_uniq_conflict_confirmation")]


class SignalCheck(models.Model):
    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="signal_checks")
    signal = models.ForeignKey(AlertSignal, on_delete=models.PROTECT, related_name="+")
    checked = models.BooleanField(default=False)
    auto_detected = models.BooleanField(default=False)
    auto_detail = models.TextField(blank=True, default="")
    company_explanation = models.TextField(blank=True, default="")
    appreciation = models.TextField(blank=True, default="")
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "rpr_signal_checks"
        constraints = [models.UniqueConstraint(fields=["declaration", "signal"], name="rpr_uniq_signal_check")]


class InfoRequest(models.Model):
    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="requests")
    kind = models.CharField(max_length=20, choices=RequestKind.choices)
    message = models.TextField()
    due_date = models.DateField(null=True, blank=True)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    answer = models.TextField(blank=True, default="")
    answered_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "rpr_info_requests"
        ordering = ["created_at"]


class Decision(models.Model):
    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="decisions")
    outcome = models.CharField(max_length=20, choices=Outcome.choices)
    motivation = models.TextField()
    reserve_deadline = models.DateField(null=True, blank=True)
    proposed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    validated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    source = models.CharField(max_length=20, default="CELLULE", help_text="CELLULE, MESURE ou COMITE.")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rpr_decisions"
        ordering = ["created_at"]


class Measure(models.Model):
    """Mesure (Art. 24) ; procedure contradictoire en trois etapes enregistrees pour les points 3 a 5 (Art. 25)."""

    id = _uuid()
    company = models.ForeignKey(RegistryCompany, on_delete=models.CASCADE, related_name="measures")
    declaration = models.ForeignKey(Declaration, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    kind = models.CharField(max_length=20, choices=MeasureKind.choices)
    step = models.CharField(max_length=24, choices=MeasureStep.choices)
    facts = models.TextField()
    target_outcome = models.CharField(max_length=20, blank=True, default="", help_text="Mesure « STATUT » : VERIFIEE_RESERVES ou EN_ATTENTE.")
    regularisation_deadline = models.DateField(null=True, blank=True)
    exclusion_until = models.DateField(null=True, blank=True)
    facts_notified_at = models.DateTimeField(null=True, blank=True)
    observations_deadline = models.DateField(null=True, blank=True)
    observations = models.TextField(blank=True, default="")
    observations_at = models.DateTimeField(null=True, blank=True)
    applied = models.BooleanField(null=True, blank=True)
    decision_motivation = models.TextField(blank=True, default="")
    decided_at = models.DateTimeField(null=True, blank=True)
    decided_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rpr_measures"
        ordering = ["-created_at"]


class Appeal(models.Model):
    """Recours devant le Comite (Art. 25) : contre la decision de verification ou contre une mesure."""

    id = _uuid()
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="appeals")
    measure = models.ForeignKey(Measure, null=True, blank=True, on_delete=models.CASCADE, related_name="appeals")
    grounds = models.TextField()
    filed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    filed_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(max_length=10, choices=AppealStatus.choices, default=AppealStatus.DEPOSE)
    outcome = models.CharField(max_length=10, choices=AppealOutcome.choices, blank=True, default="")
    new_outcome = models.CharField(max_length=20, choices=Outcome.choices, blank=True, default="")
    motivation = models.TextField(blank=True, default="")
    decided_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "rpr_appeals"
        ordering = ["-filed_at"]


# --- Consultations et transmissions ----------------------------------------------------------------------------


class ConfidentialityEngagement(models.Model):
    """Engagement de confidentialite accepte par un donneur d'ordres, pour une version de declaration."""

    id = _uuid()
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="+")
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="engagements")
    text = models.ForeignKey(TextVersion, on_delete=models.PROTECT, related_name="+")
    text_hash = models.CharField(max_length=64)
    accepted_at = models.DateTimeField(auto_now_add=True)
    ip_address = models.CharField(max_length=64, blank=True, default="")

    class Meta:
        db_table = "rpr_confidentiality_engagements"
        constraints = [models.UniqueConstraint(fields=["user", "declaration"], name="rpr_uniq_engagement")]


class Consultation(models.Model):
    id = _uuid()
    company = models.ForeignKey(RegistryCompany, on_delete=models.CASCADE, related_name="consultations")
    declaration = models.ForeignKey(Declaration, on_delete=models.CASCADE, related_name="consultations")
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="+")
    organisation = models.CharField(max_length=200)
    market_reference = models.CharField(max_length=120, help_text="Marché ou référencement identifié.")
    motive = models.TextField()
    engagement = models.ForeignKey(ConfidentialityEngagement, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    first_viewed_at = models.DateTimeField(null=True, blank=True)
    company_notified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rpr_consultations"
        ordering = ["-created_at"]


class AuthorityTransmission(models.Model):
    """Transmission sur demande ecrite et motivee d'une autorite (Art. 19) : export scelle, empreinte au journal."""

    id = _uuid()
    company = models.ForeignKey(RegistryCompany, on_delete=models.CASCADE, related_name="transmissions")
    authority = models.CharField(max_length=200)
    reference = models.CharField(max_length=120)
    request_date = models.DateField()
    scope = models.TextField()
    discretion = models.BooleanField(default=False, help_text="Obligation de discrétion : masquée dans le journal de la MPME.")
    request_piece_bucket = models.CharField(max_length=100, blank=True, default="")
    request_piece_key = models.CharField(max_length=300, blank=True, default="")
    request_piece_name = models.CharField(max_length=255, blank=True, default="")
    request_piece_sha256 = models.CharField(max_length=64, blank=True, default="")
    export_key = models.CharField(max_length=300, blank=True, default="")
    export_sha256 = models.CharField(max_length=64, blank=True, default="")
    export_seal = models.CharField(max_length=64, blank=True, default="", help_text="Sceau HMAC-SHA256 de l'empreinte.")
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rpr_authority_transmissions"
        ordering = ["-created_at"]


class DataRightsRequest(models.Model):
    """Registre des demandes d'acces, de rectification ou d'opposition (§11), transmises a la protection des donnees."""

    id = _uuid()
    company = models.ForeignKey(RegistryCompany, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    person = models.ForeignKey(Person, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    kind = models.CharField(max_length=20, help_text="ACCES, RECTIFICATION ou OPPOSITION.")
    message = models.TextField()
    status = models.CharField(max_length=20, default="TRANSMISE")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rpr_data_rights_requests"
        ordering = ["-created_at"]


class HabilitationReview(models.Model):
    id = _uuid()
    reviewed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    note = models.TextField(blank=True, default="")
    snapshot = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rpr_habilitation_reviews"
        ordering = ["-created_at"]


class ReminderLog(models.Model):
    """Rappels d'echeance envoyes (idempotence de la tache planifiee)."""

    id = _uuid()
    company = models.ForeignKey(RegistryCompany, on_delete=models.CASCADE, related_name="reminders")
    kind = models.CharField(max_length=40)
    due_date = models.DateField()
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rpr_reminders"
        constraints = [models.UniqueConstraint(fields=["company", "kind", "due_date"], name="rpr_uniq_reminder")]


class RetentionReport(models.Model):
    id = _uuid()
    run_at = models.DateTimeField(auto_now_add=True)
    anonymized_companies = models.IntegerField(default=0)
    destroyed_pieces = models.IntegerField(default=0)
    details = models.JSONField(default=list)

    class Meta:
        db_table = "rpr_retention_reports"
        ordering = ["-run_at"]


# --- Journal d'audit chaine ---------------------------------------------------------------------------------------


class JournalEntry(models.Model):
    """
    Journal en ajout seul : `entry_hash = HMAC-SHA256(cle, prev_hash || forme canonique)` (declencheur, migration 0002).
    Aucune donnee nominative dans `payload` : identifiants seulement (la conservation peut anonymiser le reste).
    """

    id = _uuid()
    sequence = models.BigIntegerField(unique=True)
    created_at = models.DateTimeField()
    actor = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.DO_NOTHING, db_constraint=False, related_name="+")
    actor_roles = models.JSONField(default=list)
    action = models.CharField(max_length=60)
    object_type = models.CharField(max_length=40)
    object_id = models.CharField(max_length=36, blank=True, default="")
    company_id = models.CharField(max_length=36, blank=True, default="", db_index=True)
    declaration_id = models.CharField(max_length=36, blank=True, default="")
    # Consultation visible par la MPME (qui, quand, motif) ; une transmission sous discretion ne l'est pas.
    consultation = models.BooleanField(default=False)
    discreet = models.BooleanField(default=False)
    payload = models.JSONField(default=dict)
    ip_address = models.CharField(max_length=64, blank=True, default="")
    prev_hash = models.CharField(max_length=64)
    entry_hash = models.CharField(max_length=64, unique=True)

    class Meta:
        db_table = "rpr_journal"
        ordering = ["sequence"]


class JournalVerification(models.Model):
    id = _uuid()
    verified_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    verified_at = models.DateTimeField(auto_now_add=True)
    intact = models.BooleanField()
    broken_at_sequence = models.BigIntegerField(null=True, blank=True)
    entries_count = models.BigIntegerField(default=0)

    class Meta:
        db_table = "rpr_journal_verifications"
        ordering = ["-verified_at"]
