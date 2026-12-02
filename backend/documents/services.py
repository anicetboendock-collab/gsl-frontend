"""
Pieces uploadees (CV, pieces jointes, ressources de guichet) — port de
`src/modules/documents/service.ts`.

Chiffrement au repos (API-09), controle d'acces par propriete/confidentialite
(API-07), telechargement via jeton signe de 15 min (API-08). Ajout MoU
(tableau 15) : chaque piece est analysee par l'antivirus apres l'upload
(`documents.tasks.scan_document`) ; tant qu'elle n'est pas `is_usable`, elle
ne peut etre ni telechargee ni rattachee a une candidature.
"""
import uuid

import jwt
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from accounts.models import UserRoleAssignment
from core.audit import write_audit_log
from core.enums import DocumentConfidentiality, RoleName, ScanStatus
from core.errors import ConflictError, ForbiddenError, NotFoundError, UnauthorizedError
from core.permissions import AuthContext
from core.storage import retrieve_decrypted_document, store_encrypted_document
from core.tokens import sign_download_token, verify_download_token
from documents.models import Document

ALLOWED_CONFIDENTIALITY = (DocumentConfidentiality.INTERNAL, DocumentConfidentiality.CONFIDENTIAL)

UNUSABLE_MESSAGES = {
    ScanStatus.PENDING: "Ce document est en cours d'analyse antivirale ; reessayez dans quelques instants.",
    ScanStatus.INFECTED: "Ce document a ete bloque par l'analyse antivirale et ne peut pas etre telecharge.",
    ScanStatus.SCAN_ERROR: "L'analyse antivirale de ce document a echoue ; il ne peut pas etre telecharge.",
}


def antivirus_enabled() -> bool:
    return settings.ANTIVIRUS_BACKEND != "disabled"


def upload_document(data: bytes, original_name: str, owner_id: str, confidentiality: str) -> Document:
    """
    Le contenu est verifie, neutralise puis chiffre par `store_encrypted_document`
    avant toute persistance. Effets de bord : audit `document.upload`, puis
    analyse antivirale en tache Celery une fois la transaction validee.
    """
    from documents import tasks

    meta = store_encrypted_document(data, original_name, str(owner_id))
    with transaction.atomic():
        document = Document.objects.create(
            owner_id=owner_id,
            original_name=original_name,
            mime_type=meta["mime_type"],
            size_bytes=meta["size_bytes"],
            storage_key=meta["storage_key"],
            checksum_sha256=meta["checksum_sha256"],
            encryption_iv_base64=meta["encryption_iv_base64"],
            confidentiality=confidentiality,
            # Sans antivirus configure, le verdict est connu tout de suite : la piece
            # est utilisable sans attendre la file de taches.
            **({"scan_status": ScanStatus.NOT_SCANNED, "scanned_at": timezone.now()} if not antivirus_enabled() else {}),
        )
        write_audit_log(
            user_id=owner_id,
            action="document.upload",
            resource_type="Document",
            resource_id=document.id,
            after={"originalName": original_name, "mimeType": meta["mime_type"], "sizeBytes": meta["size_bytes"]},
        )
        document_id = str(document.id)
        if antivirus_enabled():
            transaction.on_commit(lambda: tasks.scan_document.delay(document_id))
    return document


def _get_document_or_throw(document_id) -> Document:
    try:
        pk = uuid.UUID(str(document_id))
    except ValueError:
        pk = None
    document = Document.objects.filter(id=pk).first() if pk else None
    if not document:
        raise NotFoundError("Document introuvable.")
    return document


def _assert_document_access(auth: AuthContext, document: Document) -> None:
    """API-07 (anti-BOLA) : verification explicite a chaque acces ; un ADMIN a autorite transverse."""
    _refuse_module_documentaire(document)
    if document.confidentiality == DocumentConfidentiality.PUBLIC:
        return
    if auth.user_id == str(document.owner_id):
        return
    if auth.is_admin():
        return
    if _arbitrage_access(auth.user_id, document):
        return
    raise ForbiddenError("Acces a ce document refuse.")


def _refuse_module_documentaire(document: Document) -> None:
    """
    Pieces du module Documents (note GCL-SITE-2026-11-DOC) : jamais servies par les routes generiques /documents/*, pas
    meme a l'ADMIN ni au deposant ; seules les routes /documentaire/* les servent, apres le controle des droits du
    document (niveau, statut, liste nominative, filigranes).
    """
    from gestion_documentaire.access import est_fichier_du_module

    if est_fichier_du_module(document.id):
        raise ForbiddenError("Acces a ce document refuse.")


def _arbitrage_access(user_id, document: Document) -> bool:
    from arbitrage.services import can_read_arbitrage_document

    return can_read_arbitrage_document(user_id, document.id)


def _assert_usable(document: Document) -> None:
    """MoU tableau 15 : une piece non analysee, infectee ou en erreur d'analyse ne sort jamais du stockage."""
    if not document.is_usable:
        raise ConflictError(UNUSABLE_MESSAGES.get(document.scan_status, UNUSABLE_MESSAGES[ScanStatus.SCAN_ERROR]))


def generate_download_link(document_id, auth: AuthContext) -> str:
    """API-08 : jeton signe valable 15 minutes, emis apres verification d'acces."""
    document = _get_document_or_throw(document_id)
    _assert_document_access(auth, document)
    _assert_usable(document)
    return sign_download_token(str(document.id), auth.user_id)


def resolve_download(token: str) -> tuple[bytes, Document]:
    """Verifie le jeton puis re-controle l'acces en base (defense en profondeur) avant de dechiffrer."""
    try:
        claims = verify_download_token(token)
        document_id, user_id = claims["documentId"], claims["sub"]
    except (jwt.PyJWTError, KeyError, TypeError) as exc:
        # Un jeton malforme, expire ou mal signe est une absence d'autorisation (401), jamais une erreur serveur.
        raise UnauthorizedError("Jeton de telechargement invalide ou expire.") from exc

    document = _get_document_or_throw(document_id)
    _refuse_module_documentaire(document)
    if document.confidentiality != DocumentConfidentiality.PUBLIC:
        is_owner = str(document.owner_id) == str(user_id)
        is_admin = UserRoleAssignment.objects.filter(user_id=_safe_uuid(user_id), role=RoleName.ADMIN).exists()
        if not is_owner and not is_admin and not _arbitrage_access(_safe_uuid(user_id), document):
            raise ForbiddenError("Acces a ce document refuse.")
    _assert_usable(document)

    data = retrieve_decrypted_document(document.storage_key)
    write_audit_log(user_id=user_id, action="document.download", resource_type="Document", resource_id=document.id)
    return data, document


def _safe_uuid(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except ValueError:
        return None


def get_document_metadata(document_id, auth: AuthContext) -> Document:
    """N'expose que les metadonnees (jamais le contenu)."""
    document = _get_document_or_throw(document_id)
    _assert_document_access(auth, document)
    return document
