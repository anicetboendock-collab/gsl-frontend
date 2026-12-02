# Journal des consentements (CGU et politique de confidentialite) en ajout seul :
# aucune ligne ne peut etre modifiee ni supprimee, meme par l'application.

import django.db.models.deletion
import uuid
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0007_alter_userroleassignment_role'),
    ]

    operations = [
        migrations.CreateModel(
            name='UserConsent',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('terms_version', models.CharField(max_length=40)),
                ('privacy_version', models.CharField(max_length=40)),
                ('context', models.CharField(max_length=40)),
                ('accepted_at', models.DateTimeField()),
                ('ip_hash', models.CharField(blank=True, max_length=64, null=True)),
                ('user_agent', models.CharField(blank=True, max_length=255, null=True)),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='consents', to='accounts.user')),
            ],
            options={
                'db_table': 'user_consents',
                'indexes': [models.Index(fields=['user', 'accepted_at'], name='user_consen_user_id_5360b9_idx')],
            },
        ),
        migrations.RunSQL(
            """
CREATE OR REPLACE FUNCTION user_consents_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% est en ajout seul (% interdit)', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER user_consents_append_only
    BEFORE UPDATE OR DELETE ON user_consents
    FOR EACH ROW EXECUTE FUNCTION user_consents_append_only();
""",
            """
DROP TRIGGER IF EXISTS user_consents_append_only ON user_consents;
DROP FUNCTION IF EXISTS user_consents_append_only();
""",
        ),
    ]
