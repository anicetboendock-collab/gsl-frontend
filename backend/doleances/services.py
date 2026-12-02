"""Depot, suivi et traitement des signalements du Barometre citoyen de l'acceptabilite (anciennes doleances citoyennes)."""
import secrets
from datetime import timedelta
from statistics import median

from django.db import IntegrityError, transaction
from django.utils import timezone

from arbitrage.models import EntityKind, EvaluatedEntity
from core.audit import write_audit_log
from core.crypto import encrypt_text
from core.errors import ConflictError, ForbiddenError, NotFoundError, PayloadTooLargeError, ValidationError
from core.permissions import AuthContext
from doleances.models import Grievance, GrievanceChannel, GrievanceStatus

# Photo facultative du formulaire « Faire entendre votre voix » : JPEG, PNG ou PDF, 10 Mo au plus (type reel verifie).
PHOTO_TYPES = {"image/jpeg", "image/png", "application/pdf"}
PHOTO_MAX_BYTES = 10 * 1024 * 1024

# Alphabet sans caracteres ambigus (0/O, 1/I/L) : le code est recopie a la main.
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
ACKNOWLEDGE_WITHIN = timedelta(hours=72)
TRANSITIONS = {
    GrievanceStatus.RECEIVED: {GrievanceStatus.ACKNOWLEDGED, GrievanceStatus.IN_PROGRESS, GrievanceStatus.RESOLVED, GrievanceStatus.REJECTED},
    GrievanceStatus.ACKNOWLEDGED: {GrievanceStatus.IN_PROGRESS, GrievanceStatus.RESOLVED, GrievanceStatus.REJECTED},
    GrievanceStatus.IN_PROGRESS: {GrievanceStatus.RESOLVED, GrievanceStatus.REJECTED},
}
CLOSED = {GrievanceStatus.RESOLVED, GrievanceStatus.REJECTED}


def _tracking_code() -> str:
    raw = "".join(secrets.choice(CODE_ALPHABET) for _ in range(8))
    return f"DOL-{raw[:4]}-{raw[4:]}"


def concessions():
    return EvaluatedEntity.objects.filter(kind=EntityKind.PRINCIPAL).order_by("name")


def photo_max_bytes() -> int:
    from django.conf import settings

    return min(PHOTO_MAX_BYTES, settings.MAX_UPLOAD_SIZE_BYTES)


def _store_photo(data: bytes, original_name: str):
    """Televersement securise des pieces (meme chaine que « Signaler une sollicitation suspecte »)."""
    from accounts.models import User
    from core.enums import DocumentConfidentiality, UserStatus
    from core.storage import detect_mime
    from documents.services import upload_document

    if len(data) > photo_max_bytes():
        raise PayloadTooLargeError("Photo trop volumineuse (10 Mo au plus).")
    if detect_mime(data) not in PHOTO_TYPES:
        raise ValidationError("Photo : image JPEG ou PNG, ou document PDF.")
    # Proprietaire technique de la piece : le premier administrateur actif (aucun compte cote citoyen).
    owner = User.objects.filter(roles__role="ADMIN", status=UserStatus.ACTIVE).order_by("created_at").first()
    if owner is None:
        raise ConflictError("La photo ne peut pas être reçue pour le moment. Envoyez votre signalement sans photo.")
    return upload_document(data, (original_name or "photo")[:255], str(owner.id), DocumentConfidentiality.CONFIDENTIAL)


def submit(data: dict, auth: AuthContext | None, photo: bytes | None = None, photo_name: str = "") -> Grievance:
    """`auth` n'est fourni que pour une brigade (canal APP) ; tout autre depot est public et anonyme."""
    entity = None
    other = (data.get("other_entity") or "").strip()
    if data.get("entity_id"):
        entity = concessions().filter(id=data["entity_id"]).first()
        if not entity:
            raise NotFoundError("Entreprise ou site introuvable.")
        other = ""
    elif len(other) < 2:
        raise ValidationError("Indiquez l'entreprise ou le site concerné.")
    channel = GrievanceChannel.APP if auth else GrievanceChannel.WEB
    client_id = data.get("client_grievance_id") if auth else None
    if client_id:
        existing = Grievance.objects.filter(client_grievance_id=client_id).first()
        if existing:
            if str(existing.submitted_by_id) != auth.user_id:
                raise ConflictError("Identifiant de doleance deja utilise.")
            return existing
    contact = (data.get("contact") or "").strip()
    stored_photo = _store_photo(photo, photo_name) if photo else None
    for _ in range(5):
        try:
            with transaction.atomic():
                grievance = Grievance.objects.create(
                    tracking_code=_tracking_code(),
                    entity=entity,
                    other_entity=other,
                    photo=stored_photo,
                    chefferie=data["chefferie"].strip(),
                    category=data["category"],
                    description=data["description"].strip(),
                    contact_encrypted=encrypt_text(contact) if contact else "",
                    channel=channel,
                    submitted_by_id=auth.user_id if auth else None,
                    client_grievance_id=client_id,
                )
            break
        except IntegrityError:
            continue
    else:
        raise ConflictError("Enregistrement impossible, veuillez reessayer.")
    # Aucune donnee identifiante dans le journal : ni contact, ni adresse IP.
    write_audit_log(
        user_id=auth.user_id if auth else None,
        action="grievance.submitted",
        resource_type="Grievance",
        resource_id=grievance.id,
        after={
            "entityId": str(entity.id) if entity else None,
            "otherEntity": bool(other),
            "category": grievance.category,
            "channel": channel,
            "photo": stored_photo is not None,
        },
    )
    return grievance


def parse_uuid(value: str):
    import uuid

    try:
        return uuid.UUID(value)
    except ValueError as exc:
        raise ValidationError("Identifiant de concession invalide.") from exc


def track(code: str) -> Grievance:
    grievance = Grievance.objects.filter(tracking_code=code.strip().upper()).first()
    if not grievance:
        raise NotFoundError("Aucun dossier ne correspond à ce code.")
    return grievance


def visible_to(auth: AuthContext):
    qs = Grievance.objects.select_related("entity").order_by("-created_at")
    if auth.has("grievance:manage-all"):
        return qs
    if auth.has("grievance:manage-own"):
        return qs.filter(entity__owner_id=auth.user_id)
    if auth.has("grievance:submit"):
        return qs.filter(submitted_by_id=auth.user_id)
    raise ForbiddenError()


@transaction.atomic
def handle(auth: AuthContext, grievance_id, status: str, response: str) -> Grievance:
    # `of=("self",)` : l'entite est facultative (jointure externe), seule la ligne du signalement est verrouillee.
    grievance = visible_to(auth).select_for_update(of=("self",)).filter(id=grievance_id).first()
    if not grievance:
        raise NotFoundError("Signalement introuvable.")
    if not (auth.has("grievance:manage-all") or auth.has("grievance:manage-own")):
        raise ForbiddenError()
    if status not in TRANSITIONS.get(grievance.status, set()):
        raise ConflictError(f"Transition {grievance.status} → {status} impossible.")
    if status in CLOSED and len(response.strip()) < 10:
        raise ValidationError("Une reponse motivee est requise pour clore un signalement.")
    before = grievance.status
    now = timezone.now()
    grievance.status = status
    if response.strip():
        grievance.response = response.strip()
    if not grievance.acknowledged_at:
        grievance.acknowledged_at = now
    if status in CLOSED:
        grievance.closed_at = now
    grievance.handled_by_id = auth.user_id
    grievance.save()
    write_audit_log(
        user_id=auth.user_id,
        action="grievance.handled",
        resource_type="Grievance",
        resource_id=grievance.id,
        before={"status": before},
        after={"status": status},
    )
    return grievance


def statistics(auth: AuthContext, entity_id=None) -> dict:
    """Indicateurs utiles a la notation du critere AC5.1 (accessibilite et efficacite du traitement)."""
    qs = visible_to(auth)
    if entity_id:
        qs = qs.filter(entity_id=entity_id)
    items = list(qs.values("status", "created_at", "acknowledged_at", "closed_at", "category"))
    now = timezone.now()
    closed = [g for g in items if g["status"] in CLOSED]
    resolved = [g for g in items if g["status"] == GrievanceStatus.RESOLVED]
    ack_hours = [(g["acknowledged_at"] - g["created_at"]).total_seconds() / 3600 for g in items if g["acknowledged_at"]]
    close_days = [(g["closed_at"] - g["created_at"]).total_seconds() / 86400 for g in closed]
    by_category: dict[str, int] = {}
    for g in items:
        by_category[g["category"]] = by_category.get(g["category"], 0) + 1
    return {
        "total": len(items),
        "open": len(items) - len(closed),
        "resolved": len(resolved),
        "resolutionRate": round(100 * len(resolved) / len(closed), 1) if closed else None,
        "overdueAcknowledgements": sum(
            1 for g in items if g["status"] == GrievanceStatus.RECEIVED and now - g["created_at"] > ACKNOWLEDGE_WITHIN
        ),
        "medianAcknowledgementHours": round(median(ack_hours), 1) if ack_hours else None,
        "medianClosingDays": round(median(close_days), 1) if close_days else None,
        "byCategory": by_category,
    }


def photo(auth: AuthContext, grievance_id) -> tuple[bytes, object]:
    """Photo jointe, dechiffree : Programme seulement (`grievance:manage-all`), jamais l'entreprise visee. Journalise."""
    from core.storage import retrieve_decrypted_document

    if not auth.has("grievance:manage-all"):
        raise ForbiddenError()
    grievance = Grievance.objects.select_related("photo").filter(id=grievance_id).first()
    if not grievance or grievance.photo is None:
        raise NotFoundError("Aucune photo.")
    document = grievance.photo
    if not document.is_usable:
        raise ConflictError("La photo est en cours d'analyse antivirale ou a été bloquée.")
    write_audit_log(user_id=auth.user_id, action="grievance.photo", resource_type="Grievance", resource_id=grievance.id)
    return retrieve_decrypted_document(document.storage_key), document
