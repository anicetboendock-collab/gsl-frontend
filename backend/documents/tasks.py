"""
Analyse antivirale asynchrone des pieces (MoU tableau 15 : « analyse antivirale,
accuse de reception »).

Publiee par `documents.services.upload_document` apres validation de la
transaction. La piece est dechiffree en memoire, soumise a `scan_bytes`, et
son verdict consigne. Une piece INFECTED est retiree du stockage objet et
l'evenement est journalise (`document.infected`) ; la ligne Document reste,
pour la tracabilite, mais n'est plus jamais telechargeable.
"""
import logging

from celery import shared_task
from django.utils import timezone

from core import antivirus
from core.audit import write_audit_log
from core.enums import ScanStatus
from core.storage import delete_stored_document, retrieve_decrypted_document
from documents.models import Document

logger = logging.getLogger("documents")

MAX_SCAN_RETRIES = 3


def _record(document: Document, status: str, detail: str | None) -> None:
    document.scan_status = status
    document.scan_detail = (detail or None) and detail[:255]
    document.scanned_at = timezone.now()
    document.save(update_fields=["scan_status", "scan_detail", "scanned_at"])


@shared_task(bind=True, max_retries=MAX_SCAN_RETRIES, acks_late=True)
def scan_document(self, document_id: str) -> str | None:
    document = Document.objects.filter(id=document_id).first()
    if not document:
        return None

    try:
        data = retrieve_decrypted_document(document.storage_key)
        status, detail = antivirus.scan_bytes(data)
    except Exception as exc:  # stockage indisponible, dechiffrement impossible...
        status, detail = ScanStatus.SCAN_ERROR, f"{type(exc).__name__}: {exc}"

    # Une erreur d'analyse est souvent transitoire (clamd redemarre, S3 lent) : on reessaie avant de conclure.
    if status == ScanStatus.SCAN_ERROR and not self.request.is_eager and self.request.retries < MAX_SCAN_RETRIES:
        raise self.retry(countdown=30 * (self.request.retries + 1))

    if status == ScanStatus.INFECTED:
        try:
            delete_stored_document(document.storage_key)
        except Exception:
            logger.exception("Suppression de la piece infectee impossible", extra={"document_id": document_id})
        _record(document, status, detail)
        write_audit_log(
            user_id=None,  # action du systeme, pas du deposant
            action="document.infected",
            resource_type="Document",
            resource_id=document.id,
            after={
                "ownerId": str(document.owner_id),
                "originalName": document.original_name,
                "scanStatus": str(status),
                "scanDetail": detail,
            },
        )
        logger.warning("Piece infectee retiree du stockage", extra={"document_id": document_id, "signature": detail})
    else:
        _record(document, status, detail)
    return str(status)
