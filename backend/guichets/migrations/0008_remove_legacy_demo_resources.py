"""Suite de 0007 : PDF de demonstration du seed crees avant le renommage des guichets (titres aux anciens noms
anglais ou aux anciens sigles). Reperes par leur nom de fichier exact genere par le seed
(« TDR-GCL-XXXX.pdf », « Guide-candidat-GCL-XXXX.pdf », sans annee) et leur titre de seed ; les TDR officiels
(« TDR-GCL-XXXX-2026.pdf », type TDR) et les ressources deposees par l'administration sont conserves.
"""

from django.db import migrations

SEED_FILE_RE = r"^(TDR|Guide-candidat)-GCL-[A-Z]+\.pdf$"


def forward(apps, schema_editor):
    GuichetResource = apps.get_model("guichets", "GuichetResource")
    GuichetResource.objects.filter(
        document__original_name__regex=SEED_FILE_RE,
        title__regex=r"^(Termes de reference|Guide du candidat) - ",
    ).exclude(kind="TDR").delete()


class Migration(migrations.Migration):
    dependencies = [("guichets", "0007_remove_demo_resources")]
    operations = [migrations.RunPython(forward, migrations.RunPython.noop)]
