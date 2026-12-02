"""
Journal d'audit du Registre (Partie F §10) : ajout seul, chaine, verifie chaque nuit.

Meme principe que le journal financier (`finance.journal`) : `entry_hash = HMAC-SHA256(cle, prev_hash || forme
canonique)` ; la base refuse toute modification ou suppression (declencheur, migration 0002) ; la verification
recalcule la chaine et designe la premiere ligne alteree. Verrou consultatif propre a ce journal.

Toute action est journalisee : consultation, creation, modification, televersement, decision, export, connexion
d'un role interne. `payload` ne contient que des identifiants et des codes, jamais de donnee nominative.
"""

import json
import uuid

from django.conf import settings
from django.db import connection, transaction
from django.utils import timezone

from core.crypto import hmac_sha256_hex
from core.request_context import get_context
from ownership_registry.models import JournalEntry, JournalVerification

GENESIS_HASH = "0" * 64
_ADVISORY_LOCK_KEY = 470_381_211


def _canonical(entry: dict) -> str:
    return json.dumps(entry, sort_keys=True, separators=(",", ":"), ensure_ascii=False, default=str)


def _entry_payload(entry: JournalEntry) -> dict:
    return {
        "sequence": entry.sequence,
        "createdAt": entry.created_at.isoformat(),
        "actorId": str(entry.actor_id) if entry.actor_id else None,
        "actorRoles": entry.actor_roles,
        "action": entry.action,
        "objectType": entry.object_type,
        "objectId": entry.object_id,
        "companyId": entry.company_id,
        "declarationId": entry.declaration_id,
        "consultation": entry.consultation,
        "discreet": entry.discreet,
        "payload": entry.payload,
        "ip": entry.ip_address,
    }


def compute_hash(prev_hash: str, entry: JournalEntry) -> str:
    return hmac_sha256_hex(settings.AUDIT_LOG_SIGNING_KEY, prev_hash + _canonical(_entry_payload(entry)))


def _jsonable(value):
    return json.loads(json.dumps(value or {}, default=str))


def record(
    action: str,
    *,
    object_type: str,
    object_id=None,
    auth=None,
    actor_id=None,
    company_id=None,
    declaration_id=None,
    consultation: bool = False,
    discreet: bool = False,
    payload=None,
) -> JournalEntry:
    ctx = get_context()
    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(%s)", [_ADVISORY_LOCK_KEY])
        last = JournalEntry.objects.order_by("-sequence").only("sequence", "entry_hash").first()
        entry = JournalEntry(
            id=uuid.uuid4(),
            sequence=(last.sequence + 1) if last else 1,
            created_at=timezone.now(),
            actor_id=actor_id or (auth.user_id if auth else None),
            actor_roles=sorted(auth.roles) if auth else [],
            action=action,
            object_type=object_type,
            object_id=str(object_id) if object_id else "",
            company_id=str(company_id) if company_id else "",
            declaration_id=str(declaration_id) if declaration_id else "",
            consultation=consultation,
            discreet=discreet,
            payload=_jsonable(payload),
            ip_address=(ctx.ip_address or "") if ctx else "",
            prev_hash=last.entry_hash if last else GENESIS_HASH,
        )
        entry.entry_hash = compute_hash(entry.prev_hash, entry)
        entry.save(force_insert=True)
    return entry


def verify() -> tuple[bool, int | None, int]:
    """Recalcule toute la chaine : (intacte, sequence de la premiere ligne alteree, nombre de lignes)."""
    expected_prev, expected_seq, count = GENESIS_HASH, 1, 0
    for entry in JournalEntry.objects.order_by("sequence").iterator():
        count += 1
        if entry.sequence != expected_seq or entry.prev_hash != expected_prev or compute_hash(entry.prev_hash, entry) != entry.entry_hash:
            return False, entry.sequence, JournalEntry.objects.count()
        expected_prev = entry.entry_hash
        expected_seq += 1
    return True, None, count


def run_verification(auth=None) -> JournalVerification:
    intact, broken_at, count = verify()
    result = JournalVerification.objects.create(
        verified_by_id=auth.user_id if auth else None, intact=intact, broken_at_sequence=broken_at, entries_count=count
    )
    record(
        "journal.verified",
        object_type="JournalVerification",
        object_id=result.id,
        auth=auth,
        payload={"intact": intact, "brokenAtSequence": broken_at, "entries": count},
    )
    return result
