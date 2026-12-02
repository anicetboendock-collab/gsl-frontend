"""
Traitements periodiques du KYU (executes par Celery beat, voir config/celery.py).

Aucun ne mene a VALIDATED (KYU-ETA-01). Chaque effet est trace au journal
d'audit, acteur systeme (`user_id` nul).
"""

import logging
from datetime import timedelta

from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone

from core.audit import write_audit_log
from core.storage import delete_stored_document
from kyu import params
from kyu.agents import approved_supervisor_ids
from kyu.enums import OPEN_REVIEW_STATUSES, CloseReason, DossierStatus, PieceKind
from kyu.models import KyuDossier, KyuPiece
from kyu.notify import notify_agents, notify_applicant
from kyu.services import set_status, sla_elapsed, sla_stop

logger = logging.getLogger("kyu")


def _now():
    return timezone.now()


# --- SLA (KYU-SLA-02/03) --------------------------------------------------------------------------


def _pick_supervisor(d: KyuDossier):
    """Superviseur approuve le moins charge, hors titulaire, instructeur et agents en conflit."""
    excluded = {
        str(d.user_id),
        str(d.instructor_id or ""),
        *[str(x) for x in d.conflicts.values_list("agent_id", flat=True)],
        *d.excluded_reviewer_ids,
    }
    candidates = [s for s in approved_supervisor_ids() if str(s) not in excluded]
    if not candidates:
        return None
    load = dict(
        KyuDossier.objects.filter(assigned_supervisor_id__in=candidates, status__in=OPEN_REVIEW_STATUSES)
        .values_list("assigned_supervisor_id")
        .annotate(n=Count("id"))
    )
    return min(candidates, key=lambda s: (load.get(s, 0), str(s)))


def watch_sla(now=None) -> dict:
    now = now or _now()
    escalation = params.get_param("SEUIL_ESCALADE") * 3600
    deadline = params.get_param("SLA_DECISION") * 3600
    stats = {"escalated": 0, "breached": 0}
    running = KyuDossier.objects.filter(status__in=OPEN_REVIEW_STATUSES, sla_running_since__isnull=False).filter(
        Q(escalated_at__isnull=True) | Q(sla_breached_at__isnull=True)
    )
    for dossier_id in running.values_list("id", flat=True):
        with transaction.atomic():
            d = KyuDossier.objects.select_for_update().get(id=dossier_id)
            elapsed = sla_elapsed(d, now)
            if elapsed >= escalation and not d.escalated_at:
                d.escalated_at = now
                d.save(update_fields=["escalated_at", "updated_at"])
                write_audit_log(
                    user_id=None,
                    action="kyu.escalated",
                    resource_type="KyuDossier",
                    resource_id=d.id,
                    after={"elapsedHours": round(elapsed / 3600, 1), "threshold": params.get_param("SEUIL_ESCALADE")},
                )
                notify_agents(approved_supervisor_ids(), "Dossier KYU en escalade", f"Le dossier {d.reference} approche du délai de 72 h.", d)
                stats["escalated"] += 1
            if elapsed >= deadline and not d.sla_breached_at:
                supervisor = _pick_supervisor(d)
                d.sla_breached_at = now
                d.supervisor_queue = True
                d.assigned_supervisor_id = supervisor
                d.save(update_fields=["sla_breached_at", "supervisor_queue", "assigned_supervisor", "updated_at"])
                # KYU-SLA-03 : incident trace ; le dossier reste en attente, jamais valide par defaut.
                write_audit_log(
                    user_id=None,
                    action="kyu.sla_breach",
                    resource_type="KyuDossier",
                    resource_id=d.id,
                    after={"elapsedHours": round(elapsed / 3600, 1), "assignedSupervisorId": str(supervisor) if supervisor else None},
                )
                if supervisor:
                    notify_agents(
                        [supervisor], "Dossier KYU hors délai", f"Le dossier {d.reference} vous est affecté d'office (72 h dépassées).", d
                    )
                stats["breached"] += 1
    return stats


# --- Complements (KYU-REV-08, T7) -----------------------------------------------------------------


def watch_complements(now=None) -> dict:
    now = now or _now()
    stats = {"reminders": 0, "closed": 0}
    for dossier_id in KyuDossier.objects.filter(status=DossierStatus.COMPLEMENT_REQUESTED).values_list("id", flat=True):
        with transaction.atomic():
            d = KyuDossier.objects.select_for_update().get(id=dossier_id)
            if d.status != DossierStatus.COMPLEMENT_REQUESTED or not d.complement_deadline:
                continue
            if now >= d.complement_deadline:
                d.closed_at, d.close_reason = now, CloseReason.COMPLEMENT_TIMEOUT
                sla_stop(d, now)
                set_status(d, DossierStatus.CLOSED, actor_id=None, transition="T7", reason="Délai de complément dépassé")
                notify_applicant(d, "closed")
                stats["closed"] += 1
                continue
            middle = d.complement_requested_at + (d.complement_deadline - d.complement_requested_at) / 2
            eve = d.complement_deadline - timedelta(days=1)
            if now >= eve and not d.complement_eve_reminder_at:
                d.complement_eve_reminder_at = now
                d.complement_mid_reminder_at = d.complement_mid_reminder_at or now
            elif now >= middle and not d.complement_mid_reminder_at:
                d.complement_mid_reminder_at = now
            else:
                continue
            d.save(update_fields=["complement_mid_reminder_at", "complement_eve_reminder_at", "updated_at"])
            notify_applicant(d, "complement_reminder")
            stats["reminders"] += 1
    return stats


# --- Brouillons (KYU-INS-12, T2) ------------------------------------------------------------------


def watch_drafts(now=None) -> dict:
    now = now or _now()
    lifetime = timedelta(days=params.get_param("DUREE_BROUILLON"))
    lead = min(timedelta(days=7), lifetime / 2)
    stats = {"reminders": 0, "closed": 0}
    for dossier_id in KyuDossier.objects.filter(status=DossierStatus.DRAFT).values_list("id", flat=True):
        with transaction.atomic():
            d = KyuDossier.objects.select_for_update().get(id=dossier_id)
            if d.status != DossierStatus.DRAFT:
                continue
            expires = d.created_at + lifetime
            if now >= expires:
                d.closed_at, d.close_reason = now, CloseReason.DRAFT_EXPIRED
                set_status(d, DossierStatus.CLOSED, actor_id=None, transition="T2", reason="Brouillon expiré")
                purge_dossier(d, scope="DRAFT_EXPIRED")
                stats["closed"] += 1
            elif now >= expires - lead and not d.draft_reminder_at:
                d.draft_reminder_at = now
                d.save(update_fields=["draft_reminder_at", "updated_at"])
                notify_applicant(d, "draft_reminder", deadline=expires)
                stats["reminders"] += 1
    return stats


# --- Conservation (section 11, KYU-CON-01) -------------------------------------------------------------

PERSONAL_FIELDS_BLANK = (
    "last_name",
    "last_name_norm",
    "post_name",
    "post_name_norm",
    "first_names",
    "first_names_norm",
    "sex",
    "birth_place",
    "birth_place_norm",
    "nationality",
    "commune_text",
    "address",
    "id_type",
    "id_number",
    "id_number_norm",
    "id_issuing_authority",
    "id_issue_place",
    "faculty",
    "department",
    "student_number",
    "student_number_norm",
    "reject_comment",
)
PERSONAL_FIELDS_NULL = (
    "birth_date",
    "id_issue_date",
    "id_expiry_date",
    "province",
    "city",
    "commune",
    "phone",
    "declaration_ip",
    "declaration_user_agent",
)


def _purge_pieces(d: KyuDossier, kinds=None) -> int:
    qs = KyuPiece.objects.filter(dossier=d, purged_at__isnull=True)
    if kinds:
        qs = qs.filter(kind__in=kinds)
    keys = [k for k in qs.values_list("storage_key", flat=True) if k]
    count = qs.update(purged_at=_now(), storage_key="", metadata={}, retouch_flags=[])

    def delete_objects():
        for key in keys:
            try:
                delete_stored_document(key)
            except Exception:  # objet deja absent ou stockage indisponible : la suppression reste tracee
                logger.warning("Purge KYU : objet de stockage non supprimé", extra={"storage_key": key})

    transaction.on_commit(delete_objects)
    return count


def purge_dossier(d: KyuDossier, *, scope: str) -> None:
    """Suppression des pieces et des donnees d'identite ; la ligne reste (reference, statut, dates) pour les statistiques."""
    pieces = _purge_pieces(d)
    for field in PERSONAL_FIELDS_BLANK:
        setattr(d, field, "")
    for field in PERSONAL_FIELDS_NULL:
        setattr(d, field, None)
    d.data_purged_at = _now()
    d.save()
    d.alerts.update(details={}, explanation="(données supprimées)")
    write_audit_log(user_id=None, action="kyu.purge", resource_type="KyuDossier", resource_id=d.id, after={"scope": scope, "pieces": pieces})


def retention_purge(now=None) -> dict:
    now = now or _now()
    stats = {"videos": 0, "rejected": 0}
    video_days = params.get_param("CONSERVATION_VIDEO")
    if video_days is not None:
        qs = KyuDossier.objects.filter(
            Q(status=DossierStatus.VALIDATED) | Q(status=DossierStatus.REJECTED, is_fraud=False),
            decided_at__lt=now - timedelta(days=video_days),
            video_purged_at__isnull=True,
        )
        for d in qs:
            with transaction.atomic():
                n = _purge_pieces(d, kinds=[PieceKind.VIDEO])
                d.video_purged_at = now
                d.save(update_fields=["video_purged_at", "updated_at"])
                write_audit_log(
                    user_id=None, action="kyu.purge", resource_type="KyuDossier", resource_id=d.id, after={"scope": "VIDEO", "pieces": n}
                )
                stats["videos"] += 1
    reject_days = params.get_param("CONSERVATION_REJET")
    if reject_days is not None:
        limit = now - timedelta(days=reject_days)
        qs = KyuDossier.objects.filter(data_purged_at__isnull=True).filter(
            Q(status=DossierStatus.REJECTED, is_fraud=False, decided_at__lt=limit)
            | Q(status=DossierStatus.CLOSED, close_reason=CloseReason.COMPLEMENT_TIMEOUT, closed_at__lt=limit)
        )
        for d in qs:
            if hasattr(d, "appeal") and d.appeal.status == "PENDING":
                continue
            with transaction.atomic():
                purge_dossier(d, scope="REJECTED_NO_FRAUD" if d.status == DossierStatus.REJECTED else "CLOSED_NO_RESPONSE")
                stats["rejected"] += 1
    # CONSERVATION_LEGALE et CONSERVATION_FRAUDE « A definir » : aucune purge tant qu'elles sont vides.
    return stats
