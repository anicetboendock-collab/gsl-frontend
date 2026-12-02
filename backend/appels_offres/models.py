"""
Publications de la page « Appels d'offres » (note GCL-SITE-2026-11-AO du 14 novembre 2026).

Deux rubriques, chacune avec son bloc de publications :
- A. « Jobs, carrières et stages » (bloc « Offres en cours ») : emplois, stages, volontariat ;
- B. « Appels d'offres » (bloc « Appels en cours ») : achats du Programme (appel d'offres, demande de cotation,
  appel à manifestation d'intérêt, résultats d'attribution).

Le statut n'est pas stocké : « Attribué » si un résultat d'attribution est publié, « Clôturé » dès que la date et
l'heure limites de dépôt sont passées, « En cours » sinon (`appels_offres.services.statut`). Le dossier à télécharger
est une pièce `documents.Document` de confidentialité PUBLIC (type réel vérifié, PDF reconstruit, chiffrement au repos,
analyse antivirale), servie sans compte par `/api/v1/appels-d-offres/<id>/dossier`.
"""

import uuid

from django.db import models


class Rubrique(models.TextChoices):
    CARRIERES = "CARRIERES", "Jobs, carrières et stages"
    ACHATS = "ACHATS", "Appels d'offres"


class TypePublication(models.TextChoices):
    # Rubrique A
    EMPLOI = "EMPLOI", "Emploi"
    STAGE = "STAGE", "Stage"
    VOLONTARIAT = "VOLONTARIAT", "Volontariat"
    # Rubrique B (tableau B.1 de la note)
    APPEL_OFFRES = "APPEL_OFFRES", "Appel d'offres"
    DEMANDE_COTATION = "DEMANDE_COTATION", "Demande de cotation"
    MANIFESTATION_INTERET = "MANIFESTATION_INTERET", "Appel à manifestation d'intérêt"
    RESULTATS_ATTRIBUTION = "RESULTATS_ATTRIBUTION", "Résultats d'attribution"


TYPES_PAR_RUBRIQUE: dict[str, tuple[str, ...]] = {
    Rubrique.CARRIERES: (TypePublication.EMPLOI, TypePublication.STAGE, TypePublication.VOLONTARIAT),
    Rubrique.ACHATS: (
        TypePublication.APPEL_OFFRES,
        TypePublication.DEMANDE_COTATION,
        TypePublication.MANIFESTATION_INTERET,
        TypePublication.RESULTATS_ATTRIBUTION,
    ),
}


# Note GCL-SITE-2026-11-CAR (page /carrieres) : chaque offre précise l'entité et le service auxquels le poste est
# rattaché, et sa zone. L'Incubateur (IGCL-ASBL) conduit tous les recrutements, y compris pour GCL Group SAS.
class Entite(models.TextChoices):
    IGCL_ASBL = "IGCL_ASBL", "IGCL-ASBL"
    GCL_GROUP_SAS = "GCL_GROUP_SAS", "GCL Group SAS"


class Zone(models.TextChoices):
    """Les cinq zones du Programme ; `NATIONALE` : offre ouverte dans toutes les zones."""

    ZONE_ORIENTALE = "ZONE_ORIENTALE", "Zone Orientale"
    ESPACE_KATANGA = "ESPACE_KATANGA", "Espace Katanga"
    KIVU = "KIVU", "Kivu"
    ESPACE_GRAND_KASAI = "ESPACE_GRAND_KASAI", "Espace Grand Kasaï"
    ESPACE_CONGO_OUEST = "ESPACE_CONGO_OUEST", "Espace Congo Ouest"
    NATIONALE = "NATIONALE", "Toutes les zones"


class Publication(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=80, unique=True)
    objet = models.TextField()
    rubrique = models.CharField(max_length=16, choices=Rubrique.choices)
    type_publication = models.CharField(max_length=32, choices=TypePublication.choices)
    # Précisions facultatives publiées sous l'objet (lieu, mode de dépôt, profil recherché...).
    description = models.TextField(blank=True, default="")
    # Rubrique A (note GCL-SITE-2026-11-CAR) : entité, service et zone de rattachement ; vides pour la rubrique B.
    entite = models.CharField(max_length=16, choices=Entite.choices, blank=True, default="")
    service = models.CharField(max_length=160, blank=True, default="")
    zone = models.CharField(max_length=24, choices=Zone.choices, blank=True, default="")
    date_publication = models.DateField()
    # Rubrique B : date limite des questions écrites (heure de Kinshasa à l'affichage).
    date_limite_questions = models.DateTimeField(null=True, blank=True)
    # Date et heure limites de dépôt ; passée, la publication est « Clôturée ». Vide : pas de date limite.
    date_limite_depot = models.DateTimeField(null=True, blank=True)
    dossier = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    dossier_libelle = models.CharField(max_length=160, default="Dossier à télécharger (PDF)")
    # Rubrique B : domaines du référentiel `matching.domains` visés par l'alerte aux MPME (vide : tous les secteurs).
    domaines = models.JSONField(default=list, blank=True)
    resultat_attribution = models.TextField(blank=True, default="")
    attribue_le = models.DateTimeField(null=True, blank=True)
    # Visible sur le site public. `publie_le` : première mise en ligne (déclenche l'alerte aux MPME, une seule fois).
    est_publie = models.BooleanField(default=False)
    publie_le = models.DateTimeField(null=True, blank=True)
    alerte_envoyee_le = models.DateTimeField(null=True, blank=True)
    alerte_destinataires = models.IntegerField(default=0)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "appels_offres_publications"
        ordering = ["-date_publication", "reference"]
        indexes = [models.Index(fields=["rubrique", "est_publie"])]

    def __str__(self) -> str:
        return self.reference


class QuestionReponse(models.Model):
    """Rubrique B : question reçue par écrit et sa réponse, publiées pour tous les candidats (principe d'égalité)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    publication = models.ForeignKey(Publication, on_delete=models.CASCADE, related_name="questions")
    question = models.TextField()
    reponse = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "appels_offres_questions"
        ordering = ["created_at"]
