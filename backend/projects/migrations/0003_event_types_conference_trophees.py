"""
Note GCL-SITE-2026-11-TRA, section 6 : renommage des codes de rendez-vous des evenements existants.

FORUM_SANTE -> CONFERENCE_SANTE (« Conference Nationale du Financement Participatif de la Recherche en Sante » :
le mot « Forum » n'est plus employe) ; LOCAL_CONTENT_AWARDS -> LOCAL_CONTENT_SHARE_AWARD (« Local Content Share
Award - Trophees du Contenu Local »). Donnees seulement (le champ `type` n'a pas de choix en base).
"""
from django.db import migrations

RENAMES = {"FORUM_SANTE": "CONFERENCE_SANTE", "LOCAL_CONTENT_AWARDS": "LOCAL_CONTENT_SHARE_AWARD"}


def forward(apps, schema_editor):
    Event = apps.get_model("projects", "Event")
    for old, new in RENAMES.items():
        Event.objects.filter(type=old).update(type=new)


def backward(apps, schema_editor):
    Event = apps.get_model("projects", "Event")
    for old, new in RENAMES.items():
        Event.objects.filter(type=new).update(type=old)


class Migration(migrations.Migration):
    dependencies = [("projects", "0002_event_public_agenda")]

    operations = [migrations.RunPython(forward, backward)]
