from django.db import migrations


def drop_legacy_index_flag(apps, schema_editor):
    # Ancien interrupteur sans garde de date ni double validation : remplace par `index_lso_publie` (faux par defaut).
    apps.get_model("arbitrage", "PlatformSetting").objects.filter(key="public_index_enabled").delete()


class Migration(migrations.Migration):
    dependencies = [("arbitrage", "0006_ivp_v2_title_accent")]

    operations = [
        migrations.RenameField(model_name="decision", old_name="certificate", new_name="decision_document"),
        migrations.RunPython(drop_legacy_index_flag, migrations.RunPython.noop),
    ]
