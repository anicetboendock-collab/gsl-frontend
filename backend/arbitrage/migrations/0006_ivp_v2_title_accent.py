"""
Accent manquant dans l'intitule de la grille IVP v2 (pack v3.1) : « Partagee » -> « Partagée ».

Correction de donnees ciblee (seule la ligne IVP v2 issue du classeur v3 et portant exactement
l'ancien intitule) : aucune nouvelle version de grille n'est creee. Le chargeur
`load_arbitrage_referentials` reconnait une revision a son classeur source (`source_url`), jamais
a son intitule : il reste idempotent apres cette correction du fichier et de la base.
"""

from django.db import migrations

SOURCE_URL = "docs/contenus/pack-v3.1/Classeurs/Grille_IVP_PME_GENERATION_CONTENU_LOCAL_v3.xlsx"
OLD = "Indice de Valeur Partagee (PME soumissionnaire)"
NEW = "Indice de Valeur Partagée (PME soumissionnaire)"


def _retitle(apps, before: str, after: str) -> None:
    GridTemplate = apps.get_model("arbitrage", "GridTemplate")
    GridTemplate.objects.filter(code="IVP", version=2, source_url=SOURCE_URL, title=before).update(title=after)


def forwards(apps, schema_editor):
    _retitle(apps, OLD, NEW)


def backwards(apps, schema_editor):
    _retitle(apps, NEW, OLD)


class Migration(migrations.Migration):
    dependencies = [
        ("arbitrage", "0005_remove_tenders_and_icv"),
    ]

    operations = [migrations.RunPython(forwards, backwards)]
