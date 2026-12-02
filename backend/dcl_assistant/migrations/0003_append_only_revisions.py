import django.db.models.deletion
from django.db import migrations, models

# Historique des modifications du plan (`PlanRevision`, section 8.2) : documente en ajout seul, desormais impose par
# la base (meme mecanisme que dcl/migrations/0002). L'application ne fait qu'inserer ; les cles etrangeres passent en
# PROTECT, car une suppression en cascade ou une mise a NULL serait refusee par le declencheur.
SQL = """
CREATE OR REPLACE FUNCTION dcl_assistant_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% est en ajout seul (% interdit)', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER dcl_assistant_revisions_append_only
    BEFORE UPDATE OR DELETE ON dcl_assistant_revisions
    FOR EACH ROW EXECUTE FUNCTION dcl_assistant_append_only();
"""

REVERSE = """
DROP TRIGGER IF EXISTS dcl_assistant_revisions_append_only ON dcl_assistant_revisions;
DROP FUNCTION IF EXISTS dcl_assistant_append_only();
"""


class Migration(migrations.Migration):
    dependencies = [("dcl_assistant", "0002_load_metiers")]

    operations = [
        migrations.AlterField(
            model_name="planrevision",
            name="plan",
            field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="revisions", to="dcl_assistant.businessplan"),
        ),
        migrations.AlterField(
            model_name="planrevision",
            name="author",
            field=models.ForeignKey(null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="accounts.user"),
        ),
        migrations.AlterField(
            model_name="planrevision",
            name="accompaniment",
            field=models.ForeignKey(
                blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="revisions", to="dcl_assistant.accompaniment"
            ),
        ),
        migrations.RunSQL(SQL, REVERSE),
    ]
