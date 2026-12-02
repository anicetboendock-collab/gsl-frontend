from django.db import migrations

# Grille d'evaluation par defaut des livrables (version 1), a valider par la direction du Programme ;
# l'administration en publie de nouvelles versions depuis /admin/suivi/grilles.
DEFAULT_CRITERIA = [
    {"code": "conformite_plan", "label": "Conformité au plan de recherche", "max": 5},
    {"code": "qualite_scientifique", "label": "Qualité scientifique", "max": 5},
    {"code": "utilite_entreprise", "label": "Utilité pour l'entreprise", "max": 5},
    {"code": "respect_delais", "label": "Respect des délais", "max": 5},
]


def create_default_grid(apps, schema_editor):
    grid_model = apps.get_model("followup", "EvaluationGrid")
    if not grid_model.objects.exists():
        grid_model.objects.create(version=1, criteria=DEFAULT_CRITERIA, note="Grille par défaut (à valider par la direction)", is_active=True)


class Migration(migrations.Migration):
    dependencies = [("followup", "0002_append_only")]
    operations = [migrations.RunPython(create_default_grid, migrations.RunPython.noop)]
