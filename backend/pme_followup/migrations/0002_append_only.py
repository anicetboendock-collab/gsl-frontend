from django.db import migrations

# Pieces deposees, clotures d'etape (et leurs pieces), pieces et decisions des dossiers
# d'Attestation GCL et historique du parcours en ajout seul, imposes par la base elle-meme :
# aucune modification ni suppression de ligne, meme par l'application. Une cloture refusee a tort
# se corrige par une nouvelle cloture, jamais par une modification.
APPEND_ONLY_TABLES = [
    "pme_step_pieces",
    "pme_step_closures",
    "pme_closure_pieces",
    "pme_attestation_pieces",
    "pme_attestation_decisions",
    "pme_journey_events",
]

SQL = """
CREATE OR REPLACE FUNCTION pme_followup_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% est en ajout seul (% interdit)', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;
""" + "".join(
    f"""
CREATE TRIGGER {table}_append_only
    BEFORE UPDATE OR DELETE ON {table}
    FOR EACH ROW EXECUTE FUNCTION pme_followup_append_only();
"""
    for table in APPEND_ONLY_TABLES
)

REVERSE = "".join(f"DROP TRIGGER IF EXISTS {table}_append_only ON {table};\n" for table in APPEND_ONLY_TABLES) + """
DROP FUNCTION IF EXISTS pme_followup_append_only();
"""


class Migration(migrations.Migration):
    dependencies = [("pme_followup", "0001_initial")]
    operations = [migrations.RunSQL(SQL, REVERSE)]
