from django.db import migrations

# Versions du cahier des charges et historique des sujets en AJOUT SEUL, impose par la base elle-meme : aucune
# modification ni suppression, meme par l'application (plan d'integration §5.1 et §5.2). Une version validee ne peut
# donc jamais etre reecrite ; un re-import du catalogue cree une nouvelle version si le contenu a change.
APPEND_ONLY_TABLES = ["sujets_cahier_versions", "sujets_historique"]

SQL = """
CREATE OR REPLACE FUNCTION sujets_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% est en ajout seul (% interdit)', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;
""" + "".join(
    f"""
CREATE TRIGGER {t}_append_only BEFORE UPDATE OR DELETE ON {t}
    FOR EACH ROW EXECUTE FUNCTION sujets_append_only();
"""
    for t in APPEND_ONLY_TABLES
)

REVERSE = "".join(f"DROP TRIGGER IF EXISTS {t}_append_only ON {t};\n" for t in APPEND_ONLY_TABLES) + "DROP FUNCTION IF EXISTS sujets_append_only();\n"


class Migration(migrations.Migration):
    dependencies = [("sujets", "0001_initial")]
    operations = [migrations.RunSQL(SQL, REVERSE)]
