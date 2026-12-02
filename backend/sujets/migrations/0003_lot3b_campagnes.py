# Lot 3b (tableau de suivi, campagnes d'invitation). Depend de 0002 seulement ; les migrations paralleles des autres lots
# (0003_lot1_*, 0003_lot2*, 0003_lot3a_*) sont fusionnees au Lot 4 (`makemigrations --merge`, tables disjointes).
# Liste d'opposition des campagnes en AJOUT SEUL (declencheur `sujets_append_only` de 0002) : une desinscription
# n'est jamais effacee.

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
            name="OppositionCampagne",
            fields=[
                ("email_empreinte", models.CharField(max_length=64, primary_key=True, serialize=False)),
                ("source", models.CharField(default="LIEN", max_length=16)),
                ("cree_le", models.DateTimeField(auto_now_add=True)),
            ],
            options={
                "db_table": "sujets_campagnes_oppositions",
            },
        ),
        migrations.CreateModel(
            name="CampagneInvitation",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("nom", models.CharField(max_length=200)),
                (
                    "statut",
                    models.CharField(
                        choices=[
                            ("BROUILLON", "Brouillon (contacts importés, non envoyée)"),
                            ("ENVOYEE", "Envoyée (relances en cours)"),
                            ("ANNULEE", "Annulée"),
                        ],
                        db_index=True,
                        default="BROUILLON",
                        max_length=10,
                    ),
                ),
                (
                    "base_legale",
                    models.CharField(
                        choices=[
                            ("CONSENTEMENT", "Consentement des personnes concernées"),
                            ("INTERET_LEGITIME", "Intérêt légitime (prospection professionnelle B2B)"),
                            ("MISSION_INTERET_PUBLIC", "Mission d'intérêt public du Programme"),
                            ("CONTRAT", "Exécution d'une convention ou d'un partenariat"),
                        ],
                        max_length=24,
                    ),
                ),
                ("base_legale_details", models.TextField()),
                ("origine_fichier", models.CharField(max_length=300)),
                ("fichier_empreinte", models.CharField(max_length=64)),
                ("sujets_codes", models.JSONField(blank=True, default=list)),
                ("guichets", models.JSONField(blank=True, default=list)),
                ("province", models.CharField(blank=True, default="", max_length=60)),
                (
                    "lien",
                    models.CharField(
                        choices=[("SUJETS", "Lien direct vers chaque sujet"), ("SECTEUR", "Lien vers la liste des sujets du secteur")],
                        default="SUJETS",
                        max_length=8,
                    ),
                ),
                ("relances_actives", models.BooleanField(default=True)),
                ("nb_lignes", models.PositiveIntegerField(default=0)),
                ("rejets", models.JSONField(blank=True, default=list)),
                ("cree_le", models.DateTimeField(auto_now_add=True)),
                ("lancee_le", models.DateTimeField(blank=True, null=True)),
                ("annulee_le", models.DateTimeField(blank=True, null=True)),
                ("cree_par", models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to="accounts.user")),
                (
                    "lancee_par",
                    models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to="accounts.user"),
                ),
                (
                    "sujets",
                    models.ManyToManyField(
                        blank=True, db_table="sujets_campagnes_sujets", related_name="campagnes_invitation", to="sujets.sujet"
                    ),
                ),
            ],
            options={
                "db_table": "sujets_campagnes",
                "ordering": ["-cree_le"],
            },
        ),
        migrations.CreateModel(
            name="ObservationSuivi",
            fields=[
                (
                    "sujet",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        primary_key=True,
                        related_name="observation_suivi",
                        serialize=False,
                        to="sujets.sujet",
                    ),
                ),
                ("observations", models.TextField(blank=True, default="")),
                (
                    "porteur_retenu",
                    models.CharField(
                        blank=True,
                        choices=[
                            ("ETUDIANTS", "Étudiants-chercheurs"),
                            ("BINOME", "Binôme entreprise-étudiant"),
                            ("MPME", "MPME"),
                            ("START_UP", "Start-up"),
                            ("CO_INCUBATION", "Co-incubation"),
                            ("CO_RESEARCH", "Co-Research & Tech Transfer"),
                        ],
                        default="",
                        max_length=16,
                    ),
                ),
                ("modifie_le", models.DateTimeField(auto_now=True)),
                (
                    "modifie_par",
                    models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to="accounts.user"),
                ),
            ],
            options={
                "db_table": "sujets_observations_suivi",
            },
        ),
        migrations.CreateModel(
            name="InvitationCampagne",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("contact_chiffre", models.TextField()),
                ("email_empreinte", models.CharField(db_index=True, max_length=64)),
                (
                    "type_contact",
                    models.CharField(
                        choices=[
                            ("ENTREPRISE", "Entreprise"),
                            ("INSTITUTION", "Institution ou administration"),
                            ("FEDERATION", "Fédération professionnelle"),
                            ("CHAMBRE", "Chambre de commerce"),
                            ("REGIE", "Régie ou entreprise publique"),
                            ("AUTRE", "Autre"),
                        ],
                        default="ENTREPRISE",
                        max_length=12,
                    ),
                ),
                ("province", models.CharField(blank=True, default="", max_length=60)),
                (
                    "statut",
                    models.CharField(
                        choices=[
                            ("A_ENVOYER", "À envoyer"),
                            ("ENVOYEE", "Envoyée"),
                            ("ECHEC", "Échec d'envoi"),
                            ("OPPOSITION", "Non envoyée : adresse désinscrite"),
                            ("ANNULEE", "Annulée avec la campagne"),
                        ],
                        default="A_ENVOYER",
                        max_length=10,
                    ),
                ),
                ("jeton_empreinte", models.CharField(max_length=64, unique=True)),
                ("expire_le", models.DateTimeField(blank=True, null=True)),
                ("envoyee_le", models.DateTimeField(blank=True, null=True)),
                ("relances", models.PositiveSmallIntegerField(default=0)),
                ("derniere_relance_le", models.DateTimeField(blank=True, null=True)),
                ("erreur", models.CharField(blank=True, default="", max_length=200)),
                ("consultee_le", models.DateTimeField(blank=True, null=True)),
                ("utilisee_le", models.DateTimeField(blank=True, null=True)),
                ("cree_le", models.DateTimeField(auto_now_add=True)),
                (
                    "campagne",
                    models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="invitations", to="sujets.campagneinvitation"),
                ),
                (
                    "user",
                    models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to="accounts.user"),
                ),
                (
                    "utilisee_par",
                    models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to="accounts.user"),
                ),
            ],
            options={
                "db_table": "sujets_campagnes_invitations",
                "ordering": ["cree_le"],
                "indexes": [models.Index(fields=["statut", "envoyee_le"], name="sujets_camp_inv_relance_idx")],
                "constraints": [models.UniqueConstraint(fields=("campagne", "email_empreinte"), name="uniq_invitation_campagne_email")],
            },
        ),
        migrations.RunSQL(
            "CREATE TRIGGER sujets_campagnes_oppositions_append_only BEFORE UPDATE OR DELETE ON sujets_campagnes_oppositions "
            "FOR EACH ROW EXECUTE FUNCTION sujets_append_only();",
            "DROP TRIGGER IF EXISTS sujets_campagnes_oppositions_append_only ON sujets_campagnes_oppositions;",
        ),
    ]
