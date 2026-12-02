"""Libelles et valeurs de l'application `fiches` (analyse et recommandations du 9 novembre 2026, §3, §7, §8)."""

from django.db import models

INCUBATEUR = "Incubateur Génération Contenu Local"
INCUBATEUR_EMAIL = "contact@generationcontenulocal.cd"
INFORMATION_A_COMPLETER = "Information à compléter par le responsable du guichet."
DONNEES_EN_CONSTITUTION = "Données en cours de constitution."
PUBLICATION_A_VENIR = "Publication à venir."
# Cases de moins de 3 elements masquees (meme regle que `dashboards.institution` et `sujets.indicateurs`).
MIN_CELL = 3


class PageKind(models.TextChoices):
    GUICHET = "GUICHET", "Fiche d'un guichet"
    SUJET = "SUJET", "Fiche d'un sujet"
    PROBLEME = "PROBLEME", "Problématique (verrou) publiée"
    AUTRE = "AUTRE", "Autre page du site"


class ReportReason(models.TextChoices):
    OBSOLETE = "OBSOLETE", "Information obsolète (plus à jour)"
    ERRONEE = "ERRONEE", "Information erronée"
    INCOMPLETE = "INCOMPLETE", "Information incomplète"
    LIEN = "LIEN", "Lien ou document inaccessible"
    AUTRE = "AUTRE", "Autre"
    # « Écrire au responsable du guichet » : meme formulaire et meme routage, sans signalement d'erreur.
    QUESTION = "QUESTION", "Question au responsable du guichet"


class ReportStatus(models.TextChoices):
    NEW = "NEW", "Nouveau"
    IN_PROGRESS = "IN_PROGRESS", "En cours de vérification"
    CORRECTED = "CORRECTED", "Fiche corrigée"
    DISMISSED = "DISMISSED", "Sans suite"


CLOSED_STATUSES = (ReportStatus.CORRECTED, ReportStatus.DISMISSED)
