"""
Enregistre dans le registre des documents de reference (page publique /verification) la Note technique
GCL-NT-2026-01 et le Manifeste GCL-MAN-2026-01 publies dans `public/telechargements/`. L'empreinte SHA-256 est
calculee sur le fichier publie. Idempotent ; lance a chaque mise en production (release.sh).
"""

from django.core.management.base import BaseCommand

from documents import reference_documents


class Command(BaseCommand):
    help = "Enregistre les documents de reference (numero, version, date, empreinte SHA-256 du fichier publie)."

    def handle(self, *args, **options):
        for ref, state in reference_documents.load().items():
            style = self.style.ERROR if state in ("missing", "file-changed") else self.style.SUCCESS
            self.stdout.write(style(f"{ref} : {state}"))
