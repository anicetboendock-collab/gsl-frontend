"""
Mise en forme des parcours MPME pour le tableau de bord interne.

Donnees personnelles du dirigeant (nom, e-mail, telephone) : RETIREES de la reponse pour une
fonction en lecture seule (`pme-followup:read` sans `pme-followup:manage`). Les beneficiaires
effectifs de l'entite ne sont jamais exposes. Les identites des membres de l'equipe interne
(auteur d'une piece, d'une cloture, d'une decision) restent visibles : elles fondent la
separation des taches.
"""

from core.permissions import AuthContext
from core.serialization import to_json_value
from documents import official
from documents.models import OfficialDocumentKind
from pme_followup import access, services
from pme_followup.models import (
    ActionArea,
    ActionStatus,
    AlertKind,
    ClosableStep,
    ClosureOutcome,
    DossierStatus,
    ReferralStatus,
    Step,
    TrainingStatus,
)

FILE = "/api/v1/suivi-pme/documents/{id}/fichier"
CLASS_LABELS = {
    "A": "A : Exemplaire",
    "B": "B : Conformité conditionnelle",
    "C": "C : Risque élevé",
    "D": "D : Non conforme",
    "DISQUALIFIE": "Disqualifiée (verrou)",
}


def v(value):
    return to_json_value(value)


def _name(user) -> str | None:
    return user.full_name if user else None


def _file(document) -> dict | None:
    if document is None:
        return None
    return {
        "id": str(document.id),
        "file_name": document.original_name,
        "size_bytes": document.size_bytes,
        "href": FILE.format(id=document.id),
    }


def _step(code: str | None) -> dict | None:
    return {"code": code, "label": Step(code).label} if code else None


def _attestation(state: services.JourneyState) -> dict | None:
    doc = state.attestation
    if doc is None:
        return None
    return {
        "id": str(doc.id),
        "number": doc.number,
        "issued_at": v(doc.issued_at),
        "valid_until": v(doc.valid_until),
        "status": state.attestation_status,
        "status_label": official.STATUS_LABELS[state.attestation_status],
        "days_left": state.days_left,
    }


def alert_json(alert: dict) -> dict:
    return {
        "kind": alert["kind"],
        "label": AlertKind(alert["kind"]).label,
        "message": alert["message"],
        "due_date": v(alert["due_date"]),
    }


def _upgrade_counts(state: services.JourneyState) -> dict:
    plan = services._plan_of(state.journey)
    actions = list(plan.actions.all()) if plan else []
    return {
        "total": len(actions),
        "done": sum(1 for a in actions if a.status == ActionStatus.REALISEE),
        "remaining": sum(1 for a in actions if a.status in services.PENDING_ACTIONS),
        "overdue": len(state.overdue_actions),
    }


def journey_item(state: services.JourneyState) -> dict:
    j = state.journey
    entity = j.entity
    latest = state.latest
    return {
        "id": str(j.id),
        "entity": {"id": str(entity.id), "name": entity.name, "sector": entity.sector or None, "territory": entity.territory or None},
        "step": _step(state.step),
        "next_step": _step(state.next_step),
        "classification": latest.classification if latest else None,
        "classification_label": CLASS_LABELS.get(latest.classification) if latest else None,
        "score": v(latest.total_score) if latest and latest.total_score is not None else None,
        "diagnostics_count": len(state.diagnostics),
        "attestation": _attestation(state),
        "upgrade": _upgrade_counts(state),
        "alerts": [alert_json(a) for a in state.alerts()],
        "registered_at": v(j.registered_at),
        "last_activity_at": v(state.last_activity),
    }


def _piece(piece, auth: AuthContext) -> dict:
    return {
        "id": str(piece.id),
        "step": piece.step,
        "note": piece.note or None,
        "file": _file(piece.document),
        "deposited_by": _name(piece.deposited_by),
        "deposited_at": v(piece.created_at),
        "uploaded_by_pme": str(piece.document.owner_id) != str(piece.deposited_by_id),
        "mine": str(auth.user_id) == str(piece.document.owner_id),
    }


def _closure(closure) -> dict:
    return {
        "id": str(closure.id),
        "step": closure.step,
        "outcome": closure.outcome,
        "outcome_label": ClosureOutcome(closure.outcome).label,
        "motivation": closure.motivation,
        "validated_by": _name(closure.validated_by),
        "created_at": v(closure.created_at),
        "piece_ids": [str(p.id) for p in closure.pieces.all()],
    }


def _steps(state: services.JourneyState, pieces: list, closures: list, auth: AuthContext) -> list[dict]:
    rows = []
    for code in Step.values:
        done = state.completions.get(code)
        closable = code in ClosableStep.values
        row = {"code": code, "label": Step(code).label, "completed_at": v(done) if done else None, "closable": closable}
        if closable:
            mine = [p for p in pieces if p.step == code]
            row["pieces_count"] = len(mine)
            row["can_validate"] = not done and bool(mine) and auth.has(access.MANAGE) and not any(_piece(p, auth)["mine"] for p in mine)
            last = next((c for c in reversed(closures) if c.step == code), None)
            row["last_closure"] = _closure(last) if last else None
        rows.append(row)
    return rows


def _plan(state: services.JourneyState) -> dict | None:
    plan = services._plan_of(state.journey)
    if plan is None:
        return None
    return {
        "id": str(plan.id),
        "summary": plan.summary or None,
        "target_class": plan.target_class or None,
        "established_on": v(plan.established_on),
        "actions": [
            {
                "id": str(a.id),
                "order": a.order,
                "title": a.title,
                "area": a.area,
                "area_label": ActionArea(a.area).label,
                "due_date": v(a.due_date),
                "status": a.status,
                "status_label": ActionStatus(a.status).label,
                "done_on": v(a.done_on),
                "note": a.note or None,
                "proof": _file(a.proof_document),
                "is_late": a in state.overdue_actions,
            }
            for a in plan.actions.select_related("proof_document").order_by("order", "due_date")
        ],
    }


def dossier_json(dossier, auth: AuthContext, *, with_journey: bool = False) -> dict:
    decision = getattr(dossier, "decision", None) if dossier.status in (DossierStatus.ACCORDEE, DossierStatus.REFUSEE) else None
    pieces = list(dossier.pieces.select_related("document", "deposited_by"))
    involved = {str(dossier.prepared_by_id), str(dossier.submitted_by_id or "")}
    involved |= {str(p.deposited_by_id) for p in pieces} | {str(p.document.owner_id) for p in pieces}
    data = {
        "id": str(dossier.id),
        "status": dossier.status,
        "status_label": DossierStatus(dossier.status).label,
        "summary": dossier.summary or None,
        "classification": dossier.classification or None,
        "score": v(dossier.score) if dossier.score is not None else None,
        "is_renewal": bool(dossier.renewal_of_id),
        "prepared_by": _name(dossier.prepared_by),
        "created_at": v(dossier.created_at),
        "submitted_by": _name(dossier.submitted_by),
        "submitted_at": v(dossier.submitted_at),
        "decided_at": v(dossier.decided_at),
        "decision": (
            {
                "outcome": decision.outcome,
                "motivation": decision.motivation,
                "decided_by": _name(decision.decided_by),
                "created_at": v(decision.created_at),
            }
            if decision
            else None
        ),
        "valid_until": v(dossier.valid_until),
        "official_document_number": dossier.official_document.number if dossier.official_document_id else None,
        "pieces": [
            {
                "id": str(p.id),
                "note": p.note or None,
                "file": _file(p.document),
                "deposited_by": _name(p.deposited_by),
                "deposited_at": v(p.created_at),
            }
            for p in pieces
        ],
        "can_decide": dossier.status == DossierStatus.SOUMIS and auth.has(access.DECIDE) and str(auth.user_id) not in involved,
        "can_submit": dossier.status == DossierStatus.PREPARE and auth.has(access.MANAGE) and bool(pieces),
    }
    if with_journey:
        data["journey"] = {"id": str(dossier.journey_id), "entity_name": dossier.journey.entity_name}
    return data


def _documents(state: services.JourneyState) -> dict:
    from dashboards import catalog
    from dashboards.models import PieceSubmission

    owner_id = state.journey.entity.owner_id
    labels = {p.code: p.label for p in catalog.PIECES.get("pme", [])}
    latest = {}
    for sub in PieceSubmission.objects.filter(user_id=owner_id, profile="pme").select_related("document").order_by("-created_at"):
        latest.setdefault(sub.piece_code, sub)
    pme_pieces = [
        {
            "code": code,
            "label": labels.get(code, code),
            "status": sub.status,
            "file": _file(sub.document),
            "submitted_at": v(sub.created_at),
        }
        for code, sub in latest.items()
    ]
    from documents.models import OfficialDocument

    officials = OfficialDocument.objects.filter(holder_id=owner_id, kind__in=list(official.COMPANY_KINDS)).order_by("-issued_at")
    return {
        "pme_pieces": pme_pieces,
        "official": [
            {
                "id": str(d.id),
                "kind": d.kind,
                "label": OfficialDocumentKind(d.kind).label,
                "number": d.number,
                "issued_at": v(d.issued_at),
                "valid_until": v(d.valid_until),
                "status": official.status_of(d, state.day),
            }
            for d in officials
        ],
    }


def journey_detail(state: services.JourneyState, auth: AuthContext) -> dict:
    j = state.journey
    entity = j.entity
    data = journey_item(state)
    data["entity"].update({"rccm": entity.rccm or None, "nif": entity.nif or None, "arsp_number": entity.arsp_number or None})
    if access.sees_personal_data(auth):
        owner = entity.owner
        data["manager"] = {"full_name": owner.full_name, "email": owner.email, "phone": getattr(owner, "phone", None) or None}
    pieces = list(j.pieces.select_related("document", "deposited_by").order_by("created_at"))
    closures = list(j.closures.select_related("validated_by").prefetch_related("pieces").order_by("created_at"))
    data.update(
        {
            "diagnostics": [
                {
                    "id": str(e.id),
                    "period": e.period,
                    "score": v(e.total_score) if e.total_score is not None else None,
                    "classification": e.classification,
                    "classification_label": CLASS_LABELS.get(e.classification, e.classification),
                    "validated_at": v(e.validated_at),
                }
                for e in state.diagnostics
            ],
            "steps": _steps(state, pieces, closures, auth),
            "pieces": [_piece(p, auth) for p in pieces],
            "closures": [_closure(c) for c in closures],
            "plan": _plan(state),
            "trainings": [
                {
                    "id": str(t.id),
                    "title": t.title,
                    "provider": t.provider or None,
                    "start_date": v(t.start_date),
                    "end_date": v(t.end_date),
                    "hours": t.hours,
                    "status": t.status,
                    "status_label": TrainingStatus(t.status).label,
                    "certificate": _file(t.certificate_document),
                }
                for t in j.trainings.select_related("certificate_document").order_by("start_date")
            ],
            "annual_reviews": [
                {
                    "id": str(r.id),
                    "year": r.year,
                    "review_date": v(r.review_date),
                    "summary": r.summary,
                    "recommendations": r.recommendations or None,
                    "reviewed_by": _name(r.reviewed_by),
                }
                for r in j.annual_reviews.select_related("reviewed_by").order_by("year")
            ],
            "referrals": [
                {
                    "id": str(r.id),
                    "principal_name": r.principal_name,
                    "referred_on": v(r.referred_on),
                    "status": r.status,
                    "status_label": ReferralStatus(r.status).label,
                    "note": r.note or None,
                }
                for r in j.referrals.order_by("referred_on")
            ],
            "contracts": [
                {
                    "id": str(c.id),
                    "title": c.title,
                    "principal_name": c.principal_name,
                    "signed_on": v(c.signed_on),
                    "amount": v(c.amount) if c.amount is not None else None,
                    "currency": c.currency or None,
                    "proof": _file(c.proof_document),
                }
                for c in j.contracts.select_related("proof_document").order_by("signed_on")
            ],
            "jobs": [{"year": r.year, "jobs_count": r.jobs_count, "note": r.note or None} for r in j.jobs.order_by("year")],
            "attestation_dossiers": [
                dossier_json(d, auth)
                for d in j.attestation_dossiers.select_related("prepared_by", "submitted_by", "official_document", "decision__decided_by")
            ],
            "documents": _documents(state),
            "events": [
                {"id": str(e.id), "kind": e.kind, "summary": e.summary, "actor": _name(e.actor), "created_at": v(e.created_at)}
                for e in j.events.select_related("actor").order_by("-created_at")[:200]
            ],
            "viewer": {"can_manage": auth.has(access.MANAGE), "can_decide": auth.has(access.DECIDE)},
        }
    )
    return data
