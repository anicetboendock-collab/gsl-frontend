"""Compte de demonstration du jury : « Jury Souverain » devient « Jury Special » (dossier v1.8).

Ne touche que la ligne exacte creee par l'ancien seed ; sans effet ailleurs.
"""

from django.db import migrations

OLD = "Me Henriette Mukeba (Jury Souverain)"
NEW = "Me Henriette Mukeba (Jury Spécial)"


def forward(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    User.objects.filter(email="jury@gcl.demo.cd", full_name=OLD).update(full_name=NEW)


def backward(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    User.objects.filter(email="jury@gcl.demo.cd", full_name=NEW).update(full_name=OLD)


class Migration(migrations.Migration):
    dependencies = [("accounts", "0008_user_consents")]
    operations = [migrations.RunPython(forward, backward)]
