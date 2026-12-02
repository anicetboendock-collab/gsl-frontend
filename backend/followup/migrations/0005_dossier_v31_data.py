from django.db import migrations

# Dossier v3.1 (Partie C, section 1) :
# - fil d'echanges du projet en ajout seul, comme le reste de l'historique (migration 0002) ;
# - promotion des dossiers existants : annee de debut du projet (a defaut, de creation) ;
# - validation du tuteur industriel exigee pour les projets finances par une entreprise (c'etait
#   l'avis attendu jusqu'ici) ; l'administration ajuste le reglage avant la signature des nouvelles conventions.
# Les versements deja enregistres a la main restent tels quels (source MANUEL : historique).
SQL = """
CREATE TRIGGER followup_messages_append_only
    BEFORE UPDATE OR DELETE ON followup_messages
    FOR EACH ROW EXECUTE FUNCTION followup_append_only();
"""
REVERSE = "DROP TRIGGER IF EXISTS followup_messages_append_only ON followup_messages;"


def fill(apps, schema_editor):
    follow_up_model = apps.get_model("followup", "FollowUp")
    for follow_up in follow_up_model.objects.all():
        day = follow_up.start_date or follow_up.created_at.date()
        follow_up.promotion = follow_up.promotion or str(day.year)
        follow_up.tutor_validation_required = follow_up.funder_kind == "COMPANY" and bool(follow_up.funder_company_id)
        follow_up.save(update_fields=["promotion", "tutor_validation_required"])


class Migration(migrations.Migration):
    dependencies = [("followup", "0004_dossier_v31_tranches")]
    operations = [migrations.RunSQL(SQL, REVERSE), migrations.RunPython(fill, migrations.RunPython.noop)]
