"""
Registre des documents de reference publies par l'Incubateur (integration du 6 novembre 2026).

Chaque document porte un numero (GCL-NT-2026-01...), un QR code et un code-barres Code 128 qui renvoient a
`https://www.generationcontenulocal.cd/verification?ref=<numero>`. La page de verification affiche le titre, la
version, la date, le statut (« En vigueur » ou « Remplacé »), le lien du fichier authentique et son empreinte
SHA-256, calculee au chargement a partir du fichier publie (`public/telechargements/`), jamais ecrite en dur :
chacun peut comparer le fichier qu'il a recu.

Memes regles que les attestations et le Label (`OfficialDocument`) : enregistrement fige par la base
(migration 0007), remplacement par une nouvelle version enregistre une seule fois. `load()` est idempotent et
lance a chaque mise en production (`python manage.py load_reference_documents`).
"""

import hashlib
import logging
import re
from dataclasses import dataclass
from pathlib import Path

from django.conf import settings
from django.db import transaction

from core.errors import NotFoundError

logger = logging.getLogger("documents")

# Fichiers authentiques servis tels quels par le front (meme arborescence que le depot).
PUBLIC_DOWNLOADS_DIR = Path(settings.BASE_DIR).parent / "public" / "telechargements"
PUBLIC_PREFIX = "/telechargements/"
# Note GCL-SITE-2026-11-TRA (12 novembre 2026) : un document qui contient des montants du budget du Programme (Note
# technique GCL-NT-2026-01) n'est plus sous `public/` ; il reste verifiable par son numero (titre, statut, empreinte),
# mais son fichier se telecharge par la bibliotheque protegee, apres connexion (espace partenaire).
LIBRARY_DOWNLOAD = "/api/v1/bibliotheque/code/{code}/fichier"
# Numero d'un document de reference : GCL-<sigle>-<annee>-<sequence> (ex. GCL-NT-2026-01, GCL-MAN-2026-01).
REF_RE = re.compile(r"^GCL-[A-Z]{2,10}(?:-[A-Z]{2,10})*-\d{4}-\d{2,3}(?:-[A-Z])?$")


@dataclass(frozen=True)
class ReferenceSpec:
    ref: str
    title: str
    version: str
    date_label: str
    file_name: str
    # Numero du document qu'il remplace (nouvelle version), le cas echeant.
    supersedes: str = ""
    # Code de la bibliotheque protegee (`documents.library_files`) : fichier reserve, jamais sous `public/`.
    library_code: str = ""

    @property
    def path(self) -> Path:
        if self.library_code:
            from documents.library_files import LIBRARY_DIR

            return LIBRARY_DIR / self.file_name
        return PUBLIC_DOWNLOADS_DIR / self.file_name

    @property
    def download_url(self) -> str:
        return LIBRARY_DOWNLOAD.format(code=self.library_code) if self.library_code else PUBLIC_PREFIX + self.file_name


# Dates reprises des documents eux-memes (pied de la derniere page : « (novembre 2026) »).
REFERENCE_DOCUMENTS: tuple[ReferenceSpec, ...] = (
    ReferenceSpec(
        ref="GCL-NT-2026-01",
        title="Note technique : cadre analytique, modèle d'évaluation et simulations de l'approche « Génération Contenu Local » (GCL)",
        version="v2",
        date_label="novembre 2026",
        # Publique depuis le 23 novembre 2026 (lien « modèle économique » de la page A propos) : fichier sous
        # `public/telechargements/`, identique octet pour octet a celui de la bibliotheque des partenaires.
        file_name="GCL_Note_technique_modele_economique_v2_nov2026.pdf",
    ),
    ReferenceSpec(
        ref="GCL-MAN-2026-01",
        title="Manifeste des Transformateurs et Pionniers Industriels du Congo",
        version="v2",
        date_label="novembre 2026",
        file_name="GCL_Manifeste_Transformateurs_Pionniers_v2.pdf",
    ),
)


def normalize_ref(value: str) -> str:
    """Casse et espaces indifferents ; tirets typographiques ramenes au tiret simple."""
    text = (value or "").strip().upper()
    text = re.sub(r"[‐-―−]", "-", text)
    return re.sub(r"\s*-\s*", "-", text)


def looks_like_ref(value: str) -> bool:
    return bool(REF_RE.match(normalize_ref(value)))


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load(*, stdout=None, specs: tuple[ReferenceSpec, ...] | None = None) -> dict[str, str]:
    """
    Enregistre chaque document (empreinte calculee sur le fichier publie). Idempotent ; un document deja enregistre
    n'est jamais modifie : si son fichier a change, l'ecart est signale (publier une nouvelle version, nouveau numero).
    Renvoie {numero: "created" | "unchanged" | "missing" | "file-changed" | "superseded"}.
    """
    from documents.models import ReferenceDocument, ReferenceDocumentStatus

    result: dict[str, str] = {}
    for spec in specs if specs is not None else REFERENCE_DOCUMENTS:
        existing = ReferenceDocument.objects.filter(ref=spec.ref).first()
        if not spec.path.exists():
            result[spec.ref] = "unchanged" if existing else "missing"
            if existing is None:
                logger.warning("Document de reference %s : fichier introuvable (%s)", spec.ref, spec.path)
            continue
        checksum = sha256_of(spec.path)
        if existing is None:
            ReferenceDocument.objects.create(
                ref=spec.ref,
                title=spec.title,
                version=spec.version,
                date_label=spec.date_label,
                file_name=spec.file_name,
                public_path=spec.download_url,
                size_bytes=spec.path.stat().st_size,
                sha256=checksum,
            )
            result[spec.ref] = "created"
        elif existing.sha256 != checksum:
            logger.error("Document de reference %s : le fichier publie ne correspond plus a l'empreinte enregistree", spec.ref)
            result[spec.ref] = "file-changed"
        else:
            result[spec.ref] = "unchanged"
        if spec.supersedes:
            with transaction.atomic():
                old = ReferenceDocument.objects.select_for_update().filter(ref=spec.supersedes).first()
                new = ReferenceDocument.objects.filter(ref=spec.ref).first()
                if old and new and old.superseded_by_id is None:
                    old.status = ReferenceDocumentStatus.SUPERSEDED
                    old.superseded_by = new
                    old.save(update_fields=["status", "superseded_by"])
                    result[spec.supersedes] = "superseded"
    return result


def find(value: str):
    from documents.models import ReferenceDocument

    ref = normalize_ref(value)
    doc = ReferenceDocument.objects.select_related("superseded_by").filter(ref=ref).first() if ref else None
    if doc is None:
        raise NotFoundError("Document inconnu.")
    return doc


def public_view(doc) -> dict:
    """Donnees publiques d'un document de reference (aucune donnee personnelle)."""
    from documents.models import ReferenceDocumentStatus

    replacement = doc.superseded_by
    # Adresse en vigueur du fichier (un document deplace vers la bibliotheque protegee garde son enregistrement fige).
    spec = next((s for s in REFERENCE_DOCUMENTS if s.ref == doc.ref), None)
    download_url = spec.download_url if spec is not None else doc.public_path
    return {
        "ref": doc.ref,
        "title": doc.title,
        "version": doc.version,
        "date": doc.date_label,
        "status": doc.status,
        "status_label": ReferenceDocumentStatus(doc.status).label,
        "download_url": download_url,
        "restricted": bool(spec is not None and spec.library_code),
        "file_name": doc.file_name,
        "size_bytes": doc.size_bytes,
        "sha256": doc.sha256,
        "registered_at": doc.registered_at.isoformat(),
        "superseded_by": None if replacement is None else {"ref": replacement.ref, "title": replacement.title, "version": replacement.version},
    }
