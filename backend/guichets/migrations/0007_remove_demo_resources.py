"""Dossier v3.1 (B14, regles « aucun contenu fictif publie ») : les TDR officiels remplacent les PDF de
demonstration generes par le seed (« Termes de reference - … (document de démonstration) », « Guide du
candidat - … »). Seules les liaisons guichet-ressource de ces PDF sont retirees : titre exact du seed, nom de
fichier exact du seed et type autre que TDR ; les documents eux-memes et toute ressource deposee par
l'administration sont conserves.
"""

from django.db import migrations

SUFFIX = " (document de démonstration)"


def forward(apps, schema_editor):
    Guichet = apps.get_model("guichets", "Guichet")
    GuichetResource = apps.get_model("guichets", "GuichetResource")
    for guichet in Guichet.objects.all():
        base = [f"Termes de reference - {guichet.name}", f"Guide du candidat - {guichet.name}"]
        GuichetResource.objects.filter(
            guichet=guichet,
            title__in=[*base, *(t + SUFFIX for t in base)],
            document__original_name__in=[f"TDR-{guichet.code}.pdf", f"Guide-candidat-{guichet.code}.pdf"],
        ).exclude(kind="TDR").delete()


class Migration(migrations.Migration):
    dependencies = [("guichets", "0006_guichet_resource_source_sha256")]
    operations = [migrations.RunPython(forward, migrations.RunPython.noop)]
