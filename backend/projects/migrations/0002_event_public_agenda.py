"""Agenda public des evenements (fiche B10) : champs de publication. Les evenements existants restent non publies."""
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("projects", "0001_initial")]

    operations = [
        migrations.AlterField(
            model_name="event",
            name="start_date",
            field=models.DateTimeField(blank=True, db_index=True, null=True),
        ),
        migrations.AddField(model_name="event", name="city", field=models.CharField(blank=True, default="", max_length=120)),
        migrations.AddField(model_name="event", name="audiences", field=models.JSONField(blank=True, default=list)),
        migrations.AddField(
            model_name="event", name="audience_label", field=models.CharField(blank=True, default="", max_length=200)
        ),
        migrations.AddField(model_name="event", name="programme", field=models.TextField(blank=True, default="")),
        migrations.AddField(model_name="event", name="speakers", field=models.JSONField(blank=True, default=list)),
        migrations.AddField(model_name="event", name="report", field=models.TextField(blank=True, default="")),
        migrations.AddField(
            model_name="event", name="is_published", field=models.BooleanField(db_index=True, default=False)
        ),
    ]
