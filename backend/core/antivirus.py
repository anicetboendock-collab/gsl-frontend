"""
Analyse antivirale des pieces (MoU tableau 15) via le protocole INSTREAM de clamd.

Aucune dependance Python : le protocole est trivial (commande, blocs prefixes
par leur longueur, bloc vide final). En developpement sans clamd,
`ANTIVIRUS_BACKEND=disabled` renvoie NOT_SCANNED — jamais CLEAN — pour que
l'absence d'analyse reste visible dans les donnees.
"""
import socket
import struct

from django.conf import settings

CLEAN, INFECTED, NOT_SCANNED, ERROR = "CLEAN", "INFECTED", "NOT_SCANNED", "SCAN_ERROR"
_CHUNK = 64 * 1024


def scan_bytes(data: bytes) -> tuple[str, str | None]:
    if settings.ANTIVIRUS_BACKEND == "disabled":
        return NOT_SCANNED, None
    try:
        with socket.create_connection((settings.CLAMD_HOST, settings.CLAMD_PORT), timeout=30) as sock:
            sock.sendall(b"zINSTREAM\0")
            for offset in range(0, len(data), _CHUNK):
                chunk = data[offset : offset + _CHUNK]
                sock.sendall(struct.pack("!L", len(chunk)) + chunk)
            sock.sendall(struct.pack("!L", 0))
            reply = sock.recv(4096).decode("utf-8", "replace").strip("\0\n ")
    except OSError as exc:
        return ERROR, str(exc)
    if reply.endswith("OK"):
        return CLEAN, None
    if "FOUND" in reply:
        return INFECTED, reply.split(":", 1)[-1].replace("FOUND", "").strip()
    return ERROR, reply
