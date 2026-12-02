from django.db import migrations

# Historique des versions, depots et recalculs en AJOUT SEUL, impose par la base (meme mecanisme que
# dcl_assistant/migrations/0003) : aucune mise a jour ni suppression, meme par erreur de code.
TABLES = ("classeurs_versions_exemplaire", "classeurs_depots", "classeurs_recalculs")
SQL = """
CREATE OR REPLACE FUNCTION classeurs_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% est en ajout seul (% interdit)', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;
""" + "".join(
    f"CREATE TRIGGER {t}_append_only BEFORE UPDATE OR DELETE ON {t} FOR EACH ROW EXECUTE FUNCTION classeurs_append_only();\n" for t in TABLES
)
REVERSE = "".join(f"DROP TRIGGER IF EXISTS {t}_append_only ON {t};\n" for t in TABLES) + "DROP FUNCTION IF EXISTS classeurs_append_only();"

# Classeur pilote (specification GCL-CLS-2026-01-DEV, section 2) : seul outil equipe dans ce lot. Profils autorises : ceux
# qui telechargeaient deja le classeur DTI (dashboards.catalog.TOOL_DOWNLOADS : candidat, encadreur, laboratoire).
DTI = {
    "code": "DTI-2026-01",
    "reference": "GCL-DTI-2026-01-CLS",
    "libelle": "Classeur du Dossier technique d'industrialisation",
    "roles": ["STUDENT", "RESEARCHER", "PROFESSOR", "EXPERT", "RESEARCH_CENTER"],
}


def creer_outil(apps, schema_editor):
    Outil = apps.get_model("classeurs", "Outil")
    Outil.objects.get_or_create(code=DTI["code"], defaults={k: v for k, v in DTI.items() if k != "code"})


def supprimer_outil(apps, schema_editor):
    Outil = apps.get_model("classeurs", "Outil")
    Outil.objects.filter(code=DTI["code"], dernier_numero=0, versions__isnull=True).delete()


class Migration(migrations.Migration):
    dependencies = [("classeurs", "0001_initial")]

    operations = [
        migrations.RunSQL(SQL, REVERSE),
        migrations.RunPython(creer_outil, supprimer_outil),
    ]
