"""
Revue humaine (section 8) : file, verrou, grille, decisions, contre-validation,
reaffectation, revocation, recours, tableau de bord SLA.

Regles d'acces (KYU-SEC-06) : le detail, les pieces et la video ne sont
accessibles qu'au verificateur qui detient le verrou du dossier et aux
superviseurs ; jamais a l'administrateur, au titulaire du dossier, ni a un
agent qui s'est declare en conflit d'interets (KYU-ACT-02).
"""

from datetime import timedelta
from statistics import median

from django.db import transaction
from django.db.models import Case, IntegerField, Q, Value, When
from django.utils import timezone

from accounts.models import UserRoleAssignment
from core.audit import write_audit_log
from core.enums import UniversityStatus
from core.errors import ConflictError, NotFoundError, ValidationError
from core.models import AuditLog
from kyu import errors, params
from kyu.agents import SUPERVISOR, Reviewer, approved_supervisor_ids
from kyu.enums import (
    FRAUD_REASONS,
    GRID_EXPECTATIONS,
    OPEN_REVIEW_STATUSES,
    AlertCode,
    AppealDecision,
    AppealStatus,
    CounterDecision,
    DossierStatus,
    GridPoint,
    GridVerdict,
    PieceKind,
    Proposal,
    ReviewDecision,
)
from kyu.exclusions import add_dossier_to_exclusions
from kyu.models import KyuAlert, KyuConflict, KyuDossier, KyuGridEntry, KyuPiece
from kyu.notify import notify_applicant
from kyu.services import apply_validation, set_status, sla_elapsed, sla_pause, sla_resume, sla_stop


def _now():
    return timezone.now()


def _lock_duration() -> timedelta:
    return timedelta(minutes=params.get_param("DUREE_VERROU"))


def assert_identity_unique(d: KyuDossier) -> None:
    """KYU-DON-02 : la meme identite ne peut etre validee deux fois sur la plateforme."""
    clash = (
        KyuDossier.objects.filter(
            status=DossierStatus.VALIDATED,
            superseded_at__isnull=True,
            id_number_norm=d.id_number_norm,
            birth_date=d.birth_date,
            birth_place_norm=d.birth_place_norm,
        )
        .exclude(user_id=d.user_id)
        .exists()
    )
    if clash:
        raise ConflictError("Cette identité (pièce, date et lieu de naissance) est déjà validée sur la plateforme (KYU-DON-02).")


# --- Verrous (KYU-REV-02, T4) ---------------------------------------------------------------------


def _release(d: KyuDossier, actor_id, reason: str) -> None:
    d.locked_by, d.locked_until = None, None
    set_status(d, DossierStatus.SUBMITTED, actor_id=actor_id, transition="T4", reason=reason)


def expire_locks(now=None) -> int:
    """T4 systeme : verrou expire sans action, le dossier revient dans la file."""
    now = now or _now()
    count = 0
    for dossier_id in KyuDossier.objects.filter(status=DossierStatus.IN_REVIEW, locked_until__lt=now).values_list("id", flat=True):
        with transaction.atomic():
            d = KyuDossier.objects.select_for_update().get(id=dossier_id)
            if d.status == DossierStatus.IN_REVIEW and d.locked_until and d.locked_until < now:
                holder = d.locked_by_id
                _release(d, None, "Verrou expiré")
                write_audit_log(
                    user_id=None,
                    action="kyu.lock_expired",
                    resource_type="KyuDossier",
                    resource_id=d.id,
                    after={"lockedBy": str(holder) if holder else None},
                )
                count += 1
    return count


def _extend_lock(d: KyuDossier) -> None:
    """Toute action du detenteur prolonge son verrou (le verrou n'expire que « sans action »)."""
    d.locked_until = _now() + _lock_duration()
    KyuDossier.objects.filter(id=d.id).update(locked_until=d.locked_until)


def _conflicted(d: KyuDossier, reviewer: Reviewer) -> bool:
    return KyuConflict.objects.filter(dossier=d, agent_id=reviewer.id).exists()


def _eligible(reviewer: Reviewer):
    qs = (
        KyuDossier.objects.filter(status=DossierStatus.SUBMITTED)
        .exclude(user_id=reviewer.id)
        .exclude(id__in=KyuConflict.objects.filter(agent_id=reviewer.id).values("dossier_id"))
        .exclude(excluded_reviewer_ids__contains=[str(reviewer.id)])
    )
    return qs


def _ordered(qs):
    # KYU-REV-01 / SLA-02 : dossiers en escalade en tete, puis echeance SLA la plus proche.
    return qs.annotate(
        escalated_rank=Case(When(escalated_at__isnull=False, then=Value(0)), default=Value(1), output_field=IntegerField())
    ).order_by("escalated_rank", "sla_deadline", "submitted_at")


def current_lock(reviewer: Reviewer) -> KyuDossier | None:
    return KyuDossier.objects.filter(status=DossierStatus.IN_REVIEW, locked_by_id=reviewer.id, locked_until__gte=_now()).first()


def take_next(reviewer: Reviewer) -> KyuDossier | None:
    """
    T3, KYU-REV-03 : le verificateur ne choisit pas ; il recoit le dossier suivant.
    Un superviseur recoit d'abord sa file propre (alertes exclusion, depassements SLA).
    """
    expire_locks()
    held = current_lock(reviewer)
    if held:
        return held
    now = _now()
    with transaction.atomic():
        base = _eligible(reviewer)
        candidates = []
        if reviewer.is_supervisor:
            candidates.append(
                base.filter(supervisor_queue=True).filter(Q(assigned_supervisor__isnull=True) | Q(assigned_supervisor_id=reviewer.id))
            )
        candidates.append(base.filter(supervisor_queue=False))
        d = None
        for qs in candidates:
            d = _ordered(qs).select_for_update(skip_locked=True, of=("self",)).first()
            if d:
                break
        if not d:
            return None
        _lock_to(d, reviewer.id, now, "T3", "Prise du dossier suivant de la file")
    return d


def _lock_to(d: KyuDossier, reviewer_id, now, transition: str, reason: str, actor_id=None) -> None:
    d.locked_by_id = reviewer_id
    d.locked_until = now + _lock_duration()
    d.review_round += 1
    set_status(
        d,
        DossierStatus.IN_REVIEW,
        actor_id=actor_id or reviewer_id,
        transition=transition,
        reason=reason,
        extra={"lockedBy": str(reviewer_id)},
    )
    write_audit_log(
        user_id=actor_id or reviewer_id,
        action="kyu.dossier_opened",
        resource_type="KyuDossier",
        resource_id=d.id,
        after={"lockedBy": str(reviewer_id), "lockedUntil": d.locked_until.isoformat(), "round": d.review_round},
    )


def _get(dossier_id, *, for_update: bool = False) -> KyuDossier:
    qs = KyuDossier.objects.select_for_update() if for_update else KyuDossier.objects
    try:
        d = qs.filter(id=dossier_id).first()
    except (ValueError, ValidationError):
        d = None
    except Exception:
        d = None
    if not d:
        raise NotFoundError("Dossier introuvable.")
    return d


def assert_can_view(d: KyuDossier, reviewer: Reviewer) -> None:
    if d.user_id == reviewer.id or _conflicted(d, reviewer):
        raise errors.access_denied()
    if d.status == DossierStatus.DRAFT:
        raise errors.access_denied("Un brouillon n'est pas consultable.")
    if reviewer.is_supervisor:
        return
    if not (d.status == DossierStatus.IN_REVIEW and d.locked_by_id == reviewer.id and d.locked_until and d.locked_until >= _now()):
        raise errors.lock_required()


def _assert_holder(d: KyuDossier, reviewer: Reviewer) -> None:
    if d.user_id == reviewer.id or _conflicted(d, reviewer):
        raise errors.access_denied()
    if d.status != DossierStatus.IN_REVIEW or d.locked_by_id != reviewer.id or not d.locked_until or d.locked_until < _now():
        raise errors.lock_required()


def get_for_reviewer(reviewer: Reviewer, dossier_id) -> KyuDossier:
    d = _get(dossier_id)
    assert_can_view(d, reviewer)
    if d.locked_by_id == reviewer.id:
        _extend_lock(d)
    write_audit_log(user_id=reviewer.id, action="kyu.dossier_viewed", resource_type="KyuDossier", resource_id=d.id)
    return d


def renew_lock(reviewer: Reviewer, dossier_id) -> KyuDossier:
    with transaction.atomic():
        d = _get(dossier_id, for_update=True)
        _assert_holder(d, reviewer)
        _extend_lock(d)
        write_audit_log(user_id=reviewer.id, action="kyu.lock_renewed", resource_type="KyuDossier", resource_id=d.id)
    return d


def release_lock(reviewer: Reviewer, dossier_id) -> None:
    with transaction.atomic():
        d = _get(dossier_id, for_update=True)
        _assert_holder(d, reviewer)
        _release(d, reviewer.id, "Dossier rendu à la file par le vérificateur")


def declare_conflict(reviewer: Reviewer, dossier_id, reason: str) -> None:
    """KYU-ACT-02 / T4 : le dossier revient dans la file et devient definitivement inaccessible a l'agent."""
    with transaction.atomic():
        d = _get(dossier_id, for_update=True)
        if d.user_id == reviewer.id:
            raise errors.access_denied()
        KyuConflict.objects.get_or_create(dossier=d, agent_id=reviewer.id, defaults={"reason": reason})
        write_audit_log(
            user_id=reviewer.id, action="kyu.conflict_declared", resource_type="KyuDossier", resource_id=d.id, after={"reason": reason}
        )
        if d.status == DossierStatus.IN_REVIEW and d.locked_by_id == reviewer.id:
            _release(d, reviewer.id, "Conflit d'intérêts déclaré (KYU-ACT-02)")


# --- Grille (KYU-REV-06) et alertes (G8) ------------------------------------------------------------


def set_grid_point(reviewer: Reviewer, dossier_id, point: str, verdict: str, comment: str) -> KyuGridEntry:
    if verdict == GridVerdict.NON_CONFORME and len((comment or "").strip()) < 5:
        raise ValidationError("Un point Non conforme exige un commentaire.")
    with transaction.atomic():
        d = _get(dossier_id, for_update=True)
        _assert_holder(d, reviewer)
        entry, _ = KyuGridEntry.objects.update_or_create(
            dossier=d,
            review_round=d.review_round,
            point=point,
            defaults={"verdict": verdict, "comment": (comment or "").strip(), "reviewer_id": reviewer.id},
        )
        _extend_lock(d)
        write_audit_log(
            user_id=reviewer.id,
            action="kyu.grid_point",
            resource_type="KyuDossier",
            resource_id=d.id,
            after={"round": d.review_round, "point": point, "verdict": verdict, "comment": entry.comment},
        )
    return entry


def review_alert(reviewer: Reviewer, dossier_id, alert_id, comment: str, dismissed: bool) -> KyuAlert:
    """G8 : chaque alerte examinee et commentee ; `dismissed` = jugee sans objet (« alerte levee »)."""
    if len((comment or "").strip()) < 5:
        raise ValidationError("Commentaire obligatoire pour chaque alerte examinée.")
    with transaction.atomic():
        d = _get(dossier_id, for_update=True)
        _assert_holder(d, reviewer)
        alert = d.alerts.filter(id=alert_id).first()
        if not alert:
            raise NotFoundError("Alerte introuvable.")
        alert.review_comment, alert.dismissed = comment.strip(), dismissed
        alert.reviewed_by_id, alert.reviewed_at = reviewer.id, _now()
        alert.save()
        _extend_lock(d)
        write_audit_log(
            user_id=reviewer.id,
            action="kyu.alert_reviewed",
            resource_type="KyuDossier",
            resource_id=d.id,
            after={"alertId": str(alert.id), "code": alert.code, "dismissed": dismissed, "comment": alert.review_comment},
        )
    return alert


def _grid(d: KyuDossier) -> dict[str, KyuGridEntry]:
    return {e.point: e for e in d.grid_entries.filter(review_round=d.review_round)}


def _assert_grid_complete(d: KyuDossier) -> dict[str, KyuGridEntry]:
    grid = _grid(d)
    missing = [p.value for p in GridPoint if p.value not in grid]
    if missing:
        raise errors.grid_incomplete(missing)
    unreviewed = [str(a.id) for a in d.alerts.all() if not a.reviewed_at]
    if unreviewed:
        raise errors.alerts_unreviewed(unreviewed)
    return grid


# --- Decisions du verificateur (T5, T8, T9) -------------------------------------------------------------


def decide(reviewer: Reviewer, dossier_id, data: dict) -> KyuDossier:
    decision = data["decision"]
    now = _now()
    with transaction.atomic():
        d = _get(dossier_id, for_update=True)
        _assert_holder(d, reviewer)
        if decision == ReviewDecision.REQUEST_COMPLEMENT:
            _request_complement(d, reviewer, data, now)
            return d
        grid = _assert_grid_complete(d)
        if decision == ReviewDecision.VALIDATE:
            _validate_or_propose(d, reviewer, grid, now)
        else:
            _propose_rejection(d, reviewer, grid, data, now)
    return d


def _request_complement(d: KyuDossier, reviewer: Reviewer, data: dict, now) -> None:
    pieces = sorted(set(data.get("pieces") or []))
    if not pieces:
        raise ValidationError("Une demande de complément doit lister les pièces attendues (KYU-REV-08).")
    if d.complement_count >= params.get_param("MAX_COMPLEMENTS"):
        raise errors.transition_forbidden(f"Nombre maximal de demandes de complément atteint ({params.get_param('MAX_COMPLEMENTS')}).")
    d.complement_count += 1
    d.complement_pieces = pieces
    d.complement_requested_at = now
    d.complement_deadline = now + timedelta(days=params.get_param("DELAI_COMPLEMENT"))
    d.complement_mid_reminder_at = d.complement_eve_reminder_at = None
    d.complement_history = [
        *d.complement_history,
        {
            "requested_at": now.isoformat(),
            "requested_by": str(reviewer.id),
            "pieces": pieces,
            "deadline": d.complement_deadline.isoformat(),
            "comment": (data.get("comment") or "").strip(),
            "responded_at": None,
        },
    ]
    sla_pause(d, now)  # KYU-SLA-01 : chronometre suspendu pendant l'attente
    d.locked_by, d.locked_until = None, None
    set_status(
        d,
        DossierStatus.COMPLEMENT_REQUESTED,
        actor_id=reviewer.id,
        transition="T5",
        reason="Demande de complément",
        extra={"pieces": pieces, "deadline": d.complement_deadline.isoformat()},
    )
    notify_applicant(d, "complement")


def _validate_or_propose(d: KyuDossier, reviewer: Reviewer, grid: dict, now) -> None:
    non_conform = [p for p, e in grid.items() if e.verdict != GridVerdict.CONFORME]
    if non_conform:
        raise errors.transition_forbidden(f"Validation impossible : points non conformes {', '.join(sorted(non_conform))}.")
    alerts = list(d.alerts.all())
    if any(not a.dismissed for a in alerts):
        raise errors.transition_forbidden("Validation impossible : une alerte n'a pas été levée (jugée sans objet).")
    if not d.university_id or d.university.status != UniversityStatus.VERIFIED:
        raise errors.transition_forbidden("Validation impossible : l'établissement n'est pas vérifié (section 9).")
    assert_identity_unique(d)
    d.instructor_id = reviewer.id
    if not alerts and not reviewer.is_supervisor:
        apply_validation(d, reviewer.id, "T8", now)
        return
    # T9 : validation avec alerte levee, ou instruite par un superviseur (qui ne valide jamais seul).
    d.proposal = Proposal.VALIDATE_WITH_ALERT if alerts else Proposal.VALIDATE_BY_SUPERVISOR
    _to_counter_validation(d, reviewer, now)


def _propose_rejection(d: KyuDossier, reviewer: Reviewer, grid: dict, data: dict, now) -> None:
    if not any(e.verdict == GridVerdict.NON_CONFORME for e in grid.values()):
        raise errors.transition_forbidden("Un rejet exige au moins un point non conforme.")
    reason = data.get("reason_code")
    comment = (data.get("comment") or "").strip()
    if not reason or len(comment) < 10:
        raise ValidationError("Un rejet exige un motif codé et un commentaire (KYU-REV-07).")
    d.instructor_id = reviewer.id
    d.proposal = Proposal.REJECT
    d.reject_reason, d.reject_comment = reason, comment
    d.is_fraud = bool(data.get("is_fraud")) or reason in FRAUD_REASONS
    _to_counter_validation(d, reviewer, now)


def _to_counter_validation(d: KyuDossier, reviewer: Reviewer, now) -> None:
    d.proposed_at = now
    d.locked_by, d.locked_until = None, None
    set_status(
        d,
        DossierStatus.PENDING_COUNTER_VALIDATION,
        actor_id=reviewer.id,
        transition="T9",
        reason=Proposal(d.proposal).label,
        extra={"proposal": d.proposal, "rejectReason": d.reject_reason or None, "isFraud": d.is_fraud},
    )


# --- Universite (KYU-UNI-03/04) ----------------------------------------------------------------------


def decide_university(reviewer: Reviewer, dossier_id, data: dict):
    from guichets.models import University

    with transaction.atomic():
        d = _get(dossier_id, for_update=True)
        _assert_holder(d, reviewer)
        university = University.objects.select_for_update().get(id=d.university_id) if d.university_id else None
        if not university or university.status != UniversityStatus.PENDING:
            raise errors.transition_forbidden("Aucune fiche université à vérifier sur ce dossier.")
        confirm = data["decision"] == "CONFIRM"
        before = university.status
        university.status = UniversityStatus.VERIFIED if confirm else UniversityStatus.REJECTED
        university.verified_by_id, university.verified_at = reviewer.id, _now()
        university.verification_source = data["source"].strip()
        if confirm and data.get("registrar_contacts"):
            university.registrar_contacts = [dict(c) for c in data["registrar_contacts"]]
        university.save()
        if not confirm:
            # KYU-UNI-04 : une fiche infirmee entraine le rejet du dossier (propose puis contre-valide).
            KyuGridEntry.objects.update_or_create(
                dossier=d,
                review_round=d.review_round,
                point=GridPoint.G7,
                defaults={
                    "verdict": GridVerdict.NON_CONFORME,
                    "comment": f"Fiche université infirmée : {university.verification_source}",
                    "reviewer_id": reviewer.id,
                },
            )
        _extend_lock(d)
        write_audit_log(
            user_id=reviewer.id,
            action="kyu.university_verified" if confirm else "kyu.university_rejected",
            resource_type="University",
            resource_id=university.id,
            before={"status": before},
            after={"status": university.status, "source": university.verification_source, "dossierId": str(d.id)},
        )
    return university


# --- Contre-validation (T10, T11, T12) -------------------------------------------------------------------


def counter_validate(reviewer: Reviewer, dossier_id, decision: str, comment: str) -> KyuDossier:
    now = _now()
    with transaction.atomic():
        d = _get(dossier_id, for_update=True)
        if d.status != DossierStatus.PENDING_COUNTER_VALIDATION:
            raise errors.transition_forbidden("Ce dossier n'attend pas de contre-validation.")
        if d.user_id == reviewer.id or _conflicted(d, reviewer):
            raise errors.access_denied()
        if d.instructor_id == reviewer.id:
            raise errors.same_agent()  # KYU-ACT-01
        if decision == CounterDecision.RETURN:
            if len((comment or "").strip()) < 10:
                raise ValidationError("Le renvoi pour nouvel examen exige un commentaire.")
            d.returned_comment = comment.strip()
            d.proposal, d.reject_reason, d.reject_comment, d.is_fraud = "", "", "", False
            _lock_to(d, d.instructor_id, now, "T12", "Renvoi pour nouvel examen", actor_id=reviewer.id)
            write_audit_log(
                user_id=reviewer.id,
                action="kyu.counter_validation",
                resource_type="KyuDossier",
                resource_id=d.id,
                after={"decision": decision, "comment": d.returned_comment},
            )
            return d
        write_audit_log(
            user_id=reviewer.id,
            action="kyu.counter_validation",
            resource_type="KyuDossier",
            resource_id=d.id,
            after={"decision": decision, "proposal": d.proposal, "comment": (comment or "").strip()},
        )
        if d.proposal == Proposal.REJECT:
            _apply_rejection(d, reviewer, now)
        else:
            if not d.university_id or d.university.status != UniversityStatus.VERIFIED:
                raise errors.transition_forbidden("Validation impossible : l'établissement n'est pas vérifié.")
            apply_validation(d, reviewer.id, "T10", now)
    return d


def _apply_rejection(d: KyuDossier, reviewer: Reviewer, now) -> None:
    sla_stop(d, now)
    d.decided_at, d.decided_by_id = now, reviewer.id
    d.resubmission_allowed_at = None if d.is_fraud else now + timedelta(days=params.get_param("DELAI_RESOUMISSION"))
    set_status(
        d,
        DossierStatus.REJECTED,
        actor_id=reviewer.id,
        transition="T11",
        reason=d.reject_reason,
        extra={"isFraud": d.is_fraud, "comment": d.reject_comment},
    )
    if d.is_fraud:
        add_dossier_to_exclusions(d, reviewer.id, f"Rejet pour fraude ({d.reject_reason})")
    notify_applicant(d, "rejected")


# --- Superviseur : reaffectation, revocation, recours --------------------------------------------------


def _approved_agent(user_id) -> bool:
    return UserRoleAssignment.objects.filter(user_id=user_id, role__in=("KYU_VERIFIER", SUPERVISOR), kyu_approval__isnull=False).exists()


def _assert_assignable(d: KyuDossier, target_id, *, supervisors_only: bool) -> None:
    if not _approved_agent(target_id):
        raise ValidationError("L'agent cible n'est pas un vérificateur ou superviseur approuvé.")
    if supervisors_only and target_id not in [str(x) for x in approved_supervisor_ids()]:
        raise ValidationError("Ce dossier relève de la file du superviseur : réaffectation à un superviseur uniquement.")
    if str(d.user_id) == str(target_id) or KyuConflict.objects.filter(dossier=d, agent_id=target_id).exists():
        raise errors.access_denied("Cet agent ne peut pas traiter ce dossier (conflit d'intérêts ou titulaire).")
    if str(target_id) in d.excluded_reviewer_ids:
        raise errors.access_denied("Cet agent a déjà instruit ou tranché ce dossier.")


def reassign(reviewer: Reviewer, dossier_id, target_id) -> KyuDossier:
    """KYU-REV-03 : seul le superviseur reaffecte un dossier a un agent nomme."""
    now = _now()
    with transaction.atomic():
        d = _get(dossier_id, for_update=True)
        if d.status not in (DossierStatus.SUBMITTED, DossierStatus.IN_REVIEW):
            raise errors.transition_forbidden("Seul un dossier soumis ou en revue peut être réaffecté.")
        _assert_assignable(d, str(target_id), supervisors_only=d.supervisor_queue)
        previous = d.locked_by_id
        if d.status == DossierStatus.IN_REVIEW:
            _release(d, reviewer.id, "Réaffectation par le superviseur")
        _lock_to(d, target_id, now, "T3", "Réaffectation par le superviseur", actor_id=reviewer.id)
        write_audit_log(
            user_id=reviewer.id,
            action="kyu.reassigned",
            resource_type="KyuDossier",
            resource_id=d.id,
            after={"from": str(previous) if previous else None, "to": str(target_id)},
        )
    return d


def revoke(reviewer: Reviewer, dossier_id, reason_code: str, comment: str) -> KyuDossier:
    """T13 : fraude decouverte apres validation ; sessions fermees immediatement (KYU-ETA-02)."""
    from accounts.models import RefreshToken, User

    if len((comment or "").strip()) < 10:
        raise ValidationError("La révocation exige un motif tracé.")
    now = _now()
    with transaction.atomic():
        d = _get(dossier_id, for_update=True)
        if d.status != DossierStatus.VALIDATED:
            raise errors.transition_forbidden("Seul un dossier validé peut être révoqué.")
        if d.user_id == reviewer.id or _conflicted(d, reviewer):
            raise errors.access_denied()
        d.revoked_at, d.revoked_by_id, d.revoke_reason = now, reviewer.id, f"{reason_code} : {comment.strip()}"
        d.is_fraud = True
        set_status(d, DossierStatus.REVOKED, actor_id=reviewer.id, transition="T13", reason=reason_code, extra={"comment": comment.strip()})
        add_dossier_to_exclusions(d, reviewer.id, f"Révocation après validation ({reason_code})")
        User.objects.filter(id=d.user_id).update(status="DISABLED", disabled_at=now)
        RefreshToken.objects.filter(user_id=d.user_id, revoked_at__isnull=True).update(revoked_at=now)
        write_audit_log(user_id=reviewer.id, action="kyu.sessions_closed", resource_type="User", resource_id=d.user_id)
    return d


def decide_appeal(reviewer: Reviewer, dossier_id, decision: str, comment: str, target_id=None) -> KyuDossier:
    """
    Recours (ajout) : maintenu, ou rouvert (Rejete -> En revue, transition T14 ajoutee) et confie a un
    agent different de l'instructeur et du contre-validateur. Le demandeur ne voit jamais le motif interne.
    """
    if len((comment or "").strip()) < 10:
        raise ValidationError("La décision sur un recours exige un commentaire.")
    now = _now()
    with transaction.atomic():
        d = _get(dossier_id, for_update=True)
        appeal = getattr(d, "appeal", None)
        if d.status != DossierStatus.REJECTED or not appeal or appeal.status != AppealStatus.PENDING:
            raise errors.transition_forbidden("Aucun recours en attente sur ce dossier.")
        if reviewer.id in (d.instructor_id, d.decided_by_id) or d.user_id == reviewer.id or _conflicted(d, reviewer):
            raise errors.same_agent()
        appeal.decided_by_id, appeal.decided_at, appeal.decision_comment = reviewer.id, now, comment.strip()
        if decision == AppealDecision.MAINTAIN:
            appeal.status = AppealStatus.MAINTAINED
            appeal.save()
            write_audit_log(
                user_id=reviewer.id,
                action="kyu.appeal_decided",
                resource_type="KyuDossier",
                resource_id=d.id,
                after={"decision": decision, "comment": appeal.decision_comment},
            )
            notify_applicant(d, "appeal_decided", reopened=False)
            return d
        if not target_id:
            raise ValidationError("Rouvrir un dossier exige de désigner l'agent qui le reprend.")
        d.excluded_reviewer_ids = sorted({*d.excluded_reviewer_ids, *(str(x) for x in (d.instructor_id, d.decided_by_id) if x)})
        _assert_assignable(d, str(target_id), supervisors_only=False)
        appeal.status = AppealStatus.REOPENED
        appeal.save()
        d.decided_at = d.decided_by = d.resubmission_allowed_at = None
        d.proposal, d.reject_reason, d.reject_comment, d.is_fraud = "", "", "", False
        d.sla_elapsed_at_decision = None
        sla_resume(d, now)
        d.locked_by_id, d.locked_until = target_id, now + _lock_duration()
        d.review_round += 1
        set_status(
            d, DossierStatus.IN_REVIEW, actor_id=reviewer.id, transition="T14", reason="Recours : dossier rouvert", extra={"to": str(target_id)}
        )
        write_audit_log(
            user_id=reviewer.id,
            action="kyu.appeal_decided",
            resource_type="KyuDossier",
            resource_id=d.id,
            after={"decision": decision, "comment": appeal.decision_comment, "assignedTo": str(target_id)},
        )
        notify_applicant(d, "appeal_decided", reopened=True)
    return d


# --- Files et tableau de bord ----------------------------------------------------------------------------


def _brief(d: KyuDossier, now) -> dict:
    return {
        "id": str(d.id),
        "reference": d.reference,
        "status": d.status,
        "submitted_at": d.submitted_at,
        "sla_deadline": d.sla_deadline,
        "sla_elapsed_hours": round(sla_elapsed(d, now) / 3600, 1),
        "escalated": bool(d.escalated_at),
        "sla_breached": bool(d.sla_breached_at),
        "supervisor_queue": d.supervisor_queue,
        "locked_by": {"id": str(d.locked_by_id), "full_name": d.locked_by.full_name} if d.locked_by_id else None,
        "locked_until": d.locked_until,
        "assigned_supervisor_id": str(d.assigned_supervisor_id) if d.assigned_supervisor_id else None,
        "alert_codes": sorted({a.code for a in d.alerts.all()}),
        "proposal": d.proposal or None,
        "instructor_id": str(d.instructor_id) if d.instructor_id else None,
    }


def queue_overview(reviewer: Reviewer) -> dict:
    """KYU-REV-03 : le verificateur voit des compteurs, jamais une liste ou il pourrait choisir."""
    expire_locks()
    eligible = _eligible(reviewer)
    held = current_lock(reviewer)
    return {
        "waiting": eligible.filter(supervisor_queue=False).count(),
        "escalated": eligible.filter(supervisor_queue=False, escalated_at__isnull=False).count(),
        "supervisor_queue": eligible.filter(supervisor_queue=True).count() if reviewer.is_supervisor else None,
        "current_dossier_id": str(held.id) if held else None,
        "current_locked_until": held.locked_until if held else None,
    }


def supervision_overview(reviewer: Reviewer) -> dict:
    now = _now()
    base = KyuDossier.objects.select_related("locked_by").prefetch_related("alerts").exclude(user_id=reviewer.id)
    base = base.exclude(id__in=KyuConflict.objects.filter(agent_id=reviewer.id).values("dossier_id"))
    from kyu.models import KyuAppeal

    appeals = KyuAppeal.objects.filter(status=AppealStatus.PENDING).select_related("dossier").exclude(dossier__user_id=reviewer.id)
    return {
        "counter_validation": [_brief(d, now) for d in base.filter(status=DossierStatus.PENDING_COUNTER_VALIDATION).order_by("proposed_at")],
        "supervisor_queue": [_brief(d, now) for d in _ordered(base.filter(status__in=OPEN_REVIEW_STATUSES, supervisor_queue=True))],
        "escalated": [_brief(d, now) for d in _ordered(base.filter(status__in=OPEN_REVIEW_STATUSES, escalated_at__isnull=False))],
        "in_review": [_brief(d, now) for d in base.filter(status=DossierStatus.IN_REVIEW).order_by("locked_until")],
        "appeals": [
            {
                "dossier_id": str(a.dossier_id),
                "reference": a.dossier.reference,
                "filed_at": a.filed_at,
                "can_decide": reviewer.id not in (a.dossier.instructor_id, a.dossier.decided_by_id),
            }
            for a in appeals.order_by("filed_at")
        ],
    }


def dashboard(days: int = 30) -> dict:
    """KYU-SLA-04 : file, delai median, part traitee dans le SLA, depassements (aucune donnee personnelle)."""
    now = _now()
    sla = params.get_param("SLA_DECISION") * 3600
    open_qs = KyuDossier.objects.filter(status__in=OPEN_REVIEW_STATUSES).prefetch_related("alerts").select_related("locked_by")
    decided = list(
        KyuDossier.objects.filter(decided_at__gte=now - timedelta(days=days), sla_elapsed_at_decision__isnull=False).values_list(
            "sla_elapsed_at_decision", flat=True
        )
    )
    overdue = [d for d in open_qs if sla_elapsed(d, now) > sla]
    by_status = {s: open_qs.filter(status=s).count() for s in OPEN_REVIEW_STATUSES}
    return {
        "window_days": days,
        "queue_size": sum(by_status.values()),
        "by_status": by_status,
        "complement_pending": KyuDossier.objects.filter(status=DossierStatus.COMPLEMENT_REQUESTED).count(),
        "escalated": open_qs.filter(escalated_at__isnull=False).count(),
        "decided": len(decided),
        "median_delay_hours": round(median(decided) / 3600, 1) if decided else None,
        "within_sla_ratio": round(sum(1 for x in decided if x <= sla) / len(decided), 3) if decided else None,
        "sla_hours": params.get_param("SLA_DECISION"),
        "overdue": [_brief(d, now) for d in sorted(overdue, key=lambda x: -sla_elapsed(x, now))],
    }


# --- Detail pour le verificateur ----------------------------------------------------------------------------


def _person(user) -> dict | None:
    return {"id": str(user.id), "full_name": user.full_name} if user else None


def _division(div) -> dict | None:
    return {"id": str(div.id), "name": div.name, "level": div.level} if div else None


def reviewer_view(d: KyuDossier, reviewer: Reviewer) -> dict:
    from core.serialization import model_dict
    from kyu.universities import similar_fiches
    from kyu.validation import nationality_label

    now = _now()
    level = params.terminal_level(d.level)
    grid = _grid(d)
    university = None
    if d.university_id:
        u = d.university
        university = {
            **model_dict(u, exclude=("normalized_name",)),
            "applicant_supplied": u.proposed_by_id == d.user_id,
            "warning": (
                "Fiche saisie par le demandeur : ne jamais utiliser ces coordonnées pour confirmer l'établissement ou ses documents."
                if u.proposed_by_id == d.user_id
                else None
            ),
            "similar": similar_fiches(u),
        }
    alerts = sorted(d.alerts.select_related("reviewed_by"), key=lambda a: (a.code != AlertCode.EXCLUSION, a.created_at))
    appeal = getattr(d, "appeal", None)
    events = AuditLog.objects.filter(resource_type="KyuDossier", resource_id=str(d.id), action="kyu.transition").select_related("user")
    return {
        "id": str(d.id),
        "reference": d.reference,
        "status": d.status,
        "review_round": d.review_round,
        "you_hold_lock": d.locked_by_id == reviewer.id,
        "lock": {"locked_by": _person(d.locked_by), "locked_until": d.locked_until},
        "instructor": _person(d.instructor),
        "sla": {
            "submitted_at": d.submitted_at,
            "elapsed_seconds": sla_elapsed(d, now),
            "deadline": d.sla_deadline,
            "paused": d.sla_running_since is None,
            "escalated_at": d.escalated_at,
            "breached_at": d.sla_breached_at,
            "assigned_supervisor": _person(d.assigned_supervisor),
            "supervisor_queue": d.supervisor_queue,
        },
        "alerts": [
            {
                "id": str(a.id),
                "code": a.code,
                "label": AlertCode(a.code).label,
                "control": a.control,
                "explanation": a.explanation,
                "details": a.details,
                "created_at": a.created_at,
                "review": {
                    "comment": a.review_comment,
                    "dismissed": a.dismissed,
                    "reviewer": _person(a.reviewed_by),
                    "reviewed_at": a.reviewed_at,
                }
                if a.reviewed_at
                else None,
            }
            for a in alerts
        ],
        "identity": {
            "last_name": d.last_name,
            "last_name_norm": d.last_name_norm,
            "post_name": d.post_name,
            "post_name_norm": d.post_name_norm,
            "first_names": d.first_names,
            "first_names_norm": d.first_names_norm,
            "sex": d.sex,
            "birth_date": d.birth_date,
            "birth_place": d.birth_place,
            "nationality": d.nationality,
            "nationality_label": nationality_label(d.nationality),
        },
        "location": {
            "province": _division(d.province),
            "city": _division(d.city),
            "commune": _division(d.commune),
            "commune_text": d.commune_text,
            "address": d.address,
        },
        "contact": {"email": d.email, "phone": d.phone, "phone_verified_at": d.phone_verified_at},
        "id_document": {
            "type": d.id_type,
            "type_label": (params.id_type(d.id_type) or {}).get("label"),
            "number": d.id_number,
            "number_norm": d.id_number_norm,
            "issue_date": d.id_issue_date,
            "expiry_date": d.id_expiry_date,
            "issuing_authority": d.id_issuing_authority,
            "issue_place": d.id_issue_place,
        },
        "academic": {
            "university": university,
            "faculty": d.faculty,
            "department": d.department,
            "level": d.level,
            "level_label": level["label"] if level else None,
            "transcripts_required": level["transcripts"] if level else None,
            "student_number": d.student_number,
            "academic_year": d.academic_year,
        },
        "pieces": [_piece_view(p) for p in d.pieces.filter(is_current=True, quarantined=False).order_by("kind", "slot")],
        "grid": [
            {
                "point": p.value,
                "label": p.label,
                "expected": GRID_EXPECTATIONS[p],
                "verdict": grid[p.value].verdict if p.value in grid else None,
                "comment": grid[p.value].comment if p.value in grid else "",
                "reviewer": _person(grid[p.value].reviewer) if p.value in grid else None,
                "updated_at": grid[p.value].updated_at if p.value in grid else None,
            }
            for p in GridPoint
        ],
        "proposal": {
            "proposal": d.proposal,
            "reject_reason": d.reject_reason or None,
            "reject_comment": d.reject_comment,
            "is_fraud": d.is_fraud,
            "proposed_at": d.proposed_at,
        }
        if d.proposal
        else None,
        "returned_comment": d.returned_comment or None,
        "complements": d.complement_history,
        "complement_count": d.complement_count,
        "declaration": {
            "version": d.declaration_version,
            "signed_at": d.declaration_signed_at,
            "hash": d.declaration_hash,
            "ip": d.declaration_ip,
        },
        "decision": {
            "decided_at": d.decided_at,
            "decided_by": _person(d.decided_by),
            "revoked_at": d.revoked_at,
            "revoke_reason": d.revoke_reason or None,
        },
        "appeal": {
            "text": appeal.text,
            "filed_at": appeal.filed_at,
            "status": appeal.status,
            "decided_by": _person(appeal.decided_by),
            "decided_at": appeal.decided_at,
            "decision_comment": appeal.decision_comment,
        }
        if appeal
        else None,
        "previous_dossier_id": str(d.previous_dossier_id) if d.previous_dossier_id else None,
        "history": [
            {
                "at": e.created_at,
                "actor": _person(e.user) if e.user_id else None,
                "from": (e.before_json or {}).get("status"),
                "to": (e.after_json or {}).get("status"),
                "transition": (e.after_json or {}).get("transition"),
                "reason": (e.after_json or {}).get("reason"),
            }
            for e in events.order_by("sequence")
        ],
    }


def _piece_view(p: KyuPiece) -> dict:
    return {
        "id": str(p.id),
        "kind": p.kind,
        "label": PieceKind(p.kind).label,
        "slot": p.slot,
        "academic_year": p.academic_year or None,
        "mime_type": p.mime_type,
        "size_bytes": p.size_bytes,
        "sha256_received": p.sha256_received,
        "sha256_stored": p.sha256_stored,
        "uploaded_at": p.uploaded_at,
        "scan_status": p.scan_status,
        "metadata": p.metadata,
        "retouch_flags": p.retouch_flags,
        "width": p.width,
        "height": p.height,
        "page_count": p.page_count,
        "phash": format(p.phash & ((1 << 64) - 1), "016x") if p.phash is not None else None,
        "gesture": p.gesture or None,
        "gesture_label": p.gesture_label or None,
        "challenge_issued_at": p.challenge.issued_at if p.challenge_id and p.challenge else None,
        "purged": bool(p.purged_at),
    }


def piece_for_reviewer(reviewer: Reviewer, dossier_id, piece_id) -> tuple[KyuDossier, KyuPiece]:
    d = _get(dossier_id)
    assert_can_view(d, reviewer)
    piece = d.pieces.filter(id=piece_id, quarantined=False).first()
    if not piece:
        raise NotFoundError("Pièce introuvable.")
    if piece.purged_at or not piece.storage_key:
        raise errors.transition_forbidden("Pièce supprimée au titre de la durée de conservation.")
    if d.locked_by_id == reviewer.id:
        _extend_lock(d)
    return d, piece


def audit_piece_view(reviewer: Reviewer, d: KyuDossier, piece: KyuPiece, page: int | None) -> None:
    """KYU-SEC-08 : chaque consultation tracee, avec le nom du verificateur."""
    write_audit_log(
        user_id=reviewer.id,
        action="kyu.piece_viewed",
        resource_type="KyuDossier",
        resource_id=d.id,
        after={"pieceId": str(piece.id), "kind": piece.kind, "page": page, "viewer": reviewer.user.full_name},
    )
