"""Capture et reception des pieces (KYU-CAP-06 a 10, VID-01/04/05/06)."""

import hashlib

import pytest

from core import antivirus
from core.models import AuditLog
from core.storage import retrieve_decrypted_document
from kyu import services
from kyu.media import inspect_pdf, inspect_webm
from kyu.models import KyuPiece, KyuVideoChallenge
from kyu.testing import make_jpeg, make_mp4, make_pdf

pytestmark = pytest.mark.django_db

U = "/api/v1/kyu/demandeur/televersements"


def init(c, data: bytes, kind="ID_FRONT", mime="image/jpeg", **extra):
    body = {"kind": kind, "sizeBytes": len(data), "sha256": hashlib.sha256(data).hexdigest(), "mimeType": mime, **extra}
    return c.post(U, body, format="json")


def send_all(c, upload: dict, data: bytes, skip=()):
    size = upload["chunkSize"]
    for i in range(upload["totalChunks"]):
        if i in skip:
            continue
        r = c.put(f"{U}/{upload['uploadId']}/morceaux/{i}", data[i * size : (i + 1) * size], content_type="application/octet-stream")
        assert r.status_code == 200, r.content


def full_upload(c, data, **kw):
    r = init(c, data, **kw)
    assert r.status_code == 201, r.content
    up = r.json()["data"]
    send_all(c, up, data)
    return c.post(f"{U}/{up['uploadId']}/finalisation")


def noisy_jpeg() -> bytes:
    import io
    import random

    from PIL import Image

    img = Image.frombytes("RGB", (1700, 900), random.Random(1).randbytes(1700 * 900 * 3))
    out = io.BytesIO()
    exif = Image.Exif()
    exif[271] = "TestCam"
    img.save(out, format="JPEG", quality=80, exif=exif.tobytes())
    assert 600_000 < len(out.getvalue()) < 3_000_000
    return out.getvalue()


@pytest.fixture
def draft(applicant, student_client):
    user, d, secret = applicant(pieces=False)
    return user, d, student_client(user, secret)


def test_resumable_upload_after_network_cut(draft):
    user, d, c = draft
    data = noisy_jpeg()
    up = init(c, data).json()["data"]
    assert up["totalChunks"] >= 2
    send_all(c, up, data, skip=(1,))
    status = c.get(f"{U}/{up['uploadId']}").json()["data"]
    assert 1 not in status["receivedChunks"] and not status["complete"]
    early = c.post(f"{U}/{up['uploadId']}/finalisation")
    assert early.status_code == 409 and early.json()["error"]["code"] == "KYU_UPLOAD_INCOMPLETE"
    size = up["chunkSize"]
    c.put(f"{U}/{up['uploadId']}/morceaux/1", data[size : 2 * size], content_type="application/octet-stream")
    done = c.post(f"{U}/{up['uploadId']}/finalisation")
    assert done.status_code == 201
    piece = KyuPiece.objects.get(id=done.json()["data"]["id"])
    assert piece.sha256_received == hashlib.sha256(data).hexdigest()  # KYU-CAP-10 : empreinte a reception
    stored = retrieve_decrypted_document(piece.storage_key)
    assert stored[:2] == b"\xff\xd8" and b"TestCam" not in stored  # neutralise (EXIF retire) puis chiffre
    assert piece.metadata["make"] == "TestCam" and piece.phash is not None  # metadonnees extraites AVANT neutralisation


def test_extension_not_matching_real_content_is_rejected(draft):
    """Critere : un fichier dont le contenu reel ne correspond pas au type annonce est rejete par le serveur."""
    user, d, c = draft
    pdf = make_pdf()
    r = full_upload(c, pdf, kind="ID_FRONT", mime="image/jpeg")
    assert r.status_code == 400 and r.json()["error"]["code"] == "KYU_FILE_TYPE_MISMATCH"
    assert AuditLog.objects.filter(action="kyu.upload_rejected").exists()
    assert not KyuPiece.objects.filter(dossier=d).exists()


def test_type_not_allowed_for_kind_and_size_limit(draft):
    user, d, c = draft
    assert init(c, make_pdf(), kind="ID_FRONT", mime="application/pdf").json()["error"]["code"] == "KYU_FILE_TYPE_NOT_ALLOWED"
    big = init(c, b"x", sizeBytes=4 * 1024 * 1024)
    assert big.status_code == 413


def test_checksum_mismatch_is_rejected(draft):
    user, d, c = draft
    data = make_jpeg(3)
    body = {"kind": "ID_FRONT", "sizeBytes": len(data), "sha256": "0" * 64, "mimeType": "image/jpeg"}
    up = c.post(U, body, format="json").json()["data"]
    send_all(c, up, data)
    r = c.post(f"{U}/{up['uploadId']}/finalisation")
    assert r.json()["error"]["code"] == "KYU_UPLOAD_CHECKSUM"
    bad_chunk = c.put(f"{U}/{up['uploadId']}/morceaux/0", b"abc", content_type="application/octet-stream")
    assert bad_chunk.status_code in (400, 404)


def test_resolution_minimum_for_camera_pieces(draft):
    user, d, c = draft
    r = full_upload(c, make_jpeg(4, size=(1000, 700)))
    assert r.status_code == 400 and r.json()["error"]["code"] == "KYU_RESOLUTION_TOO_LOW"
    # l'attestation photographiee n'est pas soumise a ce seuil
    assert full_upload(c, make_jpeg(5, size=(1000, 700)), kind="ATTESTATION").status_code == 201


def test_antivirus_runs_before_storage_and_quarantines(draft, settings, monkeypatch):
    user, d, c = draft
    settings.ANTIVIRUS_BACKEND = "clamd"
    monkeypatch.setattr(antivirus, "scan_bytes", lambda data: (antivirus.INFECTED, "Eicar-Test-Signature"))
    r = full_upload(c, make_jpeg(6))
    assert r.status_code == 422 and r.json()["error"]["code"] == "KYU_FILE_QUARANTINED"
    piece = KyuPiece.objects.get(dossier=d)
    assert piece.quarantined and not piece.is_current and piece.scan_status == "INFECTED"
    assert piece.storage_key.startswith("kyu-quarantine/")
    monkeypatch.setattr(antivirus, "scan_bytes", lambda data: (antivirus.CLEAN, None))
    ok = full_upload(c, make_jpeg(6))
    assert ok.status_code == 201 and KyuPiece.objects.get(id=ok.json()["data"]["id"]).scan_status == "CLEAN"


def test_retouch_metadata_is_flagged(draft):
    user, d, c = draft
    r = full_upload(c, make_jpeg(8, software="Adobe Photoshop 25.0"))
    piece = KyuPiece.objects.get(id=r.json()["data"]["id"])
    assert [f["code"] for f in piece.retouch_flags] == ["EDITING_SOFTWARE"]


def test_pdf_metadata_and_incremental_update_flags():
    from io import BytesIO

    from pypdf import PdfReader, PdfWriter

    base = make_pdf()
    writer = PdfWriter(clone_from=PdfReader(BytesIO(base)))
    writer.add_metadata({"/Producer": "iLovePDF", "/CreationDate": "D:20240101", "/ModDate": "D:20250101"})
    out = BytesIO()
    writer.write(out)
    info = inspect_pdf(out.getvalue() + b"\n%%EOF\n")
    codes = {f["code"] for f in info["flags"]}
    assert {"EDITING_SOFTWARE", "MODIFIED_AFTER_CREATION", "INCREMENTAL_UPDATE"} <= codes


def test_video_requires_fresh_server_challenge_and_stores_gesture(draft):
    user, d, c = draft
    video = make_mp4()
    no_challenge = init(c, video, kind="VIDEO", mime="video/mp4")
    assert no_challenge.json()["error"]["code"] == "KYU_CHALLENGE_INVALID"
    first = c.post("/api/v1/kyu/demandeur/video/defi").json()["data"]
    second = c.post("/api/v1/kyu/demandeur/video/defi").json()["data"]
    assert first["challengeId"] != second["challengeId"] and first["durationSeconds"] == 5
    r = full_upload(c, video, kind="VIDEO", mime="video/mp4", challengeId=second["challengeId"], declaredDurationMs=5000)
    assert r.status_code == 201
    piece = KyuPiece.objects.get(id=r.json()["data"]["id"])
    assert piece.gesture == second["gesture"] and piece.metadata["duration_seconds"] == 5.0 and piece.metadata["has_audio"] is False
    assert KyuVideoChallenge.objects.get(id=second["challengeId"]).used_at is not None
    reuse = init(c, make_mp4(seed=9), kind="VIDEO", mime="video/mp4", challengeId=second["challengeId"])
    assert reuse.json()["error"]["code"] == "KYU_CHALLENGE_INVALID"  # KYU-VID-06 : un geste par tentative


def test_video_with_audio_or_wrong_duration_is_rejected(draft):
    user, d, c = draft
    for video in (make_mp4(audio=True), make_mp4(duration_ms=12000)):
        ch = c.post("/api/v1/kyu/demandeur/video/defi").json()["data"]["challengeId"]
        r = full_upload(c, video, kind="VIDEO", mime="video/mp4", challengeId=ch)
        assert r.status_code == 400 and r.json()["error"]["code"] == "KYU_VIDEO_INVALID"


def test_webm_parser_reads_tracks_and_block_timestamps():
    def el(id_bytes: bytes, payload: bytes) -> bytes:
        return id_bytes + bytes([0x80 | len(payload)]) + payload if len(payload) < 127 else id_bytes + b"\x40" + bytes([len(payload)]) + payload

    header = el(b"\x1a\x45\xdf\xa3", el(b"\x42\x82", b"webm"))
    tracks = el(b"\x16\x54\xae\x6b", el(b"\xae", el(b"\x83", b"\x01") + el(b"\x86", b"V_VP8")))
    blocks = b"".join(el(b"\xa3", b"\x81" + (ms).to_bytes(2, "big") + b"\x80" + b"\x00" * 4) for ms in (0, 2000, 4966))
    cluster = b"\x1f\x43\xb6\x75\x01\xff\xff\xff\xff\xff\xff\xff" + el(b"\xe7", b"\x00") + blocks  # taille inconnue (MediaRecorder)
    segment = b"\x18\x53\x80\x67\x01\xff\xff\xff\xff\xff\xff\xff" + tracks + cluster
    info = inspect_webm(header + segment)
    assert info["metadata"]["brand"] == "webm" and info["has_audio"] is False
    assert 4.9 <= info["duration_seconds"] <= 5.1


def test_piece_replacement_supersedes_and_delete_in_draft(draft):
    user, d, c = draft
    first = full_upload(c, make_jpeg(11)).json()["data"]["id"]
    second = full_upload(c, make_jpeg(12)).json()["data"]["id"]
    assert not KyuPiece.objects.get(id=first).is_current and KyuPiece.objects.get(id=second).is_current
    content = c.get(f"/api/v1/kyu/demandeur/pieces/{second}/contenu")
    assert content.status_code == 200 and content["Cache-Control"] == "no-store"
    assert c.delete(f"/api/v1/kyu/demandeur/pieces/{second}").status_code == 200
    assert not KyuPiece.objects.filter(id=second).exists()


def test_transcript_requires_academic_year(draft):
    user, d, c = draft
    r = init(c, make_pdf(), kind="TRANSCRIPT", mime="application/pdf")
    assert r.status_code == 400


def test_uploads_locked_after_submission(submitted, student_client):
    user, d, secret = submitted()
    c = student_client(user, secret)
    r = init(c, make_jpeg(1))
    assert r.status_code == 409 and r.json()["error"]["code"] == "KYU_DOSSIER_LOCKED"
    assert services.applicant_view(user.id)["editable_pieces"] == []
