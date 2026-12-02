"""
Pieces justificatives du Registre (Partie F §3 etape 8 et §11).

Reprend la chaine de traitement des documents de la plateforme (`core.storage`, `core.antivirus`) : type reel
detecte sur le contenu, neutralisation (images reencodees, PDF reconstruits), empreinte SHA-256, analyse
antivirale AVANT stockage (une piece infectee ou non analysable est refusee), chiffrement AES-256-GCM.

Specificites du Registre :
- PDF, JPG ou PNG uniquement, 10 Mo au plus par fichier ;
- les pieces ne sont PAS des `documents.Document` : aucune route generique (ni l'acces transverse de
  l'administration) ne peut les lire ; chaque lecture passe par le Registre et est journalisee ;
- pieces d'identite : espace de stockage distinct (`OWNERSHIP_REGISTRY_IDENTITY_BUCKET`, prefixe
  `registre-identite/`) et cle distincte (`OWNERSHIP_REGISTRY_IDENTITY_KEY`, ou a defaut cle derivee par HKDF de
  la cle des fichiers avec un contexte propre : jamais la meme cle que les autres pieces).
"""

import base64
import os
import uuid
from urllib.parse import quote

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from django.conf import settings

from core import antivirus, storage
from core.crypto import decrypt_bytes, encrypt_bytes, sha256_hex
from core.errors import CodedError, PayloadTooLargeError, ValidationError
from ownership_registry import defaults

MAX_BYTES = 10 * 1024 * 1024
ALLOWED = {"application/pdf": "PDF", "image/jpeg": "JPG", "image/png": "PNG"}
IDENTITY_PREFIX = "registre-identite"
GENERAL_PREFIX = "registre-pieces"


def identity_bucket() -> str:
    return getattr(settings, "OWNERSHIP_REGISTRY_IDENTITY_BUCKET", "") or settings.STORAGE_BUCKET


def _identity_key() -> bytes:
    configured = getattr(settings, "OWNERSHIP_REGISTRY_IDENTITY_KEY", "")
    if configured:
        key = base64.b64decode(configured)
        if len(key) != 32:
            raise ValueError("OWNERSHIP_REGISTRY_IDENTITY_KEY doit décoder en 32 octets (AES-256).")
        return key
    master = base64.b64decode(settings.FILE_ENCRYPTION_KEY)
    return HKDF(algorithm=hashes.SHA256(), length=32, salt=b"gcl-registre-propriete-reelle", info=b"pieces-identite").derive(master)


def _encrypt_identity(data: bytes) -> bytes:
    iv = os.urandom(12)
    sealed = AESGCM(_identity_key()).encrypt(iv, data, None)
    return iv + sealed[-16:] + sealed[:-16]


def _decrypt_identity(blob: bytes) -> bytes:
    iv, tag, ciphertext = blob[:12], blob[12:28], blob[28:]
    return AESGCM(_identity_key()).decrypt(iv, ciphertext + tag, None)


def store(data: bytes, original_name: str, kind: str, folder: str) -> dict:
    if len(data) > MAX_BYTES:
        raise PayloadTooLargeError("Fichier trop volumineux : 10 Mo au maximum par pièce.")
    mime = storage.detect_mime(data)
    if mime not in ALLOWED:
        raise ValidationError("Format refusé : seules les pièces PDF, JPG ou PNG sont acceptées.")
    neutralized = storage.neutralize(data, mime)
    verdict, detail = antivirus.scan_bytes(neutralized)
    if verdict == antivirus.INFECTED:
        raise CodedError(422, "INFECTED_FILE", "La pièce a été refusée par l'analyse antivirale.")
    if verdict == antivirus.ERROR:
        raise CodedError(503, "SCAN_UNAVAILABLE", "L'analyse antivirale est momentanément indisponible : réessayez dans quelques minutes.")
    identity = kind in defaults.IDENTITY_KINDS
    if identity:
        bucket, scope, blob = identity_bucket(), "IDENTITE", _encrypt_identity(neutralized)
        key = f"{IDENTITY_PREFIX}/{folder}/{uuid.uuid4()}"
    else:
        bucket, scope = settings.STORAGE_BUCKET, "GENERAL"
        blob, _ = encrypt_bytes(neutralized)
        key = f"{GENERAL_PREFIX}/{folder}/{uuid.uuid4()}"
    storage._s3().put_object(
        Bucket=bucket, Key=key, Body=blob, ContentType="application/octet-stream", Metadata={"original-name": quote(original_name)}
    )
    return {
        "bucket": bucket,
        "storage_key": key,
        "key_scope": scope,
        "mime_type": mime,
        "size_bytes": len(neutralized),
        "checksum_sha256": sha256_hex(neutralized),
        "scan_status": "CLEAN" if verdict == antivirus.CLEAN else "NOT_SCANNED",
    }


def read(bucket: str, key: str, scope: str) -> bytes:
    blob = storage._s3().get_object(Bucket=bucket, Key=key)["Body"].read()
    return _decrypt_identity(blob) if scope == "IDENTITE" else decrypt_bytes(blob)


def destroy(bucket: str, key: str) -> None:
    storage._s3().delete_object(Bucket=bucket, Key=key)


def put_export(data: bytes, folder: str) -> str:
    """Export scelle (transmission aux autorites), chiffre dans l'espace general."""
    blob, _ = encrypt_bytes(data)
    key = f"{GENERAL_PREFIX}/exports/{folder}/{uuid.uuid4()}"
    storage._s3().put_object(Bucket=settings.STORAGE_BUCKET, Key=key, Body=blob, ContentType="application/octet-stream")
    return key
