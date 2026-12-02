"""
Mise en forme des dossiers de suivi selon l'appelant.

Les montants (bourse, tranches, versements) sont RETIRES de la reponse, pas seulement masques,
pour l'encadreur, le centre et un tuteur qui n'est pas l'entreprise financeuse (sauf decision du
Programme). Le boursier ne voit les avis qu'apres la decision du Programme sur la version
concernee. L'identite d'une entreprise ayant publie un verrou anonyme suit problems.anonymity.
"""

from decimal import Decimal

from django.db.models import Sum

from core.permissions import AuthContext
from core.serialization import to_json_value
from followup import access, outcomes, rules, services
from followup.models import (
    DecisionOutcome,
    Deliverable,
    DeliverableStatus,
    DeliverableType,
    FollowUp,
    FollowUpStatus,
    FunderKind,
    MessageKind,
    OpinionRole,
    Outcome,
    PaymentKind,
    PaymentMeans,
    PaymentSource,
    Recommendation,
)
from problems import anonymity

VERSION_FILE = "/api/v1/suivis/versions/{id}/fichier"
CONVENTION_FILE = "/api/v1/suivis/{id}/convention"
PROOF_FILE = "/api/v1/suivis/versements/{id}/preuve"
MESSAGE_FILE = "/api/v1/suivis/messages/{id}/piece-jointe"
HIDDEN_TUTOR = "Tuteur industriel désigné par l'entreprise"


def _reveal(follow_up: FollowUp, auth: AuthContext | None, rel: set[str]) -> bool:
    problem = follow_up.problem
    if problem is None or not problem.is_anonymous:
        return True
    if rel & {access.ADMIN, access.FUNDER}:
        return True
    return anonymity.sees_identity(problem, auth)


def _funder(follow_up: FollowUp, reveal: bool, admin: bool) -> dict:
    if follow_up.funder_kind != FunderKind.COMPANY or follow_up.funder_company is None:
        return {"kind": FunderKind.PROGRAMME, "name": "Programme Génération Contenu Local", "company_id": None}
    name = follow_up.funder_company.name if reveal else anonymity.CONFIDENTIAL_COMPANY_NAME
    return {"kind": FunderKind.COMPANY, "name": name, "company_id": str(follow_up.funder_company_id) if admin else None}


def _tutor(follow_up: FollowUp, reveal: bool, admin: bool) -> dict | None:
    name = follow_up.tutor.full_name if follow_up.tutor_id else follow_up.tutor_name
    if not name and not follow_up.tutor_email:
        return None
    data = {"full_name": name if reveal else HIDDEN_TUTOR, "has_account": bool(follow_up.tutor_id)}
    if admin:
        data["email"] = follow_up.tutor.email if follow_up.tutor_id else follow_up.tutor_email
    return data


def _person(user) -> dict | None:
    return {"id": str(user.id), "full_name": user.full_name} if user else None


def _deliverables(follow_up: FollowUp) -> list[Deliverable]:
    return list(
        follow_up.deliverables.prefetch_related("versions__document", "opinions__author", "decisions__decided_by", "payments__proof").order_by(
            "order", "due_date"
        )
    )


def _version_json(version) -> dict:
    return {
        "id": str(version.id),
        "number": version.number,
        "file_name": version.document.original_name,
        "size_bytes": version.document.size_bytes,
        "note": version.note or None,
        "deposited_at": to_json_value(version.deposited_at),
        "href": VERSION_FILE.format(id=version.id),
    }


def _opinion_json(opinion, version_numbers: dict, reveal: bool) -> dict:
    author = opinion.author.full_name
    if opinion.role == OpinionRole.TUTEUR and not reveal:
        author = HIDDEN_TUTOR
    return {
        "id": str(opinion.id),
        "role": opinion.role,
        "role_label": OpinionRole(opinion.role).label,
        "author_name": author,
        "version_number": version_numbers.get(opinion.version_id),
        "scores": opinion.scores,
        "grid_version": opinion.grid_version,
        "comment": opinion.comment,
        "recommendation": opinion.recommendation,
        "recommendation_label": Recommendation(opinion.recommendation).label,
        "created_at": to_json_value(opinion.created_at),
    }


def _decision_json(decision, version_numbers: dict) -> dict:
    return {
        "id": str(decision.id),
        "outcome": decision.outcome,
        "outcome_label": DecisionOutcome(decision.outcome).label,
        "motivation": decision.motivation,
        "corrections": decision.corrections or None,
        "version_number": version_numbers.get(decision.version_id),
        "new_due_date": to_json_value(decision.new_due_date) if decision.new_due_date else None,
        "decided_at": to_json_value(decision.created_at),
    }


def _payment_json(payment, reversed_ids: set, admin: bool) -> dict:
    data = {
        "id": str(payment.id),
        "kind": payment.kind,
        "amount": to_json_value(payment.amount),
        "currency": payment.currency,
        "paid_on": to_json_value(payment.paid_on),
        "means": payment.means,
        "means_label": PaymentMeans(payment.means).label,
        "reference": payment.reference or None,
        "reason": payment.reason or None,
        "reverses_id": str(payment.reverses_id) if payment.reverses_id else None,
        "is_reversed": payment.id in reversed_ids,
        "source": payment.source,
        "source_label": PaymentSource(payment.source).label,
        "payment_request_id": payment.payment_request_id or None,
        "has_proof": bool(payment.proof_id),
        "proof_href": PROOF_FILE.format(id=payment.id) if payment.proof_id else None,
        "recorded_at": to_json_value(payment.created_at),
    }
    if not admin:
        data.pop("reason")
    return data


def deliverable_json(
    deliverable: Deliverable, follow_up: FollowUp, rel: set[str], *, amounts: bool, reveal: bool, day=None, auth: AuthContext | None = None
) -> dict:
    admin = access.ADMIN in rel
    scholar_view = access.primary(rel) == access.SCHOLAR
    versions = sorted(deliverable.versions.all(), key=lambda v: v.number)
    numbers = {v.id: v.number for v in versions}
    current = versions[-1] if versions else None
    decisions = sorted(deliverable.decisions.all(), key=lambda d: d.created_at)
    decided_versions = {d.version_id for d in decisions}
    opinions = sorted(deliverable.opinions.all(), key=lambda o: o.created_at)
    if scholar_view and not admin:
        # Le boursier ne voit les avis qu'une fois la decision du Programme rendue sur la version.
        opinions = [o for o in opinions if o.version_id in decided_versions]
    reviewing = deliverable.status in services.REVIEWABLE
    all_opinions = list(deliverable.opinions.all())
    given_roles = {o.role for o in all_opinions if current and o.version_id == current.id}
    my_role = access.opinion_role(rel)
    supervision = services.supervision_status(follow_up, deliverable, current, all_opinions)
    blocked = None
    if admin and auth is not None:
        blocked = services.can_decide(auth, follow_up, current, all_opinions)
    can_decide = admin and auth is not None and blocked is None and follow_up.status in services.ACTIVE and reviewing
    data = {
        "id": str(deliverable.id),
        "order": deliverable.order,
        "type": deliverable.type,
        "type_label": DeliverableType(deliverable.type).label,
        "title": deliverable.title,
        "expected_content": deliverable.expected_content or None,
        "due_date": to_json_value(deliverable.due_date),
        "status": deliverable.status,
        "status_label": DeliverableStatus(deliverable.status).label,
        "is_late": services.is_late(deliverable, follow_up, day),
        "correction_reason": deliverable.correction_reason if deliverable.status == DeliverableStatus.A_CORRIGER else None,
        "validated_at": to_json_value(deliverable.validated_at) if deliverable.validated_at else None,
        "versions": [_version_json(v) for v in versions],
        "opinions": [_opinion_json(o, numbers, reveal) for o in opinions],
        "decisions": [_decision_json(d, numbers) for d in decisions],
        "expected_opinions": rules.expected_opinion_roles(follow_up),
        "missing_opinions": (
            [r for r in rules.expected_opinion_roles(follow_up) if r not in given_roles] if reviewing and not scholar_view else []
        ),
        "can_deposit": (access.SCHOLAR in rel and follow_up.status in services.ACTIVE and deliverable.status in services.DEPOSITABLE),
        "can_give_opinion": bool(
            my_role
            and follow_up.status in services.ACTIVE
            and reviewing
            and my_role not in given_roles
            and not (current and auth is not None and str(current.deposited_by_id) == str(auth.user_id))
        ),
        "can_decide": can_decide,
        # Validations du directeur de memoire et du tuteur (si la convention l'exige) sur la derniere version.
        "supervision": {
            "director": supervision["director"],
            "tutor": supervision["tutor"],
            "tutor_required": supervision["tutor_required"],
            "complete": supervision["complete"],
        },
        "can_validate_tranche": can_decide and supervision["complete"],
        "decision_blocked_reason": blocked if admin and reviewing else None,
    }
    if amounts:
        payments = sorted(deliverable.payments.all(), key=lambda p: p.created_at)
        paid = sum((p.amount for p in payments), Decimal("0"))
        state = services.tranche_state(deliverable, follow_up, paid)
        reversed_ids = {p.reverses_id for p in payments if p.reverses_id}
        last = next((p for p in reversed(payments) if p.kind == PaymentKind.VERSEMENT and p.id not in reversed_ids), None)
        data.update(
            {
                "tranche_amount": to_json_value(deliverable.tranche_amount),
                "paid_amount": to_json_value(paid),
                "remaining_amount": to_json_value(max(deliverable.tranche_amount - paid, Decimal("0"))),
                "tranche_status": state,
                "tranche_status_label": services.TRANCHE_LABELS[state],
                "last_paid_on": to_json_value(last.paid_on) if last else None,
                "payments": [_payment_json(p, reversed_ids, admin) for p in payments],
                "payment_request": (
                    {
                        "id": deliverable.payment_request_id,
                        "status": deliverable.payment_request_status or None,
                        "requested_at": to_json_value(deliverable.payment_requested_at) if deliverable.payment_requested_at else None,
                    }
                    if deliverable.payment_request_id and admin
                    else None
                ),
            }
        )
    return data


def _summary(follow_up: FollowUp, deliverables: list[Deliverable], day) -> dict:
    total = len(deliverables)
    validated = sum(1 for d in deliverables if d.status == DeliverableStatus.VALIDE)
    open_items = [d for d in deliverables if d.status not in (DeliverableStatus.VALIDE, DeliverableStatus.REJETE)]
    upcoming = min(open_items, key=lambda d: (d.due_date, d.order)) if open_items else None
    return {
        "progress": {"validated": validated, "total": total},
        "next_deliverable": (
            {"id": str(upcoming.id), "title": upcoming.title, "due_date": to_json_value(upcoming.due_date), "status": upcoming.status}
            if upcoming
            else None
        ),
        "late_count": sum(1 for d in deliverables if services.is_late(d, follow_up, day)),
        "to_review_count": sum(1 for d in deliverables if d.status in services.REVIEWABLE),
        "step": outcomes.step_of(follow_up, deliverables),
        "step_label": outcomes.STEP_LABELS[outcomes.step_of(follow_up, deliverables)],
        "outcome": (
            {
                "code": follow_up.outcome,
                "label": Outcome(follow_up.outcome).label,
                "decided_at": to_json_value(follow_up.outcome_at) if follow_up.outcome_at else None,
            }
            if follow_up.outcome
            else None
        ),
    }


def _amount_totals(follow_up: FollowUp) -> dict:
    paid = Decimal(follow_up.payments.aggregate(total=Sum("amount"))["total"] or 0)
    return {
        "total_amount": to_json_value(follow_up.total_amount),
        "currency": follow_up.currency,
        "paid_amount": to_json_value(paid),
        "remaining_amount": to_json_value(follow_up.total_amount - paid),
    }


def _header(follow_up: FollowUp, auth: AuthContext | None, rel: set[str]) -> dict:
    admin = access.ADMIN in rel
    reveal = _reveal(follow_up, auth, rel)
    problem = None
    if follow_up.problem_id:
        problem = anonymity.problem_summary(follow_up.problem, reveal=reveal)
    data = {
        "id": str(follow_up.id),
        "status": follow_up.status,
        "status_label": FollowUpStatus(follow_up.status).label,
        "project_title": follow_up.project_title,
        "technical_objective": follow_up.technical_objective or None,
        "guichet": {"id": str(follow_up.guichet_id), "code": follow_up.guichet.code, "name": follow_up.guichet.name},
        "problem": problem,
        "application_id": str(follow_up.application_id) if follow_up.application_id and admin else None,
        "scholar": {**_person(follow_up.scholar), **({"email": follow_up.scholar.email} if admin else {})},
        "funder": _funder(follow_up, reveal, admin),
        "supervisor": _person(follow_up.supervisor),
        "research_center": (
            {"id": str(follow_up.research_center_id), "name": follow_up.research_center.name, "acronym": follow_up.research_center.acronym}
            if follow_up.research_center_id
            else None
        ),
        "tutor": _tutor(follow_up, reveal, admin),
        "start_date": to_json_value(follow_up.start_date) if follow_up.start_date else None,
        "planned_end_date": to_json_value(follow_up.planned_end_date) if follow_up.planned_end_date else None,
        "created_at": to_json_value(follow_up.created_at),
        "tutor_validation_required": follow_up.tutor_validation_required,
        "promotion": follow_up.promotion or None,
    }
    if admin:
        data["officer"] = _person(follow_up.officer)
    return data


def follow_up_item(follow_up: FollowUp, auth: AuthContext | None, rel: set[str], day=None) -> dict:
    """Ligne de liste : en-tete, avancement, prochaine echeance, retard et montants si visibles."""
    day = day or services.today()
    deliverables = list(follow_up.deliverables.all())
    data = {**_header(follow_up, auth, rel), **_summary(follow_up, deliverables, day)}
    data["viewer_role"] = access.primary(rel)
    if access.amounts_visible(rel, follow_up):
        data.update(_amount_totals(follow_up))
        data["to_pay_count"] = sum(
            1 for d in deliverables if services.tranche_state(d, follow_up) == services.TRANCHE_VALIDE and d.tranche_amount > 0
        )
    return data


def officer_item(follow_up: FollowUp, auth: AuthContext, day=None) -> dict:
    """Ligne de la vue d'ensemble du responsable du suivi : etape, universite, tranches a valider."""
    from followup.officer import university_of

    data = follow_up_item(follow_up, auth, {access.ADMIN}, day)
    deliverables = list(follow_up.deliverables.all())
    university = university_of(follow_up)
    data["university"] = {"id": str(university.id), "name": university.name} if university else None
    data["to_validate_count"] = sum(1 for d in deliverables if services.supervision_status(follow_up, d)["complete"])
    data["tranches"] = [
        {
            "deliverable_id": str(d.id),
            "title": d.title,
            "status": services.tranche_state(d, follow_up),
        }
        for d in sorted(deliverables, key=lambda d: (d.order, d.due_date))
    ]
    return data


def message_json(message) -> dict:
    from followup.officer import AUTHOR_ROLE_LABELS

    return {
        "id": str(message.id),
        "kind": message.kind,
        "kind_label": MessageKind(message.kind).label,
        "author_name": message.author.full_name if message.author_id else "Plateforme GCL",
        "author_role": message.author_role or "SYSTEME",
        "author_role_label": AUTHOR_ROLE_LABELS.get(message.author_role or "SYSTEME", "Participant"),
        "body": message.body,
        "meeting_date": to_json_value(message.meeting_date) if message.meeting_date else None,
        "attachment": (
            {
                "file_name": message.attachment.original_name,
                "size_bytes": message.attachment.size_bytes,
                "href": MESSAGE_FILE.format(id=message.id),
            }
            if message.attachment_id
            else None
        ),
        "created_at": to_json_value(message.created_at),
    }


def _can_message(auth: AuthContext, rel: set[str], follow_up: FollowUp) -> bool:
    from followup.officer import can_post

    return can_post(auth, rel, follow_up)


def follow_up_detail(follow_up: FollowUp, auth: AuthContext, rel: set[str]) -> dict:
    day = services.today()
    admin = access.ADMIN in rel
    amounts = access.amounts_visible(rel, follow_up)
    reveal = _reveal(follow_up, auth, rel)
    deliverables = _deliverables(follow_up)
    data = {**_header(follow_up, auth, rel), **_summary(follow_up, deliverables, day)}
    convention_visible = amounts  # la convention mentionne le montant de la bourse
    data["convention"] = {
        "reference": follow_up.convention_reference or None,
        "signed_at": to_json_value(follow_up.convention_signed_at) if follow_up.convention_signed_at else None,
        "has_document": bool(follow_up.convention_document_id),
        "href": CONVENTION_FILE.format(id=follow_up.id) if follow_up.convention_document_id and convention_visible else None,
        "file_name": follow_up.convention_document.original_name if follow_up.convention_document_id and admin else None,
    }
    data["grid"] = {"version": follow_up.grid.version, "criteria": follow_up.grid.criteria}
    data["viewer"] = {
        "role": access.primary(rel),
        "roles": sorted(rel),
        "opinion_role": access.opinion_role(rel),
        "amounts_visible": amounts,
        "can_message": _can_message(auth, rel, follow_up),
    }
    data["deliverables"] = [deliverable_json(d, follow_up, rel, amounts=amounts, reveal=reveal, day=day, auth=auth) for d in deliverables]
    if amounts:
        data.update(_amount_totals(follow_up))
    if admin:
        data["amounts_visible_to_supervision"] = follow_up.amounts_visible_to_supervision
        data["plan_sum_matches"] = services.plan_sum_matches(follow_up)
        data["allowed_transitions"] = sorted(services.TRANSITIONS.get(follow_up.status, set()))
        data["events"] = [
            {
                "id": str(e.id),
                "kind": e.kind,
                "from_status": e.from_status or None,
                "to_status": e.to_status or None,
                "reason": e.reason or None,
                "payload": e.payload,
                "actor_name": e.actor.full_name if e.actor_id else None,
                "created_at": to_json_value(e.created_at),
            }
            for e in follow_up.events.select_related("actor").order_by("-created_at")
        ]
    return data


def eligible_json(application) -> dict:
    problem = application.problem
    return {
        "id": str(application.id),
        "scholar": {"id": str(application.user_id), "full_name": application.user.full_name},
        "applicant_profile": application.applicant_profile,
        "guichet": {"id": str(application.guichet_id), "code": application.guichet.code, "name": application.guichet.name},
        "problem": anonymity.problem_summary(problem, reveal=True) if problem else None,
        "decided_at": to_json_value(application.decided_at) if application.decided_at else None,
    }


def grid_json(grid) -> dict:
    return {
        "id": str(grid.id),
        "version": grid.version,
        "criteria": grid.criteria,
        "note": grid.note or None,
        "is_active": grid.is_active,
        "created_at": to_json_value(grid.created_at),
    }
