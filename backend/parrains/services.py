"""
Services du College des Parrains institutionnels.

Perimetre du parrain : donnees agregees, documents du College, son propre dossier (mandat, engagement,
declarations, frais). Aucune autre permission : toute tentative d'acces hors perimetre est refusee par le RBAC
et journalisee (`core.permissions.assert_permission`, action `parrain.access_blocked`). A la fin du mandat
(`end_date` depassee ou decision de l'administration), le compte passe en lecture seule, puis est archive
(compte desactive).
"""

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from accounts.models import User
from core.audit import write_audit_log
from core.enums import UserStatus
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.serialization import to_json_value
from documents.models import Document
from parrains.models import (
    CollegeDocument,
    CollegeMeeting,
    EngagementReport,
    ExpenseClaim,
    ExpenseStatus,
    InterestDeclaration,
    MandateStatus,
    ParrainMandate,
)

READ_ONLY_MESSAGE = "Votre mandat est terminé : votre espace est en lecture seule."
ARCHIVED_MESSAGE = "Votre mandat est archivé."
DECLARATION_VALIDITY = timedelta(days=365)


def _iso(value):
    return to_json_value(value)


def effective_status(m: ParrainMandate) -> str:
    if m.status == MandateStatus.ACTIVE and m.end_date < timezone.localdate():
        return MandateStatus.READ_ONLY
    return m.status


def _blocked(user_id, reason: str, message: str):
    write_audit_log(user_id=user_id, action="parrain.access_blocked", resource_type="ParrainMandate", after={"reason": reason})
    error = ForbiddenError(message)
    error._parrain_logged = True  # deja journalise avec son motif (core.errors)
    return error


def mandate_for(user_id, *, write: bool = False) -> ParrainMandate:
    m = ParrainMandate.objects.filter(user_id=user_id).first()
    if not m:
        raise NotFoundError("Mandat introuvable.")
    status = effective_status(m)
    if status == MandateStatus.ARCHIVED:
        raise _blocked(user_id, "archived", ARCHIVED_MESSAGE)
    if write and status != MandateStatus.ACTIVE:
        raise _blocked(user_id, "read_only", READ_ONLY_MESSAGE)
    return m


def mandate_dict(m: ParrainMandate) -> dict:
    return {
        "id": str(m.id),
        "title": m.title,
        "full_name": m.full_name,
        "email": m.email,
        "designation_date": _iso(m.designation_date),
        "start_date": _iso(m.start_date),
        "end_date": _iso(m.end_date),
        "fronts": m.fronts,
        "status": effective_status(m),
        "acceptance_signed_at": _iso(m.acceptance_signed_at),
        "account_id": str(m.user_id) if m.user_id else None,
    }


def _declaration_due(m: ParrainMandate):
    last = m.declarations.order_by("-declared_at").first()
    if not last:
        return m.start_date
    return (last.declared_at + DECLARATION_VALIDITY).date()


def dashboard(user_id) -> dict:
    from dashboards.institution import national_indicators

    m = ParrainMandate.objects.filter(user_id=user_id).first()
    if not m:
        raise NotFoundError("Mandat introuvable.")
    status = effective_status(m)
    if status == MandateStatus.ARCHIVED:
        return {"mandate": mandate_dict(m), "archived": True}
    next_meeting = CollegeMeeting.objects.filter(starts_at__gte=timezone.now()).order_by("starts_at").first()
    last_reply = CollegeDocument.objects.filter(kind="BOARD_REPLY").order_by("-published_at").first()
    return {
        "mandate": mandate_dict(m),
        "archived": False,
        "read_only": status != MandateStatus.ACTIVE,
        "next_meeting": meeting_dict(next_meeting) if next_meeting else None,
        "last_board_reply_at": _iso(last_reply.published_at) if last_reply else None,
        "declaration_due_on": _iso(_declaration_due(m)),
        "indicators": national_indicators(),
    }


# --- College ------------------------------------------------------------------------------------------------------


def meeting_dict(x: CollegeMeeting) -> dict:
    return {"id": str(x.id), "title": x.title, "starts_at": _iso(x.starts_at), "location": x.location}


def college_document_dict(d: CollegeDocument) -> dict:
    return {
        "id": str(d.id),
        "kind": d.kind,
        "title": d.title,
        "meeting_id": str(d.meeting_id) if d.meeting_id else None,
        "file_name": d.document.original_name,
        "size_bytes": d.document.size_bytes,
        "published_at": _iso(d.published_at),
    }


def college(user_id=None) -> dict:
    if user_id is not None:
        mandate_for(user_id)
    return {
        "meetings": [meeting_dict(x) for x in CollegeMeeting.objects.order_by("-starts_at")[:100]],
        "documents": [college_document_dict(d) for d in CollegeDocument.objects.select_related("document").order_by("-published_at")[:300]],
    }


def college_file(user_id, document_id) -> CollegeDocument:
    if user_id is not None:
        mandate_for(user_id)
    d = CollegeDocument.objects.select_related("document").filter(id=document_id).first()
    if not d or not d.document.is_usable:
        raise NotFoundError("Document introuvable.")
    return d


# --- Propre dossier : acceptation, engagement, declarations, frais -------------------------------------------------


def _own_document(user_id, document_id):
    if not document_id:
        return None
    doc = Document.objects.filter(id=document_id, owner_id=user_id).first()
    if not doc:
        raise NotFoundError("Document introuvable.")
    return doc


def sign_acceptance(user_id) -> dict:
    m = mandate_for(user_id, write=True)
    if not m.acceptance_signed_at:
        m.acceptance_signed_at = timezone.now()
        m.save(update_fields=["acceptance_signed_at", "updated_at"])
        write_audit_log(user_id=user_id, action="parrain.acceptance_signed", resource_type="ParrainMandate", resource_id=m.id)
    return mandate_dict(m)


def engagement_dict(r: EngagementReport) -> dict:
    return {
        "id": str(r.id),
        "front": r.front,
        "period": r.period,
        "actions": r.actions,
        "document_id": str(r.document_id) if r.document_id else None,
        "created_at": _iso(r.created_at),
    }


def engagement(user_id) -> dict:
    m = mandate_for(user_id)
    return {"fronts": m.fronts, "reports": [engagement_dict(r) for r in m.engagement_reports.order_by("-created_at")]}


def add_engagement(user_id, data: dict) -> dict:
    m = mandate_for(user_id, write=True)
    r = EngagementReport.objects.create(
        mandate=m, front=data["front"], period=data["period"], actions=data["actions"], document=_own_document(user_id, data.get("document_id"))
    )
    write_audit_log(user_id=user_id, action="parrain.engagement_report", resource_type="EngagementReport", resource_id=r.id)
    return engagement_dict(r)


def declaration_dict(d: InterestDeclaration) -> dict:
    return {"id": str(d.id), "year": d.year, "interests": d.interests, "conflict": d.conflict, "declared_at": _iso(d.declared_at)}


def declarations(user_id) -> dict:
    m = mandate_for(user_id)
    return {
        "due_on": _iso(_declaration_due(m)),
        "items": [declaration_dict(d) for d in m.declarations.order_by("-declared_at")],
    }


def declare(user_id, data: dict) -> dict:
    m = mandate_for(user_id, write=True)
    now = timezone.now()
    d = InterestDeclaration.objects.create(
        mandate=m, year=now.year, interests=data["interests"], conflict=data.get("conflict") or "", declared_at=now
    )
    write_audit_log(
        user_id=user_id, action="parrain.interest_declared", resource_type="InterestDeclaration", resource_id=d.id,
        after={"year": d.year, "conflict": bool(d.conflict)},
    )  # fmt: skip
    return declaration_dict(d)


def expense_dict(e: ExpenseClaim, *, admin: bool = False) -> dict:
    data = {
        "id": str(e.id),
        "spent_on": _iso(e.spent_on),
        "nature": e.nature,
        "amount": to_json_value(e.amount),
        "currency": e.currency,
        "document_id": str(e.document_id) if e.document_id else None,
        "status": e.status,
        "admin_note": e.admin_note,
        "decided_at": _iso(e.decided_at),
        "created_at": _iso(e.created_at),
    }
    if admin:
        data["parrain"] = f"{e.mandate.title} {e.mandate.full_name}".strip()
    return data


def expenses(user_id) -> list[dict]:
    m = mandate_for(user_id)
    return [expense_dict(e) for e in m.expenses.order_by("-spent_on")]


def add_expense(user_id, data: dict) -> dict:
    m = mandate_for(user_id, write=True)
    e = ExpenseClaim.objects.create(
        mandate=m,
        spent_on=data["spent_on"],
        nature=data["nature"],
        amount=data["amount"],
        currency=data["currency"],
        document=_own_document(user_id, data.get("document_id")),
    )
    write_audit_log(user_id=user_id, action="parrain.expense_submitted", resource_type="ExpenseClaim", resource_id=e.id)
    return expense_dict(e)


# --- Administration -----------------------------------------------------------------------------------------------


def send_parrain_invitation_email(invitation, raw_token: str) -> None:
    from notifications.services import enqueue_external_email
    from research.services import INVITATION_TTL_DAYS, invitation_link

    title = f"{invitation.contact_title or ''} {invitation.invited_name}".strip()
    body = (
        f"{title},\n\n"
        "Le Conseil d'Administration de l'Incubateur Génération Contenu Local vous a désigné(e) membre du Collège des "
        "Parrains institutionnels. L'équipe du Programme vous invite à ouvrir votre espace sur la plateforme GCL : vous y "
        "suivrez le Programme en données agrégées, préparerez les travaux du Collège et rendrez compte de votre engagement.\n\n"
        f"Lien personnel, valable {INVITATION_TTL_DAYS} jours, à usage unique :\n{invitation_link(raw_token)}\n\n"
        "Ouvrir les portes, jamais les forcer.\nL'équipe de l'Incubateur Génération Contenu Local"
    )
    enqueue_external_email(email=invitation.email, title="Collège des Parrains institutionnels : ouverture de votre espace", body=body)


def attach_mandate(invitation, user) -> None:
    m = ParrainMandate.objects.filter(invitation=invitation).first()
    if m and not m.user_id:
        m.user = user
        m.save(update_fields=["user", "updated_at"])
        write_audit_log(user_id=user.id, action="parrain.mandate_attached", resource_type="ParrainMandate", resource_id=m.id)


def admin_invite(admin_id, data: dict) -> dict:
    from research.models import InvitationKind
    from research.services import create_invitation, send_invitation_email

    email = data["email"].strip().lower()
    if data["end_date"] <= data["start_date"]:
        raise ValidationError("La fin du mandat doit suivre son début.")
    with transaction.atomic():
        if ParrainMandate.objects.filter(email=email).exclude(status=MandateStatus.ARCHIVED).exists():
            raise ConflictError("Un mandat de parrain est déjà ouvert pour cette adresse.")
        invitation, raw = create_invitation(
            kind=InvitationKind.PARRAIN,
            email=email,
            invited_name=data["full_name"],
            invited_by_id=admin_id,
            contact_title=data["title"],
        )
        m = ParrainMandate.objects.create(
            invitation=invitation,
            title=data["title"],
            full_name=data["full_name"],
            email=email,
            designation_date=data["designation_date"],
            start_date=data["start_date"],
            end_date=data["end_date"],
            fronts=data.get("fronts") or [],
            created_by_id=admin_id,
        )
        existing = User.objects.filter(email=email).first()
        write_audit_log(
            user_id=admin_id, action="parrain.invite", resource_type="ParrainMandate", resource_id=m.id,
            after={"email": email, "existingAccount": bool(existing)},
        )  # fmt: skip
        send_invitation_email(invitation, raw)
    return admin_mandate_dict(m)


def admin_mandate_dict(m: ParrainMandate) -> dict:
    from research.services import invitation_status

    return {
        **mandate_dict(m),
        "invitation_status": invitation_status(m.invitation) if m.invitation_id else None,
        "declarations_count": m.declarations.count(),
        "engagement_reports_count": m.engagement_reports.count(),
        "expenses_pending": m.expenses.filter(status=ExpenseStatus.SUBMITTED).count(),
    }


def admin_list() -> list[dict]:
    return [admin_mandate_dict(m) for m in ParrainMandate.objects.select_related("invitation").order_by("-created_at")]


@transaction.atomic
def admin_set_status(admin_id, mandate_id, status: str) -> dict:
    m = ParrainMandate.objects.select_for_update().filter(id=mandate_id).first()
    if not m:
        raise NotFoundError("Mandat introuvable.")
    before = m.status
    m.status = status
    m.save(update_fields=["status", "updated_at"])
    if status == MandateStatus.ARCHIVED and m.user_id:
        User.objects.filter(id=m.user_id).update(status=UserStatus.DISABLED, disabled_at=timezone.now())
    write_audit_log(
        user_id=admin_id, action="parrain.mandate_status", resource_type="ParrainMandate", resource_id=m.id,
        before={"status": before}, after={"status": status},
    )  # fmt: skip
    return admin_mandate_dict(m)


def admin_detail(mandate_id) -> dict:
    m = ParrainMandate.objects.filter(id=mandate_id).first()
    if not m:
        raise NotFoundError("Mandat introuvable.")
    return {
        **admin_mandate_dict(m),
        "declarations": [declaration_dict(d) for d in m.declarations.order_by("-declared_at")],
        "engagement_reports": [engagement_dict(r) for r in m.engagement_reports.order_by("-created_at")],
        "expenses": [expense_dict(e) for e in m.expenses.order_by("-spent_on")],
    }


def admin_create_meeting(admin_id, data: dict) -> dict:
    x = CollegeMeeting.objects.create(title=data["title"], starts_at=data["starts_at"], location=data["location"], created_by_id=admin_id)
    write_audit_log(user_id=admin_id, action="parrain.college_meeting", resource_type="CollegeMeeting", resource_id=x.id)
    return meeting_dict(x)


def admin_publish_document(admin_id, data: dict) -> dict:
    doc = Document.objects.filter(id=data["document_id"], owner_id=admin_id).first()
    if not doc:
        raise NotFoundError("Document introuvable (téléversez-le d'abord par POST /documents).")
    meeting = None
    if data.get("meeting_id"):
        meeting = CollegeMeeting.objects.filter(id=data["meeting_id"]).first()
        if not meeting:
            raise NotFoundError("Réunion introuvable.")
    d = CollegeDocument.objects.create(kind=data["kind"], title=data["title"], meeting=meeting, document=doc, uploaded_by_id=admin_id)
    write_audit_log(
        user_id=admin_id, action="parrain.college_document", resource_type="CollegeDocument", resource_id=d.id, after={"kind": d.kind}
    )
    return college_document_dict(d)


def admin_decide_expense(admin_id, expense_id, data: dict) -> dict:
    e = ExpenseClaim.objects.select_related("mandate").filter(id=expense_id).first()
    if not e:
        raise NotFoundError("Note de frais introuvable.")
    e.status = data["status"]
    e.admin_note = data.get("note") or ""
    e.decided_by_id = admin_id
    e.decided_at = timezone.now()
    e.save()
    write_audit_log(
        user_id=admin_id, action="parrain.expense_decided", resource_type="ExpenseClaim", resource_id=e.id, after={"status": e.status}
    )
    return expense_dict(e, admin=True)


def admin_expenses() -> list[dict]:
    return [expense_dict(e, admin=True) for e in ExpenseClaim.objects.select_related("mandate").order_by("-created_at")[:500]]
