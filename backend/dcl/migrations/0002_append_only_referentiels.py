import datetime
from zoneinfo import ZoneInfo

from django.db import migrations

# Traçabilite imposee par la base : journal de la communaute, historique des statuts, avis GCL, lignes et
# signatures des PV de comptage en ajout seul (aucune modification ni suppression, meme par l'application).
# Un PV signe se corrige par un PV rectificatif motive, jamais par une modification.
APPEND_ONLY_TABLES = ["dcl_journal_eglise", "dcl_projet_historique", "dcl_projet_avis", "dcl_pv_lignes", "dcl_pv_signatures"]

SQL = """
CREATE OR REPLACE FUNCTION dcl_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% est en ajout seul (% interdit)', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;
""" + "".join(
    f"""
CREATE TRIGGER {table}_append_only
    BEFORE UPDATE OR DELETE ON {table}
    FOR EACH ROW EXECUTE FUNCTION dcl_append_only();
"""
    for table in APPEND_ONLY_TABLES
)

REVERSE = "".join(f"DROP TRIGGER IF EXISTS {table}_append_only ON {table};\n" for table in APPEND_ONLY_TABLES) + (
    "DROP FUNCTION IF EXISTS dcl_append_only();\n"
)

# Listes de departements par defaut (specification §2 bis), modifiables ensuite par GCL.
DEPARTEMENTS = {
    "CHRETIEN_DIMANCHE": [
        "Jeunesse", "Mamans / femmes", "Hommes", "Chorale et louange", "Intercession", "Évangélisation",
        "École du dimanche", "Protocole et accueil", "Diaconat et social", "Finances et trésorerie",
        "Communication et médias", "Autre",
    ],
    "MUSULMAN_VENDREDI": [
        "Comité de la mosquée", "Enseignement (madrasa)", "Association des femmes", "Jeunesse", "Appel à la prière",
        "Social et entraide", "Finances", "Autre",
    ],
    "ADVENTISTE_SABBAT": [
        "Anciens", "Diacres et diaconesses", "École du sabbat", "Jeunesse adventiste", "Ministère de la femme",
        "Ministère des hommes", "Intendance", "Santé et tempérance", "Musique", "Communication", "Autre",
    ],
}

KINSHASA = ZoneInfo("Africa/Kinshasa")


def load(apps, schema_editor):
    Departement = apps.get_model("dcl", "DepartementRef")
    PrixEdition = apps.get_model("dcl", "PrixEdition")
    for tradition, libelles in DEPARTEMENTS.items():
        for ordre, libelle in enumerate(libelles):
            Departement.objects.get_or_create(tradition=tradition, libelle=libelle, defaults={"ordre": ordre})
    # Regles du Prix par edition (pack, `parametre_prix`) : 30 juin, 23 h 59, heure de Kinshasa.
    for edition, critere in ((2027, "FIDELES_INSCRITS"), (2028, "ENTREPRISES_CREEES")):
        PrixEdition.objects.get_or_create(
            edition=edition,
            defaults={"critere": critere, "date_arret": datetime.datetime(edition, 6, 30, 23, 59, tzinfo=KINSHASA), "seuil_sondage": "0.10"},
        )


class Migration(migrations.Migration):
    dependencies = [("dcl", "0001_initial")]
    operations = [migrations.RunSQL(SQL, REVERSE), migrations.RunPython(load, migrations.RunPython.noop)]
