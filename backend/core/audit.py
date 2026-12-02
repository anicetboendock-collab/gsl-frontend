"""
Ecriture et verification du journal d'audit chaine.

L'ajout est serialise par un verrou consultatif PostgreSQL : deux ecritures
concurrentes ne peuvent pas reprendre le meme `prev_hash` (la chaine resterait
sinon ambigue). Le verrou est de transaction, donc libere au commit.
"""
import json
import uuid

from django.conf import settings
from django.db import connection, transaction
from django.utils import timezone

from core.crypto import hmac_sha256_hex
from core.models import AuditLog
from core.request_context import get_context

GENESIS_HASH = "0" * 64
_ADVISORY_LOCK_KEY = 470_381_001


def _canonical(entry: dict) -> str:
    return json.dumps(entry, sort_keys=True, separators=(",", ":"), ensure_ascii=False, default=str)


def _entry_payload(log: AuditLog) -> dict:
    return {
        "sequence": log.sequence,
        "userId": str(log.user_id) if log.user_id else None,
        "action": log.action,
        "resourceType": log.resource_type,
        "resourceId": log.resource_id,
        "before": log.before_json,
        "after": log.after_json,
        "ip": log.ip_address,
        "userAgent": log.user_agent,
        "correlationId": log.correlation_id,
        "createdAt": log.created_at.isoformat(),
    }


def compute_hash(prev_hash: str, log: AuditLog) -> str:
    return hmac_sha256_hex(settings.AUDIT_LOG_SIGNING_KEY, prev_hash + _canonical(_entry_payload(log)))


def write_audit_log(
    *,
    action: str,
    resource_type: str,
    user_id=None,
    resource_id=None,
    before=None,
    after=None,
) -> AuditLog:
    ctx = get_context()
    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(%s)", [_ADVISORY_LOCK_KEY])
        last = AuditLog.objects.order_by("-sequence").only("sequence", "entry_hash").first()
        log = AuditLog(
            id=uuid.uuid4(),
            sequence=(last.sequence + 1) if last else 1,
            user_id=user_id,
            action=action,
            resource_type=resource_type,
            resource_id=str(resource_id) if resource_id else None,
            before_json=before,
            after_json=after,
            ip_address=ctx.ip_address if ctx else None,
            user_agent=ctx.user_agent if ctx else None,
            correlation_id=(ctx.correlation_id if ctx else str(uuid.uuid4())),
            prev_hash=last.entry_hash if last else GENESIS_HASH,
            created_at=timezone.now(),
        )
        log.entry_hash = compute_hash(log.prev_hash, log)
        log.save(force_insert=True)
    return log


def verify_chain() -> tuple[bool, int | None]:
    """Recalcule toute la chaine. Retourne (intacte, sequence de la premiere ligne alteree)."""
    expected_prev = GENESIS_HASH
    expected_seq = 1
    for log in AuditLog.objects.order_by("sequence").iterator():
        if log.sequence != expected_seq or log.prev_hash != expected_prev:
            return False, log.sequence
        if compute_hash(log.prev_hash, log) != log.entry_hash:
            return False, log.sequence
        expected_prev = log.entry_hash
        expected_seq += 1
    return True, None
