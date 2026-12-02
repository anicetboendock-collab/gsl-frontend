"""Chargement initial des 27 métiers en 7 familles (section 9) depuis `data/metiers.json`."""

from django.db import migrations


def load(apps, schema_editor):
    from dcl_assistant.catalog import seed

    seed(apps)


class Migration(migrations.Migration):
    dependencies = [("dcl_assistant", "0001_initial")]

    operations = [migrations.RunPython(load, migrations.RunPython.noop)]
