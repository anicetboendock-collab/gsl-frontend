# Lot 3a (comite technique, engagement de l'apport). Depend de 0002 seulement ; les migrations paralleles des autres lots
# (0003_lot1_*, 0003_lot2*, 0003_lot3b_*) sont fusionnees au Lot 4 (`makemigrations --merge`, tables disjointes).
# Journal de l'apport, decisions du comite et alertes du plafond en AJOUT SEUL (declencheur `sujets_append_only` de 0002).

import django.db.models.deletion
import uuid
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0016_role_tech_committee"),
        ("documents", "0007_reference_documents"),
        ("finance", "0003_alter_convention_access_level"),
        ("sujets", "0002_append_only"),
    ]

    operations = [
        migrations.CreateModel(
            name="AlertePlafond",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("programme", models.PositiveIntegerField()),
                ("finances", models.PositiveIntegerField()),
                ("part", models.DecimalField(decimal_places=4, max_digits=6)),
                ("cree_le", models.DateTimeField(auto_now_add=True, db_index=True)),
            ],
            options={
                "db_table": "sujets_comite_alertes",
                "ordering": ["-cree_le"],
            },
        ),
        migrations.CreateModel(
            name="SaisineComite",
            fields=[
                (
                    "sujet",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        primary_key=True,
                        related_name="saisine_comite",
                        serialize=False,
                        to="sujets.sujet",
                    ),
                ),
                ("premiere_invitation_le", models.DateTimeField()),
                ("source", models.CharField(max_length=16)),
                ("echeance_le", models.DateTimeField()),
                ("notifie_le", models.DateTimeField(auto_now_add=True)),
            ],
            options={
                "db_table": "sujets_comite_saisines",
            },
        ),
        migrations.CreateModel(
            name="DecisionComite",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("numero", models.CharField(max_length=24, unique=True)),
                (
                    "decision",
                    models.CharField(
                        choices=[
                            ("VALIDE_PROGRAMME", "Validé par le Programme (sur preuves)"),
                            ("NON_CONFIRME", "Non confirmé"),
                            ("AJOURNE", "Ajourné : examen reporté"),
                        ],
                        max_length=20,
                    ),
                ),
                ("motif", models.TextField()),
                ("statut_avant", models.CharField(max_length=24)),
                ("statut_apres", models.CharField(max_length=24)),
                ("preuves", models.JSONField(default=list)),
                ("membres", models.JSONField(default=list)),
                ("plafond", models.JSONField(default=dict)),
                ("empreinte", models.CharField(help_text="SHA-256 du contenu du procès-verbal.", max_length=64)),
                ("cree_le", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("decide_par", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="+", to="accounts.user")),
                ("sujet", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="decisions_comite", to="sujets.sujet")),
                (
                    "version",
                    models.ForeignKey(
                        blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="sujets.cahierversion"
                    ),
                ),
            ],
            options={
                "db_table": "sujets_comite_decisions",
                "ordering": ["cree_le"],
            },
        ),
        migrations.CreateModel(
            name="Exercice",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("annee", models.PositiveSmallIntegerField(unique=True)),
                ("enveloppe_usd", models.DecimalField(decimal_places=2, help_text="Enveloppe des apports de l'exercice (USD).", max_digits=14)),
                ("ouvert", models.BooleanField(default=True)),
                ("notes", models.TextField(blank=True, default="")),
                ("cree_le", models.DateTimeField(auto_now_add=True)),
                ("modifie_le", models.DateTimeField(auto_now=True)),
                ("cloture_le", models.DateTimeField(blank=True, null=True)),
                (
                    "budget_line",
                    models.ForeignKey(
                        blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="finance.budgetline"
                    ),
                ),
                (
                    "cree_par",
                    models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to="accounts.user"),
                ),
                (
                    "modifie_par",
                    models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to="accounts.user"),
                ),
            ],
            options={
                "db_table": "sujets_exercices",
                "ordering": ["-annee"],
            },
        ),
        migrations.CreateModel(
            name="ApportEngagement",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                (
                    "statut",
                    models.CharField(
                        choices=[
                            ("PROPOSE", "Proposé : à confirmer par la gestion financière"),
                            ("EN_FILE", "En file d'attente : ouverture prévue sur l'exercice suivant"),
                            ("CONFIRME", "Confirmé : sujet financé et ouvert"),
                            ("ANNULE", "Annulé : montant libéré"),
                        ],
                        db_index=True,
                        default="PROPOSE",
                        max_length=10,
                    ),
                ),
                (
                    "apport_usd",
                    models.DecimalField(decimal_places=2, help_text="Apport du sujet (20 000, 30 000 ou 50 000 USD).", max_digits=14),
                ),
                ("cofinancement_usd", models.DecimalField(decimal_places=2, default=0, max_digits=14)),
                ("cofinancement_source", models.CharField(blank=True, default="", max_length=200)),
                (
                    "montant",
                    models.DecimalField(decimal_places=2, help_text="Part imputée sur l'enveloppe (apport moins cofinancement).", max_digits=14),
                ),
                ("valide_le", models.DateTimeField(db_index=True)),
                ("propose_le", models.DateTimeField(auto_now_add=True)),
                ("en_file_le", models.DateTimeField(blank=True, null=True)),
                ("confirme_le", models.DateTimeField(blank=True, null=True)),
                ("annule_le", models.DateTimeField(blank=True, null=True)),
                ("motif_annulation", models.TextField(blank=True, default="")),
                ("date_limite_candidature", models.DateField(blank=True, null=True)),
                ("rappel_envoye_le", models.DateTimeField(blank=True, null=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "annule_par",
                    models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to="accounts.user"),
                ),
                (
                    "cofinancement_partner",
                    models.ForeignKey(
                        blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to="finance.partner"
                    ),
                ),
                (
                    "confirme_par",
                    models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to="accounts.user"),
                ),
                ("sujet", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="engagements_apport", to="sujets.sujet")),
                (
                    "exercice",
                    models.ForeignKey(
                        blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="engagements", to="sujets.exercice"
                    ),
                ),
            ],
            options={
                "db_table": "sujets_apport_engagements",
                "ordering": ["valide_le"],
            },
        ),
        migrations.CreateModel(
            name="MouvementApport",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                (
                    "nature",
                    models.CharField(
                        choices=[
                            ("EXERCICE_OUVERT", "Exercice ouvert, enveloppe saisie"),
                            ("ENVELOPPE_MODIFIEE", "Enveloppe modifiée"),
                            ("EXERCICE_CLOTURE", "Exercice clôturé"),
                            ("PROPOSITION", "Engagement proposé"),
                            ("MISE_EN_FILE", "Mise en file d'attente"),
                            ("COFINANCEMENT", "Cofinancement enregistré"),
                            ("CONFIRMATION", "Engagement confirmé"),
                            ("ANNULATION", "Engagement annulé"),
                        ],
                        max_length=20,
                    ),
                ),
                ("montant", models.DecimalField(blank=True, decimal_places=2, max_digits=14, null=True)),
                ("avant", models.JSONField(blank=True, default=dict)),
                ("apres", models.JSONField(blank=True, default=dict)),
                ("motif", models.TextField(blank=True, default="")),
                ("cree_le", models.DateTimeField(auto_now_add=True, db_index=True)),
                (
                    "acteur",
                    models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="accounts.user"),
                ),
                (
                    "engagement",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="mouvements",
                        to="sujets.apportengagement",
                    ),
                ),
                (
                    "exercice",
                    models.ForeignKey(
                        blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="mouvements", to="sujets.exercice"
                    ),
                ),
            ],
            options={
                "db_table": "sujets_apport_mouvements",
                "ordering": ["cree_le"],
            },
        ),
        migrations.CreateModel(
            name="PreuveComite",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                (
                    "type",
                    models.CharField(
                        choices=[
                            ("DONNEES_IMPORTATION", "Données d'importation"),
                            ("AVIS_EXPERT", "Avis d'experts"),
                            ("ETUDE_MARCHE", "Étude de marché"),
                            ("AUTRE", "Autre pièce"),
                        ],
                        max_length=20,
                    ),
                ),
                ("description", models.TextField(blank=True, default="")),
                ("cree_le", models.DateTimeField(auto_now_add=True)),
                ("depose_par", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="+", to="accounts.user")),
                ("document", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="+", to="documents.document")),
                ("sujet", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="preuves_comite", to="sujets.sujet")),
            ],
            options={
                "db_table": "sujets_comite_preuves",
                "ordering": ["cree_le"],
            },
        ),
        migrations.AddConstraint(
            model_name="exercice",
            constraint=models.UniqueConstraint(condition=models.Q(("ouvert", True)), fields=("ouvert",), name="uniq_exercice_ouvert"),
        ),
        migrations.AddConstraint(
            model_name="exercice",
            constraint=models.CheckConstraint(condition=models.Q(("enveloppe_usd__gte", 0)), name="exercice_enveloppe_positive"),
        ),
        migrations.AddIndex(
            model_name="apportengagement",
            index=models.Index(fields=["exercice", "statut"], name="sujets_appo_exercic_d961c6_idx"),
        ),
        migrations.AddConstraint(
            model_name="apportengagement",
            constraint=models.UniqueConstraint(
                condition=models.Q(("statut", "ANNULE"), _negated=True), fields=("sujet",), name="uniq_engagement_actif_par_sujet"
            ),
        ),
        migrations.AddConstraint(
            model_name="apportengagement",
            constraint=models.CheckConstraint(
                condition=models.Q(("apport_usd__gte", 0), ("cofinancement_usd__gte", 0), ("montant__gte", 0)),
                name="engagement_montants_positifs",
            ),
        ),
        migrations.AddConstraint(
            model_name="apportengagement",
            constraint=models.CheckConstraint(
                condition=models.Q(models.Q(("statut", "CONFIRME"), _negated=True), ("exercice__isnull", False), _connector="OR"),
                name="engagement_confirme_sur_un_exercice",
            ),
        ),
        migrations.RunSQL(
            "CREATE TRIGGER sujets_apport_mouvements_append_only BEFORE UPDATE OR DELETE ON sujets_apport_mouvements FOR EACH ROW EXECUTE FUNCTION sujets_append_only();",
            "DROP TRIGGER IF EXISTS sujets_apport_mouvements_append_only ON sujets_apport_mouvements;",
        ),
        migrations.RunSQL(
            "CREATE TRIGGER sujets_comite_decisions_append_only BEFORE UPDATE OR DELETE ON sujets_comite_decisions FOR EACH ROW EXECUTE FUNCTION sujets_append_only();",
            "DROP TRIGGER IF EXISTS sujets_comite_decisions_append_only ON sujets_comite_decisions;",
        ),
        migrations.RunSQL(
            "CREATE TRIGGER sujets_comite_alertes_append_only BEFORE UPDATE OR DELETE ON sujets_comite_alertes FOR EACH ROW EXECUTE FUNCTION sujets_append_only();",
            "DROP TRIGGER IF EXISTS sujets_comite_alertes_append_only ON sujets_comite_alertes;",
        ),
    ]
