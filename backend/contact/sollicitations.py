"""
« Signaler une sollicitation suspecte » (note GCL-SITE-2026-11-TRA du 12 novembre 2026, page Transparence et équité).

Reprend les protections des formulaires publics du module (`contact.services.guard_public_submission` : limite
globale par IP, preuve de travail ALTCHA, champ piege) et le televersement securise des pieces
(`documents.services.upload_document` : type reel, neutralisation, chiffrement, antivirus). Le signalement est
transmis a la Coordination Generale : notification dans l'application a chaque compte ADMIN actif, courriel a
l'adresse de la table de routage (FORM / SOLLICITATION) et liste dans l'administration (/admin/sollicitations).

Anonymat : nom et coordonnees sont facultatifs et chiffres ; aucun accuse de reception n'est envoye (le declarant
n'a pas forcement laisse d'adresse, et le formulaire ne doit pas servir de relais de courriels).
"""

import logging
import secrets
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from accounts.models import User
from contact.catalog import SOLICITATION_LABEL, SOLICITATION_ROUTING_CODE, MessageStatus, RoutingScope
from contact.models import SolicitationReport
from contact.services import _notify_team, _parse_uuid, client_ip, hash_ip, routing_email
from core.audit import write_audit_log
from core.crypto import decrypt_text, encrypt_text
from core.enums import DocumentConfidentiality, NotificationChannel, NotificationType, UserStatus
from core.errors import ConflictError, NotFoundError, PayloadTooLargeError, ValidationError
from core.serialization import to_json_value
from notifications.services import enqueue_notification

logger = logging.getLogger("contact")

PREFIX = "SIG"
ADMIN_PATH = "/admin/sollicitations"
# Capture d'ecran ou photo (PDF accepte) ; 10 Mo au plus, sous la limite generale des televersements.
ATTACHMENT_TYPES = {"image/jpeg", "image/png", "application/pdf"}
ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024
RETENTION_DAYS = 2 * 365


def max_attachment_bytes() -> int:
    return min(ATTACHMENT_MAX_BYTES, settings.MAX_UPLOAD_SIZE_BYTES)


def fake_reference() -> str:
    return f"{PREFIX}-{timezone.now():%Y}-{secrets.token_hex(3).upper()}"


def _technical_owner() -> User | None:
    """Proprietaire technique de la piece jointe : le premier administrateur actif (meme regle que la bibliotheque)."""
    return User.objects.filter(roles__role="ADMIN", status=UserStatus.ACTIVE).order_by("created_at").first()


def _store_attachment(data: bytes, original_name: str):
    from core.storage import detect_mime
    from documents.services import upload_document

    if len(data) > max_attachment_bytes():
        raise PayloadTooLargeError("Pièce jointe trop volumineuse (10 Mo au plus).")
    if detect_mime(data) not in ATTACHMENT_TYPES:
        raise ValidationError("Pièce jointe : capture d'écran ou photo (JPEG ou PNG), ou PDF.")
    owner = _technical_owner()
    if owner is None:
        raise ConflictError("La pièce jointe ne peut pas être reçue pour le moment. Envoyez le signalement sans pièce jointe.")
    return upload_document(data, (original_name or "piece-jointe")[:255], str(owner.id), DocumentConfidentiality.CONFIDENTIAL)


def _admin_ids() -> list:
    return list(User.objects.filter(roles__role="ADMIN", status=UserStatus.ACTIVE).values_list("id", flat=True).distinct())


def submit(data: dict, file_bytes: bytes | None = None, file_name: str = "") -> SolicitationReport:
    address = routing_email(RoutingScope.FORM, SOLICITATION_ROUTING_CODE)
    name = (data.get("full_name") or "").strip()
    contact = (data.get("contact") or "").strip()
    with transaction.atomic():
        attachment = _store_attachment(file_bytes, file_name) if file_bytes else None
        report = None
        for _ in range(5):
            try:
                with transaction.atomic():
                    report = SolicitationReport.objects.create(
                        reference=fake_reference(),
                        reporter_name_encrypted=encrypt_text(name) if name else "",
                        reporter_contact_encrypted=encrypt_text(contact) if contact else "",
                        place=data["place"],
                        incident_date=data["incident_date"],
                        description=data["description"],
                        impersonator=data["impersonator"],
                        attachment=attachment,
                        ip_hash=hash_ip(client_ip()),
                        routed_to=address,
                    )
                break
            except IntegrityError:
                continue
        if report is None:
            raise ConflictError("Référence indisponible, veuillez réessayer.")
        # Courriel a la Coordination Generale : jamais le nom ni les coordonnees du declarant (lus dans l'administration).
        _notify_team(
            address,
            f"[{SOLICITATION_LABEL}] {report.reference}",
            [
                ("Référence", report.reference),
                ("Lieu", report.place),
                ("Date", report.incident_date.strftime("%d/%m/%Y")),
                ("Nom ou numéro utilisé", report.impersonator),
                ("Signalement anonyme", "oui" if not (name or contact) else "non"),
                ("Pièce jointe", "oui" if attachment else "non"),
            ],
            f"{ADMIN_PATH}?id={report.id}",
        )
        for user_id in _admin_ids():
            enqueue_notification(
                user_id=user_id,
                type=NotificationType.STATUS_CHANGED,
                channel=NotificationChannel.IN_APP,
                title="Nouvelle sollicitation suspecte signalée",
                body=f"Signalement {report.reference} : une personne demande de l'argent au nom du Programme. À examiner.",
                metadata={"link": f"{ADMIN_PATH}?id={report.id}"},
            )
    return report


def report_json(report: SolicitationReport) -> dict:
    return {
        "id": str(report.id),
        "reference": report.reference,
        "full_name": decrypt_text(report.reporter_name_encrypted) if report.reporter_name_encrypted else "",
        "contact": decrypt_text(report.reporter_contact_encrypted) if report.reporter_contact_encrypted else "",
        "anonymous": not (report.reporter_name_encrypted or report.reporter_contact_encrypted),
        "place": report.place,
        "incident_date": to_json_value(report.incident_date),
        "description": report.description,
        "impersonator": report.impersonator,
        "has_attachment": report.attachment_id is not None,
        "attachment_name": report.attachment.original_name if report.attachment_id else None,
        "status": report.status,
        "routed_to": report.routed_to,
        "admin_notes": report.admin_notes,
        "closed_at": to_json_value(report.closed_at),
        "anonymized_at": to_json_value(report.anonymized_at),
        "created_at": to_json_value(report.created_at),
    }


def list_reports(status: str | None):
    qs = SolicitationReport.objects.select_related("attachment")
    if status:
        qs = qs.filter(status=status)
    return qs


def _get(report_id) -> SolicitationReport:
    pk = _parse_uuid(report_id)
    report = SolicitationReport.objects.select_related("attachment").filter(id=pk).first() if pk else None
    if report is None:
        raise NotFoundError("Signalement introuvable.")
    return report


def update(report_id, data: dict, user_id: str) -> SolicitationReport:
    report = _get(report_id)
    if report.anonymized_at:
        raise ConflictError("Ce signalement a été anonymisé (durée de conservation écoulée).")
    before = report.status
    if "status" in data:
        report.status = data["status"]
    if "admin_notes" in data:
        report.admin_notes = data["admin_notes"]
    report.closed_at = timezone.now() if report.status == MessageStatus.CLOSED else None
    report.last_activity_at = timezone.now()
    report.save()
    write_audit_log(
        user_id=user_id,
        action="contact.solicitation.update",
        resource_type="SolicitationReport",
        resource_id=report.id,
        before={"status": before},
        after={"status": report.status},
    )
    return report


def attachment(report_id, user_id: str) -> tuple[bytes, object]:
    from core.storage import retrieve_decrypted_document

    report = _get(report_id)
    document = report.attachment
    if document is None:
        raise NotFoundError("Aucune pièce jointe.")
    if not document.is_usable:
        raise ConflictError("La pièce jointe est en cours d'analyse antivirale ou a été bloquée.")
    write_audit_log(user_id=user_id, action="contact.solicitation.attachment", resource_type="SolicitationReport", resource_id=report.id)
    return retrieve_decrypted_document(document.storage_key), document


def anonymize_expired(now=None) -> int:
    """2 ans apres le dernier echange : coordonnees, description et piece jointe effacees ; statut et dates gardes."""
    from core.storage import delete_stored_document
    from documents.models import Document

    now = now or timezone.now()
    expired = list(
        SolicitationReport.objects.select_related("attachment").filter(
            last_activity_at__lt=now - timedelta(days=RETENTION_DAYS), anonymized_at__isnull=True
        )
    )
    for report in expired:
        document = report.attachment
        SolicitationReport.objects.filter(id=report.id).update(
            reporter_name_encrypted="",
            reporter_contact_encrypted="",
            place="",
            description="",
            impersonator="",
            attachment=None,
            ip_hash="",
            admin_notes="",
            anonymized_at=now,
        )
        if document is not None:
            try:
                delete_stored_document(document.storage_key)
            except Exception:  # stockage indisponible : l'objet chiffre reste illisible sans sa ligne
                logger.warning("Suppression d'une piece de signalement impossible", extra={"documentId": str(document.id)})
            Document.objects.filter(id=document.id).delete()
    return len(expired)
