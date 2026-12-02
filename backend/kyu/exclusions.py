"""
Liste d'exclusion (KYU-EXC-01/02, AUTO-05).

Les valeurs ne sont conservees qu'en empreinte HMAC (rapprochement par egalite)
et sous forme masquee pour l'affichage : la liste ne constitue pas un second
fichier de donnees d'identite.
"""

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from core.audit import write_audit_log
from core.crypto import hmac_sha256_hex
from core.errors import ConflictError, NotFoundError
from kyu.enums import ExclusionKind
from kyu.models import KyuDossier, KyuExclusionEntry


def value_hash(kind: str, value: str) -> str:
    return hmac_sha256_hex(settings.AUDIT_LOG_SIGNING_KEY, f"kyu-exclusion|{kind}|{value}")


def mask(value: str) -> str:
    if "@" in value:
        local, domain = value.split("@", 1)
        return f"{local[:2]}***@{domain}"
    if len(value) <= 4:
        return "***"
    return f"{value[:3]}***{value[-2:]}"


def dossier_values(d: KyuDossier) -> list[tuple[str, str, str]]:
    """(nature, valeur rapprochee, valeur affichee) pour chaque element EXC-01 renseigne."""
    values = []
    if d.id_number_norm:
        values.append((ExclusionKind.ID_NUMBER, d.id_number_norm, mask(d.id_number_norm)))
    if d.phone:
        values.append((ExclusionKind.PHONE, d.phone, mask(d.phone)))
    if d.email:
        values.append((ExclusionKind.EMAIL, d.email.lower(), mask(d.email.lower())))
    for device in {d.device_id_hash, d.device_fingerprint} - {None, ""}:
        values.append((ExclusionKind.DEVICE, device, f"appareil {device[:8]}"))
    if d.student_number_norm and d.university_id:
        values.append((ExclusionKind.STUDENT_NUMBER, f"{d.university_id}:{d.student_number_norm}", mask(d.student_number_norm)))
    return values


def match_dossier(d: KyuDossier) -> list[dict]:
    hashes = {value_hash(kind, value): kind for kind, value, _ in dossier_values(d)}
    entries = KyuExclusionEntry.objects.filter(value_hash__in=list(hashes), removed_at__isnull=True)
    return [{"kind": e.kind, "entry_id": str(e.id), "masked": e.value_masked, "added_at": e.added_at.isoformat()} for e in entries]


def is_excluded(d: KyuDossier) -> bool:
    return bool(match_dossier(d))


def add_dossier_to_exclusions(d: KyuDossier, actor_id, reason: str) -> int:
    created = 0
    for kind, value, masked in dossier_values(d):
        h = value_hash(kind, value)
        if KyuExclusionEntry.objects.filter(value_hash=h, removed_at__isnull=True).exists():
            continue
        KyuExclusionEntry.objects.create(kind=kind, value_hash=h, value_masked=masked, source_dossier=d, reason=reason, added_by_id=actor_id)
        created += 1
    write_audit_log(
        user_id=actor_id,
        action="kyu.exclusion_added",
        resource_type="KyuDossier",
        resource_id=d.id,
        after={"entries": created, "kinds": sorted({k for k, _, _ in dossier_values(d)}), "reason": reason},
    )
    return created


def list_entries(include_removed: bool = False) -> list[dict]:
    qs = KyuExclusionEntry.objects.select_related("source_dossier", "added_by", "removed_by").order_by("-added_at")
    if not include_removed:
        qs = qs.filter(removed_at__isnull=True)
    return [
        {
            "id": str(e.id),
            "kind": e.kind,
            "value_masked": e.value_masked,
            "source_dossier": {"id": str(e.source_dossier_id), "reference": e.source_dossier.reference} if e.source_dossier_id else None,
            "reason": e.reason,
            "added_by": e.added_by.full_name,
            "added_at": e.added_at,
            "removed_at": e.removed_at,
            "removed_by": e.removed_by.full_name if e.removed_by_id else None,
            "removal_reason": e.removal_reason,
        }
        for e in qs[:500]
    ]


def remove_entry(entry_id, actor_id, reason: str) -> None:
    """KYU-EXC-02 : seul un superviseur retire une entree (verifie par la vue), motif trace."""
    with transaction.atomic():
        entry = KyuExclusionEntry.objects.select_for_update().filter(id=entry_id).first()
        if not entry:
            raise NotFoundError("Entrée introuvable.")
        if entry.removed_at:
            raise ConflictError("Entrée déjà retirée.")
        entry.removed_at, entry.removed_by_id, entry.removal_reason = timezone.now(), actor_id, reason
        entry.save(update_fields=["removed_at", "removed_by", "removal_reason"])
        write_audit_log(
            user_id=actor_id,
            action="kyu.exclusion_removed",
            resource_type="KyuExclusionEntry",
            resource_id=entry.id,
            after={"kind": entry.kind, "reason": reason, "sourceDossierId": str(entry.source_dossier_id) if entry.source_dossier_id else None},
        )
