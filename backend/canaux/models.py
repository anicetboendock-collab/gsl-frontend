"""
Canaux d'acces des pages publiques (parametre ?canal= des QR codes imprimes sur les documents du Programme).

Note GCL-SITE-2026-11-RIT, chapitres 1.1 et 2.3 : chaque document de la Reserve des ingenieurs et du Guichet Brevets Cle
en Main porte un QR code vers /reserve-ingenieurs?canal=<code> ou /guichet-brevets?canal=<code>, pour que la plateforme
compte les visites venues de chaque document et de chaque langue.

Mecanisme commun, distinct de celui d'Elle Fournit (`elle_fournit.partenariats.ElleFournitCanalVisit`, que ce module ne
modifie pas) : un compteur agrege par canal, page et jour, sans donnee personnelle ni adresse IP. Pour suivre une nouvelle
page, ajouter une valeur a `CanalPage` (et la page correspondante dans src/lib/canal-public.ts) : la colonne est une
chaine libre, aucune migration n'est necessaire pour une nouvelle valeur.
"""

from django.db import models


class CanalPage(models.TextChoices):
    GUICHET_BREVETS = "GUICHET_BREVETS", "/guichet-brevets"
    GUICHET_BREVETS_EN = "GUICHET_BREVETS_EN", "/en/guichet-brevets"
    RESERVE_INGENIEURS = "RESERVE_INGENIEURS", "/reserve-ingenieurs"


class CanalVisit(models.Model):
    canal = models.CharField(max_length=16)
    page = models.CharField(max_length=32, choices=CanalPage.choices)
    day = models.DateField()
    count = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "canal_visits"
        ordering = ["-day", "canal"]
        constraints = [models.UniqueConstraint(fields=["canal", "page", "day"], name="uniq_canal_visit")]
