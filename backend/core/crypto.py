"""
Primitives cryptographiques : hachage de mots de passe (argon2id), chiffrement
AES-256-GCM des documents et secrets, jetons opaques.

Le format des objets chiffres est identique a l'ancien backend Node
(`iv (12 octets) || tag (16 octets) || ciphertext`) : un document chiffre par
l'une ou l'autre implementation se dechiffre avec la meme cle.
"""
import base64
import hashlib
import hmac
import os
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from django.conf import settings

# OWASP 2023 : argon2id, 19 MiB, t=2, p=1 (memes parametres que l'ancien backend).
_hasher = PasswordHasher(time_cost=2, memory_cost=19456, parallelism=1)

# Hash factice verifie quand l'email est inconnu : le temps de reponse du login
# ne revele pas l'existence d'un compte (anti-enumeration).
DUMMY_PASSWORD_HASH = _hasher.hash("gcl-dummy-password-for-timing")


def hash_password(plain: str) -> str:
    return _hasher.hash(plain)


def verify_password(password_hash: str, plain: str) -> bool:
    try:
        return _hasher.verify(password_hash, plain)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def _file_key() -> bytes:
    key = base64.b64decode(settings.FILE_ENCRYPTION_KEY)
    if len(key) != 32:
        raise ValueError("FILE_ENCRYPTION_KEY doit decoder en exactement 32 octets (AES-256).")
    return key


def encrypt_bytes(plain: bytes) -> tuple[bytes, str]:
    """Retourne (blob chiffre, IV en base64). Un IV neuf a chaque appel : jamais reutilise avec GCM."""
    iv = os.urandom(12)
    sealed = AESGCM(_file_key()).encrypt(iv, plain, None)  # ciphertext || tag
    ciphertext, tag = sealed[:-16], sealed[-16:]
    return iv + tag + ciphertext, base64.b64encode(iv).decode()


def decrypt_bytes(blob: bytes) -> bytes:
    iv, tag, ciphertext = blob[:12], blob[12:28], blob[28:]
    return AESGCM(_file_key()).decrypt(iv, ciphertext + tag, None)


def encrypt_text(plain: str) -> str:
    blob, _ = encrypt_bytes(plain.encode("utf-8"))
    return base64.b64encode(blob).decode()


def decrypt_text(cipher_b64: str) -> str:
    return decrypt_bytes(base64.b64decode(cipher_b64)).decode("utf-8")


def sha256_hex(value: str | bytes) -> str:
    data = value.encode("utf-8") if isinstance(value, str) else value
    return hashlib.sha256(data).hexdigest()


def generate_opaque_token() -> tuple[str, str]:
    """Jeton a usage unique : le brut part par email, seul son hash est stocke."""
    raw = secrets.token_hex(32)
    return raw, sha256_hex(raw)


def hmac_sha256_hex(key_b64: str, message: str) -> str:
    return hmac.new(base64.b64decode(key_b64), message.encode("utf-8"), hashlib.sha256).hexdigest()
