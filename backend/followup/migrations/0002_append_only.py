from django.db import migrations

# Versions deposees, avis, decisions, versements et historique en ajout seul, imposes par la base
# elle-meme : aucune modification ni suppression de ligne, meme par l'application. Une erreur de
# versement se corrige par une contre-passation (nouvelle ligne), jamais par une modification.
# Les grilles d'evaluation ne peuvent que changer d'etat actif ; elles ne sont jamais supprimees.
APPEND_ONLY_TABLES = ["followup_versions", "followup_opinions", "followup_decisions", "followup_payments", "followup_events"]

SQL = """
CREATE OR REPLACE FUNCTION followup_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% est en ajout seul (% interdit)', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION followup_grids_immutable() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'followup_grids : suppression interdite';
    END IF;
    IF NEW.criteria IS DISTINCT FROM OLD.criteria OR NEW.version IS DISTINCT FROM OLD.version
       OR NEW.created_by_id IS DISTINCT FROM OLD.created_by_id OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.note IS DISTINCT FROM OLD.note THEN
        RAISE EXCEPTION 'followup_grids : seul l''etat actif peut changer';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER followup_grids_immutable
    BEFORE UPDATE OR DELETE ON followup_grids
    FOR EACH ROW EXECUTE FUNCTION followup_grids_immutable();
""" + "".join(
    f"""
CREATE TRIGGER {table}_append_only
    BEFORE UPDATE OR DELETE ON {table}
    FOR EACH ROW EXECUTE FUNCTION followup_append_only();
"""
    for table in APPEND_ONLY_TABLES
)

REVERSE = "".join(f"DROP TRIGGER IF EXISTS {table}_append_only ON {table};\n" for table in APPEND_ONLY_TABLES) + """
DROP TRIGGER IF EXISTS followup_grids_immutable ON followup_grids;
DROP FUNCTION IF EXISTS followup_grids_immutable();
DROP FUNCTION IF EXISTS followup_append_only();
"""


class Migration(migrations.Migration):
    dependencies = [("followup", "0001_initial")]
    operations = [migrations.RunSQL(SQL, REVERSE)]
