"""
Journal d'audit infalsifiable du module financier (E11).

Toute creation, validation, correction, consultation sensible ou tentative refusee y est
enregistree avec l'utilisateur, ses roles, la date et l'heure. Chaque ligne est chainee a la
precedente : `entry_hash = HMAC-SHA256(cle, prev_hash || forme canonique)`. La base refuse toute
modification ou suppression (declencheur, migration 0002) ; la verification recalcule la chaine et
designe la premiere ligne alteree. Le HMAC empeche de recalculer une chaine coherente sans la cle.

L'ajout est serialise par un verrou consultatif PostgreSQL (deux ecritures concurrentes ne peuvent
pas reprendre le meme `prev_hash`), distinct de celui du journal d'audit general.
"""

import json
import uuid

from django.conf import settings
from django.db import connection, transaction
from django.utils import timezone

from core.crypto import hmac_sha256_hex
from finance.models import JournalEntry, JournalVerification

GENESIS_HASH = "0" * 64
_ADVISORY_LOCK_KEY = 470_381_077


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
        "conventionId": entry.convention_id,
        "payload": entry.payload,
    }


def compute_hash(prev_hash: str, entry: JournalEntry) -> str:
    return hmac_sha256_hex(settings.AUDIT_LOG_SIGNING_KEY, prev_hash + _canonical(_entry_payload(entry)))


def _jsonable(value):
    """Forme JSON stable (decimaux et dates en chaine) : la meme apres relecture en base."""
    return json.loads(json.dumps(value or {}, default=str))


def record(*, action: str, object_type: str, object_id=None, actor_id=None, actor_roles=None, convention_id=None, payload=None) -> JournalEntry:
    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(%s)", [_ADVISORY_LOCK_KEY])
        last = JournalEntry.objects.order_by("-sequence").only("sequence", "entry_hash").first()
        entry = JournalEntry(
            id=uuid.uuid4(),
            sequence=(last.sequence + 1) if last else 1,
            created_at=timezone.now(),
            actor_id=actor_id,
            actor_roles=sorted(actor_roles or []),
            action=action,
            object_type=object_type,
            object_id=str(object_id) if object_id else "",
            convention_id=str(convention_id) if convention_id else "",
            payload=_jsonable(payload),
            prev_hash=last.entry_hash if last else GENESIS_HASH,
        )
        entry.entry_hash = compute_hash(entry.prev_hash, entry)
        entry.save(force_insert=True)
    return entry


def verify() -> tuple[bool, int | None, int]:
    """Recalcule toute la chaine. Retourne (intacte, sequence de la premiere ligne alteree, nombre de lignes)."""
    expected_prev = GENESIS_HASH
    expected_seq = 1
    count = 0
    for entry in JournalEntry.objects.order_by("sequence").iterator():
        count += 1
        if entry.sequence != expected_seq or entry.prev_hash != expected_prev or compute_hash(entry.prev_hash, entry) != entry.entry_hash:
            return False, entry.sequence, JournalEntry.objects.count()
        expected_prev = entry.entry_hash
        expected_seq += 1
    return True, None, count


def run_verification(user_id=None, roles=None) -> JournalVerification:
    intact, broken_at, count = verify()
    result = JournalVerification.objects.create(verified_by_id=user_id, intact=intact, broken_at_sequence=broken_at, entries_count=count)
    record(
        action="journal.verified",
        object_type="JournalVerification",
        object_id=result.id,
        actor_id=user_id,
        actor_roles=roles,
        payload={"intact": intact, "brokenAtSequence": broken_at, "entries": count},
    )
    return result
