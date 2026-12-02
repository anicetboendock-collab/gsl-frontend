import django.db.models.deletion
from django.db import migrations, models

# Tables documentees en ajout seul (docstring de dcl/models.py) et que l'application ne fait qu'inserer
# (services.fideles : tentatives de code ; services.kit : usages du kit) : meme declencheur que la migration 0002.
# Les comptes cites passent de SET_NULL a PROTECT : la mise a NULL a la suppression d'un compte serait une
# modification refusee par le declencheur (le compte est alors desactive, comme pour les autres historiques).
APPEND_ONLY_TABLES = ["dcl_code_tentatives", "dcl_ressource_usages"]

SQL = "".join(
    f"""
CREATE TRIGGER {table}_append_only
    BEFORE UPDATE OR DELETE ON {table}
    FOR EACH ROW EXECUTE FUNCTION dcl_append_only();
"""
    for table in APPEND_ONLY_TABLES
)

REVERSE = "".join(f"DROP TRIGGER IF EXISTS {table}_append_only ON {table};\n" for table in APPEND_ONLY_TABLES)


class Migration(migrations.Migration):
    dependencies = [("dcl", "0002_append_only_referentiels")]

    operations = [
        migrations.AlterField(
            model_name="codetentative",
            name="user",
            field=models.ForeignKey(
                blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="accounts.user"
            ),
        ),
        migrations.AlterField(
            model_name="ressourceusage",
            name="user",
            field=models.ForeignKey(
                blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="accounts.user"
            ),
        ),
        migrations.RunSQL(SQL, REVERSE),
    ]
