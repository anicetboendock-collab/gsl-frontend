"""
Modeles du module Sujets propres au Lot 2a (routage et espaces de lecture ; GCL-SPEC-DASH-2026-01 §4.2, §4.3, §4.8 ;
GCL-SPEC-VAL-2026-01 §6) :

- `PropositionAppui` : action d'un acteur route vers un sujet, hors candidature et hors liste d'attente :
  [Se proposer comme encadreur] (professeur, laboratoire), [Porter] / [Co-porter] et [Proposer d'accueillir les essais]
  (centre de recherche), [Contribuer] (partenaire : plateau technique, donnees, debouche, cofinancement, accueil).
  Une proposition par acteur, sujet et nature ; retrait possible. Elle alimente la liste des encadreurs et des
  laboratoires disponibles du sujet (lue par le responsable de suivi) ; elle n'attribue rien.

La candidature reste une `applications.Application` (champ `sujet`) et la liste d'attente est `SuiviSujet` (Lot 2b) :
aucun circuit parallele.
"""

from __future__ import annotations

import uuid

from django.db import models


class NatureAppui(models.TextChoices):
    ENCADRER = "ENCADRER", "Se propose comme encadreur"
    PORTER = "PORTER", "Propose de porter le sujet"
    CO_PORTER = "CO_PORTER", "Propose de co-porter le sujet"
    ACCUEILLIR_ESSAIS = "ACCUEILLIR_ESSAIS", "Propose d'accueillir les essais (plateau technique)"
    CONTRIBUER = "CONTRIBUER", "Propose une contribution de partenaire"


class StatutAppui(models.TextChoices):
    ACTIVE = "ACTIVE", "Proposée"
    RETIREE = "RETIREE", "Retirée"


class PropositionAppui(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sujet = models.ForeignKey("sujets.Sujet", on_delete=models.PROTECT, related_name="propositions_appui")
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="propositions_appui")
    nature = models.CharField(max_length=20, choices=NatureAppui.choices)
    # Contribution d'un partenaire : plateau, donnees, debouche, cofinancement, accueil (doc 1 §4.8).
    contributions = models.JSONField(default=list, blank=True)
    message = models.TextField(blank=True, default="")
    statut = models.CharField(max_length=8, choices=StatutAppui.choices, default=StatutAppui.ACTIVE)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sujets_propositions_appui"
        ordering = ["created_at"]
        constraints = [models.UniqueConstraint(fields=["sujet", "user", "nature"], name="uniq_proposition_appui")]
        indexes = [models.Index(fields=["sujet", "statut"], name="sujets_appui_sujet_statut_idx")]
