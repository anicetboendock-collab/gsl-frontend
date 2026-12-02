"""
Televersement resumable des pieces KYU (KYU-CAP-06 a 10).

Protocole : `init` (nature, taille, sha256 du fichier original, type annonce)
-> `PUT` de chaque morceau -> `GET` de l'etat (morceaux recus, pour reprendre
apres une coupure) -> `complete`. Les morceaux vivent dans Redis 24 h au plus
(fichiers <= TAILLE_MAX_FICHIER, 3 Mo par defaut).

A la finalisation, dans cet ordre : reassemblage, empreinte SHA-256 comparee a
l'annonce, taille, type reel par signature binaire compare au type annonce et
aux types admis pour la piece, antivirus AVANT tout stockage (quarantaine
chiffree si infecte ou en erreur), metadonnees et indices de retouche AVANT
neutralisation, empreinte perceptuelle, neutralisation, chiffrement, stockage.
"""

import hashlib
import json
import math
import uuid
from datetime import timedelta
from functools import lru_cache

import redis
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from core import antivirus
from core.audit import write_audit_log
from core.crypto import sha256_hex
from core.errors import NotFoundError, PayloadTooLargeError, ValidationError
from core.storage import delete_stored_document, detect_mime, neutralize, put_encrypted_object
from kyu import errors, media
from kyu.enums import (
    ALLOWED_MIME_BY_KIND,
    CAMERA_ONLY_KINDS,
    JPEG,
    MAX_ATTESTATION_PAGES,
    MAX_TRANSCRIPTS,
    PDF,
    SINGLE_SLOT_KINDS,
    PieceKind,
    ScanVerdict,
)
from kyu.models import KyuDossier, KyuPiece, KyuVideoChallenge
from kyu.params import get_param

CHUNK_SIZE = 512 * 1024
UPLOAD_TTL = 24 * 3600
VIDEO_DURATION_TOLERANCE = (1.0, 1.5)  # secondes en dessous / au-dessus de DUREE_VIDEO
# Indicateurs purement informatifs : affiches au verificateur, mais pas des indices de retouche (AUTO-07).
INFORMATIVE_FLAGS = {"DURATION_UNVERIFIED", "AUDIO_UNVERIFIED"}


@lru_cache(maxsize=1)
def _binary_redis() -> redis.Redis:
    return redis.Redis.from_url(settings.REDIS_URL, decode_responses=False)


def _meta_key(upload_id: str) -> str:
    return f"kyu:upload:{upload_id}"


def _chunk_key(upload_id: str, index: int) -> str:
    return f"kyu:upload:{upload_id}:chunk:{index}"


def _load(upload_id: str, dossier: KyuDossier) -> dict:
    raw = _binary_redis().get(_meta_key(upload_id))
    if not raw:
        raise NotFoundError("Téléversement introuvable ou expiré.")
    meta = json.loads(raw)
    if meta["dossier_id"] != str(dossier.id):
        raise NotFoundError("Téléversement introuvable ou expiré.")
    return meta


def _received(meta: dict) -> list[int]:
    client = _binary_redis()
    pipe = client.pipeline()
    for i in range(meta["total_chunks"]):
        pipe.exists(_chunk_key(meta["id"], i))
    return [i for i, present in enumerate(pipe.execute()) if present]


def validate_slot(dossier: KyuDossier, kind: str, slot: int, academic_year: str) -> None:
    if kind in SINGLE_SLOT_KINDS and slot != 1:
        raise ValidationError("Cette pièce n'a qu'un emplacement (slot 1).")
    if kind == PieceKind.ATTESTATION and not 1 <= slot <= MAX_ATTESTATION_PAGES:
        raise ValidationError(f"Attestation : {MAX_ATTESTATION_PAGES} pages au plus.")
    if kind == PieceKind.TRANSCRIPT:
        if not 1 <= slot <= MAX_TRANSCRIPTS:
            raise ValidationError("Relevé de cotes : emplacement invalide.")
        from kyu.validation import academic_year_bounds

        if not academic_year_bounds(academic_year):
            raise ValidationError("Relevé de cotes : année académique AAAA-AAAA obligatoire.")


def init_upload(dossier: KyuDossier, data: dict) -> dict:
    kind, mime = data["kind"], data["mime_type"]
    slot = data.get("slot") or 1
    academic_year = data.get("academic_year") or ""
    validate_slot(dossier, kind, slot, academic_year)
    max_size = get_param("TAILLE_MAX_FICHIER")
    if data["size_bytes"] > max_size:
        raise PayloadTooLargeError(f"Fichier trop volumineux (maximum {max_size} octets).")
    if mime not in ALLOWED_MIME_BY_KIND[kind]:
        raise errors.upload_error("KYU_FILE_TYPE_NOT_ALLOWED", f"Type {mime} non accepté pour cette pièce.")
    challenge_id = None
    if kind == PieceKind.VIDEO:
        challenge = _fresh_challenge(dossier, data.get("challenge_id"))
        challenge_id = str(challenge.id)
    upload_id = str(uuid.uuid4())
    meta = {
        "id": upload_id,
        "dossier_id": str(dossier.id),
        "kind": kind,
        "slot": slot,
        "academic_year": academic_year,
        "mime_type": mime,
        "size_bytes": data["size_bytes"],
        "sha256": data["sha256"].lower(),
        "challenge_id": challenge_id,
        "declared_duration_ms": data.get("declared_duration_ms"),
        "declared_has_audio": data.get("declared_has_audio"),
        "chunk_size": CHUNK_SIZE,
        "total_chunks": max(1, math.ceil(data["size_bytes"] / CHUNK_SIZE)),
        "created_at": timezone.now().isoformat(),
    }
    _binary_redis().set(_meta_key(upload_id), json.dumps(meta), ex=UPLOAD_TTL)
    return status_of(meta)


def status_of(meta: dict) -> dict:
    received = _received(meta)
    ttl = _binary_redis().ttl(_meta_key(meta["id"]))
    return {
        "upload_id": meta["id"],
        "kind": meta["kind"],
        "slot": meta["slot"],
        "chunk_size": meta["chunk_size"],
        "total_chunks": meta["total_chunks"],
        "received_chunks": received,
        "complete": len(received) == meta["total_chunks"],
        "expires_in_seconds": max(ttl, 0),
    }


def get_status(dossier: KyuDossier, upload_id: str) -> dict:
    return status_of(_load(upload_id, dossier))


def put_chunk(dossier: KyuDossier, upload_id: str, index: int, body: bytes, chunk_sha256: str | None) -> dict:
    meta = _load(upload_id, dossier)
    if not 0 <= index < meta["total_chunks"]:
        raise ValidationError("Numéro de morceau hors limites.")
    last = meta["total_chunks"] - 1
    expected = meta["chunk_size"] if index < last else meta["size_bytes"] - meta["chunk_size"] * last
    if len(body) != expected:
        raise ValidationError(f"Morceau {index} : {expected} octets attendus, {len(body)} reçus.")
    if chunk_sha256 and hashlib.sha256(body).hexdigest() != chunk_sha256.lower():
        raise errors.upload_error("KYU_UPLOAD_CHECKSUM", "Empreinte du morceau incorrecte : renvoyez-le.")
    client = _binary_redis()
    client.set(_chunk_key(upload_id, index), body, ex=UPLOAD_TTL)
    client.expire(_meta_key(upload_id), UPLOAD_TTL)
    return status_of(meta)


def _fresh_challenge(dossier: KyuDossier, challenge_id) -> KyuVideoChallenge:
    challenge = KyuVideoChallenge.objects.filter(id=challenge_id, dossier=dossier).first() if challenge_id else None
    if not challenge or challenge.used_at or challenge.expires_at < timezone.now():
        raise errors.upload_error(
            "KYU_CHALLENGE_INVALID", "Geste expiré ou déjà utilisé : demandez un nouveau geste et recommencez l'enregistrement.", 409
        )
    return challenge


def _cleanup(meta: dict) -> None:
    client = _binary_redis()
    client.delete(_meta_key(meta["id"]), *[_chunk_key(meta["id"], i) for i in range(meta["total_chunks"])])


def _quarantine(dossier, meta, data, verdict, detail, actor_id) -> None:
    stored = put_encrypted_object(data, f"kyu-quarantine/{dossier.id}", "quarantaine")
    with transaction.atomic():
        piece = KyuPiece.objects.create(
            dossier=dossier,
            kind=meta["kind"],
            slot=meta["slot"],
            academic_year=meta["academic_year"],
            mime_type=meta["mime_type"],
            size_bytes=len(data),
            sha256_received=meta["sha256"],
            storage_key=stored["storage_key"],
            encryption_iv_base64=stored["encryption_iv_base64"],
            scan_status=verdict,
            scan_detail=(detail or "")[:255],
            quarantined=True,
            is_current=False,
        )
        write_audit_log(
            user_id=actor_id,
            action="kyu.piece_quarantined",
            resource_type="KyuDossier",
            resource_id=dossier.id,
            after={"pieceId": str(piece.id), "kind": meta["kind"], "scanStatus": verdict, "detail": detail},
        )


def complete_upload(dossier: KyuDossier, upload_id: str, actor_id) -> KyuPiece:
    meta = _load(upload_id, dossier)
    received = _received(meta)
    missing = [i for i in range(meta["total_chunks"]) if i not in received]
    if missing:
        raise errors.upload_error("KYU_UPLOAD_INCOMPLETE", "Morceaux manquants.", 409) from None
    client = _binary_redis()
    data = b"".join(client.get(_chunk_key(upload_id, i)) or b"" for i in range(meta["total_chunks"]))

    # 1. Integrite et taille
    if len(data) != meta["size_bytes"] or sha256_hex(data) != meta["sha256"]:
        _cleanup(meta)
        raise errors.upload_error("KYU_UPLOAD_CHECKSUM", "L'empreinte SHA-256 du fichier reçu ne correspond pas à l'annonce.")
    if len(data) > get_param("TAILLE_MAX_FICHIER"):
        _cleanup(meta)
        raise PayloadTooLargeError("Fichier trop volumineux.")
    # 2. Type reel (KYU-CAP-07)
    real = detect_mime(data)
    if real != meta["mime_type"] or real not in ALLOWED_MIME_BY_KIND[meta["kind"]]:
        _cleanup(meta)
        write_audit_log(
            user_id=actor_id,
            action="kyu.upload_rejected",
            resource_type="KyuDossier",
            resource_id=dossier.id,
            after={"kind": meta["kind"], "announced": meta["mime_type"], "detected": real, "reason": "TYPE_MISMATCH"},
        )
        raise errors.upload_error("KYU_FILE_TYPE_MISMATCH", f"Le contenu réel du fichier ({real}) ne correspond pas au type annoncé.")
    # 3. Antivirus AVANT stockage (KYU-CAP-08)
    verdict, detail = antivirus.scan_bytes(data)
    if verdict in (antivirus.INFECTED, antivirus.ERROR):
        _cleanup(meta)
        _quarantine(dossier, meta, data, verdict, detail, actor_id)
        raise errors.upload_error("KYU_FILE_QUARANTINED", "Le fichier a été bloqué par l'analyse antivirale. Recommencez la capture.", 422)
    # 4. Metadonnees AVANT neutralisation (KYU-CAP-09)
    fields = _analyse(dossier, meta, data, real)
    # 5. Neutralisation (images reencodees sans EXIF, PDF reconstruits), chiffrement, stockage
    clean = neutralize(data, real) if real in (JPEG, PDF) else data
    stored = put_encrypted_object(clean, f"kyu/{dossier.id}", meta["kind"])
    try:
        with transaction.atomic():
            locked = KyuDossier.objects.select_for_update().get(id=dossier.id)
            from kyu.services import assert_piece_editable

            assert_piece_editable(locked, meta["kind"])
            challenge = None
            if meta["kind"] == PieceKind.VIDEO:
                challenge = _fresh_challenge(locked, meta["challenge_id"])
                challenge.used_at = timezone.now()
                challenge.save(update_fields=["used_at"])
                fields.update(challenge=challenge, gesture=challenge.gesture, gesture_label=challenge.gesture_label)
            previous = KyuPiece.objects.filter(dossier=locked, kind=meta["kind"], slot=meta["slot"], is_current=True)
            replaced = [str(p) for p in previous.values_list("id", flat=True)]
            previous.update(is_current=False, superseded_at=timezone.now())
            piece = KyuPiece.objects.create(
                dossier=locked,
                kind=meta["kind"],
                slot=meta["slot"],
                academic_year=meta["academic_year"],
                mime_type=real,
                size_bytes=len(data),
                sha256_received=meta["sha256"],
                sha256_stored=stored["checksum_sha256"],
                storage_key=stored["storage_key"],
                encryption_iv_base64=stored["encryption_iv_base64"],
                scan_status=ScanVerdict.CLEAN if verdict == antivirus.CLEAN else ScanVerdict.NOT_SCANNED,
                scan_detail=(detail or "")[:255],
                **fields,
            )
            write_audit_log(
                user_id=actor_id,
                action="kyu.piece_uploaded",
                resource_type="KyuDossier",
                resource_id=locked.id,
                after={
                    "pieceId": str(piece.id),
                    "kind": piece.kind,
                    "slot": piece.slot,
                    "mimeType": real,
                    "sizeBytes": len(data),
                    "sha256": meta["sha256"],
                    "scanStatus": piece.scan_status,
                    "retouchFlags": [f["code"] for f in piece.retouch_flags],
                    "replaced": replaced,
                },
            )
    except Exception:
        delete_stored_document(stored["storage_key"])
        raise
    finally:
        _cleanup(meta)
    return piece


def _analyse(dossier: KyuDossier, meta: dict, data: bytes, real: str) -> dict:
    kind = meta["kind"]
    fields: dict = {"metadata": {}, "retouch_flags": []}
    if real == JPEG:
        try:
            info = media.inspect_jpeg(data)
        except Exception as exc:
            raise ValidationError("Image illisible ou corrompue.") from exc
        if kind in CAMERA_ONLY_KINDS and max(info["width"], info["height"]) < get_param("RESOLUTION_MIN_PIECE"):
            raise errors.upload_error(
                "KYU_RESOLUTION_TOO_LOW",
                f"Résolution insuffisante : {get_param('RESOLUTION_MIN_PIECE')} pixels au moins sur le grand côté.",
            )
        fields.update(width=info["width"], height=info["height"], metadata=info["metadata"], retouch_flags=info["flags"], phash=info["phash"])
    elif real == PDF:
        try:
            info = media.inspect_pdf(data)
        except Exception as exc:
            raise ValidationError("PDF illisible ou corrompu.") from exc
        fields.update(page_count=info["page_count"], metadata=info["metadata"], retouch_flags=info["flags"])
    else:
        fields.update(_analyse_video(dossier, meta, data, real))
    return fields


def _analyse_video(dossier: KyuDossier, meta: dict, data: bytes, real: str) -> dict:
    """
    Verifie ce qui est lisible sans decodage : duree (mvhd MP4, Duration ou horodatages
    des blocs WebM) et presence d'une piste audio. Ce qui n'est pas lisible est
    signale au verificateur, avec les valeurs declarees par le client.
    """
    info = media.inspect_video(data, real)
    expected = get_param("DUREE_VIDEO")
    below, above = VIDEO_DURATION_TOLERANCE
    duration = info["duration_seconds"]
    if duration is not None and not expected - below <= duration <= expected + above:
        raise errors.upload_error("KYU_VIDEO_INVALID", f"La vidéo doit durer {expected} s (durée lue : {duration} s).")
    if info["has_audio"]:
        raise errors.upload_error("KYU_VIDEO_INVALID", "La vidéo ne doit pas contenir de piste audio.")
    flags = []
    declared_ms, declared_audio = meta.get("declared_duration_ms"), meta.get("declared_has_audio")
    if duration is None:
        flags.append({"code": "DURATION_UNVERIFIED", "message": "Durée non lisible dans le conteneur : à contrôler à la lecture."})
    elif declared_ms and abs(declared_ms / 1000 - duration) > 1.0:
        flags.append({"code": "DECLARED_DURATION_MISMATCH", "message": f"Durée déclarée {declared_ms} ms, lue {duration} s."})
    if info["has_audio"] is None:
        flags.append({"code": "AUDIO_UNVERIFIED", "message": "Pistes non lisibles : absence d'audio non vérifiée côté serveur."})
    if declared_audio:
        flags.append({"code": "DECLARED_AUDIO", "message": "Le client a déclaré une piste audio."})
    challenge = KyuVideoChallenge.objects.filter(id=meta["challenge_id"]).first()
    created = info.get("created_at")
    if created and challenge and created < challenge.issued_at - timedelta(minutes=2):
        flags.append(
            {
                "code": "RECORDED_BEFORE_CHALLENGE",
                "message": "Date de création de la vidéo antérieure au tirage du geste (vidéo préenregistrée ?).",
            }
        )
    metadata = {**info["metadata"], "duration_seconds": duration, "has_audio": info["has_audio"]}
    if created:
        metadata["created_at"] = created.isoformat()
    if declared_ms is not None:
        metadata["declared_duration_ms"] = declared_ms
    return {"metadata": metadata, "retouch_flags": flags}
