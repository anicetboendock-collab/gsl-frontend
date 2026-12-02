"""
Export complet des donnees du Commanditaire en formats ouverts (MoU chapitre 22,
reversibilite) : une paire CSV + JSON par table, les pieces dechiffrees dans leur
format d'origine, un dump SQL (pg_dump) si l'outil est disponible, et un
manifeste avec l'empreinte SHA-256 de chaque fichier.

Les secrets d'authentification (empreintes de mots de passe, secrets MFA, jetons)
ne sont pas exportes : ce ne sont pas des donnees metier et ils n'ont aucune
utilite hors de cette plateforme. Le dump SQL, lui, est integral : a conserver
chiffre.
"""
import csv
import hashlib
import json
import os
import shutil
import subprocess
from pathlib import Path
from urllib.parse import urlparse

from django.apps import apps
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from core.serialization import to_json_value

EXCLUDED_MODELS = {"accounts.RefreshToken", "accounts.PasswordResetToken", "accounts.EmailVerificationToken", "accounts.AdminElevation"}
EXCLUDED_FIELDS = {"password_hash", "mfa_secret_encrypted", "token_hash"}


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _safe_name(name: str) -> str:
    return "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in name)[:120] or "piece"


class Command(BaseCommand):
    help = "Exporte toutes les donnees en CSV, JSON, SQL et les pieces dans leur format d'origine."

    def add_arguments(self, parser):
        parser.add_argument("--output", required=True, help="Repertoire de destination (cree s'il n'existe pas, doit etre vide).")
        parser.add_argument("--skip-documents", action="store_true", help="Ne pas exporter le contenu des pieces.")
        parser.add_argument("--skip-sql", action="store_true", help="Ne pas produire de dump SQL.")

    def handle(self, *args, output, skip_documents, skip_sql, **options):
        root = Path(output).resolve()
        if root.exists() and any(root.iterdir()):
            raise CommandError(f"{root} n'est pas vide : choisissez un repertoire vide.")
        (root / "donnees").mkdir(parents=True, exist_ok=True)
        counts = {}
        for model in apps.get_models():
            label = f"{model._meta.app_label}.{model.__name__}"
            if model._meta.app_label in {"contenttypes"} or label in EXCLUDED_MODELS:
                continue
            counts[model._meta.db_table] = self._export_model(model, root / "donnees")
        documents = 0 if skip_documents else self._export_documents(root / "pieces")
        sql = None if skip_sql else self._dump_sql(root / "base.sql")

        files = sorted(p for p in root.rglob("*") if p.is_file())
        manifest = {
            "generatedAt": timezone.now().isoformat(),
            "tables": counts,
            "documents": documents,
            "sqlDump": sql,
            "excludedFields": sorted(EXCLUDED_FIELDS),
            "excludedTables": sorted(EXCLUDED_MODELS),
            "files": {str(p.relative_to(root)): _sha256(p) for p in files},
        }
        (root / "manifeste.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
        self.stdout.write(f"Export termine : {len(counts)} tables, {documents} pieces, {len(files)} fichiers -> {root}")

    def _export_model(self, model, folder: Path) -> int:
        fields = [f for f in model._meta.concrete_fields if f.name not in EXCLUDED_FIELDS and f.attname not in EXCLUDED_FIELDS]
        names = [f.attname for f in fields]
        rows = []
        for obj in model._base_manager.all().iterator(chunk_size=2000):
            rows.append({n: to_json_value(getattr(obj, n)) for n in names})
        table = model._meta.db_table
        (folder / f"{table}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
        with (folder / f"{table}.csv").open("w", newline="", encoding="utf-8") as fh:
            writer = csv.DictWriter(fh, fieldnames=names)
            writer.writeheader()
            for row in rows:
                writer.writerow({k: json.dumps(v, ensure_ascii=False) if isinstance(v, dict | list) else v for k, v in row.items()})
        return len(rows)

    def _export_documents(self, folder: Path) -> int:
        from core.storage import retrieve_decrypted_document
        from documents.models import Document

        folder.mkdir(parents=True, exist_ok=True)
        exported = 0
        for doc in Document.objects.exclude(scan_status="INFECTED").iterator():
            try:
                data = retrieve_decrypted_document(doc.storage_key)
            except Exception as exc:  # piece absente du stockage : signalee, l'export continue
                self.stderr.write(f"Piece {doc.id} introuvable dans le stockage : {exc}")
                continue
            (folder / f"{doc.id}_{_safe_name(doc.original_name)}").write_bytes(data)
            exported += 1
        return exported

    def _dump_sql(self, target: Path) -> str | None:
        pg_dump = shutil.which("pg_dump")
        if not pg_dump:
            self.stderr.write("pg_dump introuvable : dump SQL non produit (les CSV et JSON restent complets).")
            return None
        db = settings.DATABASES["default"]
        url = urlparse(os.environ.get("DATABASE_URL", ""))
        env = {**os.environ, "PGPASSWORD": db.get("PASSWORD") or url.password or ""}
        cmd = [pg_dump, "--no-owner", "--no-privileges", "-h", db["HOST"] or "localhost", "-p", str(db["PORT"] or 5432),
               "-U", db["USER"], "-d", db["NAME"], "-f", str(target)]
        # Liste d arguments issus de la configuration serveur, sans shell.
        result = subprocess.run(cmd, env=env, capture_output=True, text=True, check=False)  # noqa: S603
        if result.returncode != 0:
            self.stderr.write(f"pg_dump a echoue : {result.stderr.strip()[:300]}")
            return None
        return target.name
