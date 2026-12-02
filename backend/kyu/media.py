"""
Analyse technique des pieces KYU, sans dependance lourde (ni ffmpeg ni OCR).

- Metadonnees AVANT neutralisation (KYU-CAP-09) : EXIF des JPEG (Pillow), Info
  des PDF (pypdf), marque du conteneur, duree et pistes des videos (lecture
  minimale des boites MP4 et des elements EBML/WebM).
- Indices de retouche (AUTO-07) : logiciel d'edition, date de modification
  differente de la date de prise de vue, segments Photoshop, mises a jour
  incrementales d'un PDF, video anterieure au geste tire au sort.
- Empreinte perceptuelle dHash 64 bits (AUTO-08).
- Rendu filigrane pour la consultation par le verificateur (KYU-SEC-07) ; les
  PDF sont rendus page par page par `pdftoppm` (poppler-utils).
"""

import io
import math
import re
import shutil
import struct
import subprocess
from datetime import UTC, datetime, timedelta

from django.conf import settings
from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader

EDITING_SOFTWARE = (
    "photoshop",
    "gimp",
    "lightroom",
    "snapseed",
    "picsart",
    "canva",
    "pixlr",
    "affinity",
    "paint.net",
    "facetune",
    "illustrator",
    "inkscape",
    "photopea",
    "fotor",
    "photo editor",
    "picmonkey",
    "meitu",
    "airbrush",
    "remini",
    "ilovepdf",
    "smallpdf",
    "pdfescape",
    "sejda",
    "pdf-xchange",
    "phantompdf",
    "nitro",
    "pdffiller",
    "sodapdf",
    "pdf candy",
    "foxit pdf editor",
    "acrobat pro",
)

_MP4_EPOCH = datetime(1904, 1, 1, tzinfo=UTC)


def _editing_tool(value: str | None) -> str | None:
    lowered = (value or "").lower()
    return next((tool for tool in EDITING_SOFTWARE if tool in lowered), None)


# --- Images ---------------------------------------------------------------------------


def inspect_jpeg(data: bytes) -> dict:
    """Retourne {width, height, metadata, flags, phash}. Leve ValueError si l'image est illisible."""
    with Image.open(io.BytesIO(data)) as img:
        img.load()
        width, height = img.size
        exif = img.getexif()
        sub = exif.get_ifd(0x8769) if exif else {}
        meta = {
            "make": _clean(exif.get(271)),
            "model": _clean(exif.get(272)),
            "software": _clean(exif.get(305)),
            "modified_at": _clean(exif.get(306)),
            "captured_at": _clean(sub.get(36867)),
            "digitized_at": _clean(sub.get(36868)),
        }
        meta = {k: v for k, v in meta.items() if v}
        phash = dhash(img)
    flags = []
    tool = _editing_tool(meta.get("software"))
    if tool:
        flags.append({"code": "EDITING_SOFTWARE", "message": f"Logiciel d'édition déclaré dans les métadonnées : {meta['software']}."})
    if meta.get("captured_at") and meta.get("modified_at") and meta["captured_at"] != meta["modified_at"]:
        flags.append(
            {
                "code": "MODIFIED_AFTER_CAPTURE",
                "message": f"Image modifiée ({meta['modified_at']}) après la prise de vue ({meta['captured_at']}).",
            }
        )
    if b"Photoshop 3.0" in data[:65536]:
        flags.append({"code": "PHOTOSHOP_SEGMENT", "message": "Segment Photoshop (APP13) présent dans le fichier."})
    if b"xmpMM:History" in data[:262144] or b"stEvt:action" in data[:262144]:
        flags.append({"code": "EDIT_HISTORY", "message": "Historique d'édition XMP présent dans le fichier."})
    meta["has_exif"] = bool(exif)
    return {"width": width, "height": height, "metadata": meta, "flags": flags, "phash": phash}


def _clean(value) -> str | None:
    if value is None:
        return None
    text = value.decode("utf-8", "replace") if isinstance(value, bytes) else str(value)
    text = text.replace("\x00", "").strip()
    return text[:120] or None


def dhash(img: Image.Image) -> int:
    """dHash 64 bits (gradient horizontal sur une vignette 9x8), en entier signe (bigint PostgreSQL)."""
    small = img.convert("L").resize((9, 8), Image.Resampling.LANCZOS)
    pixels = list(small.getdata())
    value = 0
    for row in range(8):
        for col in range(8):
            left, right = pixels[row * 9 + col], pixels[row * 9 + col + 1]
            value = (value << 1) | (1 if left > right else 0)
    return value - (1 << 64) if value >= (1 << 63) else value


def hamming(a: int, b: int) -> int:
    return ((a ^ b) & ((1 << 64) - 1)).bit_count()


# --- PDF ------------------------------------------------------------------------------------


def inspect_pdf(data: bytes) -> dict:
    reader = PdfReader(io.BytesIO(data))
    info = reader.metadata or {}
    meta = {
        "producer": _clean(info.get("/Producer")),
        "creator": _clean(info.get("/Creator")),
        "created_at": _clean(info.get("/CreationDate")),
        "modified_at": _clean(info.get("/ModDate")),
    }
    meta = {k: v for k, v in meta.items() if v}
    pages = len(reader.pages)
    flags = []
    for field in ("producer", "creator"):
        if _editing_tool(meta.get(field)):
            flags.append({"code": "EDITING_SOFTWARE", "message": f"Outil d'édition PDF déclaré ({field}) : {meta[field]}."})
            break
    if meta.get("created_at") and meta.get("modified_at") and meta["created_at"] != meta["modified_at"]:
        flags.append(
            {"code": "MODIFIED_AFTER_CREATION", "message": f"PDF modifié ({meta['modified_at']}) après sa création ({meta['created_at']})."}
        )
    revisions = data.count(b"%%EOF")
    if revisions > 1:
        flags.append({"code": "INCREMENTAL_UPDATE", "message": f"PDF enregistré {revisions} fois (mises à jour incrémentales)."})
    meta["revisions"] = revisions
    return {"page_count": pages, "metadata": meta, "flags": flags}


# --- Video : MP4 (ISO BMFF) ---------------------------------------------------------------


def _mp4_boxes(data: bytes, start: int, end: int):
    i = start
    while i + 8 <= end:
        size = int.from_bytes(data[i : i + 4], "big")
        kind = data[i + 4 : i + 8]
        header = 8
        if size == 1:
            if i + 16 > end:
                return
            size = int.from_bytes(data[i + 8 : i + 16], "big")
            header = 16
        elif size == 0:
            size = end - i
        if size < header:
            return
        yield kind, i + header, min(i + size, end)
        i += size


def inspect_mp4(data: bytes) -> dict:
    meta: dict = {"container": "mp4"}
    handlers: list[str] = []
    duration = None
    creation = None
    for kind, s, e in _mp4_boxes(data, 0, len(data)):
        if kind == b"ftyp":
            meta["brand"] = data[s : s + 4].decode("latin-1").strip()
        elif kind == b"moov":
            for k2, s2, e2 in _mp4_boxes(data, s, e):
                if k2 == b"mvhd":
                    version = data[s2]
                    if version == 1:
                        created, _, timescale, dur = struct.unpack(">QQIQ", data[s2 + 4 : s2 + 32])
                    else:
                        created, _, timescale, dur = struct.unpack(">IIII", data[s2 + 4 : s2 + 20])
                    if timescale and dur:
                        duration = dur / timescale
                    if created:
                        creation = _MP4_EPOCH + timedelta(seconds=created)
                elif k2 == b"mvex":
                    for k3, s3, _e3 in _mp4_boxes(data, s2, e2):
                        if k3 == b"mehd" and duration is None:
                            version = data[s3]
                            frag = int.from_bytes(data[s3 + 4 : s3 + (12 if version == 1 else 8)], "big")
                            meta["fragment_duration_raw"] = frag
                elif k2 == b"trak":
                    for k3, s3, e3 in _mp4_boxes(data, s2, e2):
                        if k3 == b"mdia":
                            for k4, s4, _e4 in _mp4_boxes(data, s3, e3):
                                if k4 == b"hdlr":
                                    handlers.append(data[s4 + 8 : s4 + 12].decode("latin-1"))
    meta["tracks"] = handlers
    return {
        "metadata": meta,
        "duration_seconds": round(duration, 2) if duration else None,
        "has_audio": ("soun" in handlers) if handlers else None,
        "created_at": creation,
    }


# --- Video : WebM (EBML) ---------------------------------------------------------------------

_EBML_MASTERS = {0x1A45DFA3, 0x18538067, 0x1F43B675, 0x1654AE6B, 0xAE, 0x1549A966, 0xA0}


def _vint(data: bytes, pos: int, keep_marker: bool):
    if pos >= len(data):
        raise ValueError("fin")
    first = data[pos]
    length = 1
    mask = 0x80
    while length <= 8 and not first & mask:
        mask >>= 1
        length += 1
    if length > 8 or pos + length > len(data):
        raise ValueError("vint invalide")
    value = first if keep_marker else first & (mask - 1)
    for b in data[pos + 1 : pos + length]:
        value = (value << 8) | b
    unknown = not keep_marker and value == (1 << (7 * length)) - 1
    return value, length, unknown


def inspect_webm(data: bytes) -> dict:
    meta: dict = {"container": "webm"}
    track_types: list[int] = []
    scale = 1_000_000
    info_duration = None
    cluster_tc = 0
    max_ts = None
    pos = 0
    try:
        while pos < len(data):
            element_id, id_len, _ = _vint(data, pos, True)
            size, size_len, unknown = _vint(data, pos + id_len, False)
            body = pos + id_len + size_len
            if element_id in _EBML_MASTERS:
                pos = body  # on descend dans le maitre, taille connue ou non
                continue
            payload = data[body : body + size] if not unknown else b""
            if element_id == 0x4282:
                meta["brand"] = payload.decode("latin-1")
            elif element_id == 0x2AD7B1:
                scale = int.from_bytes(payload, "big") or scale
            elif element_id == 0x4489 and size in (4, 8):
                info_duration = struct.unpack(">f" if size == 4 else ">d", payload)[0]
            elif element_id == 0x83:
                track_types.append(int.from_bytes(payload, "big"))
            elif element_id == 0x86:
                meta.setdefault("codecs", []).append(payload.decode("latin-1"))
            elif element_id == 0xE7:
                cluster_tc = int.from_bytes(payload, "big")
            elif element_id in (0xA3, 0xA1) and len(payload) > 4:
                _, tn_len, _ = _vint(payload, 0, False)
                rel = struct.unpack(">h", payload[tn_len : tn_len + 2])[0]
                ts = cluster_tc + rel
                max_ts = ts if max_ts is None else max(max_ts, ts)
            if unknown:
                break
            pos = body + size
    except (ValueError, struct.error):
        meta["parse_incomplete"] = True
    duration = None
    if info_duration:
        duration = info_duration * scale / 1e9
    elif max_ts is not None:
        duration = max_ts * scale / 1e9 + 1 / 30  # derniere image
    meta["tracks"] = ["video" if t == 1 else "audio" if t == 2 else str(t) for t in track_types]
    return {
        "metadata": meta,
        "duration_seconds": round(duration, 2) if duration else None,
        "has_audio": (2 in track_types) if track_types else None,
        "created_at": None,
    }


def inspect_video(data: bytes, mime: str) -> dict:
    try:
        return inspect_mp4(data) if mime == "video/mp4" else inspect_webm(data)
    except Exception:  # conteneur atypique : rien de verifiable, le verificateur est prevenu
        return {"metadata": {"container": mime, "parse_failed": True}, "duration_seconds": None, "has_audio": None, "created_at": None}


# --- Rendu filigrane (KYU-SEC-07) -------------------------------------------------------------

MAX_RENDER_SIDE = 2000


def _font(size: int):
    try:
        return ImageFont.load_default(size=size)
    except TypeError:  # Pillow sans FreeType
        return ImageFont.load_default()


def watermark_image(data: bytes, text: str) -> bytes:
    """Re-rendu JPEG cote serveur avec un filigrane en mosaique (nom du verificateur + horodatage)."""
    with Image.open(io.BytesIO(data)) as source:
        img = source.convert("RGB")
    img.thumbnail((MAX_RENDER_SIDE, MAX_RENDER_SIDE))
    width, height = img.size
    font_size = max(14, min(width, height) // 28)
    font = _font(font_size)
    diag = int(math.hypot(width, height)) + font_size * 4
    layer = Image.new("RGBA", (diag, diag), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    step_x = max(int(draw.textlength(text, font=font)) + font_size * 3, 1)
    step_y = font_size * 4
    for row, y in enumerate(range(0, diag, step_y)):
        offset = (row % 2) * step_x // 2
        for x in range(-step_x, diag, step_x):
            draw.text((x + offset, y), text, font=font, fill=(200, 0, 0, 72))
    layer = layer.rotate(30, resample=Image.Resampling.BICUBIC)
    left, top = (diag - width) // 2, (diag - height) // 2
    layer = layer.crop((left, top, left + width, top + height))
    composed = Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")
    out = io.BytesIO()
    composed.save(out, format="JPEG", quality=85)
    return out.getvalue()


class PdfRenderUnavailable(Exception):
    pass


def pdf_page_count(data: bytes) -> int:
    return len(PdfReader(io.BytesIO(data)).pages)


def render_pdf_page(data: bytes, page: int) -> bytes:
    """Page `page` (1..n) rendue en JPEG par pdftoppm (poppler-utils), lue sur l'entree standard : rien sur disque."""
    binary = shutil.which(settings.KYU_PDFTOPPM_PATH)
    if not binary:
        raise PdfRenderUnavailable("pdftoppm introuvable : installez poppler-utils sur le serveur d'API.")
    result = subprocess.run(  # noqa: S603 - binaire et arguments maitrises, aucune entree utilisateur dans la commande
        [binary, "-f", str(page), "-l", str(page), "-r", "110", "-jpeg", "-singlefile", "-"],
        input=data,
        capture_output=True,
        timeout=60,
        check=False,
    )
    if result.returncode != 0 or not result.stdout:
        raise PdfRenderUnavailable("Rendu de la page impossible.")
    return result.stdout


SAFE_TEXT_RE = re.compile(r"[^\w\s@.\-:'/]")


def watermark_text(full_name: str, at: datetime) -> str:
    return f"{SAFE_TEXT_RE.sub('', full_name)[:60]} - {at.astimezone(UTC).strftime('%Y-%m-%d %H:%M UTC')} - GCL KYU CONFIDENTIEL"
