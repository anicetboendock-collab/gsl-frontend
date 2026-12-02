from django.db import migrations

# Journal en ajout seul impose par la base elle-meme (MoU tableau 14) : aucune
# modification ni suppression de ligne, meme par l'application. Seul un
# administrateur de base qui desactive le declencheur pourrait passer outre.
SQL = """
CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'audit_logs est en ajout seul (% interdit)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_no_update_delete
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();
"""

REVERSE = """
DROP TRIGGER IF EXISTS audit_logs_no_update_delete ON audit_logs;
DROP FUNCTION IF EXISTS audit_logs_append_only();
"""


class Migration(migrations.Migration):
    dependencies = [("core", "0002_audit_user_no_cascade")]
    operations = [migrations.RunSQL(SQL, REVERSE)]
