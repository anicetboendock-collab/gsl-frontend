import io
import uuid
from functools import lru_cache

import pytest
from botocore.exceptions import BotoCoreError, ClientError
from django.conf import settings
from reportlab.pdfgen import canvas

from core import storage
from core.enums import ScanStatus
from documents.models import Document


class _FakeS3:
    """Stockage objet en memoire, utilise si MinIO n'est pas joignable avec les identifiants configures."""

    def __init__(self):
        self.objects: dict[tuple[str, str], bytes] = {}

    def put_object(self, *, Bucket, Key, Body, **_):
        self.objects[(Bucket, Key)] = Body

    def get_object(self, *, Bucket, Key):
        if (Bucket, Key) not in self.objects:
            raise ClientError({"Error": {"Code": "NoSuchKey", "Message": "absent"}}, "GetObject")
        return {"Body": io.BytesIO(self.objects[(Bucket, Key)])}

    def head_object(self, *, Bucket, Key):
        if (Bucket, Key) not in self.objects:
            raise ClientError({"Error": {"Code": "404", "Message": "absent"}}, "HeadObject")
        return {}

    def delete_object(self, *, Bucket, Key):
        self.objects.pop((Bucket, Key), None)


@lru_cache(maxsize=1)
def _minio_available() -> bool:
    try:
        storage._s3().head_bucket(Bucket=settings.STORAGE_BUCKET)
        return True
    except (ClientError, BotoCoreError):
        return False


@pytest.fixture(autouse=True)
def object_storage(monkeypatch):
    """Vrai MinIO quand il accepte les identifiants de `.env`, sinon un double en memoire."""
    if not _minio_available():
        fake = _FakeS3()
        monkeypatch.setattr(storage, "_s3", lambda: fake)


def make_pdf(text: str = "Curriculum vitae de test") -> bytes:
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer)
    pdf.drawString(72, 750, text)
    pdf.save()
    return buffer.getvalue()


@pytest.fixture
def upload(django_capture_on_commit_callbacks):
    """Envoie un vrai PDF via POST /documents ; l'analyse (tache Celery eager) s'execute au commit."""

    def _upload(client, content: bytes | None = None, name: str = "cv.pdf", scan: bool = True, **fields):
        file = io.BytesIO(content if content is not None else make_pdf())
        file.name = name
        if scan:
            with django_capture_on_commit_callbacks(execute=True):
                return client.post("/api/v1/documents", {"file": file, **fields}, format="multipart")
        return client.post("/api/v1/documents", {"file": file, **fields}, format="multipart")

    return _upload


@pytest.fixture
def make_document(db):
    """Document en base sans objet stocke (pour les tests d'autorisation et de quarantaine)."""

    def _make(owner, scan_status=ScanStatus.NOT_SCANNED, **extra) -> Document:
        return Document.objects.create(
            owner=owner,
            original_name=extra.pop("original_name", "piece.pdf"),
            mime_type="application/pdf",
            size_bytes=10,
            storage_key=f"{owner.id}/{uuid.uuid4()}",
            checksum_sha256="0" * 64,
            encryption_iv_base64="AAAAAAAAAAAAAAAA",
            scan_status=scan_status,
            **extra,
        )

    return _make


@pytest.fixture(autouse=True)
def asynchronous_scan_path(monkeypatch):
    """Ces tests couvrent la quarantaine puis la tache d'analyse, comme avec ClamAV actif."""
    from documents import services

    monkeypatch.setattr(services, "antivirus_enabled", lambda: True)
