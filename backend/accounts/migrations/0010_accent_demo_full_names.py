"""Noms affiches des comptes de demonstration : accents retablis (dossier v1.8, Partie A).

Ne modifie que les lignes dont le nom est exactement l'ancienne valeur ecrite par le seed.
"""

from django.db import migrations

RENAMES = [
    ("Direction Generale - Kivu Mining Services", "Direction Générale - Kivu Mining Services"),
    ("Direction Generale - AgroCongo Transformation", "Direction Générale - AgroCongo Transformation"),
    ("Direction Generale - Mbote Pay", "Direction Générale - Mbote Pay"),
    ("Direction Generale - SANOKIN Sante", "Direction Générale - SANOKIN Santé"),
    ("Direction Generale - Virunga Energie", "Direction Générale - Virunga Energie"),
    (
        "Responsable Programmes - Fondation Grands Lacs pour le Developpement",
        "Responsable Programmes - Fondation Grands Lacs pour le Développement",
    ),
    ("Charge de Partenariats - CCI RDC", "Chargé de partenariats - CCI RDC"),
    ("Charge de Partenariats - ANAPI", "Chargé de partenariats - ANAPI"),
    ("Mireille Kapinga - Direction de la regulation (ARSP)", "Mireille Kapinga - Direction de la régulation (ARSP)"),
    ("Patrice Tshiala - Cabinet Tshiala & Associes (audit forensic)", "Patrice Tshiala - Cabinet Tshiala & Associés (audit forensic)"),
    ("Direction Generale - Nzuri Cuivre & Cobalt", "Direction Générale - Nzuri Cuivre & Cobalt"),
    ("Direction Generale - Kitoko Mining Resources", "Direction Générale - Kitoko Mining Resources"),
    ("Direction Generale - Mwinda Metals", "Direction Générale - Mwinda Metals"),
    ("Gerance - Atelier Mecanique Tshikala", "Gérance - Atelier Mécanique Tshikala"),
    ("Gerance - Transports Kayembe & Fils", "Gérance - Transports Kayembe & Fils"),
    ("Gerance - Kanyama Equipements Industriels", "Gérance - Kanyama Équipements Industriels"),
    ("Gerance - Mbuyu Securite & Gardiennage", "Gérance - Mbuyu Sécurité & Gardiennage"),
]


def forward(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    for old, new in RENAMES:
        User.objects.filter(full_name=old).update(full_name=new)


def backward(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    for old, new in RENAMES:
        User.objects.filter(full_name=new).update(full_name=old)


class Migration(migrations.Migration):
    dependencies = [("accounts", "0009_rename_demo_jury_label")]
    operations = [migrations.RunPython(forward, backward)]
