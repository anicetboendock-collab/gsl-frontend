"""Regenere les modeles Word D1 et D2 a partir des fichiers fournis avec le dossier v3.1 (documents/templates_officiels/)."""

from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from documents import templates_builder


class Command(BaseCommand):
    help = "Publie les modeles D1 (plan de recherche) et D2 (convention d'accueil laboratoire) sans la ligne interne."

    def add_arguments(self, parser):
        parser.add_argument(
            "--source-dir", default=str(templates_builder.SOURCE_DIR), help="Dossier des modeles Word fournis (pack developpeur)."
        )
        parser.add_argument("--output", default=str(templates_builder.OUTPUT_DIR), help="Dossier de sortie.")

    def handle(self, *args, **options):
        source_dir = Path(options["source_dir"])
        for template in templates_builder.TEMPLATES.values():
            if not (source_dir / template.source_name).exists():
                raise CommandError(f"Modele source introuvable : {source_dir / template.source_name}")
        for path in templates_builder.generate(Path(options["output"]), source_dir):
            self.stdout.write(self.style.SUCCESS(f"Modele ecrit : {path}"))
