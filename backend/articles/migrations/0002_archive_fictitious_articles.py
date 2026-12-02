"""
Dossier des contenus v1.8 (Partie A, correction bloquante n° 2) : les actualites fictives du jeu
de demonstration ne doivent plus etre presentees comme reelles.

Passe au statut ARCHIVED (jamais de suppression) les articles du jeu de demonstration historique,
reconnus a la fois par leur slug ET leur titre exacts :
- les trois articles cites par le dossier : bilan de « plus de 300 candidatures », appel
  d'« AgroCongo » et portrait d'une etudiante de l'UNIKIN notee 88/100 ;
- les quatre autres articles publies du meme jeu, qui relatent eux aussi des faits fictifs
  (lancement officiel, deuxieme cohorte MVCS, etapes du Campus Tour avec chiffres de participation).

Un article dont le slug ou le titre differe (article reel, ou article de demonstration modifie
par l'equipe) n'est pas touche. Les articles archives restent visibles dans l'administration et
peuvent etre republies. Migration sans effet au retour arriere.
"""
from django.db import migrations

FICTITIOUS_ARTICLES = {
    # Cites par le dossier (correction bloquante n° 2).
    "bilan-du-premier-trimestre-plus-de-300-candidatures-recues": (
        "Bilan du premier trimestre : plus de 300 candidatures recues"
    ),
    "agrocongo-transformation-lance-un-appel-a-solutions-pour-la-micro-assurance-agricole": (
        "AgroCongo Transformation lance un appel a solutions pour la micro-assurance agricole"
    ),
    "portrait-grace-kalala-transforme-sa-passion-pour-les-mines-en-projet-valide": (
        "Portrait : Grace Kalala transforme sa passion pour les mines en projet valide"
    ),
    # Autres actualites publiees du jeu de demonstration, tout aussi fictives.
    "lancement-officiel-du-programme-generation-contenu-local": "Lancement officiel du programme Generation Contenu Local",
    "le-guichet-mvcs-ouvre-ses-candidatures-pour-la-deuxieme-cohorte": (
        "Le guichet MVCS ouvre ses candidatures pour la deuxieme cohorte"
    ),
    "campus-tour-2026-etape-a-l-universite-de-lubumbashi": "Campus Tour 2026 : etape a l'Universite de Lubumbashi",
    "campus-tour-2026-etape-a-l-universite-de-goma": "Campus Tour 2026 : etape a l'Universite de Goma",
}


def archive_fictitious_articles(apps, schema_editor):
    Article = apps.get_model("articles", "Article")
    archived = 0
    for slug, title in FICTITIOUS_ARTICLES.items():
        archived += Article.objects.filter(slug=slug, title=title).exclude(status="ARCHIVED").update(status="ARCHIVED")
    if archived:
        print(f"\n  Actualites : {archived} article(s) fictif(s) du jeu de demonstration archive(s).")  # noqa: T201


class Migration(migrations.Migration):
    dependencies = [("articles", "0001_initial")]

    operations = [migrations.RunPython(archive_fictitious_articles, migrations.RunPython.noop)]
