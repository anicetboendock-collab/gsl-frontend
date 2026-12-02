"""
Dossier des contenus v1.8 (Partie A, section 2) : categories d'actualites en francais correct.
« Success stories » devient « Ils ont reussi » ; accents retablis. Seules les categories du jeu
historique, reconnues par leur slug ET leur ancien nom exacts, sont renommees (slugs inchanges).
"""
from django.db import migrations

RENAMES = {
    "actualites-programme": ("Actualites du programme", "Actualités du programme"),
    "success-stories": ("Success stories", "Ils ont réussi"),
    "opportunites": ("Opportunites", "Opportunités"),
}


def rename_categories(apps, schema_editor):
    ArticleCategory = apps.get_model("articles", "ArticleCategory")
    for slug, (old_name, new_name) in RENAMES.items():
        ArticleCategory.objects.filter(slug=slug, name=old_name).update(name=new_name)


class Migration(migrations.Migration):
    dependencies = [("articles", "0002_archive_fictitious_articles")]

    operations = [migrations.RunPython(rename_categories, migrations.RunPython.noop)]
