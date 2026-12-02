from django.db import migrations

# Journal du Registre en ajout seul, impose par la base elle-meme : aucune modification ni suppression, meme par
# l'application (Partie F §10). La verification nocturne recalcule la chaine et detecte toute alteration.
APPEND_ONLY_TABLES = ["rpr_journal", "rpr_journal_verifications"]

SQL = """
CREATE OR REPLACE FUNCTION rpr_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% est en ajout seul (% interdit)', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;
""" + "".join(
    f"""
CREATE TRIGGER {t}_append_only BEFORE UPDATE OR DELETE ON {t}
    FOR EACH ROW EXECUTE FUNCTION rpr_append_only();
"""
    for t in APPEND_ONLY_TABLES
)

REVERSE = "".join(f"DROP TRIGGER IF EXISTS {t}_append_only ON {t};\n" for t in APPEND_ONLY_TABLES) + "DROP FUNCTION IF EXISTS rpr_append_only();\n"


def seed(apps, schema_editor):
    from ownership_registry import defaults

    SectorThreshold = apps.get_model("ownership_registry", "SectorThreshold")
    AlertSignal = apps.get_model("ownership_registry", "AlertSignal")
    TextVersion = apps.get_model("ownership_registry", "TextVersion")
    reason = "Annexe 5 du règlement GCL-RPR-2026-01 v1.1 (Art. 22, Loi n° 26/018 du 30 juin 2026)"
    for order, (code, label, group, natural, workers, general) in enumerate(defaults.THRESHOLDS, start=1):
        if not SectorThreshold.objects.filter(code=code).exists():
            SectorThreshold.objects.create(
                code=code,
                label=label,
                group=group,
                order=order,
                natural_person_threshold=natural,
                worker_threshold=workers,
                worker_general_rule=general,
                valid_from=defaults.VALID_FROM,
                change_reason=reason,
            )
    if not SectorThreshold.objects.filter(code=defaults.MINING_CODE).exists():
        SectorThreshold.objects.create(
            code=defaults.MINING_CODE,
            label=defaults.MINING_LABEL,
            order=100,
            natural_person_threshold=None,
            worker_threshold=None,
            sector_legislation=True,
            valid_from=defaults.VALID_FROM,
            change_reason="Secteur minier hors grille de l'Art. 22 (Code minier) — règlement, Art. 16 et Annexe 5",
        )
    for order, (code, label, checks, automatic) in enumerate(defaults.SIGNALS, start=1):
        AlertSignal.objects.get_or_create(code=code, defaults={"label": label, "checks": checks, "automatic": automatic, "annex3": True, "order": order})
    for order, (code, label, checks, automatic) in enumerate(defaults.EXTRA_SIGNALS, start=len(defaults.SIGNALS) + 1):
        AlertSignal.objects.get_or_create(code=code, defaults={"label": label, "checks": checks, "automatic": automatic, "annex3": False, "order": order})
    for code, version, body, provisional in defaults.TEXTS:
        TextVersion.objects.get_or_create(code=code, version=version, defaults={"body": body, "provisional": provisional, "active": True})


class Migration(migrations.Migration):
    dependencies = [("ownership_registry", "0001_initial")]
    operations = [migrations.RunSQL(SQL, REVERSE), migrations.RunPython(seed, migrations.RunPython.noop)]
