from django.db import migrations

# Versions, signatures, commentaires et decisions en ajout seul, imposes par la base
# elle-meme : aucune modification ni suppression de ligne, meme par l'application.
# Les jeux de parametres de reference ne peuvent que changer d'etat actif : leurs
# valeurs, leur numero et leur auteur sont immuables, et ils ne sont jamais supprimes.
APPEND_ONLY_TABLES = ["tco_versions", "tco_signatures", "tco_comments", "tco_reviews"]

SQL = """
CREATE OR REPLACE FUNCTION tco_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% est en ajout seul (% interdit)', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION tco_parameter_sets_immutable() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'tco_parameter_sets : suppression interdite';
    END IF;
    IF NEW.values IS DISTINCT FROM OLD.values OR NEW.version IS DISTINCT FROM OLD.version
       OR NEW.created_by_id IS DISTINCT FROM OLD.created_by_id OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.note IS DISTINCT FROM OLD.note THEN
        RAISE EXCEPTION 'tco_parameter_sets : seul l''etat actif peut changer';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tco_parameter_sets_immutable
    BEFORE UPDATE OR DELETE ON tco_parameter_sets
    FOR EACH ROW EXECUTE FUNCTION tco_parameter_sets_immutable();
""" + "".join(
    f"""
CREATE TRIGGER {table}_append_only
    BEFORE UPDATE OR DELETE ON {table}
    FOR EACH ROW EXECUTE FUNCTION tco_append_only();
"""
    for table in APPEND_ONLY_TABLES
)

REVERSE = "".join(f"DROP TRIGGER IF EXISTS {table}_append_only ON {table};\n" for table in APPEND_ONLY_TABLES) + """
DROP TRIGGER IF EXISTS tco_parameter_sets_immutable ON tco_parameter_sets;
DROP FUNCTION IF EXISTS tco_parameter_sets_immutable();
DROP FUNCTION IF EXISTS tco_append_only();
"""


class Migration(migrations.Migration):
    dependencies = [("tco", "0001_initial")]
    operations = [migrations.RunSQL(SQL, REVERSE)]
