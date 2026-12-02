from django.db import migrations

# Convocations, accuses, engagements de confidentialite, declarations de conflit d'interets, retraits,
# evaluations et notes, decisions, proces-verbaux et signatures, historique de la certification et
# rapports d'activite en ajout seul, imposes par la base elle-meme : aucune modification ni suppression
# de ligne, meme par l'application. Les grilles ne peuvent que changer d'etat actif.
APPEND_ONLY_TABLES = [
    "juries_convocations",
    "juries_acknowledgements",
    "juries_confidentiality",
    "juries_conflicts",
    "juries_recusals",
    "juries_evaluations",
    "juries_scores",
    "juries_decisions",
    "juries_minutes",
    "juries_minutes_signatures",
    "juries_certification_events",
    "juries_activity_reports",
]

SQL = """
CREATE OR REPLACE FUNCTION juries_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% est en ajout seul (% interdit)', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION juries_grids_immutable() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'juries_grids : suppression interdite';
    END IF;
    IF NEW.criteria IS DISTINCT FROM OLD.criteria OR NEW.version IS DISTINCT FROM OLD.version
       OR NEW.kind IS DISTINCT FROM OLD.kind OR NEW.created_by_id IS DISTINCT FROM OLD.created_by_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.note IS DISTINCT FROM OLD.note THEN
        RAISE EXCEPTION 'juries_grids : seul l''etat actif peut changer';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER juries_grids_immutable
    BEFORE UPDATE OR DELETE ON juries_grids
    FOR EACH ROW EXECUTE FUNCTION juries_grids_immutable();
""" + "".join(
    f"""
CREATE TRIGGER {table}_append_only
    BEFORE UPDATE OR DELETE ON {table}
    FOR EACH ROW EXECUTE FUNCTION juries_append_only();
"""
    for table in APPEND_ONLY_TABLES
)

REVERSE = "".join(f"DROP TRIGGER IF EXISTS {table}_append_only ON {table};\n" for table in APPEND_ONLY_TABLES) + """
DROP TRIGGER IF EXISTS juries_grids_immutable ON juries_grids;
DROP FUNCTION IF EXISTS juries_grids_immutable();
DROP FUNCTION IF EXISTS juries_append_only();
"""


class Migration(migrations.Migration):
    dependencies = [("juries", "0001_initial")]
    operations = [migrations.RunSQL(SQL, REVERSE)]
