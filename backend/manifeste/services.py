"""
Signatures du Manifeste GCL-MAN-2026-01 : depot public, confirmation par courriel, validation par l'Incubateur,
liste publique.

- Anti-abus : preuve de travail ALTCHA, champ piege et limite globale par IP des formulaires publics
  (`contact.services.guard_public_submission`), limite propre a la route (`api.SUBMIT_LIMIT`), une seule signature
  active par courriel (empreinte HMAC) ; la reponse est identique que l'adresse ait deja signe ou non.
- Lien de confirmation a usage unique, valable 72 heures : seule l'empreinte du jeton est gardee, effacee a l'usage.
- Decisions de l'Incubateur journalisees (`core.audit.write_audit_log`) ; le courriel et le telephone ne sont
  jamais ecrits dans le journal ni renvoyes par une route publique.
"""

import datetime
import hashlib
import hmac
import secrets

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from core.audit import write_audit_log
from core.crypto import decrypt_text, encrypt_text
from core.errors import ConflictError, NotFoundError, ValidationError
from core.permissions import AuthContext
from manifeste.catalog import FOUNDER, GROUP_TITLES, MANIFESTE_REF, ORGANISATION_OPTIONAL
from manifeste.models import ManifestoSignature, SignatureCategory, SignatureStatus
from notifications.services import enqueue_external_email

TOKEN_TTL = datetime.timedelta(hours=72)
RESEND_DELAY = datetime.timedelta(minutes=10)
S = SignatureStatus


def email_hash(email: str) -> str:
    """Empreinte HMAC du courriel normalise : detection des doublons sans conserver l'adresse en clair."""
    normalized = (email or "").strip().lower()
    return hmac.new(settings.SECRET_KEY.encode(), f"manifeste-email:{normalized}".encode(), hashlib.sha256).hexdigest()


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _site_url(path: str) -> str:
    return f"{settings.APP_URL.rstrip('/')}{path}"


def _issue_token(signature: ManifestoSignature) -> str:
    token = secrets.token_urlsafe(32)
    now = timezone.now()
    signature.confirm_token_hash = _token_hash(token)
    signature.confirm_token_expires_at = now + TOKEN_TTL
    signature.confirmation_sent_at = now
    signature.save(update_fields=["confirm_token_hash", "confirm_token_expires_at", "confirmation_sent_at", "updated_at"])
    return token


def _send_confirmation(signature: ManifestoSignature, email: str) -> None:
    token = _issue_token(signature)
    link = _site_url(f"/manifeste/confirmation?jeton={token}")
    enqueue_external_email(
        email=email,
        title="Confirmez votre signature du Manifeste",
        body=(
            f"Bonjour {signature.full_name},\n\n"
            "Vous avez demandé à signer le Manifeste des Transformateurs et Pionniers Industriels du Congo "
            f"({MANIFESTE_REF}).\n\n"
            f"Pour confirmer votre adresse, ouvrez ce lien (valable 72 heures, utilisable une seule fois) : {link}\n\n"
            "Votre signature sera publiée après sa validation par l'Incubateur Génération Contenu Local. Seuls votre nom, "
            "votre qualité, votre organisation, votre catégorie et votre province sont publiés ; votre courriel et votre "
            "téléphone ne le sont jamais.\n\n"
            "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : rien ne sera publié."
        ),
    )


def submit(data: dict, ip_hash: str = "") -> None:
    """Reponse identique quel que soit l'etat de l'adresse : aucune enumeration des signataires possible."""
    digest = email_hash(data["email"])
    now = timezone.now()
    with transaction.atomic():
        existing = (
            ManifestoSignature.objects.select_for_update().filter(email_hash=digest).exclude(status=S.REJECTED).first()
        )
        if existing is not None:
            recent = existing.confirmation_sent_at and now - existing.confirmation_sent_at < RESEND_DELAY
            if existing.status == S.PENDING_EMAIL and not recent:
                _send_confirmation(existing, data["email"])
            return
        organisation = (data.get("organisation") or "").strip()
        try:
            with transaction.atomic():
                signature = ManifestoSignature.objects.create(
                    full_name=data["full_name"].strip(),
                    quality=data["quality"].strip(),
                    organisation=organisation,
                    category=data["category"],
                    province=data["province"],
                    email_encrypted=encrypt_text(data["email"]),
                    phone_encrypted=encrypt_text(data["phone"].strip()),
                    email_hash=digest,
                    consents_at=now,
                    ip_hash=ip_hash,
                )
        except IntegrityError:
            return  # depot concurrent de la meme adresse
        write_audit_log(
            action="manifeste.signature.submitted",
            resource_type="ManifestoSignature",
            resource_id=signature.id,
            after={"category": signature.category, "province": signature.province},
        )
        _send_confirmation(signature, data["email"])


def confirm(token: str) -> ManifestoSignature:
    digest = _token_hash(token or "")
    with transaction.atomic():
        signature = ManifestoSignature.objects.select_for_update().filter(confirm_token_hash=digest, status=S.PENDING_EMAIL).first()
        if signature is None or not signature.confirm_token_expires_at or signature.confirm_token_expires_at < timezone.now():
            raise NotFoundError("Lien invalide, expiré ou déjà utilisé.")
        signature.status = S.CONFIRMED
        signature.confirmed_at = timezone.now()
        signature.confirm_token_hash = ""  # usage unique
        signature.confirm_token_expires_at = None
        signature.save(update_fields=["status", "confirmed_at", "confirm_token_hash", "confirm_token_expires_at", "updated_at"])
        write_audit_log(action="manifeste.signature.confirmed", resource_type="ManifestoSignature", resource_id=signature.id)
    return signature


# --- Liste publique ---------------------------------------------------------------------------------------------


def public_json(s: ManifestoSignature) -> dict:
    """Seules donnees publiees : nom, qualite, organisation, categorie, province, date de validation."""
    return {
        "full_name": s.full_name,
        "quality": s.quality,
        "organisation": s.organisation or None,
        "category": s.category,
        "category_label": SignatureCategory(s.category).label,
        "province": s.province,
        "validated_at": s.validated_at.date().isoformat() if s.validated_at else None,
    }


def public_list() -> dict:
    rows = list(ManifestoSignature.objects.filter(status=S.VALIDATED).order_by("validated_at", "full_name"))
    groups = []
    for category, title in GROUP_TITLES.items():
        members = [public_json(s) for s in rows if s.category == category]
        groups.append({"category": category, "title": title, "signatories": members})
    return {
        "manifeste_ref": MANIFESTE_REF,
        # La premiere signature permanente est comptee.
        "count": len(rows) + 1,
        "founder": dict(FOUNDER),
        "groups": groups,
    }


# --- Administration -------------------------------------------------------------------------------------------


def attestation_check(s: ManifestoSignature) -> dict | None:
    """
    Categorie « MPME titulaire de l'Attestation GCL » : Attestation GCL d'un compte MPME dont le courriel est celui de la
    signature, ou dont la raison sociale (titulaire de l'attestation, profil entreprise) est l'organisation declaree.
    """
    if s.category != SignatureCategory.MPME_ATTESTATION:
        return None
    from documents import official
    from documents.models import OfficialDocument, OfficialDocumentKind

    email = decrypt_text(s.email_encrypted)
    organisation = s.organisation.strip()
    match = Q(holder__email__iexact=email)
    if organisation:
        match |= Q(holder_name__iexact=organisation) | Q(holder__company_profile__name__iexact=organisation)
    docs = list(
        OfficialDocument.objects.select_related("revocation", "holder")
        .filter(kind=OfficialDocumentKind.ATTESTATION_GCL)
        .filter(match)
        .order_by("-issued_at")[:5]
    )
    if not docs:
        return {"found": False, "message": "Aucune Attestation GCL ne correspond : vérification manuelle par l'Incubateur."}
    statuses = [(official.status_of(d), d) for d in docs]
    status, doc = next(((st, d) for st, d in statuses if st == official.STATUS_VALID), statuses[0])
    return {
        "found": True,
        "matched_on": "email" if doc.holder.email.lower() == email.lower() else "organisation",
        "number": doc.number,
        "holder_name": doc.holder_name,
        "issued_at": doc.issued_at.date().isoformat(),
        "valid_until": doc.valid_until.isoformat() if doc.valid_until else None,
        "status": status,
        "status_label": official.STATUS_LABELS[status],
        "message": None,
    }


def admin_json(s: ManifestoSignature) -> dict:
    data = public_json(s)
    data.update(
        {
            "id": str(s.id),
            # Coordonnees dechiffrees pour la verification par l'Incubateur uniquement (route d'administration).
            "email": decrypt_text(s.email_encrypted),
            "phone": decrypt_text(s.phone_encrypted),
            "status": s.status,
            "status_label": SignatureStatus(s.status).label,
            "is_organisation": s.category not in ORGANISATION_OPTIONAL,
            "identity_verified": s.identity_verified,
            "verification_note": s.verification_note or None,
            "rejection_reason": s.rejection_reason or None,
            "attestation": attestation_check(s) if s.status in (S.CONFIRMED, S.PENDING_EMAIL) else s.attestation_check,
            "is_demo": s.is_demo,
            "created_at": s.created_at.isoformat(),
            "confirmed_at": s.confirmed_at.isoformat() if s.confirmed_at else None,
            "decided_at": s.decided_at.isoformat() if s.decided_at else None,
            "decided_by_name": s.decided_by.full_name if s.decided_by_id else None,
        }
    )
    return data


def admin_list(status: str | None = None) -> dict:
    qs = ManifestoSignature.objects.select_related("decided_by").order_by("-created_at")
    counts = {st: 0 for st in SignatureStatus.values}
    for row in ManifestoSignature.objects.values_list("status", flat=True):
        counts[row] += 1
    if status:
        qs = qs.filter(status=status)
    return {"counts": counts, "items": [admin_json(s) for s in qs[:500]]}


def _locked(signature_id) -> ManifestoSignature:
    import uuid

    try:
        key = uuid.UUID(str(signature_id))
    except ValueError as exc:
        raise NotFoundError("Signature introuvable.") from exc
    signature = ManifestoSignature.objects.select_for_update().filter(id=key).first()
    if signature is None:
        raise NotFoundError("Signature introuvable.")
    return signature


def validate_signature(auth: AuthContext, signature_id, *, identity_verified: bool, note: str) -> ManifestoSignature:
    note = (note or "").strip()
    with transaction.atomic():
        signature = _locked(signature_id)
        if signature.status != S.CONFIRMED:
            raise ConflictError("Seule une signature dont le courriel est confirmé peut être validée.")
        check = attestation_check(signature)
        if signature.category not in ORGANISATION_OPTIONAL:
            # Organisations : verification d'identite (case et note) consignee par l'Incubateur.
            if not identity_verified:
                raise ValidationError("Cochez la vérification d'identité de l'organisation avant de valider.")
            if len(note) < 3:
                raise ValidationError("Consignez la vérification effectuée (note de 3 caractères au moins).")
        now = timezone.now()
        signature.status = S.VALIDATED
        signature.identity_verified = bool(identity_verified)
        signature.verification_note = note
        signature.attestation_check = check
        signature.decided_by_id = auth.user_id
        signature.decided_at = now
        signature.validated_at = now
        signature.rejection_reason = ""
        signature.save()
        write_audit_log(
            user_id=auth.user_id,
            action="manifeste.signature.validated",
            resource_type="ManifestoSignature",
            resource_id=signature.id,
            before={"status": S.CONFIRMED},
            after={
                "status": S.VALIDATED,
                "category": signature.category,
                "identityVerified": signature.identity_verified,
                "note": note or None,
                "attestation": None if check is None else {k: check.get(k) for k in ("found", "number", "status", "matched_on")},
            },
        )
        enqueue_external_email(
            email=decrypt_text(signature.email_encrypted),
            title="Votre signature du Manifeste est publiée",
            body=(
                f"Bonjour {signature.full_name},\n\nVotre signature du Manifeste des Transformateurs et Pionniers Industriels "
                f"du Congo a été validée par l'Incubateur Génération Contenu Local. Elle figure désormais parmi les "
                f"signataires : {_site_url('/manifeste')}\n\nMerci de votre engagement."
            ),
        )
    return signature


def reject_signature(auth: AuthContext, signature_id, *, reason: str) -> ManifestoSignature:
    reason = reason.strip()
    with transaction.atomic():
        signature = _locked(signature_id)
        if signature.status == S.REJECTED:
            raise ConflictError("Cette signature est déjà refusée.")
        before = signature.status
        signature.status = S.REJECTED
        signature.rejection_reason = reason
        signature.decided_by_id = auth.user_id
        signature.decided_at = timezone.now()
        signature.validated_at = None
        signature.confirm_token_hash = ""
        signature.confirm_token_expires_at = None
        signature.save()
        write_audit_log(
            user_id=auth.user_id,
            action="manifeste.signature.rejected",
            resource_type="ManifestoSignature",
            resource_id=signature.id,
            before={"status": before},
            after={"status": S.REJECTED, "reason": reason},
        )
        if before != S.PENDING_EMAIL:
            enqueue_external_email(
                email=decrypt_text(signature.email_encrypted),
                title="Votre signature du Manifeste",
                body=(
                    f"Bonjour {signature.full_name},\n\nL'Incubateur Génération Contenu Local n'a pas pu valider votre signature "
                    f"du Manifeste des Transformateurs et Pionniers Industriels du Congo.\n\nMotif : {reason}\n\n"
                    "Vous pouvez déposer une nouvelle signature en corrigeant les informations concernées."
                ),
            )
    return signature
