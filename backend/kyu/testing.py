"""
Fabrique de contenus synthetiques pour les tests et le jeu de demonstration du KYU.

Les images sont distinctes d'un appel a l'autre (graine) pour ne pas declencher
AUTO-08 a tort ; la video MP4 est un conteneur minimal valide (ftyp, moov/mvhd,
piste video sans audio) : ses controles serveur passent, mais elle n'est pas lisible.
"""

import io
import random
import struct

from PIL import Image, ImageDraw
from reportlab.pdfgen import canvas


def make_jpeg(seed: int = 0, size=(1600, 1000), software: str | None = None, quality: int = 80) -> bytes:
    rnd = random.Random(seed)
    img = Image.new("RGB", size, (rnd.randint(0, 255), rnd.randint(0, 255), rnd.randint(0, 255)))
    draw = ImageDraw.Draw(img)
    for _ in range(40):
        x0, y0 = rnd.randint(0, size[0]), rnd.randint(0, size[1])
        x1, y1 = x0 + rnd.randint(20, 600), y0 + rnd.randint(20, 400)
        draw.rectangle((x0, y0, x1, y1), fill=(rnd.randint(0, 255), rnd.randint(0, 255), rnd.randint(0, 255)))
    draw.text((40, 40), f"PIECE DE TEST {seed}", fill=(0, 0, 0))
    out = io.BytesIO()
    exif = Image.Exif()
    exif[271] = "TestCam"
    exif[272] = "Model 1"
    if software:
        exif[305] = software
    img.save(out, format="JPEG", quality=quality, exif=exif.tobytes())
    return out.getvalue()


def make_pdf(text: str = "Attestation de frequentation", pages: int = 1) -> bytes:
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer)
    pdf.setTitle(text)
    for n in range(pages):
        pdf.drawString(72, 750, f"{text} - page {n + 1}")
        pdf.showPage()
    pdf.save()
    return buffer.getvalue()


def _box(kind: bytes, payload: bytes) -> bytes:
    return struct.pack(">I", 8 + len(payload)) + kind + payload


def make_mp4(duration_ms: int = 5000, audio: bool = False, seed: int = 0) -> bytes:
    ftyp = _box(b"ftyp", b"isom" + struct.pack(">I", 512) + b"isomiso2avc1mp41")
    mvhd = _box(b"mvhd", b"\x00\x00\x00\x00" + struct.pack(">IIII", 0, 0, 1000, duration_ms) + b"\x00" * 80)

    def trak(handler: bytes) -> bytes:
        hdlr = _box(b"hdlr", b"\x00\x00\x00\x00" + b"\x00\x00\x00\x00" + handler + b"\x00" * 12 + b"VideoHandler\x00")
        return _box(b"trak", _box(b"mdia", hdlr))

    moov = _box(b"moov", mvhd + trak(b"vide") + (trak(b"soun") if audio else b""))
    mdat = _box(b"mdat", random.Random(seed).randbytes(2048))
    return ftyp + moov + mdat


# --- Dossiers prets a soumettre (tests et demonstration) ------------------------------------------------


def current_academic_year(today=None) -> tuple[int, str]:
    from django.utils import timezone

    today = today or timezone.localdate()
    start = today.year if today.month >= 9 else today.year - 1
    return start, f"{start}-{start + 1}"


def upload_piece(dossier, kind: str, data: bytes, mime: str, *, slot: int = 1, academic_year: str = "", actor_id=None, **extra):
    """Passe par le vrai pipeline resumable (init, morceaux, finalisation)."""
    import hashlib

    from kyu import uploads

    meta = uploads.init_upload(
        dossier,
        {
            "kind": kind,
            "slot": slot,
            "academic_year": academic_year,
            "size_bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
            "mime_type": mime,
            **extra,
        },
    )
    size = meta["chunk_size"]
    for i in range(meta["total_chunks"]):
        uploads.put_chunk(dossier, meta["upload_id"], i, data[i * size : (i + 1) * size], None)
    return uploads.complete_upload(dossier, meta["upload_id"], actor_id or dossier.user_id)


def ready_applicant(
    email: str,
    *,
    password: str,
    seed: int,
    phone: str,
    id_number: str,
    first_names: str = "Grace",
    last_name: str = "Kalala",
    university=None,
    level: str = "L3",
    software: str | None = None,
    birth_date=None,
    pieces: bool = True,
    user=None,
    secret: str | None = None,
):
    """Compte etudiant a l'etape 7 : etape 1 complete, identite, parcours et toutes les pieces. Renvoie (user, dossier, secret TOTP)."""
    from datetime import date

    import pyotp
    from django.utils import timezone

    from accounts.models import StudentProfile, User, UserRoleAssignment
    from core.crypto import encrypt_text, hash_password
    from core.enums import UniversityStatus
    from core.text import normalize_identifier, normalize_text
    from guichets.models import University
    from kyu import services
    from kyu.enums import PieceKind
    from kyu.models import AdminDivision, KyuDossier

    now = timezone.now()
    secret = secret or pyotp.random_base32()
    if user is None:
        user = User.objects.create(
            email=email, password_hash=hash_password(password), full_name=f"{first_names} {last_name}", status="ACTIVE", email_verified_at=now
        )
    User.objects.filter(id=user.id).update(phone=phone, mfa_enabled=True, mfa_secret_encrypted=encrypt_text(secret), email_verified_at=now)
    user.refresh_from_db()
    UserRoleAssignment.objects.get_or_create(user=user, role="STUDENT", guichet=None)
    StudentProfile.objects.get_or_create(user=user)
    province = AdminDivision.objects.get_or_create(level="PROVINCE", name="Kinshasa", parent=None)[0]
    city = AdminDivision.objects.get_or_create(level="VILLE", name="Kinshasa", parent=province)[0]
    commune = AdminDivision.objects.get_or_create(level="COMMUNE", name="Gombe", parent=city)[0]
    if university is None:
        university = University.objects.filter(
            status=UniversityStatus.VERIFIED, name="Universite de Kinshasa"
        ).first() or University.objects.create(
            name="Universite de Kinshasa", city="Kinshasa", province="Kinshasa", acronym="UNIKIN", official_code="ESU-001"
        )
    start, year = current_academic_year()
    d = KyuDossier.objects.create(
        reference=services._new_reference(),
        user=user,
        email=email,
        phone=phone,
        phone_verified_at=now,
        data_policy_accepted_at=now,
        last_name=last_name,
        last_name_norm=normalize_text(last_name),
        first_names=first_names,
        first_names_norm=normalize_text(first_names),
        sex="F",
        birth_date=birth_date or date(2001, 5, 14),
        birth_place="Kinshasa",
        birth_place_norm="KINSHASA",
        nationality="CD",
        province=province,
        city=city,
        commune=commune,
        address="12 avenue de la Justice, Gombe",
        id_type="VOTER_CARD",
        id_number=id_number,
        id_number_norm=normalize_identifier(id_number),
        id_issue_date=date(2019, 3, 1),
        id_issuing_authority="CENI",
        id_issue_place="Kinshasa",
        university=university,
        faculty="Polytechnique",
        department="Genie informatique",
        level=level,
        student_number=f"MAT-{seed:05d}",
        student_number_norm=f"MAT{seed:05d}",
        academic_year=year,
    )
    if pieces:
        jpeg = "image/jpeg"
        upload_piece(d, PieceKind.ID_FRONT, make_jpeg(seed * 10 + 1, software=software), jpeg)
        upload_piece(d, PieceKind.ID_BACK, make_jpeg(seed * 10 + 2), jpeg)
        upload_piece(d, PieceKind.STUDENT_CARD_FRONT, make_jpeg(seed * 10 + 3), jpeg)
        upload_piece(d, PieceKind.STUDENT_CARD_BACK, make_jpeg(seed * 10 + 4), jpeg)
        upload_piece(d, PieceKind.ATTESTATION, make_pdf(f"Attestation {seed}"), "application/pdf")
        from kyu.params import terminal_level

        for n in range(terminal_level(level)["transcripts"]):
            y = start - terminal_level(level)["transcripts"] + n
            upload_piece(d, PieceKind.TRANSCRIPT, make_pdf(f"Releve {seed} {y}"), "application/pdf", slot=n + 1, academic_year=f"{y}-{y + 1}")
        challenge = services.issue_video_challenge(user.id)
        upload_piece(d, PieceKind.VIDEO, make_mp4(seed=seed), "video/mp4", challenge_id=challenge.id)
    d.refresh_from_db()
    return user, d, secret


def totp_now(secret: str, offset_seconds: int = 0) -> str:
    import time

    import pyotp

    return pyotp.TOTP(secret).at(time.time() + offset_seconds)
