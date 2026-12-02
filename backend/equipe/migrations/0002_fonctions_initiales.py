"""
Données initiales de la page Gouvernance (demande du client du 19 novembre 2026) : intitulés des fonctions des sections
« Le Conseil d'Administration » et « Rencontrer notre équipe », dans l'ordre donné par le client, sans aucun nom ni
aucune photo (ils seront saisis depuis Administration > Gouvernance : équipe, avec l'accord écrit de chaque personne).

Exécutée une seule fois par `migrate` (lancée par infra/vps-mono/release.sh) : les fiches modifiées, déplacées, masquées
ou supprimées ensuite par l'administration ne sont jamais réécrites. Les tirets longs des intitulés « Vice-Coordonnateur
— … » sont les noms donnés par le client. « Responsable Elle Fournit 2027 » : le client a écrit « Elle Fournit2027p »
(faute de frappe corrigée). Membres du Conseil : une fiche au départ ; l'administration en ajoute autant que nécessaire.
"""

from django.db import migrations

CONSEIL = [
    ("", "Président du Conseil d'Administration"),
    ("", "Membre du Conseil d'Administration"),
]

EQUIPE = [
    ("La Coordination Générale", "Coordonnateur Général"),
    ("Les Vice-Coordinations", "Vice-Coordonnateur — Recherche et R&D appliquée"),
    ("Les Vice-Coordinations", "Vice-Coordonnateur — Programmes universitaires et écoles"),
    ("Les Vice-Coordinations", "Vice-Coordonnateur — Vulgarisation légale et ancrage communautaire"),
    ("Les Vice-Coordinations", "Vice-Coordonnateur — Suivi-évaluation, normalisation et IS-Santé"),
    ("Les Vice-Coordinations", "Vice-Coordonnateur — Foi et Prospérité"),
    ("Les Vice-Coordinations", "Responsable du Dimanche du Contenu Local"),
    ("Les Vice-Coordinations", "Responsable du Vendredi du Contenu Local"),
    ("Les Vice-Coordinations", "Responsable du Sabbat du Contenu Local"),
    ("Le Secrétariat Général et la Trésorerie Générale", "Secrétaire Général"),
    ("Le Secrétariat Général et la Trésorerie Générale", "Secrétaire Général adjoint"),
    ("Le Secrétariat Général et la Trésorerie Générale", "Trésorier Général"),
    ("Le Secrétariat Général et la Trésorerie Générale", "Trésorier Général adjoint"),
    ("Les fonctions d'expertise", "Économiste en chef"),
    ("Les pôles", "Responsable du pôle Projets et bootcamps"),
    ("Les pôles", "Responsable du pôle Grands événements"),
    ("Les pôles", "Responsable du pôle Communication et plaidoyer"),
    ("Les pôles", "Responsable du pôle Relations publiques et partenariats"),
    ("Les pôles", "Responsable du pôle Logistique et systèmes d'information"),
    ("Les pôles", "Responsable Elle Fournit 2027"),
    ("Les antennes provinciales", "Chef d'antenne du Haut-Katanga"),
    ("Les antennes provinciales", "Chef d'antenne du Lualaba"),
    ("Les antennes provinciales", "Chef d'antenne du Kongo Central (à partir de juillet 2027)"),
]


def charger(apps, schema_editor):
    FicheEquipe = apps.get_model("equipe", "FicheEquipe")
    for section, fiches in (("CONSEIL", CONSEIL), ("EQUIPE", EQUIPE)):
        if FicheEquipe.objects.filter(section=section).exists():
            continue
        for position, (groupe, fonction) in enumerate(fiches, start=1):
            FicheEquipe.objects.create(section=section, groupe=groupe, fonction=fonction, ordre=position * 10)


class Migration(migrations.Migration):
    dependencies = [("equipe", "0001_initial")]

    operations = [migrations.RunPython(charger, migrations.RunPython.noop)]
