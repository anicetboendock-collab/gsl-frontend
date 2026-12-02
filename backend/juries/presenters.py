"""
Mise en forme des reponses du module des jurys (cles snake_case, converties en camelCase au rendu).

Donnees personnelles : le responsable des jurys voit les coordonnees des membres et le detail des
notes ; un membre ne voit que les noms et colleges des autres membres, la liste des dossiers une fois
l'engagement de confidentialite signe, et le contenu d'un dossier une fois ses prealables remplis
(juries.access). Les notes des autres membres ne lui sont jamais montrees.
"""

from django.utils import timezone

from core.serialization import decimal_or_none, to_json_value
from juries import access, rules, services
from juries.models import (
    CertificationStatus,
    College,
    DecisionOutcome,
    JurySession,
    Member,
    Minutes,
    SessionDossier,
    SessionKind,
    SessionMode,
    SessionStatus,
)

T = to_json_value


def grid_json(grid) -> dict:
    return {
        "id": str(grid.id),
        "kind": grid.kind,
        "version": grid.version,
        "criteria": grid.criteria,
        "note": grid.note,
        "is_active": grid.is_active,
        "created_at": T(grid.created_at),
    }


def session_item(session: JurySession) -> dict:
    members = [m for m in session.members.all() if m.withdrawn_at is None]
    report = rules.check_composition(session.kind, members)
    return {
        "id": str(session.id),
        "reference": session.reference,
        "kind": session.kind,
        "kind_label": SessionKind(session.kind).label,
        "title": session.title,
        "scheduled_at": T(session.scheduled_at),
        "ends_at": T(session.ends_at),
        "mode": session.mode,
        "mode_label": SessionMode(session.mode).label,
        "place": session.place,
        "video_link": session.video_link,
        "status": session.status,
        "status_label": SessionStatus(session.status).label,
        "members_count": len(members),
        "dossiers_count": session.dossiers.count(),
        "composition_complete": report["complete"],
    }


def _decision_json(decision) -> dict | None:
    if decision is None:
        return None
    return {
        "id": str(decision.id),
        "outcome": decision.outcome,
        "outcome_label": DecisionOutcome(decision.outcome).label,
        "average": decimal_or_none(decision.average),
        "evaluations_count": decision.evaluations_count,
        "votes_for": decision.votes_for,
        "votes_against": decision.votes_against,
        "abstentions": decision.abstentions,
        "motivation": decision.motivation,
        "created_at": T(decision.created_at),
    }


def _decision_of(dossier: SessionDossier):
    return getattr(dossier, "decision", None) if hasattr(dossier, "decision") else None


def minutes_json(minutes: Minutes | None, session: JurySession, *, viewer_id=None) -> dict | None:
    if minutes is None:
        return None
    signatures = list(minutes.signatures.all())
    signed = {s.member_id: s for s in signatures}
    required = services.required_signers(session, minutes)
    return {
        "id": str(minutes.id),
        "number": minutes.number,
        "content_hash": minutes.content_hash,
        "content": minutes.content,
        "prepared_by": {"id": str(minutes.prepared_by_id), "full_name": minutes.prepared_by.full_name},
        "created_at": T(minutes.created_at),
        "signatures": [
            {"member_id": str(s.member_id), "signer_name": s.signer_name, "signed_hash": s.signed_hash, "signed_at": T(s.signed_at)}
            for s in signatures
        ],
        "required_signers": [{"member_id": str(m.id), "full_name": m.user.full_name, "signed": m.id in signed} for m in required],
        "complete": all(m.id in signed for m in required),
        "is_preparer": viewer_id is not None and str(minutes.prepared_by_id) == str(viewer_id),
    }


def certification_json(session: JurySession) -> dict | None:
    certification = getattr(session, "certification", None) if hasattr(session, "certification") else None
    if certification is None:
        return None
    final = certification.status in services.FINAL_CERTIFICATION
    return {
        "id": str(certification.id),
        "firm": certification.firm,
        "status": certification.status,
        "status_label": CertificationStatus(certification.status).label,
        "due_date": T(certification.due_date),
        "overdue": not final and certification.due_date < services.today(),
        "transmitted_at": T(certification.transmitted_at),
        "certified_at": T(certification.certified_at),
        "comment": certification.comment,
        "has_report": certification.report_document_id is not None,
        "events": [
            {
                "status": e.status,
                "status_label": CertificationStatus(e.status).label,
                "comment": e.comment,
                "actor": e.actor.full_name if e.actor_id else "Plateforme",
                "created_at": T(e.created_at),
            }
            for e in certification.events.select_related("actor")
        ],
    }


def _member_state(member: Member, dossiers) -> dict:
    convocation = access.latest_convocation(member)
    ack = getattr(convocation, "acknowledgement", None) if convocation and hasattr(convocation, "acknowledgement") else None
    declarations = list(member.conflict_declarations.all())
    covered = access.covered_dossier_ids(member, dossiers)
    confidentiality = getattr(member, "confidentiality", None) if hasattr(member, "confidentiality") else None
    return {
        "convocation": {
            "number": convocation.number,
            "sent_at": T(convocation.sent_at),
            "acknowledged_at": T(ack.acknowledged_at) if ack else None,
        }
        if convocation
        else None,
        "confidentiality_at": T(confidentiality.accepted_at) if confidentiality else None,
        "coi": {
            "complete": bool(dossiers) and all(d.id in covered for d in dossiers),
            "declared_at": T(max((d.declared_at for d in declarations), default=None)),
            "conflict_dossier_ids": sorted({str(d.dossier_id) for d in declarations if d.dossier_id and d.has_conflict}),
            "uncovered_dossier_ids": sorted(str(d.id) for d in dossiers if d.id not in covered),
        },
    }


def session_detail(session: JurySession) -> dict:
    """Vue du responsable des jurys : tout le dossier de la session."""
    members_all = list(session.members.select_related("user").order_by("withdrawn_at", "college", "created_at"))
    members = [m for m in members_all if m.withdrawn_at is None]
    dossiers = list(session.dossiers.select_related("follow_up", "application", "participant").order_by("order", "created_at"))
    minutes = Minutes.objects.select_related("prepared_by").filter(session=session).first()
    signed = {s.member_id: s for s in minutes.signatures.all()} if minutes else {}
    names = {m.id: m.user.full_name for m in members_all}
    data = session_item(session)
    member_rows = []
    for m in members_all:
        row = {
            "id": str(m.id),
            "user": {"id": str(m.user_id), "full_name": m.user.full_name, "email": m.user.email},
            "college": m.college,
            "college_label": College(m.college).label,
            "has_vote": m.has_vote,
            "organisation": m.organisation,
            "is_president": m.is_president,
            "withdrawn_at": T(m.withdrawn_at),
            "withdrawn_reason": m.withdrawn_reason,
            "signed_at": T(signed[m.id].signed_at) if m.id in signed else None,
        }
        row.update(_member_state(m, dossiers))
        member_rows.append(row)
    dossier_rows = []
    for d in dossiers:
        stats = services.dossier_stats(d, members)
        recusals = list(d.recusals.all())
        evaluations = []
        for e in d.evaluations.prefetch_related("scores"):
            evaluations.append(
                {
                    "member_id": str(e.member_id),
                    "member_name": names.get(e.member_id, ""),
                    "total": T(e.total),
                    "comment": e.comment,
                    "scores": [{"criterion": s.criterion, "value": s.value} for s in e.scores.all()],
                    "counted": e.member_id not in stats["recused_member_ids"] and any(m.id == e.member_id and m.has_vote for m in members),
                    "created_at": T(e.created_at),
                }
            )
        dossier_rows.append(
            {
                "id": str(d.id),
                "order": d.order,
                "title": d.title,
                "candidate_name": d.candidate_name,
                "summary": d.summary,
                "follow_up_id": T(d.follow_up_id),
                "application_id": T(d.application_id),
                "participant_id": T(d.participant_id),
                "has_document": d.document_id is not None,
                "recusals": [{"member_id": str(r.member_id), "member_name": names.get(r.member_id, ""), "reason": r.reason} for r in recusals],
                "evaluations": evaluations,
                "stats": {
                    "eligible_voters": stats["eligible_voters"],
                    "evaluations": stats["evaluations"],
                    "excluded_evaluations": stats["excluded_evaluations"],
                    "quorum": stats["quorum"],
                    "average": decimal_or_none(stats["average"]),
                },
                "decision": _decision_json(_decision_of(d)),
            }
        )
    composition = rules.check_composition(session.kind, members)
    data.update(
        {
            "notes": session.notes,
            "cancelled_reason": session.cancelled_reason,
            "published_at": T(session.published_at),
            "created_at": T(session.created_at),
            "grid": grid_json(session.grid),
            "outcomes": [{"value": o.value, "label": o.label} for o in rules.OUTCOMES[SessionKind(session.kind)]],
            "composition": composition,
            "members": member_rows,
            "dossiers": dossier_rows,
            "minutes": minutes_json(minutes, session),
            "certification": certification_json(session),
            "alerts": session_alerts(session, member_rows, dossier_rows, composition),
        }
    )
    return data


def session_alerts(session, member_rows, dossier_rows, composition) -> list[str]:
    if session.status == SessionStatus.ANNULEE:
        return []
    alerts = []
    active = [m for m in member_rows if not m["withdrawn_at"]]
    if not composition["complete"] and session.status in services.EDITABLE:
        alerts.append("Composition incomplète : " + " ; ".join(composition["issues"]) + ".")
    if session.status in services.DOSSIERS_OPEN and not dossier_rows:
        alerts.append("Aucun dossier inscrit.")
    if session.status in (SessionStatus.CONVOQUEE, SessionStatus.EN_EVALUATION):
        pending_ack = [m for m in active if m["convocation"] and not m["convocation"]["acknowledged_at"]]
        if pending_ack:
            alerts.append(f"{len(pending_ack)} accusé(s) de réception en attente.")
        pending_coi = [m for m in active if not m["coi"]["complete"]]
        if pending_coi:
            alerts.append(f"{len(pending_coi)} déclaration(s) de conflit d'intérêts manquante(s).")
    if session.status == SessionStatus.PV_EN_SIGNATURE:
        missing = [m for m in active if not m["signed_at"]]
        if missing:
            alerts.append("Procès-verbal en attente de signature.")
    certification = certification_json(session) if session.status in services.SIGNED else None
    if certification and certification["overdue"]:
        alerts.append("Certification des résultats en retard.")
    return alerts


def member_session_detail(session: JurySession, member: Member) -> dict:
    """Vue d'un membre : sa situation, la composition (noms et colleges), les dossiers selon ses prealables."""
    dossiers = list(session.dossiers.order_by("order", "created_at"))
    members = services.active_members(session)
    state = _member_state(member, dossiers)
    confidential_ok = state["confidentiality_at"] is not None
    covered = access.covered_dossier_ids(member, dossiers)
    recused = access.recused_dossier_ids(member)
    my_evaluations = {e.dossier_id: e for e in member.evaluations.prefetch_related("scores")}
    acknowledged = bool(state["convocation"] and state["convocation"]["acknowledged_at"])
    dossier_rows = []
    if confidential_ok:
        for d in dossiers:
            evaluation = my_evaluations.get(d.id)
            if d.id in recused:
                status = access.RECUSED
            elif d.id not in covered:
                status = access.COI_REQUIRED
            else:
                status = "OK"
            dossier_rows.append(
                {
                    "id": str(d.id),
                    "title": d.title,
                    "candidate_name": d.candidate_name,
                    "access": status,
                    "decided": hasattr(d, "decision"),
                    "my_evaluation": {
                        "total": T(evaluation.total),
                        "comment": evaluation.comment,
                        "scores": [{"criterion": s.criterion, "value": s.value} for s in evaluation.scores.all()],
                        "created_at": T(evaluation.created_at),
                    }
                    if evaluation
                    else None,
                }
            )
    minutes = Minutes.objects.select_related("prepared_by").filter(session=session).first()
    data = {
        "id": str(session.id),
        "reference": session.reference,
        "kind": session.kind,
        "kind_label": SessionKind(session.kind).label,
        "title": session.title,
        "scheduled_at": T(session.scheduled_at),
        "ends_at": T(session.ends_at),
        "mode": session.mode,
        "mode_label": SessionMode(session.mode).label,
        "place": session.place,
        "video_link": session.video_link if acknowledged else "",
        "status": session.status,
        "status_label": SessionStatus(session.status).label,
        "cancelled_reason": session.cancelled_reason,
        "me": {
            "member_id": str(member.id),
            "college": member.college,
            "college_label": College(member.college).label,
            "has_vote": member.has_vote,
            "is_president": member.is_president,
            **state,
        },
        "confidentiality_text": rules.CONFIDENTIALITY_TEXT,
        "confidentiality_version": rules.CONFIDENTIALITY_VERSION,
        "confidentiality_hash": rules.CONFIDENTIALITY_HASH,
        "composition": [
            {
                "full_name": m.user.full_name,
                "college": m.college,
                "college_label": College(m.college).label,
                "has_vote": m.has_vote,
                "is_president": m.is_president,
            }
            for m in members
        ],
        "dossiers_count": len(dossiers),
        "dossiers": dossier_rows,
        "grid": {"version": session.grid.version, "criteria": session.grid.criteria},
        "minutes": None,
    }
    if minutes is not None:
        mj = minutes_json(minutes, session, viewer_id=member.user_id)
        my_signature = next((s for s in mj["signatures"] if s["member_id"] == str(member.id)), None)
        data["minutes"] = {
            "number": mj["number"],
            "content_hash": mj["content_hash"],
            "content": mj["content"],
            "created_at": mj["created_at"],
            "signatures": [{"signer_name": s["signer_name"], "signed_at": s["signed_at"]} for s in mj["signatures"]],
            "my_signature_at": my_signature["signed_at"] if my_signature else None,
            "is_preparer": mj["is_preparer"],
            "can_sign": session.status == SessionStatus.PV_EN_SIGNATURE and not my_signature and not mj["is_preparer"],
            "complete": mj["complete"],
        }
    return data


def member_dossier_detail(dossier: SessionDossier, member: Member) -> dict:
    session = dossier.session
    extra = {}
    if dossier.follow_up_id:
        f = dossier.follow_up
        extra = {"guichet": f.guichet.name, "project_title": f.project_title, "technical_objective": f.technical_objective}
    elif dossier.application_id:
        a = dossier.application
        extra = {"guichet": a.guichet.name, "motivation": a.motivation or ""}
    evaluation = member.evaluations.filter(dossier=dossier).prefetch_related("scores").first()
    return {
        "id": str(dossier.id),
        "session_id": str(session.id),
        "session_title": session.title,
        "session_status": session.status,
        "title": dossier.title,
        "candidate_name": dossier.candidate_name,
        "summary": dossier.summary,
        "details": extra,
        "has_document": dossier.document_id is not None,
        "grid": {"version": session.grid.version, "criteria": session.grid.criteria},
        "can_score": session.status == SessionStatus.EN_EVALUATION
        and member.has_vote
        and evaluation is None
        and not hasattr(dossier, "decision"),
        "my_evaluation": {
            "total": T(evaluation.total),
            "comment": evaluation.comment,
            "scores": [{"criterion": s.criterion, "value": s.value} for s in evaluation.scores.all()],
            "created_at": T(evaluation.created_at),
        }
        if evaluation
        else None,
    }


def available_dossier_json(kind: str, obj) -> dict:
    if kind == SessionKind.JURY_SPECIAL:
        return {
            "id": str(obj.id),
            "type": "FOLLOW_UP",
            "title": obj.project_title,
            "candidate_name": obj.scholar.full_name,
            "guichet": obj.guichet.code,
        }
    return {
        "id": str(obj.id),
        "type": "APPLICATION",
        "title": obj.problem.title if obj.problem_id else "Candidature libre",
        "candidate_name": obj.user.full_name,
        "guichet": obj.guichet.code,
    }


def report_json(report) -> dict:
    return {
        "id": str(report.id),
        "title": report.title,
        "period_start": T(report.period_start),
        "period_end": T(report.period_end),
        "file_hash": report.file_hash,
        "data_hash": report.data_hash,
        "generated_by": report.generated_by.full_name,
        "created_at": T(report.created_at),
    }


def overview(sessions, *, now=None) -> dict:
    now = now or timezone.now()
    items = [session_item(s) for s in sessions]
    alerts = []
    for session in sessions:
        if session.status == SessionStatus.ANNULEE:
            continue
        for text in session_detail(session)["alerts"]:
            alerts.append({"session_id": str(session.id), "reference": session.reference, "title": session.title, "message": text})
    upcoming = [i for i, s in zip(items, sessions, strict=True) if s.scheduled_at >= now and s.status != SessionStatus.ANNULEE]
    counts = {status: sum(1 for s in sessions if s.status == status) for status in SessionStatus.values}
    return {"sessions": items, "upcoming": upcoming[:10], "alerts": alerts, "counts": counts}
