# Guichet international : detenteurs de technologies. Genere par Django 5.2.17 on 2026-10-18 11:22

import django.db.models.deletion
import uuid
from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ('accounts', '0007_alter_userroleassignment_role'),
        ('documents', '0001_initial'),
        ('problems', '0003_anonymous_problems_identity_access'),
    ]

    operations = [
        migrations.CreateModel(
            name='NdaVersion',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('version', models.PositiveIntegerField(unique=True)),
                ('title', models.CharField(max_length=200)),
                ('body', models.TextField()),
                ('note', models.CharField(blank=True, max_length=300, null=True)),
                ('is_current', models.BooleanField(default=False)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('created_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='+', to='accounts.user')),
            ],
            options={
                'db_table': 'technology_nda_versions',
            },
        ),
        migrations.CreateModel(
            name='NdaAcceptance',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('signature_name', models.CharField(max_length=200)),
                ('organization', models.CharField(blank=True, max_length=200, null=True)),
                ('accepted_at', models.DateTimeField()),
                ('ip_hash', models.CharField(blank=True, max_length=64, null=True)),
                ('user_agent', models.CharField(blank=True, max_length=255, null=True)),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='nda_acceptances', to='accounts.user')),
                ('nda_version', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='acceptances', to='technologies.ndaversion')),
            ],
            options={
                'db_table': 'technology_nda_acceptances',
            },
        ),
        migrations.CreateModel(
            name='TechHolderProfile',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('organization', models.CharField(max_length=200)),
                ('holder_type', models.CharField(blank=True, choices=[('INDUSTRIAL_COMPANY', 'Entreprise industrielle'), ('INVENTOR', 'Inventeur ou titulaire de brevet'), ('FOREIGN_RESEARCH', 'Université ou centre de recherche étranger'), ('TRANSFER_AGENCY', 'Agence de transfert de technologie ou organisme de coopération')], max_length=24, null=True)),
                ('country', models.CharField(blank=True, max_length=100, null=True)),
                ('website', models.CharField(blank=True, max_length=255, null=True)),
                ('function', models.CharField(blank=True, max_length=150, null=True)),
                ('description', models.TextField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('user', models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name='tech_holder_profile', to='accounts.user')),
            ],
            options={
                'db_table': 'tech_holder_profiles',
            },
        ),
        migrations.CreateModel(
            name='Technology',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('reference', models.CharField(blank=True, max_length=40, null=True, unique=True)),
                ('title', models.CharField(max_length=220)),
                ('description', models.TextField(blank=True, default='')),
                ('trl', models.PositiveSmallIntegerField(blank=True, help_text='Niveau de maturité technologique (TRL 1 à 9).', null=True)),
                ('maturity_evidence', models.TextField(blank=True, default='')),
                ('applications', models.TextField(blank=True, default='')),
                ('sectors', models.JSONField(blank=True, default=list)),
                ('industrial_references', models.TextField(blank=True, default='')),
                ('patent_status', models.CharField(blank=True, choices=[('GRANTED', 'Brevet délivré'), ('PENDING', 'Demande de brevet déposée'), ('NONE', 'Pas de brevet (savoir-faire, procédé)')], max_length=16, null=True)),
                ('patent_title', models.CharField(blank=True, max_length=300, null=True)),
                ('patent_number', models.CharField(blank=True, max_length=100, null=True)),
                ('patent_countries', models.JSONField(blank=True, default=list)),
                ('licence_conditions', models.TextField(blank=True, default='')),
                ('transfer_support', models.TextField(blank=True, default='')),
                ('status', models.CharField(choices=[('DRAFT', 'Brouillon'), ('SUBMITTED', 'Soumise'), ('UNDER_REVIEW', "En cours d'examen"), ('MATCHED', 'Appariée'), ('REJECTED', 'Non retenue')], default='DRAFT', max_length=16)),
                ('submitted_at', models.DateTimeField(blank=True, null=True)),
                ('review_comment', models.TextField(blank=True, null=True)),
                ('reviewed_at', models.DateTimeField(blank=True, null=True)),
                ('match_summary', models.TextField(blank=True, null=True)),
                ('match_published_at', models.DateTimeField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('match_published_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to='accounts.user')),
                ('nda_acceptance', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='+', to='technologies.ndaacceptance')),
                ('owner', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='technologies', to='accounts.user')),
                ('reviewed_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to='accounts.user')),
            ],
            options={
                'db_table': 'technologies',
            },
        ),
        migrations.CreateModel(
            name='LicenceProposal',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('licence_type', models.CharField(choices=[('EXCLUSIVE', 'Licence exclusive'), ('NON_EXCLUSIVE', 'Licence non exclusive'), ('ASSIGNMENT', 'Cession'), ('TO_DISCUSS', 'À définir avec le Programme')], default='TO_DISCUSS', max_length=16)),
                ('territory', models.CharField(blank=True, default='', max_length=200)),
                ('duration', models.CharField(blank=True, default='', max_length=200)),
                ('upfront_fee', models.CharField(blank=True, default='', max_length=200)),
                ('royalties', models.CharField(blank=True, default='', max_length=300)),
                ('technical_assistance', models.TextField(blank=True, default='')),
                ('training', models.TextField(blank=True, default='')),
                ('other_conditions', models.TextField(blank=True, default='')),
                ('submitted_at', models.DateTimeField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('technology', models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name='licence_proposal', to='technologies.technology')),
            ],
            options={
                'db_table': 'technology_licence_proposals',
            },
        ),
        migrations.CreateModel(
            name='TechnologyDocument',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('kind', models.CharField(choices=[('PATENT', 'Titre ou demande de brevet'), ('TECHNICAL_SHEET', 'Fiche technique et preuves de maturité'), ('LICENCE_TERMS', 'Conditions de licence envisagées'), ('COMPANY', 'Documents de la société'), ('OTHER', 'Autre pièce')], default='OTHER', max_length=20)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('document', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='technology_documents', to='documents.document')),
                ('technology', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='documents', to='technologies.technology')),
            ],
            options={
                'db_table': 'technology_documents',
            },
        ),
        migrations.CreateModel(
            name='TechnologyMatch',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('rationale', models.TextField()),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('created_by', models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to='accounts.user')),
                ('problem', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='technology_matches', to='problems.problem')),
                ('technology', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='matches', to='technologies.technology')),
            ],
            options={
                'db_table': 'technology_matches',
            },
        ),
        migrations.CreateModel(
            name='TechnologyReview',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('decision', models.CharField(choices=[('UNDER_REVIEW', 'Mise en examen'), ('CHANGES_REQUESTED', 'Compléments demandés (retour en brouillon)'), ('REJECTED', 'Non retenue'), ('COMMENT', 'Commentaire')], max_length=20)),
                ('comment', models.TextField(blank=True, default='')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('reviewer', models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to='accounts.user')),
                ('technology', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='reviews', to='technologies.technology')),
            ],
            options={
                'db_table': 'technology_reviews',
            },
        ),
        migrations.AddConstraint(
            model_name='ndaversion',
            constraint=models.UniqueConstraint(condition=models.Q(('is_current', True)), fields=('is_current',), name='uniq_current_nda_version'),
        ),
        migrations.AddConstraint(
            model_name='ndaacceptance',
            constraint=models.UniqueConstraint(fields=('user', 'nda_version'), name='uniq_nda_acceptance_per_version'),
        ),
        migrations.AddIndex(
            model_name='technology',
            index=models.Index(fields=['status'], name='technologie_status_f31823_idx'),
        ),
        migrations.AddIndex(
            model_name='technology',
            index=models.Index(fields=['owner', 'status'], name='technologie_owner_i_c693cb_idx'),
        ),
        migrations.AddConstraint(
            model_name='technologydocument',
            constraint=models.UniqueConstraint(fields=('technology', 'document'), name='uniq_technology_document'),
        ),
        migrations.AddConstraint(
            model_name='technologymatch',
            constraint=models.UniqueConstraint(fields=('technology', 'problem'), name='uniq_technology_problem_match'),
        ),
        # Signatures de l'accord en ajout seul ; une version publiee de l'accord ne change plus
        # (seul son etat « en vigueur » bascule) et n'est jamais supprimee.
        migrations.RunSQL(
            """
CREATE OR REPLACE FUNCTION technology_nda_acceptances_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% est en ajout seul (% interdit)', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER technology_nda_acceptances_append_only
    BEFORE UPDATE OR DELETE ON technology_nda_acceptances
    FOR EACH ROW EXECUTE FUNCTION technology_nda_acceptances_append_only();

CREATE OR REPLACE FUNCTION technology_nda_versions_immutable() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'technology_nda_versions : suppression interdite';
    END IF;
    IF NEW.body IS DISTINCT FROM OLD.body OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.version IS DISTINCT FROM OLD.version OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'technology_nda_versions : seul l''etat en vigueur peut changer';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER technology_nda_versions_immutable
    BEFORE UPDATE OR DELETE ON technology_nda_versions
    FOR EACH ROW EXECUTE FUNCTION technology_nda_versions_immutable();
""",
            """
DROP TRIGGER IF EXISTS technology_nda_acceptances_append_only ON technology_nda_acceptances;
DROP TRIGGER IF EXISTS technology_nda_versions_immutable ON technology_nda_versions;
DROP FUNCTION IF EXISTS technology_nda_acceptances_append_only();
DROP FUNCTION IF EXISTS technology_nda_versions_immutable();
""",
        ),
    ]
