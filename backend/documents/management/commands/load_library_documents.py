"""
Charge en base les documents de la bibliotheque du Programme fournis avec le dossier v3.1
(`documents/bibliotheque/`) : note methodologique des calculateurs TCO, classeurs IVP-MPME et PCL.
Idempotent ; lance a chaque mise en production et par `seed_demo`.
"""

from django.core.management.base import BaseCommand, CommandError

from documents import library_files


class Command(BaseCommand):
    help = "Publie dans la bibliotheque (« A consulter ») les documents fournis avec le dossier v3.1."

    def add_arguments(self, parser):
        parser.add_argument("--owner", default="", help="E-mail du compte deposant (defaut : premier administrateur actif).")

    def handle(self, *args, **options):
        from accounts.models import User

        if options["owner"]:
            owner = User.objects.filter(email=options["owner"].lower()).first()
            if owner is None:
                raise CommandError(f"Compte introuvable : {options['owner']}")
        else:
            owner = User.objects.filter(roles__role="ADMIN", status="ACTIVE").order_by("created_at").first()
        if owner is None:
            # Premiere installation : aucun administrateur encore ; la commande sera relancee au deploiement suivant.
            self.stdout.write(self.style.WARNING("Aucun administrateur actif : bibliotheque non chargee."))
            return
        for code, state in library_files.load(owner.id).items():
            self.stdout.write(f"{code} : {state}")
