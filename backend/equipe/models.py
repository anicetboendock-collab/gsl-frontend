"""
Fiches de la page Gouvernance (demande du client du 19 novembre 2026) : section « Le Conseil d'Administration » et
section « Rencontrer notre équipe ». Une fiche = une fonction (intitulé), et, une fois transmis par le client, la
personne qui l'occupe : nom, photo, courte présentation.

Règles du client :
- aucun nom ni aucune photo publiés sans l'accord écrit de la personne : `accord_ecrit_recu` coché ET date de l'accord
  renseignée ; sinon seul l'intitulé de la fonction est publié (ni silhouette, ni « nom à venir ») ;
- aucun numéro de téléphone ni aucune adresse électronique personnelle (refusés à l'enregistrement) ; le seul contact
  affiché est contact@generationcontenulocal.cd ;
- fiches ajoutées, modifiées, ordonnées et masquées depuis l'administration (rôle ADMIN), sans intervention technique.

La photo passe par le téléversement sécurisé des documents (type réel vérifié, image réencodée, chiffrement au repos,
antivirus), en confidentialité INTERNAL : elle n'est servie publiquement que par `/api/v1/equipe/fiches/<id>/photo`,
et seulement si la fiche est visible et l'accord écrit enregistré.
"""

import uuid

from django.db import models


class Section(models.TextChoices):
    CONSEIL = "CONSEIL", "Le Conseil d'Administration"
    EQUIPE = "EQUIPE", "Rencontrer notre équipe"


class FicheEquipe(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    section = models.CharField(max_length=16, choices=Section.choices)
    # Sous-titre de regroupement (« Les Vice-Coordinations », « Les pôles »...) ; vide : pas de sous-titre.
    groupe = models.CharField(max_length=160, blank=True, default="")
    # Intitulé de la fonction, tel que donné par le client (tirets longs compris).
    fonction = models.CharField(max_length=220)
    nom = models.CharField(max_length=160, blank=True, default="")
    presentation = models.TextField(blank=True, default="")
    photo = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    accord_ecrit_recu = models.BooleanField(default=False)
    accord_ecrit_date = models.DateField(null=True, blank=True)
    # Masquer : la fiche (fonction comprise) disparaît du site sans être supprimée.
    est_visible = models.BooleanField(default=True)
    ordre = models.IntegerField(default=0)
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "equipe_fiches"
        ordering = ["section", "ordre", "created_at"]
        indexes = [models.Index(fields=["section", "est_visible", "ordre"])]

    def __str__(self) -> str:
        return self.fonction

    @property
    def accord_enregistre(self) -> bool:
        return bool(self.accord_ecrit_recu and self.accord_ecrit_date)

    @property
    def personne_publiable(self) -> bool:
        """Nom, photo et présentation publiés seulement avec l'accord écrit (case cochée et date) et un nom saisi."""
        return self.accord_enregistre and bool(self.nom.strip())
