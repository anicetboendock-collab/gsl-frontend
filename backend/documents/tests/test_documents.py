import hashlib
from urllib.parse import quote

import pytest
from botocore.exceptions import ClientError
from django.conf import settings

from core import antivirus, storage
from core.models import AuditLog
from core.tokens import sign_download_token
from documents import tasks
from documents.models import Document
from documents.tests.conftest import make_pdf

pytestmark = pytest.mark.django_db


def _error(response):
    return response.json()["error"]


def _stored(key: str) -> bool:
    try:
        storage._s3().head_object(Bucket=settings.STORAGE_BUCKET, Key=key)
        return True
    except ClientError:
        return False


def _download(client, document_id):
    link = client.post(f"/api/v1/documents/{document_id}/download-link")
    return link, (client.get(link.json()["data"]["url"]) if link.status_code == 200 else None)


def test_upload_scans_then_download_round_trip(as_role, upload, client):
    student, user = as_role("STUDENT")
    original = make_pdf("CV de Grace")
    response = upload(student, original, name="mon cv é.pdf", confidentiality="CONFIDENTIAL")
    assert response.status_code == 201, response.content
    data = response.json()["data"]
    assert set(data) == {"id", "originalName", "mimeType", "sizeBytes", "scanStatus"}
    assert data["mimeType"] == "application/pdf" and data["scanStatus"] == "PENDING"

    document = Document.objects.get(id=data["id"])
    # Antivirus desactive en test : le verdict consigne est NOT_SCANNED, jamais CLEAN.
    assert document.scan_status == "NOT_SCANNED" and document.scanned_at is not None
    assert document.confidentiality == "CONFIDENTIAL" and document.owner_id == user.id
    assert AuditLog.objects.filter(action="document.upload", resource_id=data["id"]).exists()

    meta = student.get(f"/api/v1/documents/{data['id']}").json()["data"]
    assert set(meta) == {"id", "originalName", "mimeType", "sizeBytes", "confidentiality", "createdAt", "scanStatus"}
    assert meta["scanStatus"] == "NOT_SCANNED"

    link = student.post(f"/api/v1/documents/{data['id']}/download-link")
    assert link.status_code == 200
    link_data = link.json()["data"]
    assert link_data["expiresInSeconds"] == 900 and link_data["url"].startswith("/api/v1/documents/download?token=")

    # Le jeton suffit : pas de cookie de session necessaire.
    downloaded = client.get(link_data["url"])
    assert downloaded.status_code == 200
    body = downloaded.content
    assert body.startswith(b"%PDF") and hashlib.sha256(body).hexdigest() == document.checksum_sha256
    assert body != original  # contenu neutralise (PDF reconstruit), pas l'octet a octet de l'envoi
    assert downloaded["Content-Type"] == "application/pdf"
    assert downloaded["Content-Disposition"] == f'attachment; filename="{quote("mon cv é.pdf", safe="")}"'
    assert downloaded["Cache-Control"] == "no-store" and downloaded["X-Content-Type-Options"] == "nosniff"
    assert AuditLog.objects.filter(action="document.download", resource_id=data["id"], user_id=user.id).exists()


def test_upload_rejects_disguised_or_corrupt_files(as_role, upload):
    student, _ = as_role("STUDENT")
    # Le type reel est detecte sur le contenu, jamais sur l'extension.
    response = upload(student, b"MZ\x90\x00 ceci est un executable", name="cv.pdf", scan=False)
    assert response.status_code == 400
    assert _error(response) == {"code": "VALIDATION_ERROR", "message": "Type de fichier non autorise : application/x-msdownload"}
    response = upload(student, b"hello not a pdf", name="cv.pdf", scan=False)
    assert _error(response)["message"] == "Type de fichier non autorise : application/octet-stream"

    response = upload(student, b"%PDF-1.4\n garbage without structure", name="cv.pdf", scan=False)
    assert response.status_code == 400 and _error(response)["message"] == "PDF illisible ou corrompu."

    response = student.post("/api/v1/documents", {"autre": "x"}, format="multipart")
    assert response.status_code == 400 and _error(response)["message"] == "Aucun fichier fourni."
    assert not Document.objects.exists()


def test_upload_rejects_oversize(as_role, upload, settings):
    student, _ = as_role("STUDENT")
    settings.MAX_UPLOAD_SIZE_BYTES = 2_000
    response = upload(student, make_pdf("x" * 10) + b"\0" * 5_000, scan=False)
    assert response.status_code == 413 and _error(response)["code"] == "PAYLOAD_TOO_LARGE"
    assert not Document.objects.exists()


def test_upload_requires_permission_and_defaults_confidentiality(as_role, upload):
    investor, _ = as_role("INVESTOR")
    response = upload(investor, scan=False)
    assert response.status_code == 403 and _error(response)["message"] == "Permission manquante : document:upload-own"

    student, _ = as_role("STUDENT")
    data = upload(student, confidentiality="PUBLIC", scan=False).json()["data"]
    assert Document.objects.get(id=data["id"]).confidentiality == "INTERNAL"
    # Un gestionnaire de guichets peut publier un document PUBLIC (ressource telechargeable).
    admin, _ = as_role("ADMIN")
    published = upload(admin, confidentiality="PUBLIC", scan=False).json()["data"]
    assert Document.objects.get(id=published["id"]).confidentiality == "PUBLIC"


def test_metadata_and_link_access_control(as_role, make_document):
    owner_client, owner = as_role("STUDENT")
    intruder, _ = as_role("STUDENT")
    admin, _ = as_role("ADMIN")
    document = make_document(owner)

    assert owner_client.get(f"/api/v1/documents/{document.id}").status_code == 200
    assert admin.get(f"/api/v1/documents/{document.id}").status_code == 200
    for response in (intruder.get(f"/api/v1/documents/{document.id}"), intruder.post(f"/api/v1/documents/{document.id}/download-link")):
        assert response.status_code == 403
        assert _error(response) == {"code": "FORBIDDEN", "message": "Acces a ce document refuse."}
    for doc_id in ("00000000-0000-0000-0000-000000000000", "abc"):
        response = owner_client.get(f"/api/v1/documents/{doc_id}")
        assert response.status_code == 404 and _error(response)["message"] == "Document introuvable."

    public = make_document(owner, confidentiality="PUBLIC")
    assert intruder.get(f"/api/v1/documents/{public.id}").status_code == 200


def test_download_token_errors(client, make_user, make_document):
    response = client.get("/api/v1/documents/download")
    assert response.status_code == 401 and _error(response)["message"] == "Jeton de telechargement manquant."

    for token in ("garbage", "a.b.c", sign_download_token("abc", "def") + "x"):
        response = client.get(f"/api/v1/documents/download?token={token}")
        assert response.status_code == 401
        assert _error(response) == {"code": "UNAUTHORIZED", "message": "Jeton de telechargement invalide ou expire."}

    # Jeton valide mais emis pour un tiers qui n'a plus (ou pas) acces : re-verification en base.
    owner, stranger = make_user("STUDENT"), make_user("STUDENT")
    document = make_document(owner)
    response = client.get(f"/api/v1/documents/download?token={sign_download_token(str(document.id), str(stranger.id))}")
    assert response.status_code == 403


@pytest.mark.parametrize("scan_status", ["PENDING", "INFECTED", "SCAN_ERROR"])
def test_quarantined_document_cannot_be_downloaded(as_role, make_document, client, scan_status):
    student, user = as_role("STUDENT")
    document = make_document(user, scan_status=scan_status)

    link, _ = _download(student, document.id)
    assert link.status_code == 409 and _error(link)["code"] == "CONFLICT"

    # Meme avec un jeton deja emis (analyse revenue positive apres coup), le telechargement est bloque.
    response = client.get(f"/api/v1/documents/download?token={sign_download_token(str(document.id), str(user.id))}")
    assert response.status_code == 409
    assert "antivirale" in _error(response)["message"]


def test_pending_upload_is_blocked_until_scanned(as_role, upload):
    student, _ = as_role("STUDENT")
    data = upload(student, scan=False).json()["data"]  # tache jamais publiee : reste en quarantaine
    link, _ = _download(student, data["id"])
    assert link.status_code == 409
    assert _error(link)["message"] == "Ce document est en cours d'analyse antivirale ; reessayez dans quelques instants."


def test_scan_task_marks_infected_and_deletes_object(as_role, upload, monkeypatch):
    student, _ = as_role("STUDENT")
    monkeypatch.setattr(antivirus, "scan_bytes", lambda data: (antivirus.INFECTED, "Eicar-Test-Signature"))
    data = upload(student).json()["data"]

    document = Document.objects.get(id=data["id"])
    assert document.scan_status == "INFECTED" and document.scan_detail == "Eicar-Test-Signature"
    assert not document.is_usable and not _stored(document.storage_key)
    audit = AuditLog.objects.get(action="document.infected", resource_id=data["id"])
    assert audit.after_json["scanDetail"] == "Eicar-Test-Signature"

    link, _ = _download(student, data["id"])
    assert link.status_code == 409


def test_scan_task_records_clean_and_scan_error(as_role, upload, monkeypatch):
    student, _ = as_role("STUDENT")
    monkeypatch.setattr(antivirus, "scan_bytes", lambda data: (antivirus.CLEAN, None))
    clean = Document.objects.get(id=upload(student).json()["data"]["id"])
    assert clean.scan_status == "CLEAN" and _stored(clean.storage_key)

    monkeypatch.setattr(antivirus, "scan_bytes", lambda data: (antivirus.ERROR, "clamd injoignable"))
    tasks.scan_document.delay(str(clean.id))
    clean.refresh_from_db()
    assert clean.scan_status == "SCAN_ERROR" and clean.scan_detail == "clamd injoignable"
