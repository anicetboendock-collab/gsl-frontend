# Pages publiques Elle Fournit (note GCL-SITE-2026-11-EF, chapitres 1 et 6) : NOUVEAUX modeles seulement
# (demandes partenaires et acheteurs, canaux ?canal=). Ne modifie aucun modele existant de l'application.

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0017_role_lso_committee"),
        ("documents", "0008_libelles_mpme_attestation"),
        ("elle_fournit", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="ElleFournitPartnerRequest",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("reference", models.CharField(max_length=24, unique=True)),
                ("kind", models.CharField(choices=[("PARTENAIRE", "Partenaire ou sponsor"), ("ACHETEUR", "Acheteur")], max_length=12)),
                ("campaign", models.CharField(default="2027", max_length=8)),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("NOUVELLE", "Nouvelle"),
                            ("CONTACTEE", "Contactée"),
                            ("DOSSIER_ENVOYE", "Dossier envoyé"),
                            ("EN_NEGOCIATION", "En négociation"),
                            ("CONVENTION_SIGNEE", "Convention signée"),
                            ("REFUSEE", "Refusée"),
                        ],
                        default="NOUVELLE",
                        max_length=20,
                    ),
                ),
                ("organization", models.CharField(max_length=200)),
                ("sector", models.CharField(max_length=120)),
                ("organization_type", models.CharField(max_length=20)),
                ("contact_name", models.CharField(max_length=120)),
                ("contact_function", models.CharField(max_length=120)),
                ("phone", models.CharField(max_length=30)),
                ("whatsapp", models.CharField(blank=True, default="", max_length=30)),
                ("email", models.EmailField(max_length=255)),
                ("formula", models.CharField(blank=True, default="", max_length=20)),
                ("activity", models.CharField(blank=True, default="", max_length=20)),
                ("message", models.TextField(blank=True, default="")),
                ("lang", models.CharField(default="fr", max_length=5)),
                ("canal", models.CharField(blank=True, default="", max_length=16)),
                ("consent_at", models.DateTimeField()),
                ("ip_hash", models.CharField(blank=True, default="", max_length=64)),
                ("admin_notes", models.TextField(blank=True, default="")),
                ("convention_signed_on", models.DateField(blank=True, null=True)),
                ("convention_reference", models.CharField(blank=True, default="", max_length=120)),
                ("supports_validated", models.BooleanField(default=False)),
                ("supports_validated_at", models.DateTimeField(blank=True, null=True)),
                ("public_name", models.CharField(blank=True, default="", max_length=200)),
                ("status_changed_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "logo",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="elle_fournit_partner_logos",
                        to="documents.document",
                    ),
                ),
            ],
            options={
                "db_table": "elle_fournit_partner_requests",
                "ordering": ["-created_at"],
                "indexes": [models.Index(fields=["kind", "status"], name="ef_partner_kind_status_idx")],
            },
        ),
        migrations.CreateModel(
            name="ElleFournitCanalVisit",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("canal", models.CharField(max_length=16)),
                (
                    "page",
                    models.CharField(
                        choices=[
                            ("ACCUEIL", "/elle-fournit"),
                            ("PARTENAIRES", "/elle-fournit/partenaires"),
                            ("ACHETEURS", "/elle-fournit/acheteurs"),
                            ("INDICE", "/elle-fournit/indice"),
                        ],
                        max_length=12,
                    ),
                ),
                ("day", models.DateField()),
                ("count", models.PositiveIntegerField(default=0)),
            ],
            options={
                "db_table": "elle_fournit_canal_visits",
                "ordering": ["-day", "canal"],
                "constraints": [models.UniqueConstraint(fields=("canal", "page", "day"), name="uniq_elle_fournit_canal_visit")],
            },
        ),
        migrations.CreateModel(
            name="ElleFournitCanalAttribution",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("campaign", models.CharField(max_length=8)),
                ("canal", models.CharField(max_length=16)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "user",
                    models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="elle_fournit_canals", to="accounts.user"),
                ),
            ],
            options={
                "db_table": "elle_fournit_canal_attributions",
                "constraints": [models.UniqueConstraint(fields=("user", "campaign"), name="uniq_elle_fournit_canal_user_campaign")],
            },
        ),
    ]
