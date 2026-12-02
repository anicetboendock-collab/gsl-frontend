from django.db import migrations

# Grilles d'evaluation par defaut (version 1) de chaque type de jury, a valider par la direction du
# Programme ; le responsable des jurys en publie de nouvelles versions depuis son tableau de bord.
# Copie figee de `juries.rules.DEFAULT_CRITERIA` a la date de la migration.
DEFAULT_CRITERIA = {
    "JURY_SPECIAL": [
        {"code": "qualite_scientifique", "label": "Qualité scientifique et technique", "max": 20},
        {"code": "reponse_verrou", "label": "Réponse au verrou de l'entreprise", "max": 20},
        {"code": "viabilite", "label": "Viabilité économique et potentiel de marché", "max": 20},
        {"code": "contenu_local", "label": "Contribution au contenu local", "max": 20},
        {"code": "soutenance", "label": "Qualité de la soutenance", "max": 20},
    ],
    "SELECTION_CANDIDATURES": [
        {"code": "pertinence", "label": "Pertinence au regard du guichet", "max": 20},
        {"code": "qualite_dossier", "label": "Qualité du dossier", "max": 20},
        {"code": "motivation", "label": "Motivation et parcours", "max": 20},
        {"code": "faisabilite", "label": "Faisabilité", "max": 20},
    ],
    "BOOTCAMP_NMVF": [
        {"code": "competences_techniques", "label": "Compétences techniques acquises", "max": 20},
        {"code": "projet_final", "label": "Projet final", "max": 20},
        {"code": "assiduite", "label": "Assiduité et engagement", "max": 20},
        {"code": "employabilite", "label": "Employabilité", "max": 20},
    ],
}


def create_default_grids(apps, schema_editor):
    grid_model = apps.get_model("juries", "EvaluationGrid")
    for kind, criteria in DEFAULT_CRITERIA.items():
        if not grid_model.objects.filter(kind=kind).exists():
            grid_model.objects.create(
                kind=kind, version=1, criteria=criteria, note="Grille par défaut (à valider par la direction)", is_active=True
            )


class Migration(migrations.Migration):
    dependencies = [("juries", "0002_append_only")]
    operations = [migrations.RunPython(create_default_grids, migrations.RunPython.noop)]
