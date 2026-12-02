"""
Table de routage initiale (fiche B12) : tout vers contact@, sauf « Question
technique » vers support@ et les donnees personnelles vers protection.donnees@.
A confirmer par la direction (mode d'emploi, section 7) puis a modifier depuis
/admin/routage.
"""
from django.db import migrations


def seed(apps, schema_editor):
    from contact.catalog import default_routing_email, routing_catalog

    RoutingRule = apps.get_model("contact", "RoutingRule")
    for scope, code, _label in routing_catalog():
        RoutingRule.objects.get_or_create(scope=scope, code=code, defaults={"email": default_routing_email(scope, code)})


class Migration(migrations.Migration):
    dependencies = [("contact", "0001_initial")]

    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
