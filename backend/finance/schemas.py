"""Schemas OpenAPI du module financier (documentation uniquement, jamais utilises pour rendre)."""

from rest_framework import serializers

from core.openapi import doc_serializer

TAG = "Finances - Tableaux de bord internes"
TAG_CIRCUIT = "Finances - Circuit de la depense"
TAG_CONFIG = "Finances - Referentiels et budget"
TAG_INTEGRATION = "Finances - Logiciel comptable et journal"
TAG_PARTNER = "Finances - Reseau de transparence (partenaire)"

MONEY = "Montant decimal au centime, en chaine (« 1250.00 »)."

FinanceContext = doc_serializer(
    "FinanceContext",
    {
        "roles": serializers.ListField(child=serializers.CharField()),
        "permissions": serializers.ListField(child=serializers.CharField()),
        "mfa_enabled": serializers.BooleanField(),
        "scope": serializers.CharField(help_text="ALL, PROJECTS, DISPOSITIFS, PARTNER ou NONE."),
        "projects": serializers.JSONField(),
        "auditor_access": serializers.JSONField(allow_null=True),
        "partner": serializers.JSONField(allow_null=True),
        "sync": serializers.JSONField(),
    },
)
Dashboard = doc_serializer(
    "FinanceDashboard",
    {
        "scope": serializers.CharField(),
        "generated_at": serializers.DateTimeField(),
        "last_update": serializers.DateTimeField(allow_null=True),
        "sync": serializers.JSONField(help_text="Derniere synchronisation avec le logiciel comptable et dernier rapport de concordance."),
        "filters": serializers.JSONField(),
        "conventions": serializers.JSONField(
            help_text="Par convention : synthese (recu, engage, en attente, decaisse, solde, budget) et rubriques."
        ),
        "lines": serializers.JSONField(help_text="Execution par ligne budgetaire : prevu, engage, en attente, realise, disponible."),
        "projects": serializers.JSONField(),
        "monthly": serializers.JSONField(),
        "pending": serializers.JSONField(),
        "missing_documents": serializers.JSONField(),
        "alerts": serializers.JSONField(),
        "treasury": serializers.JSONField(required=False, help_text="Vue globale : solde par compte (banque, Mobile Money, caisse)."),
        "mobilisation": serializers.JSONField(required=False),
        "consolidated_usd": serializers.JSONField(required=False),
        "awaiting_direction": serializers.JSONField(required=False),
        "my_expenses": serializers.JSONField(required=False, help_text="Chef de projet : ses demandes de depense."),
        "indicators": serializers.JSONField(required=False, help_text="Responsables du suivi : indicateurs agreges du dispositif."),
    },
)
Referentials = doc_serializer(
    "FinanceReferentials",
    {k: serializers.JSONField() for k in ("conventions", "projects", "lines", "natures", "dispositifs", "accounts")},
)
Convention = doc_serializer(
    "FinanceConvention", {"convention": serializers.JSONField(), "budget": serializers.JSONField(), "routes": serializers.JSONField()}
)
ConventionBrief = doc_serializer(
    "FinanceConventionBrief", {"id": serializers.UUIDField(), "reference": serializers.CharField(), "title": serializers.CharField()}
)
Expense = doc_serializer(
    "FinanceExpense",
    {
        "id": serializers.UUIDField(),
        "reference": serializers.CharField(),
        "status": serializers.CharField(help_text="ENGAGEE, A_CONTRESIGNER, VALIDEE, PAYEE, REJETEE ou CONTREPASSEE."),
        "amount": serializers.CharField(help_text=MONEY),
        "currency": serializers.CharField(),
        "rate": serializers.JSONField(help_text="Taux indicatif BCC conserve avec l'operation."),
        "amount_usd": serializers.CharField(help_text=MONEY),
        "amount_convention": serializers.CharField(help_text=MONEY),
        "signatures": serializers.JSONField(required=False),
        "documents": serializers.JSONField(required=False),
        "payments": serializers.JSONField(required=False),
        "actions": serializers.JSONField(required=False),
    },
)
Receipt = doc_serializer(
    "FinanceReceipt",
    {
        "id": serializers.UUIDField(),
        "reference": serializers.CharField(),
        "amount": serializers.CharField(help_text=MONEY),
        "currency": serializers.CharField(),
    },
)
Generic = doc_serializer("FinanceObject", {"id": serializers.CharField()})
GenericList = doc_serializer("FinanceList", {"rows": serializers.JSONField()})
Sync = doc_serializer(
    "FinanceSync",
    {"status": serializers.JSONField(), "runs": serializers.JSONField(), "reports": serializers.JSONField(), "health": serializers.JSONField()},
)
Journal = doc_serializer(
    "FinanceJournal", {"entries": serializers.JSONField(), "verifications": serializers.JSONField(), "count": serializers.IntegerField()}
)
Verification = doc_serializer(
    "FinanceJournalVerification",
    {
        "intact": serializers.BooleanField(),
        "broken_at_sequence": serializers.IntegerField(allow_null=True),
        "entries_count": serializers.IntegerField(),
    },
)
Partner = doc_serializer(
    "TransparencyDashboard",
    {
        "partner": serializers.JSONField(),
        "conventions": serializers.JSONField(),
        "convention": serializers.JSONField(),
        "level": serializers.IntegerField(help_text="Niveau d'acces de la convention (1, 2 ou 3 ; le niveau 3 est servi comme le 2 au lot 1)."),
        "last_update": serializers.DateTimeField(allow_null=True),
        "summary": serializers.JSONField(help_text="Fonds recus, engages (valides), decaisses, solde ; budget et taux d'execution."),
        "rubriques": serializers.JSONField(),
        "progress": serializers.JSONField(help_text="Avancement agrege des dispositifs : aucun nom ni donnee personnelle."),
        "lines": serializers.JSONField(required=False, help_text="Niveau 2 et plus."),
        "projects": serializers.JSONField(required=False),
        "monthly": serializers.JSONField(required=False),
        "operations": serializers.JSONField(required=False, help_text="Niveau 2 : sans pieces ; remunerations individuelles agregees."),
        "filter_options": serializers.JSONField(required=False),
    },
)
