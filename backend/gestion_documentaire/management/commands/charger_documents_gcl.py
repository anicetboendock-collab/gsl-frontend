from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = (
        "Chargement initial du module Documents (note GCL-SITE-2026-11-DOC, chapitre 12) : 28 fiches au statut « projet », "
        "fichiers fournis déposés en version 2.0. Idempotent."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--compte", help="Adresse du compte du Secrétariat Général qui dépose les fichiers (par défaut : le premier compte actif)."
        )

    def handle(self, *args, **options):
        from accounts.models import User
        from core.enums import UserStatus
        from gestion_documentaire.access import ROLE_SECRETARIAT
        from gestion_documentaire.chargement import charger

        comptes = User.objects.filter(status=UserStatus.ACTIVE, roles__role=ROLE_SECRETARIAT).distinct().order_by("created_at")
        if options.get("compte"):
            secretariat = comptes.filter(email=options["compte"].strip().lower()).first()
            if secretariat is None:
                raise CommandError("Aucun compte actif du Secrétariat Général avec cette adresse.")
        else:
            secretariat = comptes.first()
        resultat = charger(secretariat=secretariat, log=self.stdout.write)
        for cle, etat in resultat.items():
            self.stdout.write(f"  {cle} : {etat}")
        fiches = sum(1 for cle in resultat if " v" not in cle)
        self.stdout.write(self.style.SUCCESS(f"Module Documents : {fiches} fiches vérifiées."))
