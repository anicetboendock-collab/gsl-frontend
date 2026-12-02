# Lot 2a (routage et espaces de lecture) : propositions d'appui (encadrer, porter, co-porter, accueillir les essais,
# contribuer). Depend de 0002 comme les autres migrations paralleles des lots 1 a 3 (fusion au Lot 4).

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0016_role_tech_committee"),
        ("sujets", "0002_append_only"),
    ]

    operations = [
        migrations.CreateModel(
            name="PropositionAppui",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                (
                    "nature",
                    models.CharField(
                        choices=[
                            ("ENCADRER", "Se propose comme encadreur"),
                            ("PORTER", "Propose de porter le sujet"),
                            ("CO_PORTER", "Propose de co-porter le sujet"),
                            ("ACCUEILLIR_ESSAIS", "Propose d'accueillir les essais (plateau technique)"),
                            ("CONTRIBUER", "Propose une contribution de partenaire"),
                        ],
                        max_length=20,
                    ),
                ),
                ("contributions", models.JSONField(blank=True, default=list)),
                ("message", models.TextField(blank=True, default="")),
                ("statut", models.CharField(choices=[("ACTIVE", "Proposée"), ("RETIREE", "Retirée")], default="ACTIVE", max_length=8)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "sujet",
                    models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="propositions_appui", to="sujets.sujet"),
                ),
                (
                    "user",
                    models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="propositions_appui", to="accounts.user"),
                ),
            ],
            options={
                "db_table": "sujets_propositions_appui",
                "ordering": ["created_at"],
                "indexes": [models.Index(fields=["sujet", "statut"], name="sujets_appui_sujet_statut_idx")],
                "constraints": [models.UniqueConstraint(fields=("sujet", "user", "nature"), name="uniq_proposition_appui")],
            },
        ),
    ]
