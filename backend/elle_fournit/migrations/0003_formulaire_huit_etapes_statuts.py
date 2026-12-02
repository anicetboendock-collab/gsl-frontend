# Note GCL-SITE-2026-11-EF (19 novembre 2026) : formulaire en huit etapes, statuts de l'annexe C.4 avec historique,
# doublons telephone et courriel, donnees sensibles chiffrees, numero de dossier EF27-000001.
# Ne touche qu'aux modeles de candidature (ElleFournitApplication, ElleFournitPiece, nouvel ElleFournitStatusChange).

import re
import uuid

import django.db.models.deletion
from django.db import migrations, models
from django.db.models import Q

SUBMITTED = ~Q(status="DRAFT")


def renumber(apps, schema_editor):
    """Numeros de demonstration GCL-EF-2027-00001 -> EF27-000001 (aucune candidature reelle avant l'ouverture)."""
    Application = apps.get_model("elle_fournit", "ElleFournitApplication")
    for application in Application.objects.exclude(reference=None):
        match = re.fullmatch(r"GCL-EF-2027-(\d+)", application.reference or "")
        if match:
            application.reference = f"EF27-{int(match.group(1)):06d}"
            application.save(update_fields=["reference"])


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0017_role_lso_committee"),
        ("elle_fournit", "0002_pages_publiques_partenaires_canaux"),
    ]

    operations = [
        migrations.AlterField(
            model_name="ellefournitapplication",
            name="status",
            field=models.CharField(
                choices=[
                    ("DRAFT", "Brouillon"),
                    ("SUBMITTED", "Soumise"),
                    ("INCOMPLETE", "Incomplète"),
                    ("ELIGIBLE", "Éligible"),
                    ("DIAGNOSED", "Diagnostiquée"),
                    ("SELECTED", "Sélectionnée"),
                    ("WAITLIST", "Liste d’attente"),
                    ("NOT_RETAINED", "Non retenue"),
                    ("EXCLUDED", "Exclue"),
                ],
                default="DRAFT",
                max_length=20,
            ),
        ),
        migrations.AlterField(model_name="ellefournitpiece", name="slot", field=models.CharField(max_length=30)),
        migrations.AddField(model_name="ellefournitapplication", name="phone_key", field=models.CharField(blank=True, default="", max_length=20)),
        migrations.AddField(model_name="ellefournitapplication", name="email_key", field=models.CharField(blank=True, default="", max_length=255)),
        migrations.AddField(model_name="ellefournitapplication", name="inclusion", field=models.JSONField(blank=True, default=list)),
        migrations.AddField(model_name="ellefournitapplication", name="sensitive_data", field=models.TextField(blank=True, default="")),
        migrations.AddField(model_name="ellefournitapplication", name="status_reason", field=models.TextField(blank=True, default="")),
        migrations.AddField(model_name="ellefournitapplication", name="status_changed_at", field=models.DateTimeField(blank=True, null=True)),
        migrations.RemoveConstraint(model_name="ellefournitapplication", name="uniq_elle_fournit_rccm"),
        migrations.RemoveConstraint(model_name="ellefournitapplication", name="uniq_elle_fournit_idnat"),
        migrations.RemoveConstraint(model_name="ellefournitapplication", name="uniq_elle_fournit_nif"),
        migrations.AddConstraint(
            model_name="ellefournitapplication",
            constraint=models.UniqueConstraint(condition=SUBMITTED & ~Q(rccm_key=""), fields=("campaign", "rccm_key"), name="uniq_elle_fournit_rccm"),
        ),
        migrations.AddConstraint(
            model_name="ellefournitapplication",
            constraint=models.UniqueConstraint(condition=SUBMITTED & ~Q(idnat_key=""), fields=("campaign", "idnat_key"), name="uniq_elle_fournit_idnat"),
        ),
        migrations.AddConstraint(
            model_name="ellefournitapplication",
            constraint=models.UniqueConstraint(condition=SUBMITTED & ~Q(nif_key=""), fields=("campaign", "nif_key"), name="uniq_elle_fournit_nif"),
        ),
        migrations.AddConstraint(
            model_name="ellefournitapplication",
            constraint=models.UniqueConstraint(condition=SUBMITTED & ~Q(phone_key=""), fields=("campaign", "phone_key"), name="uniq_elle_fournit_phone"),
        ),
        migrations.AddConstraint(
            model_name="ellefournitapplication",
            constraint=models.UniqueConstraint(condition=SUBMITTED & ~Q(email_key=""), fields=("campaign", "email_key"), name="uniq_elle_fournit_email"),
        ),
        migrations.CreateModel(
            name="ElleFournitStatusChange",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                (
                    "from_status",
                    models.CharField(
                        choices=[
                            ("DRAFT", "Brouillon"),
                            ("SUBMITTED", "Soumise"),
                            ("INCOMPLETE", "Incomplète"),
                            ("ELIGIBLE", "Éligible"),
                            ("DIAGNOSED", "Diagnostiquée"),
                            ("SELECTED", "Sélectionnée"),
                            ("WAITLIST", "Liste d’attente"),
                            ("NOT_RETAINED", "Non retenue"),
                            ("EXCLUDED", "Exclue"),
                        ],
                        max_length=20,
                    ),
                ),
                (
                    "to_status",
                    models.CharField(
                        choices=[
                            ("DRAFT", "Brouillon"),
                            ("SUBMITTED", "Soumise"),
                            ("INCOMPLETE", "Incomplète"),
                            ("ELIGIBLE", "Éligible"),
                            ("DIAGNOSED", "Diagnostiquée"),
                            ("SELECTED", "Sélectionnée"),
                            ("WAITLIST", "Liste d’attente"),
                            ("NOT_RETAINED", "Non retenue"),
                            ("EXCLUDED", "Exclue"),
                        ],
                        max_length=20,
                    ),
                ),
                ("reason", models.TextField(blank=True, default="")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "application",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE, related_name="status_changes", to="elle_fournit.ellefournitapplication"
                    ),
                ),
                (
                    "changed_by",
                    models.ForeignKey(
                        null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to="accounts.user"
                    ),
                ),
            ],
            options={"db_table": "elle_fournit_status_changes", "ordering": ["created_at"]},
        ),
        migrations.RunPython(renumber, migrations.RunPython.noop),
    ]
