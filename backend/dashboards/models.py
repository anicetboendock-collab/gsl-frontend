"""
Tableaux de bord (Partie C du dossier des contenus) : etat du message de bienvenue et
pieces deposees dans la rubrique « A deposer » de l'espace « Mes documents ».
"""

import uuid

from django.db import models


class WelcomeState(models.Model):
    """Le message de premiere connexion n'est affiche qu'une fois par utilisateur et par espace."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="welcome_states")
    space = models.CharField(max_length=32)
    first_seen_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dashboard_welcome_states"
        constraints = [models.UniqueConstraint(fields=["user", "space"], name="uniq_welcome_state_per_space")]


class PieceStatus(models.TextChoices):
    IN_REVIEW = "IN_REVIEW", "En vérification"
    VALIDATED = "VALIDATED", "Validée"
    CORRECTION = "CORRECTION", "À corriger"
    # Remplacee par un depot plus recent de la meme piece avant tout examen.
    REPLACED = "REPLACED", "Remplacée"


class PieceSubmission(models.Model):
    """
    Depot d'une piece requise (`dashboards.catalog.PIECES`). Chaque nouveau depot cree une
    ligne ; le statut courant d'une piece est celui de son dernier depot (« a deposer » s'il
    n'y en a aucun). L'examen par l'administration renseigne `status`, `reason` et l'auteur.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="piece_submissions")
    # Profil de pieces (candidat, pme, donneur-ordre, encadreur, laboratoire, detenteur).
    profile = models.CharField(max_length=32)
    piece_code = models.CharField(max_length=60)
    document = models.ForeignKey("documents.Document", on_delete=models.PROTECT, related_name="piece_submissions")
    status = models.CharField(max_length=16, choices=PieceStatus.choices, default=PieceStatus.IN_REVIEW)
    reason = models.TextField(blank=True, default="")
    reviewed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dashboard_piece_submissions"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "profile", "piece_code"]), models.Index(fields=["status"])]
