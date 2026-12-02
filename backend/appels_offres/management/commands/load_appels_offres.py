"""
Publie les offres livrées avec la note GCL-SITE-2026-11-AO (bloc « Offres en cours ») : appel à candidatures du Corps des
Pionniers GCL (GCL-AC-PIONNIERS-2026), avec son PDF (`appels_offres/dossiers/`).

Idempotent, lancée à chaque mise en production (infra/vps-mono/release.sh) : une publication déjà enregistrée n'est
jamais réécrite (l'administration peut la modifier ou la retirer) ; seul un dossier manquant est joint. Il faut un compte
ADMIN actif (déposant du PDF) : sans lui, rien n'est chargé et la commande sera relancée au déploiement suivant.
Exception (note GCL-SITE-2026-11-CAR) : une offre déjà enregistrée sans entité, service ni zone reçoit ces trois valeurs.
"""

from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from appels_offres.models import Entite, Publication, Rubrique, TypePublication, Zone

DOSSIERS = Path(__file__).resolve().parents[2] / "dossiers"
KINSHASA = ZoneInfo("Africa/Kinshasa")

OFFRES = [
    {
        "reference": "GCL-AC-PIONNIERS-2026",
        # Texte du tableau A.6 de la note, à l'identique (tiret long compris : texte du client).
        "objet": (
            "Corps des Pionniers GCL — appel à candidatures pour 120 volontaires experts et bénévoles "
            "(80 en RDC, 40 dans la diaspora), répartis en six pôles"
        ),
        "rubrique": Rubrique.CARRIERES,
        "type_publication": TypePublication.VOLONTARIAT,
        # Note GCL-SITE-2026-11-CAR : entité, service et zone affichés dans la liste des offres en cours de /carrieres.
        "entite": Entite.IGCL_ASBL,
        "service": "Corps des Pionniers GCL",
        "zone": Zone.NATIONALE,
        # Date de publication imprimée sur l'appel (« PUBLIÉ LE 20 NOVEMBRE 2026 ») ; l'offre est en ligne dès le
        # chargement, pour relecture par le client avant le 20 novembre.
        "date_publication": date(2026, 11, 20),
        "date_limite_depot": datetime(2026, 12, 18, 23, 59, tzinfo=KINSHASA),
        "dossier_libelle": "Appel à candidatures à télécharger (PDF)",
        "fichier": "GCL-AC-PIONNIERS-2026_Appel_Candidatures_Corps_des_Pionniers.pdf",
    },
]


class Command(BaseCommand):
    help = "Publie les offres livrées avec la page « Appels d'offres » (Corps des Pionniers GCL)."

    def add_arguments(self, parser):
        parser.add_argument("--owner", default="", help="E-mail du compte déposant (défaut : premier administrateur actif).")

    def handle(self, *args, **options):
        from accounts.models import User
        from core.enums import DocumentConfidentiality
        from documents.services import upload_document

        if options["owner"]:
            owner = User.objects.filter(email=options["owner"].lower()).first()
            if owner is None:
                raise CommandError(f"Compte introuvable : {options['owner']}")
        else:
            owner = User.objects.filter(roles__role="ADMIN", status="ACTIVE").order_by("created_at").first()
        if owner is None:
            self.stdout.write(self.style.WARNING("Aucun administrateur actif : offres non chargées."))
            return

        for offre in OFFRES:
            values = {k: v for k, v in offre.items() if k != "fichier"}
            publication = Publication.objects.filter(reference=offre["reference"]).first()
            state = "déjà publiée"
            if publication is None:
                now = timezone.now()
                publication = Publication.objects.create(
                    **values, est_publie=True, publie_le=now, created_by_id=owner.id
                )
                state = "publiée"
            elif not (publication.entite or publication.service or publication.zone):
                # Offre chargée avant la note du 18 novembre : seuls l'entité, le service et la zone, encore vides, sont
                # complétés (l'administration garde la main sur tout le reste).
                Publication.objects.filter(id=publication.id).update(
                    entite=values["entite"], service=values["service"], zone=values["zone"]
                )
                state += ", entité, service et zone complétés"
            if publication.dossier_id is None:
                path = DOSSIERS / offre["fichier"]
                document = upload_document(path.read_bytes(), path.name, str(owner.id), DocumentConfidentiality.PUBLIC)
                with transaction.atomic():
                    publication.dossier = document
                    publication.save(update_fields=["dossier", "updated_at"])
                state += ", dossier joint"
            self.stdout.write(f"{offre['reference']} : {state}")
