"""
Signalement d'une fiche obsolete ou erronee (analyse du 9 novembre 2026, §7).

Routage : le chemin signale designe un guichet (« /guichets/<slug> »), un sujet (« /sujets/<code> », guichet de suivi du
sujet) ou une problematique publiee (`problem_id`) ; le signalement va au responsable de suivi de ce guichet
(`sujets.ResponsableGuichet`), sinon a l'Incubateur. Le destinataire recoit un courriel interne ; l'auteur, s'il a
laisse un courriel, recoit un accuse de reception qui ne reprend jamais son texte (aucun relais de courriels).
"""

from __future__ import annotations

import re
import secrets

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from contact import services as contact_services
from core.audit import write_audit_log
from core.errors import ConflictError, NotFoundError
from core.permissions import AuthContext
from fiches.catalog import CLOSED_STATUSES, INCUBATEUR, INCUBATEUR_EMAIL, PageKind, ReportReason, ReportStatus
from fiches.models import FicheReport
from guichets.services import visible_guichets
from notifications.services import enqueue_external_email

MANAGE = "fiche-report:manage"
READ_ROUTED = "fiche-report:read-routed"
LIST_LIMIT = 500
_GUICHET = re.compile(r"^/guichets/([a-z0-9-]+)")
_SUJET = re.compile(r"^/sujets/([A-Za-z0-9._-]+)")


def _reference() -> str:
    return f"FCH-{timezone.now():%Y}-{secrets.token_hex(3).upper()}"


def fake_reference() -> str:
    return _reference()


def resolve(page: str, problem_id=None) -> tuple[str, str, object]:
    """(type de page, identifiant de l'objet, guichet ou None) deduits du chemin et du verrou eventuel."""
    path = page.split("#", 1)[0].split("?", 1)[0]
    if problem_id:
        from problems.services import published_problems_queryset

        problem = published_problems_queryset().select_related("guichet").filter(id=problem_id).first()
        if problem:
            return PageKind.PROBLEME, str(problem.id), problem.guichet
    if m := _SUJET.match(path):
        from sujets.models import Sujet

        sujet = Sujet.objects.select_related("guichet").filter(code=m.group(1)).first()
        return PageKind.SUJET, m.group(1)[:120], sujet.guichet if sujet else None
    if m := _GUICHET.match(path):
        guichet = visible_guichets(False).filter(slug=m.group(1)).first()
        return PageKind.GUICHET, m.group(1)[:120], guichet
    return PageKind.AUTRE, "", None


def route(guichet) -> tuple[object, str]:
    """(compte destinataire ou None, fonction affichee) : responsable de suivi du guichet, sinon l'Incubateur."""
    if guichet is not None:
        from sujets.models import ResponsableGuichet

        row = ResponsableGuichet.objects.select_related("user").filter(guichet=guichet).first()
        if row:
            return row.user, f"Responsable de suivi et validation du guichet {guichet.code}"
    return None, INCUBATEUR


def submit(data: dict) -> FicheReport:
    kind, object_ref, guichet = resolve(data["page"], data.get("problem_id"))
    user, label = route(guichet)
    fields = dict(
        page_path=data["page"],
        page_kind=kind,
        object_ref=object_ref,
        guichet=guichet,
        reason=data["reason"],
        description=data["description"],
        contact_name=data.get("contact_name", ""),
        contact_email=data.get("contact_email", ""),
        routed_to_user=user,
        routed_to_label=label,
        ip_hash=contact_services.hash_ip(contact_services.client_ip()),
    )
    report = None
    for _ in range(5):
        try:
            with transaction.atomic():
                report = FicheReport.objects.create(reference=_reference(), **fields)
            break
        except IntegrityError:
            continue
    if report is None:
        raise ConflictError("Reference indisponible, veuillez reessayer.")
    _notify(report, user)
    return report


def _notify(report: FicheReport, user) -> None:
    reason = ReportReason(report.reason).label
    body = (
        f"Un signalement a été déposé sur le site public (référence {report.reference}).\n"
        f"Page : {report.page_path}\n"
        f"Nature : {reason}\n"
        f"Guichet : {report.guichet.code if report.guichet else 'non déterminé'}\n\n"
        f"{report.description}\n\n"
        "Le signalement est consultable dans l'administration, rubrique « Signalements de fiches »."
    )
    title = "Question adressée au responsable du guichet" if report.reason == ReportReason.QUESTION else "Signalement d'une fiche"
    enqueue_external_email(email=user.email if user else INCUBATEUR_EMAIL, title=f"{title} ({report.reference})", body=body)
    if report.contact_email:
        enqueue_external_email(
            email=report.contact_email,
            title=f"Votre signalement {report.reference} a bien été reçu",
            body=(
                f"Nous avons bien reçu votre signalement (référence {report.reference}). Il a été transmis au responsable "
                "de la fiche, qui vérifiera l'information et la corrigera si nécessaire.\n"
                "L'équipe de l'Incubateur Génération Contenu Local"
            ),
        )


# --- Administration ----------------------------------------------------------------------------------------------


def _scoped(auth: AuthContext):
    qs = FicheReport.objects.select_related("guichet", "routed_to_user")
    if auth.has(MANAGE):
        return qs
    return qs.filter(routed_to_user_id=auth.user_id)


def as_dict(report: FicheReport) -> dict:
    return {
        "id": str(report.id),
        "reference": report.reference,
        "page_path": report.page_path,
        "page_kind": report.page_kind,
        "page_kind_label": PageKind(report.page_kind).label,
        "object_ref": report.object_ref,
        "guichet_code": report.guichet.code if report.guichet else None,
        "reason": report.reason,
        "reason_label": ReportReason(report.reason).label,
        "description": report.description,
        "contact_name": report.contact_name,
        "contact_email": report.contact_email,
        "routed_to_label": report.routed_to_label,
        "routed_to_name": report.routed_to_user.full_name if report.routed_to_user else None,
        "status": report.status,
        "status_label": ReportStatus(report.status).label,
        "admin_notes": report.admin_notes,
        "closed_at": report.closed_at,
        "created_at": report.created_at,
        "updated_at": report.updated_at,
    }


def admin_list(auth: AuthContext, *, status: str | None = None, guichet: str | None = None, q: str | None = None) -> list[dict]:
    qs = _scoped(auth)
    if status in ReportStatus.values:
        qs = qs.filter(status=status)
    if guichet:
        qs = qs.filter(guichet__code=guichet.upper())
    if q:
        term = q.strip()[:100]
        qs = qs.filter(Q(reference__icontains=term) | Q(page_path__icontains=term) | Q(description__icontains=term))
    return [as_dict(r) for r in qs[:LIST_LIMIT]]


def update(auth: AuthContext, report_id, data: dict) -> dict:
    report = _scoped(auth).filter(id=report_id).first()
    if report is None:
        raise NotFoundError("Signalement introuvable.")
    before = {"status": report.status, "admin_notes": report.admin_notes}
    if "status" in data:
        report.status = data["status"]
        report.closed_at = timezone.now() if data["status"] in CLOSED_STATUSES else None
    if "admin_notes" in data:
        report.admin_notes = data["admin_notes"]
    report.save()
    write_audit_log(
        action="FICHE_REPORT_UPDATED",
        resource_type="FicheReport",
        user_id=auth.user_id,
        resource_id=str(report.id),
        before=before,
        after={"status": report.status, "admin_notes": report.admin_notes},
    )
    return as_dict(report)
