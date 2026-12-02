"""
Pipeline de stockage des pieces (API-08, API-09, GEN-04).

1. taille maximale 50 Mo ;
2. type MIME reel detecte sur le contenu (jamais l'extension fournie) ;
3. neutralisation : images reencodees, PDF reconstruits (supprime scripts,
   pieces jointes cachees et metadonnees exploitables) ;
4. empreinte SHA-256 du contenu neutralise ;
5. chiffrement AES-256-GCM puis envoi vers le stockage objet S3.

L'analyse antivirale (MoU tableau 15) a lieu apres, en tache Celery ; tant
qu'elle n'a pas rendu de verdict, la piece reste en quarantaine.
"""
import io
import uuid
from functools import lru_cache
from urllib.parse import quote

import boto3
import filetype
from botocore.config import Config
from django.conf import settings
from PIL import Image
from pypdf import PdfReader, PdfWriter

from core.crypto import decrypt_bytes, encrypt_bytes, sha256_hex
from core.errors import PayloadTooLargeError, ValidationError

ALLOWED_MIME_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/zip",
}


@lru_cache(maxsize=1)
def _s3():
    return boto3.client(
        "s3",
        endpoint_url=settings.STORAGE_ENDPOINT,
        region_name=settings.STORAGE_REGION,
        aws_access_key_id=settings.STORAGE_ACCESS_KEY_ID,
        aws_secret_access_key=settings.STORAGE_SECRET_ACCESS_KEY,
        config=Config(s3={"addressing_style": "path" if settings.STORAGE_FORCE_PATH_STYLE else "auto"}),
    )


def detect_mime(data: bytes) -> str:
    kind = filetype.guess(data)
    return kind.mime if kind else "application/octet-stream"


def _neutralize(data: bytes, mime: str) -> bytes:
    if mime in ("image/jpeg", "image/png"):
        try:
            with Image.open(io.BytesIO(data)) as img:
                img.load()
                out = io.BytesIO()
                if mime == "image/png":
                    img.save(out, format="PNG")
                else:
                    img.convert("RGB").save(out, format="JPEG", quality=92)
                return out.getvalue()
        except Exception as exc:
            raise ValidationError("Image illisible ou corrompue.") from exc
    if mime == "application/pdf":
        try:
            reader = PdfReader(io.BytesIO(data))
            writer = PdfWriter()
            for page in reader.pages:
                writer.add_page(page)
            out = io.BytesIO()
            writer.write(out)
            return out.getvalue()
        except Exception as exc:
            raise ValidationError("PDF illisible ou corrompu.") from exc
    return data


def store_encrypted_document(data: bytes, original_name: str, owner_folder: str) -> dict:
    if len(data) > settings.MAX_UPLOAD_SIZE_BYTES:
        raise PayloadTooLargeError(f"Fichier trop volumineux (max {settings.MAX_UPLOAD_SIZE_BYTES} octets).")
    mime = detect_mime(data)
    if mime not in ALLOWED_MIME_TYPES:
        raise ValidationError(f"Type de fichier non autorise : {mime}")
    neutralized = _neutralize(data, mime)
    blob, iv_b64 = encrypt_bytes(neutralized)
    storage_key = f"{owner_folder}/{uuid.uuid4()}"
    _s3().put_object(
        Bucket=settings.STORAGE_BUCKET,
        Key=storage_key,
        Body=blob,
        ContentType="application/octet-stream",
        Metadata={"original-name": quote(original_name)},
    )
    return {
        "storage_key": storage_key,
        "size_bytes": len(neutralized),
        "checksum_sha256": sha256_hex(neutralized),
        "encryption_iv_base64": iv_b64,
        "mime_type": mime,
    }


def neutralize(data: bytes, mime: str) -> bytes:
    """Neutralisation publique (images reencodees, PDF reconstruits) pour les pipelines specialises (KYU)."""
    return _neutralize(data, mime)


def put_encrypted_object(data: bytes, owner_folder: str, original_name: str = "piece") -> dict:
    """
    Chiffre puis depose un contenu deja controle par l'appelant (type, taille,
    antivirus, neutralisation). Utilise par le KYU, dont les videos et la taille
    maximale (3 Mo) ne relevent pas de `store_encrypted_document`.
    """
    blob, iv_b64 = encrypt_bytes(data)
    storage_key = f"{owner_folder}/{uuid.uuid4()}"
    _s3().put_object(
        Bucket=settings.STORAGE_BUCKET,
        Key=storage_key,
        Body=blob,
        ContentType="application/octet-stream",
        Metadata={"original-name": quote(original_name)},
    )
    return {"storage_key": storage_key, "encryption_iv_base64": iv_b64, "checksum_sha256": sha256_hex(data), "size_bytes": len(data)}


def retrieve_decrypted_document(storage_key: str) -> bytes:
    obj = _s3().get_object(Bucket=settings.STORAGE_BUCKET, Key=storage_key)
    return decrypt_bytes(obj["Body"].read())


def delete_stored_document(storage_key: str) -> None:
    _s3().delete_object(Bucket=settings.STORAGE_BUCKET, Key=storage_key)
