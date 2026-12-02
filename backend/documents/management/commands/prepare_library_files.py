"""Copie les documents du pack developpeur v3.1 dans documents/bibliotheque/ (classeurs vides de leur exemple)."""

from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from documents import library_files


class Command(BaseCommand):
    help = "Prepare les fichiers de la bibliotheque du Programme (note methodologique TCO, classeurs IVP-MPME et PCL)."

    def add_arguments(self, parser):
        parser.add_argument("--pack", default=str(library_files.PACK_DIR), help="Dossier du pack developpeur.")

    def handle(self, *args, **options):
        pack = Path(options["pack"])
        missing = [spec.source for spec in library_files.LIBRARY_FILES if not spec.source_path(pack).exists()]
        if missing:
            raise CommandError("Fichiers introuvables dans le pack : " + ", ".join(missing))
        for path in library_files.prepare(pack):
            self.stdout.write(self.style.SUCCESS(f"Fichier ecrit : {path}"))
