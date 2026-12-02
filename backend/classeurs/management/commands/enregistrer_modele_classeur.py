"""
Enregistre une version de modele de classeur depuis un fichier (equivalent de POST /admin/classeurs/versions).

    python manage.py enregistrer_modele_classeur --outil DTI-2026-01 --version 1.0 \
        --libelle "1.0, novembre 2026" chemin/Classeur_DTI_GCL-DTI-2026-01-CLS.xlsx

L'empreinte de structure de reference est calculee et affichee ; l'operation est journalisee.
"""

from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from classeurs import services
from core.errors import ApiError
from core.permissions import AuthContext


class Command(BaseCommand):
    help = "Enregistre une version de modele de classeur (empreinte de structure de reference)."

    def add_arguments(self, parser):
        parser.add_argument("fichier")
        parser.add_argument("--outil", required=True)
        parser.add_argument("--version", dest="numero", required=True)
        parser.add_argument("--libelle", default="")

    def handle(self, *args, fichier, outil, numero, libelle, **options):
        chemin = Path(fichier)
        if not chemin.is_file():
            raise CommandError(f"Fichier introuvable : {chemin}")
        auth = AuthContext(user_id=None, roles=["ADMIN"])
        try:
            version = services.enregistrer_version(
                auth, outil_code=outil, version=numero, libelle_version=libelle, data=chemin.read_bytes(), nom_fichier=chemin.name
            )
        except ApiError as exc:
            raise CommandError(exc.message) from exc
        self.stdout.write(self.style.SUCCESS(f"Version {version.version} de {outil} enregistrée."))
        self.stdout.write(f"Empreinte de structure : {version.empreinte_structure}")
        self.stdout.write(f"Empreinte des données  : {version.empreinte_donnees}")
