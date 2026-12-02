from django.db import migrations

# Documents officiels et revocations en ajout seul, imposes par la base elle-meme : un document
# delivre n'est jamais modifie ni supprime, meme par l'application ; sa revocation est une ligne
# distincte de `official_document_revocations`, elle aussi immuable.
APPEND_ONLY_TABLES = ["official_documents", "official_document_revocations"]

SQL = """
CREATE OR REPLACE FUNCTION official_documents_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% est en ajout seul (% interdit)', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;
""" + "".join(
    f"""
CREATE TRIGGER {table}_append_only
    BEFORE UPDATE OR DELETE ON {table}
    FOR EACH ROW EXECUTE FUNCTION official_documents_append_only();
"""
    for table in APPEND_ONLY_TABLES
)

REVERSE = "".join(f"DROP TRIGGER IF EXISTS {table}_append_only ON {table};\n" for table in APPEND_ONLY_TABLES) + (
    "DROP FUNCTION IF EXISTS official_documents_append_only();\n"
)


class Migration(migrations.Migration):
    dependencies = [("documents", "0002_official_documents")]
    operations = [migrations.RunSQL(SQL, REVERSE)]
