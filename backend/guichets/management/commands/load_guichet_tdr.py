"""
Charge les termes de reference (TDR) officiels des 12 guichets sectoriels (dossier des contenus
v3.1, fiche B14 : « fichiers TDR-GCL-[SIGLE]-2026.pdf fournis dans le pack »).

    python manage.py load_guichet_tdr                 # PDF livres avec l'API (guichets/tdr/)
    python manage.py load_guichet_tdr --dir <dossier> # autre dossier (nouvelle version des TDR)
    python manage.py load_guichet_tdr --owner-email admin@exemple.cd

Chaque PDF passe par la chaine documentaire habituelle (`documents.services.upload_document` :
verification du type reel, neutralisation, chiffrement, antivirus) en document PUBLIC, puis devient
la ressource de type TDR du guichet dont le sigle figure dans le nom du fichier
(TDR-GCL-MVCS-2026.pdf -> GCL-MVCS). Le site affiche alors « Télécharger le TDR … (PDF) ».

Idempotente : un fichier deja charge (meme empreinte SHA-256 du fichier source) n'est pas recharge.
Une nouvelle version remplace proprement la precedente chargee par cette commande (la ressource
est retiree, le document reste en base pour la tracabilite, comme un retrait par l'administration).
Un TDR televerse ensuite par l'administration reste prioritaire (le plus recent fait foi).
"""

import hashlib
import os
import re
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from core.audit import write_audit_log
from core.enums import DocumentConfidentiality
from core.serialization import model_dict
from guichets.models import Guichet, GuichetResource, GuichetResourceKind

DEFAULT_DIR = Path(__file__).resolve().parents[2] / "tdr"
FILE_PATTERN = re.compile(r"^TDR-(GCL-[A-Z]+)-(\d{4})\.pdf$")


def tdr_title(code: str, year: str) -> str:
    return f"Termes de référence du guichet {code} ({year})"


def _owner(email: str | None):
    from accounts.models import User

    email = email or os.environ.get("SEED_ADMIN_EMAIL") or getattr(settings, "SEED_ADMIN_EMAIL", None)
    user = User.objects.filter(email=email).first() if email else None
    if user is None:
        user = User.objects.filter(roles__role="ADMIN").order_by("created_at").first()
    if user is None:
        raise CommandError("Aucun compte administrateur : creez-le (seed_demo ou --owner-email) avant de charger les TDR.")
    return user


def load_guichet_tdr(directory: Path = DEFAULT_DIR, owner_email: str | None = None, log=print) -> dict:
    from documents.services import upload_document

    files = sorted(p for p in Path(directory).glob("TDR-GCL-*.pdf") if FILE_PATTERN.match(p.name))
    if not files:
        raise CommandError(f"Aucun fichier TDR-GCL-<SIGLE>-<annee>.pdf dans {directory}.")
    owner = None
    stats = {"loaded": 0, "unchanged": 0, "replaced": 0, "unknown": 0}
    for path in files:
        code, year = FILE_PATTERN.match(path.name).groups()
        guichet = Guichet.objects.filter(code=code).first()
        if guichet is None:
            log(f"  ! {path.name} : guichet {code} introuvable, fichier ignore.")
            stats["unknown"] += 1
            continue
        data = path.read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        tdrs = GuichetResource.objects.filter(guichet=guichet, kind=GuichetResourceKind.TDR)
        if tdrs.filter(source_sha256=digest, document__isnull=False).exists():
            stats["unchanged"] += 1
            continue
        owner = owner or _owner(owner_email)
        with transaction.atomic():
            document = upload_document(data, path.name, str(owner.id), DocumentConfidentiality.PUBLIC)
            previous = list(tdrs.exclude(source_sha256=""))
            for old in previous:
                before, old_id = model_dict(old), old.id
                old.delete()
                write_audit_log(
                    user_id=owner.id,
                    action="guichet.resource_removed",
                    resource_type="GuichetResource",
                    resource_id=old_id,
                    before=before,
                )
            resource = GuichetResource.objects.create(
                guichet=guichet,
                title=tdr_title(code, year),
                kind=GuichetResourceKind.TDR,
                document=document,
                source_sha256=digest,
            )
            write_audit_log(
                user_id=owner.id,
                action="guichet.resource_added",
                resource_type="GuichetResource",
                resource_id=resource.id,
                after=model_dict(resource),
            )
        stats["replaced" if previous else "loaded"] += 1
        log(f"  -> {path.name} : TDR {'remplace' if previous else 'charge'} pour {code}.")
    return stats


class Command(BaseCommand):
    help = "Charge les TDR officiels (PDF) des 12 guichets sectoriels comme ressources de type TDR (idempotent)."

    def add_arguments(self, parser):
        parser.add_argument("--dir", default=str(DEFAULT_DIR), help="Dossier des fichiers TDR-GCL-<SIGLE>-<annee>.pdf.")
        parser.add_argument(
            "--owner-email", default=None, help="Compte proprietaire des documents (defaut : SEED_ADMIN_EMAIL, sinon premier ADMIN)."
        )

    def handle(self, *args, **options):
        stats = load_guichet_tdr(Path(options["dir"]), options["owner_email"], log=self.stdout.write)
        self.stdout.write(
            self.style.SUCCESS(
                f"TDR des guichets : {stats['loaded']} charge(s), {stats['replaced']} remplace(s), "
                f"{stats['unchanged']} deja a jour, {stats['unknown']} ignore(s)."
            )
        )
