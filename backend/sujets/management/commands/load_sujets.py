"""
Importe (ou met a jour) le catalogue des sujets : 464 cahiers des charges du livrable du 7 novembre 2026.

    python manage.py load_sujets                 # fichier livre avec l'API (sujets/data/4_Donnees_Sujets_GCL_464.json)
    python manage.py load_sujets --dry-run       # controle et rapport, aucune ecriture (obligatoire avant une production)
    python manage.py load_sujets --json <fichier>

Idempotente : upsert par code ; une version du cahier n'est creee que si son contenu a change ; statut et
publication fixes a la creation seulement (« Publié », sans notification individuelle : decision Q11) ; un code
absent du fichier n'est jamais supprime. Les 12 guichets doivent exister en base (seed_demo ou migration v1.8).
"""

from django.core.management.base import BaseCommand, CommandError

from sujets.services import DEFAULT_FILE, CatalogueInvalide, load_catalogue


def load_sujets(path=DEFAULT_FILE, *, dry_run: bool = False, log=print) -> dict:
    try:
        report = load_catalogue(path, dry_run=dry_run, log=log)
    except CatalogueInvalide as exc:
        raise CommandError(str(exc)) from exc
    prefix = "Essai a blanc (aucune ecriture) : " if dry_run else ""
    log(
        f"{prefix}Sujets : {report['created']} cree(s), {report['updated']} mis a jour, {report['unchanged']} inchange(s), "
        f"{report['new_versions']} nouvelle(s) version(s) ; {report['total']} en base, {report['publies']} publie(s), "
        f"{report['hors_ligne']} hors ligne (DSEC), {report['institution_requise']} a validation institutionnelle."
    )
    if report["absents_du_fichier"]:
        log(f"Codes absents du fichier (conserves) : {', '.join(report['absents_du_fichier'])}")
    return report


class Command(BaseCommand):
    help = "Importe le catalogue des sujets (upsert par code, versions du cahier en ajout seul)."

    def add_arguments(self, parser):
        parser.add_argument("--json", dest="path", default=str(DEFAULT_FILE), help="Fichier JSON du catalogue.")
        parser.add_argument("--dry-run", action="store_true", help="Controle et rapport sans aucune ecriture.")
        parser.add_argument("--verbose-report", action="store_true", help="Affiche la repartition par guichet et par phase.")

    def handle(self, *args, **options):
        report = load_sujets(options["path"], dry_run=options["dry_run"], log=self.stdout.write)
        if options["verbose_report"]:
            self.stdout.write(f"Par guichet : {report['par_guichet']}")
            self.stdout.write(f"TRANSVERSAL rattaches : {report['transversal_rattaches']}")
            self.stdout.write(f"Par phase : {report['par_phase']}")
