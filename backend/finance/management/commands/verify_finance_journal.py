"""`manage.py verify_finance_journal` : verification d'integrite du journal financier (E11), code retour 1 si altere."""

import sys

from django.core.management.base import BaseCommand

from finance import journal


class Command(BaseCommand):
    help = "Recalcule la chaine d'empreintes du journal financier et signale la premiere ligne alteree."

    def handle(self, *args, **options):
        result = journal.run_verification()
        if result.intact:
            self.stdout.write(self.style.SUCCESS(f"Journal financier intact ({result.entries_count} lignes)."))
            return
        self.stderr.write(f"Journal financier ALTERE : premiere ligne incoherente a la sequence {result.broken_at_sequence}.")
        sys.exit(1)
