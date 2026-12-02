from django.db import migrations

# Copie figee des valeurs des prototypes (tco.engine.params.DEFAULT_PARAMS a la date de
# la migration) : une migration ne doit pas dependre du code courant.
V1 = {
    "factors": [
        {"key": "f1", "label": "Fret international et assurance", "lo": 10, "hi": 15, "source": "repère Livre Blanc", "note": ""},
        {"key": "f2", "label": "Droits, taxes et redevances non récupérables", "lo": 15, "hi": 20, "source": "repère Livre Blanc",
         "note": "DDI, DGDA, OCC, OGEFREM ; TVA seulement si non récupérée"},
        {"key": "f3", "label": "Fret corridor jusqu'au site", "lo": 8, "hi": 12, "source": "repère Livre Blanc", "note": ""},
        {"key": "f4", "label": "Stock tampon : entreposage et manutention", "lo": 4, "hi": 6, "source": "repère Livre Blanc",
         "note": "coût physique du stock uniquement"},
        {"key": "f5", "label": "Argent immobilisé dans ce stock", "lo": 3, "hi": 5, "source": "repère Livre Blanc",
         "note": "coût financier du même stock, sans le compter deux fois"},
        {"key": "f6", "label": "Ruptures restantes malgré le stock", "lo": 2, "hi": 4, "source": "repère Livre Blanc",
         "note": "production perdue quand le stock ne suffit pas"},
        {"key": "f7", "label": "Pertes, avaries et attentes aux frontières", "lo": 1, "hi": 3, "source": "repère indicatif GCL",
         "note": "casse, vol, surestaries, attente à Kasumbalesa"},
        {"key": "f8", "label": "Contrôle qualité et lots refusés", "lo": 1, "hi": 2, "source": "repère indicatif GCL",
         "note": "inspection avant expédition et à l'arrivée, réexpéditions"},
        {"key": "f9", "label": "Argent versé avant l'expédition", "lo": 1, "hi": 3, "source": "repère indicatif GCL",
         "note": "acompte au fournisseur, distinct du stock"},
        {"key": "f10", "label": "Risque de change", "lo": 0, "hi": 3, "source": "repère indicatif GCL", "note": "0 si le prix est fixé en USD ou en CDF"},
    ],
    "local_risks": [
        {"key": "r1", "label": "Retards de livraison", "lo": 1, "hi": 4, "source": "repère indicatif GCL", "note": "production perdue ou dépannage par import"},
        {"key": "r2", "label": "Qualité irrégulière et lots refusés", "lo": 1, "hi": 3, "source": "repère indicatif GCL",
         "note": "contrôles supplémentaires chez l'acheteur"},
        {"key": "r3", "label": "Capacité insuffisante", "lo": 0, "hi": 3, "source": "repère indicatif GCL", "note": "part du besoin à compléter par import en urgence"},
        {"key": "r4", "label": "Défaillance du fournisseur", "lo": 1, "hi": 4, "source": "repère indicatif GCL",
         "note": "faillite ou abandon : requalification d'un autre fournisseur"},
    ],
    "ivp_threshold": 0.65,
    "ivp_bonus_coefficient": 20,
    "non_resident_withholding": 14,
    "default_uncertainty": 25,
    "default_learning_rate": 85,
    "etu_risk_discount": {"lo": 3, "hi": 8},
}


def seed(apps, schema_editor):
    ReferenceParameterSet = apps.get_model("tco", "ReferenceParameterSet")
    if not ReferenceParameterSet.objects.filter(version=1).exists():
        ReferenceParameterSet.objects.create(
            version=1,
            values=V1,
            note="Version initiale : valeurs des prototypes (Livre Blanc GCL, chapitre 9 bis, et repères indicatifs GCL), à confirmer juridiquement.",
            is_active=True,
        )


class Migration(migrations.Migration):
    dependencies = [("tco", "0002_append_only")]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
