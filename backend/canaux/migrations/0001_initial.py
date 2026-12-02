# Note GCL-SITE-2026-11-RIT : compteur agrege des visites arrivees par ?canal= (Guichet Brevets, Reserve des ingenieurs).
# Nouvelle table seulement ; aucun modele existant n'est modifie.

from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="CanalVisit",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("canal", models.CharField(max_length=16)),
                (
                    "page",
                    models.CharField(
                        choices=[
                            ("GUICHET_BREVETS", "/guichet-brevets"),
                            ("GUICHET_BREVETS_EN", "/en/guichet-brevets"),
                            ("RESERVE_INGENIEURS", "/reserve-ingenieurs"),
                        ],
                        max_length=32,
                    ),
                ),
                ("day", models.DateField()),
                ("count", models.PositiveIntegerField(default=0)),
            ],
            options={
                "db_table": "canal_visits",
                "ordering": ["-day", "canal"],
                "constraints": [models.UniqueConstraint(fields=("canal", "page", "day"), name="uniq_canal_visit")],
            },
        ),
    ]
