from django.db import migrations

# Journal financier, recettes, signatures, pieces, paiements, ecritures du logiciel comptable,
# releves et rapports en ajout seul, imposes par la base elle-meme : aucune modification ni
# suppression, meme par l'application. Une erreur se corrige par une contre-passation.
APPEND_ONLY_TABLES = [
    "finance_journal",
    "finance_journal_verifications",
    "finance_budget_lines",
    "finance_budget_amounts",
    "finance_receipts",
    "finance_statement_imports",
    "finance_statement_lines",
    "finance_expense_signatures",
    "finance_expense_documents",
    "finance_expense_payments",
    "finance_accounting_entries",
    "finance_accounting_pushes",
    "finance_accounting_import_files",
    "finance_concordance_reports",
]
# Referentiels jamais supprimes (conservation d'au moins dix ans).
NO_DELETE_TABLES = ["finance_partners", "finance_conventions", "finance_projects", "finance_accounts"]

SQL = (
    """
CREATE OR REPLACE FUNCTION finance_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% est en ajout seul (% interdit)', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION finance_no_delete() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% : suppression interdite (conservation dix ans)', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

-- Depense : sortie de l'etat ENGAGEE, ses colonnes financieres sont figees ; jamais de retour a ENGAGEE.
CREATE OR REPLACE FUNCTION finance_expenses_guard() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'finance_expenses : suppression interdite';
    END IF;
    IF OLD.status <> 'ENGAGEE' AND (
        NEW.reference IS DISTINCT FROM OLD.reference OR NEW.convention_id IS DISTINCT FROM OLD.convention_id
        OR NEW.budget_line_id IS DISTINCT FROM OLD.budget_line_id OR NEW.project_id IS DISTINCT FROM OLD.project_id
        OR NEW.nature_id IS DISTINCT FROM OLD.nature_id OR NEW.label IS DISTINCT FROM OLD.label
        OR NEW.amount IS DISTINCT FROM OLD.amount OR NEW.currency IS DISTINCT FROM OLD.currency
        OR NEW.rate_value IS DISTINCT FROM OLD.rate_value OR NEW.rate_date IS DISTINCT FROM OLD.rate_date
        OR NEW.amount_usd IS DISTINCT FROM OLD.amount_usd OR NEW.amount_cdf IS DISTINCT FROM OLD.amount_cdf
        OR NEW.amount_convention IS DISTINCT FROM OLD.amount_convention OR NEW.payment_means IS DISTINCT FROM OLD.payment_means
        OR NEW.beneficiary_label IS DISTINCT FROM OLD.beneficiary_label OR NEW.beneficiary_user_id IS DISTINCT FROM OLD.beneficiary_user_id
        OR NEW.committed_by_id IS DISTINCT FROM OLD.committed_by_id OR NEW.committed_at IS DISTINCT FROM OLD.committed_at
        OR NEW.origin IS DISTINCT FROM OLD.origin OR NEW.origin_id IS DISTINCT FROM OLD.origin_id
        OR NEW.status = 'ENGAGEE'
    ) THEN
        RAISE EXCEPTION 'finance_expenses : une depense validee est immuable (contre-passation obligatoire)';
    END IF;
    IF OLD.status IN ('REJETEE', 'CONTREPASSEE') AND NEW.status IS DISTINCT FROM OLD.status THEN
        RAISE EXCEPTION 'finance_expenses : une depense close ne change plus d''etat';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER finance_expenses_guard BEFORE UPDATE OR DELETE ON finance_expenses
    FOR EACH ROW EXECUTE FUNCTION finance_expenses_guard();

-- Version du budget : seul l'etat change (projet -> en vigueur -> remplacee).
CREATE OR REPLACE FUNCTION finance_budget_versions_guard() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'finance_budget_versions : suppression interdite';
    END IF;
    IF NEW.number IS DISTINCT FROM OLD.number OR NEW.convention_id IS DISTINCT FROM OLD.convention_id
       OR NEW.created_by_id IS DISTINCT FROM OLD.created_by_id OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.reason IS DISTINCT FROM OLD.reason OR OLD.status IN ('SUPERSEDED', 'ABANDONED') THEN
        RAISE EXCEPTION 'finance_budget_versions : seule la mise en vigueur peut changer';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER finance_budget_versions_guard BEFORE UPDATE OR DELETE ON finance_budget_versions
    FOR EACH ROW EXECUTE FUNCTION finance_budget_versions_guard();

CREATE OR REPLACE FUNCTION finance_reallocations_guard() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'finance_reallocations : suppression interdite';
    END IF;
    IF NEW.amount IS DISTINCT FROM OLD.amount OR NEW.from_line_id IS DISTINCT FROM OLD.from_line_id
       OR NEW.to_line_id IS DISTINCT FROM OLD.to_line_id OR NEW.convention_id IS DISTINCT FROM OLD.convention_id
       OR NEW.requested_by_id IS DISTINCT FROM OLD.requested_by_id OR OLD.status <> 'PENDING_PARTNER' THEN
        RAISE EXCEPTION 'finance_reallocations : une reaffectation decidee est immuable';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER finance_reallocations_guard BEFORE UPDATE OR DELETE ON finance_reallocations
    FOR EACH ROW EXECUTE FUNCTION finance_reallocations_guard();
"""
    + "".join(
        f"""
CREATE TRIGGER {table}_append_only BEFORE UPDATE OR DELETE ON {table}
    FOR EACH ROW EXECUTE FUNCTION finance_append_only();
"""
        for table in APPEND_ONLY_TABLES
    )
    + "".join(
        f"""
CREATE TRIGGER {table}_no_delete BEFORE DELETE ON {table}
    FOR EACH ROW EXECUTE FUNCTION finance_no_delete();
"""
        for table in NO_DELETE_TABLES
    )
)

REVERSE = (
    "".join(f"DROP TRIGGER IF EXISTS {t}_append_only ON {t};\n" for t in APPEND_ONLY_TABLES)
    + "".join(f"DROP TRIGGER IF EXISTS {t}_no_delete ON {t};\n" for t in NO_DELETE_TABLES)
    + """
DROP TRIGGER IF EXISTS finance_expenses_guard ON finance_expenses;
DROP TRIGGER IF EXISTS finance_budget_versions_guard ON finance_budget_versions;
DROP TRIGGER IF EXISTS finance_reallocations_guard ON finance_reallocations;
DROP FUNCTION IF EXISTS finance_expenses_guard();
DROP FUNCTION IF EXISTS finance_budget_versions_guard();
DROP FUNCTION IF EXISTS finance_reallocations_guard();
DROP FUNCTION IF EXISTS finance_no_delete();
DROP FUNCTION IF EXISTS finance_append_only();
"""
)


def seed_referentials(apps, schema_editor):
    from finance.defaults import DISPOSITIFS, NATURES

    Dispositif = apps.get_model("finance", "Dispositif")
    ExpenseNature = apps.get_model("finance", "ExpenseNature")
    for code, name in DISPOSITIFS:
        Dispositif.objects.get_or_create(code=code, defaults={"name": name})
    for order, (code, label, aggregated, account) in enumerate(NATURES):
        ExpenseNature.objects.get_or_create(code=code, defaults={"label": label, "aggregated_for_partner": aggregated, "syscohada_account": account, "order": order})


class Migration(migrations.Migration):
    dependencies = [("finance", "0001_initial")]
    operations = [migrations.RunSQL(SQL, REVERSE), migrations.RunPython(seed_referentials, migrations.RunPython.noop)]
