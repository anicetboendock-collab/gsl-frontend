"""
Candidatures de la page « Carrières et engagement » (/carrieres, note GCL-SITE-2026-11-CAR du 18 novembre 2026).

Formulaire public, sans compte. Les offres publiées ne sont pas gérées ici : ce sont les publications de la rubrique
CARRIERES de `appels_offres` (administration /admin/appels-d-offres), lues aussi par la page /appels-d-offres. Une
candidature « Emploi — candidature à une offre publiée » est rattachée à l'une d'elles ; l'intitulé et la référence de
l'offre sont recopiés pour rester lisibles si la publication est modifiée ou retirée.

Espace réservé à l'équipe de recrutement (permission `carriere:review`) : jamais visible des autres utilisateurs.
Conservation (règle du Programme) : CV, lettre et résumé supprimés douze mois après le dépôt, sauf nouvel accord du
candidat (`conservation_jusqu_au` repoussé de douze mois) ; les données personnelles sont anonymisées au même moment
(`carrieres.tasks.retention_purge`). Voie, offre, domaine, zone, statut et dates restent pour les statistiques.
"""

import uuid

from django.db import models

from appels_offres.models import Zone as ZonePublication


class Voie(models.TextChoices):
    EMPLOI_OFFRE = "EMPLOI_OFFRE", "Emploi — candidature à une offre publiée"
    EMPLOI_SPONTANEE = "EMPLOI_SPONTANEE", "Emploi — candidature spontanée"
    STAGE = "STAGE", "Stage académique ou professionnel"
    PIONNIERS = "PIONNIERS", "Corps des Pionniers GCL (volontariat)"


class Zone(models.TextChoices):
    """Zone du candidat : les cinq zones du Programme (mêmes codes que les offres, sans « Toutes les zones »)."""

    ZONE_ORIENTALE = ZonePublication.ZONE_ORIENTALE.value, ZonePublication.ZONE_ORIENTALE.label
    ESPACE_KATANGA = ZonePublication.ESPACE_KATANGA.value, ZonePublication.ESPACE_KATANGA.label
    KIVU = ZonePublication.KIVU.value, ZonePublication.KIVU.label
    ESPACE_GRAND_KASAI = ZonePublication.ESPACE_GRAND_KASAI.value, ZonePublication.ESPACE_GRAND_KASAI.label
    ESPACE_CONGO_OUEST = ZonePublication.ESPACE_CONGO_OUEST.value, ZonePublication.ESPACE_CONGO_OUEST.label


class Domaine(models.TextChoices):
    GENIE_INDUSTRIEL = "GENIE_INDUSTRIEL", "Génie industriel"
    METALLURGIE = "METALLURGIE", "Métallurgie"
    CHIMIE = "CHIMIE", "Chimie"
    INFORMATIQUE = "INFORMATIQUE", "Informatique"
    DROIT_AFFAIRES = "DROIT_AFFAIRES", "Droit des affaires"
    FINANCES_COMPTABILITE = "FINANCES_COMPTABILITE", "Finances et comptabilité"
    QHSE = "QHSE", "QHSE"
    LOGISTIQUE = "LOGISTIQUE", "Logistique"
    COMMUNICATION = "COMMUNICATION", "Communication"
    AUTRE = "AUTRE", "Autre"


class Disponibilite(models.TextChoices):
    PLEIN_TEMPS = "PLEIN_TEMPS", "Plein temps"
    TEMPS_PARTIEL = "TEMPS_PARTIEL", "Temps partiel"
    FIN_ETUDES = "FIN_ETUDES", "En fin d'études"
    QUELQUES_HEURES = "QUELQUES_HEURES", "Quelques heures par semaine"


class Statut(models.TextChoices):
    RECUE = "RECUE", "Reçue"
    EN_EXAMEN = "EN_EXAMEN", "En cours d'examen"
    RETENUE = "RETENUE", "Retenue"
    NON_RETENUE = "NON_RETENUE", "Non retenue"


class Candidature(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=30, unique=True)
    voie = models.CharField(max_length=20, choices=Voie.choices)
    offre = models.ForeignKey("appels_offres.Publication", null=True, blank=True, on_delete=models.SET_NULL, related_name="candidatures")
    offre_reference = models.CharField(max_length=80, blank=True, default="")
    offre_intitule = models.TextField(blank=True, default="")
    # Informations personnelles (anonymisées à l'échéance de conservation).
    nom = models.CharField(max_length=80, blank=True, default="")
    post_nom = models.CharField(max_length=80, blank=True, default="")
    prenom = models.CharField(max_length=80, blank=True, default="")
    telephone = models.CharField(max_length=30, blank=True, default="")
    whatsapp = models.CharField(max_length=30, blank=True, default="")
    email = models.EmailField(max_length=254, blank=True, default="")
    ville = models.CharField(max_length=80, blank=True, default="")
    province = models.CharField(max_length=40)
    zone = models.CharField(max_length=24, choices=Zone.choices)
    domaine = models.CharField(max_length=24, choices=Domaine.choices)
    domaine_precision = models.CharField(max_length=120, blank=True, default="")
    disponibilite = models.CharField(max_length=20, choices=Disponibilite.choices)
    # Pièces (documents.Document : type réel vérifié, PDF reconstruit, chiffrement au repos, antivirus).
    cv = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    lettre = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    resume_recherche = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # Consentement (case obligatoire) et conservation.
    consentement_le = models.DateTimeField()
    conservation_jusqu_au = models.DateTimeField()
    accord_renouvele_le = models.DateTimeField(null=True, blank=True)
    anonymise_le = models.DateTimeField(null=True, blank=True)
    # Traitement par l'équipe de recrutement.
    statut = models.CharField(max_length=12, choices=Statut.choices, default=Statut.RECUE)
    notes_internes = models.TextField(blank=True, default="")
    ip_hash = models.CharField(max_length=64, blank=True, default="")
    routed_to = models.EmailField(max_length=254, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "carrieres_candidatures"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["voie", "statut"]),
            models.Index(fields=["offre"]),
            models.Index(fields=["conservation_jusqu_au", "anonymise_le"]),
        ]

    def __str__(self) -> str:
        return self.reference
