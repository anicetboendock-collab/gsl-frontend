# Lot 1 (catalogue et circuit de validation). Depend de 0002 seulement ; les migrations paralleles des Lots 2 et 3
# (0003_lot2b_*, 0003_lot3*) sont fusionnees au Lot 4 (`makemigrations --merge`, tables disjointes).

import uuid

import django.db.models.deletion
from django.db import migrations, models

# Copie figee de `sujets.validation_models.LOT1_APPEND_ONLY_TABLES` (une migration ne depend pas du code courant).
LOT1_APPEND_ONLY_TABLES = (
    "sujets_affichages_cahier",
    "sujets_validations",
    "sujets_validation_complements",
    "sujets_validation_verifications",
    "sujets_versions_a_confirmer",
    "sujets_confirmations_version",
    "sujets_lettres_interet",
    "sujets_relances",
)

# Tables en ajout seul : la fonction `sujets_append_only()` (migration 0002) refuse toute modification et suppression.
APPEND_ONLY_SQL = "".join(
    f"""
CREATE TRIGGER {t}_append_only BEFORE UPDATE OR DELETE ON {t}
    FOR EACH ROW EXECUTE FUNCTION sujets_append_only();
"""
    for t in LOT1_APPEND_ONLY_TABLES
)
APPEND_ONLY_REVERSE = "".join(f"DROP TRIGGER IF EXISTS {t}_append_only ON {t};\n" for t in LOT1_APPEND_ONLY_TABLES)

# Numero de validation (VAL-2026-000123) et de lettre d'interet (LI-2026-000045) : sequences sans trou de concurrence.
SEQUENCES_SQL = "CREATE SEQUENCE IF NOT EXISTS sujets_validation_numero_seq; CREATE SEQUENCE IF NOT EXISTS sujets_lettre_numero_seq;"
SEQUENCES_REVERSE = "DROP SEQUENCE IF EXISTS sujets_validation_numero_seq; DROP SEQUENCE IF EXISTS sujets_lettre_numero_seq;"


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0016_role_tech_committee"),
        ("sujets", "0002_append_only"),
    ]

    operations = [
        migrations.AlterField(
            model_name="sujethistorique",
            name="evenement",
            field=models.CharField(
                choices=[
                    ("IMPORT", "Import du catalogue"),
                    ("PUBLICATION", "Publication"),
                    ("TRANSITION", "Changement de statut"),
                    ("NOUVELLE_VERSION", "Nouvelle version du cahier des charges"),
                    ("CORRECTION", "Correction d'une clé de routage"),
                    ("VALIDATION", "Validation reçue"),
                    ("VERIFICATION", "Vérification d'une validation"),
                    ("CONFIRMATION", "Réponse à une nouvelle version du cahier"),
                    ("PROPOSITION", "Proposition de sujet (revue de recevabilité)"),
                    ("RELANCE", "Relance d'une validation en attente"),
                    ("VERROU", "Verrou rapproché ou transformé"),
                ],
                max_length=20,
            ),
        ),
        migrations.CreateModel(
            name="AffichageCahier",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("contexte", models.CharField(default="VALIDATION", max_length=16)),
                ("affiche_le", models.DateTimeField(auto_now_add=True)),
                ("sujet", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="affichages", to="sujets.sujet")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="+", to="accounts.user")),
                (
                    "version",
                    models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="affichages", to="sujets.cahierversion"),
                ),
            ],
            options={
                "db_table": "sujets_affichages_cahier",
            },
        ),
        migrations.CreateModel(
            name="PropositionSujet",
            fields=[
                (
                    "sujet",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.PROTECT,
                        primary_key=True,
                        related_name="proposition",
                        serialize=False,
                        to="sujets.sujet",
                    ),
                ),
                ("qualite", models.CharField(default="ENTREPRISE", max_length=12)),
                ("organisation", models.CharField(blank=True, default="", max_length=200)),
                ("anonyme", models.BooleanField(default=False)),
                ("produit_actuel", models.TextField(blank=True, default="")),
                ("engagements", models.JSONField(blank=True, default=list)),
                ("confidentiel_chiffre", models.TextField(blank=True, default="")),
                (
                    "statut",
                    models.CharField(
                        choices=[
                            ("EN_REVUE", "En revue de recevabilité"),
                            ("AJUSTEMENTS_PROPOSES", "Ajustements proposés à l'auteur"),
                            ("RECEVABLE", "Déclaré recevable"),
                            ("NON_RECEVABLE", "Non recevable"),
                        ],
                        default="EN_REVUE",
                        max_length=24,
                    ),
                ),
                ("echeance_revue", models.DateField()),
                ("ajustements", models.JSONField(blank=True, null=True)),
                ("ajustements_message", models.TextField(blank=True, default="")),
                ("reponse_auteur", models.TextField(blank=True, default="")),
                ("motif", models.TextField(blank=True, default="")),
                ("code_provisoire", models.CharField(max_length=40)),
                ("examine_le", models.DateTimeField(blank=True, null=True)),
                ("cree_le", models.DateTimeField(auto_now_add=True)),
                ("modifie_le", models.DateTimeField(auto_now=True)),
                (
                    "auteur",
                    models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="propositions_sujets", to="accounts.user"),
                ),
                (
                    "examine_par",
                    models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to="accounts.user"),
                ),
            ],
            options={
                "db_table": "sujets_propositions",
                "ordering": ["cree_le"],
            },
        ),
        migrations.CreateModel(
            name="RelanceValidation",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("destinataires", models.JSONField(default=list)),
                ("cree_le", models.DateTimeField(auto_now_add=True)),
                (
                    "acteur",
                    models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="accounts.user"),
                ),
                ("sujet", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="relances", to="sujets.sujet")),
            ],
            options={
                "db_table": "sujets_relances",
                "ordering": ["cree_le"],
            },
        ),
        migrations.CreateModel(
            name="Validation",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("numero", models.CharField(max_length=20, unique=True)),
                ("empreinte", models.CharField(max_length=64)),
                ("affiche_le", models.DateTimeField(blank=True, null=True)),
                (
                    "type",
                    models.CharField(
                        choices=[
                            ("DONNEUR_ORDRE", "Validation du donneur d'ordre"),
                            ("INSTITUTIONNELLE", "Validation institutionnelle"),
                            ("AUTEUR", "Validation par l'auteur du sujet proposé"),
                        ],
                        max_length=16,
                    ),
                ),
                (
                    "avis",
                    models.CharField(
                        choices=[
                            ("VALIDE", "Validé"),
                            ("VALIDE_AVEC_MODIFICATIONS", "Validé avec modifications"),
                            ("NON_CONFIRME", "Non confirmé"),
                            ("ACCORDEE", "Validation institutionnelle accordée"),
                            ("REFUSEE", "Validation institutionnelle refusée"),
                        ],
                        max_length=28,
                    ),
                ),
                (
                    "origine",
                    models.CharField(
                        choices=[
                            ("FORMULAIRE", "Formulaire en ligne"),
                            ("GROUPEE", "Validation groupée"),
                            ("AUTEUR", "Sujet déclaré recevable"),
                        ],
                        default="FORMULAIRE",
                        max_length=12,
                    ),
                ),
                ("roles", models.JSONField(default=list)),
                ("organisation", models.CharField(blank=True, default="", max_length=200)),
                ("secteur", models.CharField(blank=True, default="", max_length=200)),
                ("compte_verifie", models.BooleanField(default=False)),
                ("reponses", models.JSONField(default=dict)),
                ("confidentiel_chiffre", models.TextField(blank=True, default="")),
                ("nom_autorise", models.BooleanField(default=False)),
                ("signataire_nom", models.CharField(max_length=200)),
                ("signataire_fonction", models.CharField(max_length=200)),
                ("absence_conflit_declaree", models.BooleanField(default=False)),
                ("engagement_texte", models.TextField(blank=True, default="")),
                ("cree_le", models.DateTimeField(auto_now_add=True, db_index=True)),
                (
                    "affichage",
                    models.ForeignKey(
                        blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="sujets.affichagecahier"
                    ),
                ),
                (
                    "remplace",
                    models.ForeignKey(
                        blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="sujets.validation"
                    ),
                ),
                ("sujet", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="validations", to="sujets.sujet")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="validations_sujets", to="accounts.user")),
                (
                    "version",
                    models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="validations", to="sujets.cahierversion"),
                ),
            ],
            options={
                "db_table": "sujets_validations",
                "ordering": ["cree_le"],
            },
        ),
        migrations.CreateModel(
            name="LettreInteret",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("numero", models.CharField(max_length=24, unique=True)),
                ("contenu", models.JSONField()),
                ("empreinte", models.CharField(max_length=64)),
                ("signataire_nom", models.CharField(max_length=200)),
                ("signataire_fonction", models.CharField(max_length=200)),
                ("canal", models.CharField(max_length=8)),
                ("signe_le", models.DateTimeField(auto_now_add=True)),
                ("validation", models.OneToOneField(on_delete=django.db.models.deletion.PROTECT, related_name="lettre", to="sujets.validation")),
            ],
            options={
                "db_table": "sujets_lettres_interet",
            },
        ),
        migrations.CreateModel(
            name="ValidationBrouillon",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                (
                    "type",
                    models.CharField(
                        choices=[
                            ("DONNEUR_ORDRE", "Validation du donneur d'ordre"),
                            ("INSTITUTIONNELLE", "Validation institutionnelle"),
                            ("AUTEUR", "Validation par l'auteur du sujet proposé"),
                        ],
                        default="DONNEUR_ORDRE",
                        max_length=16,
                    ),
                ),
                ("reponses", models.JSONField(blank=True, default=dict)),
                ("confidentiel_chiffre", models.TextField(blank=True, default="")),
                ("modifie_le", models.DateTimeField(auto_now=True)),
                ("sujet", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="brouillons", to="sujets.sujet")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="+", to="accounts.user")),
            ],
            options={
                "db_table": "sujets_validation_brouillons",
            },
        ),
        migrations.CreateModel(
            name="ValidationComplement",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("reponses", models.JSONField(default=dict)),
                ("confidentiel_chiffre", models.TextField(blank=True, default="")),
                ("cree_le", models.DateTimeField(auto_now_add=True)),
                (
                    "validation",
                    models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="complements", to="sujets.validation"),
                ),
            ],
            options={
                "db_table": "sujets_validation_complements",
                "ordering": ["cree_le"],
            },
        ),
        migrations.CreateModel(
            name="VerificationValidation",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                (
                    "decision",
                    models.CharField(
                        choices=[
                            ("CONFIRMEE", "Validation confirmée"),
                            ("PRECISION_DEMANDEE", "Précision demandée"),
                            ("REJETEE", "Validation rejetée"),
                        ],
                        max_length=20,
                    ),
                ),
                ("motif", models.TextField(blank=True, default="")),
                ("cree_le", models.DateTimeField(auto_now_add=True)),
                (
                    "acteur",
                    models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="accounts.user"),
                ),
                (
                    "validation",
                    models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="verifications", to="sujets.validation"),
                ),
            ],
            options={
                "db_table": "sujets_validation_verifications",
                "ordering": ["cree_le"],
            },
        ),
        migrations.CreateModel(
            name="VersionAConfirmer",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("echeance", models.DateTimeField()),
                ("motif", models.CharField(blank=True, default="", max_length=300)),
                ("cree_le", models.DateTimeField(auto_now_add=True)),
                (
                    "validation",
                    models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="versions_a_confirmer", to="sujets.validation"),
                ),
                ("version", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="+", to="sujets.cahierversion")),
            ],
            options={
                "db_table": "sujets_versions_a_confirmer",
            },
        ),
        migrations.CreateModel(
            name="ConfirmationVersion",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                (
                    "reponse",
                    models.CharField(
                        choices=[
                            ("ACCEPTEE", "Nouvelle version acceptée"),
                            ("REFUSEE", "Nouvelle version refusée"),
                            ("TACITE", "Acceptation tacite (sans réponse sous sept jours)"),
                        ],
                        max_length=10,
                    ),
                ),
                ("commentaire", models.TextField(blank=True, default="")),
                ("cree_le", models.DateTimeField(auto_now_add=True)),
                (
                    "acteur",
                    models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="accounts.user"),
                ),
                (
                    "affichage",
                    models.ForeignKey(
                        blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="sujets.affichagecahier"
                    ),
                ),
                (
                    "invitation",
                    models.OneToOneField(on_delete=django.db.models.deletion.PROTECT, related_name="reponse", to="sujets.versionaconfirmer"),
                ),
            ],
            options={
                "db_table": "sujets_confirmations_version",
            },
        ),
        migrations.AddIndex(
            model_name="affichagecahier",
            index=models.Index(fields=["user", "sujet"], name="sujets_affi_user_id_198494_idx"),
        ),
        migrations.AddIndex(
            model_name="validation",
            index=models.Index(fields=["sujet", "type"], name="sujets_vali_sujet_i_74a837_idx"),
        ),
        migrations.AddIndex(
            model_name="validation",
            index=models.Index(fields=["user", "sujet"], name="sujets_vali_user_id_64cb69_idx"),
        ),
        migrations.AddConstraint(
            model_name="validationbrouillon",
            constraint=models.UniqueConstraint(fields=("sujet", "user", "type"), name="uniq_validation_brouillon"),
        ),
        migrations.AddConstraint(
            model_name="versionaconfirmer",
            constraint=models.UniqueConstraint(fields=("validation", "version"), name="uniq_version_a_confirmer"),
        ),
        migrations.RunSQL(APPEND_ONLY_SQL, APPEND_ONLY_REVERSE),
        migrations.RunSQL(SEQUENCES_SQL, SEQUENCES_REVERSE),
    ]
