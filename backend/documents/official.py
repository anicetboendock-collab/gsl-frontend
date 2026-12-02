"""
Documents officiels delivres par l'Incubateur via la plateforme (dossier des contenus, Partie C,
« Regles communes ») : numerotes, dates, non modifiables, verifiables publiquement par leur code.

- Emission automatique : accuse de reception a la soumission d'une candidature
  (`applications.services.submit_application`) ; rapport TCO lorsqu'un dossier est accepte par
  le Jury Special (`tco.services.decide`). Les deux sont idempotents (contrainte d'unicite par
  origine).
- Emission manuelle par l'administration (`official-document:issue`) a partir d'un type,
  d'un objet et d'une duree de validite.
- La revocation est un evenement distinct en ajout seul ; le document reste verifiable.
"""

import datetime
import hashlib
import json
import logging
import re
import secrets

from django.db import IntegrityError, transaction
from django.utils import timezone

from accounts.models import User
from core.audit import write_audit_log
from core.errors import ConflictError, NotFoundError, ValidationError
from documents.models import (
    Document,
    OfficialDocument,
    OfficialDocumentCounter,
    OfficialDocumentKind,
    OfficialDocumentRevocation,
)
from notifications.services import enqueue_notification

logger = logging.getLogger("documents")

K = OfficialDocumentKind

PREFIXES = {
    K.ACCUSE_RECEPTION: "ACR",
    K.CONVENTION_TRIPARTITE: "CONV",
    K.CONVENTION_COINCUBATION: "CONV",
    K.CONVENTION_ACCUEIL: "CONV",
    K.ACCORD_CONFIDENTIALITE: "CONV",
    K.DECISION_JURY: "DEC",
    K.RAPPORT_TCO: "TCO",
    K.RAPPORT_DIAGNOSTIC_IVP: "RAP",
    K.RAPPORT_DIAGNOSTIC_PREVENTIF: "RAP",
    K.RAPPORT_SCORE: "RAP",
    K.RAPPORT_SUIVI: "RAP",
    K.RAPPORT_APPARIEMENT: "RAP",
    K.PLAN_MISE_A_NIVEAU: "RAP",
    K.PLAN_TRIENNAL: "RAP",
    K.DOSSIER_REFERENCEMENT: "RAP",
    K.PROPOSITION_LICENCE: "PROP",
}
# Attestations et certificats : prefixe ATT (GCL-ATT-2026-000123).
DEFAULT_PREFIX = "ATT"

# Durees de validite par defaut (en annees) ; l'administration peut les preciser a l'emission.
DEFAULT_VALIDITY_YEARS = {K.ATTESTATION_GCL: 2}

# Alphabet sans caracteres ambigus (0/O, 1/I/L) pour un code saisi a la main.
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
CODE_RE = re.compile(r"^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$")

STATUS_VALID, STATUS_EXPIRED, STATUS_REVOKED = "VALID", "EXPIRED", "REVOKED"
STATUS_LABELS = {STATUS_VALID: "Valide", STATUS_EXPIRED: "Expirée", STATUS_REVOKED: "Révoquée"}

COMPANY_KINDS = {
    K.RAPPORT_DIAGNOSTIC_IVP,
    K.PLAN_MISE_A_NIVEAU,
    K.ATTESTATION_GCL,
    K.DOSSIER_REFERENCEMENT,
    K.RAPPORT_SUIVI,
    K.RAPPORT_DIAGNOSTIC_PREVENTIF,
    K.RAPPORT_SCORE,
    K.PLAN_TRIENNAL,
    K.CONVENTION_COINCUBATION,
}


# --- Numerotation et code de verification -----------------------------------------------------------------


def prefix_for(kind: str) -> str:
    return PREFIXES.get(kind, DEFAULT_PREFIX)


def _next_number(prefix: str, year: int) -> str:
    """Numero sequentiel par prefixe et par annee, sous verrou de ligne (aucun doublon ni trou concurrent)."""
    OfficialDocumentCounter.objects.get_or_create(prefix=prefix, year=year)
    counter = OfficialDocumentCounter.objects.select_for_update().get(prefix=prefix, year=year)
    counter.value += 1
    counter.save(update_fields=["value"])
    return f"GCL-{prefix}-{year}-{counter.value:06d}"


def new_verification_code() -> str:
    raw = "".join(secrets.choice(CODE_ALPHABET) for _ in range(12))
    return f"{raw[:4]}-{raw[4:8]}-{raw[8:]}"


def normalize_code(value: str) -> str | None:
    """Accepte le code avec ou sans tirets, en minuscules ou majuscules, avec espaces."""
    compact = re.sub(r"[\s\-]", "", value or "").upper()
    if len(compact) != 12 or not compact.isalnum():
        return None
    return f"{compact[:4]}-{compact[4:8]}-{compact[8:]}"


# --- Titulaire ----------------------------------------------------------------------------------------------


def company_name_of(user: User) -> str:
    """Raison sociale connue de la plateforme (profil entreprise, puis entite evaluee)."""
    from django.core.exceptions import ObjectDoesNotExist

    try:
        name = user.company_profile.name
        if name:
            return name
    except ObjectDoesNotExist:  # profil absent
        name = ""
    from arbitrage.models import EvaluatedEntity

    entity = EvaluatedEntity.objects.filter(owner_id=user.id).order_by("created_at").first()
    return entity.name if entity else ""


def default_holder_name(user: User, kind: str) -> str:
    if kind in COMPANY_KINDS:
        return company_name_of(user) or user.full_name
    return user.full_name


# --- Statut ---------------------------------------------------------------------------------------------------


def revocation_of(doc: OfficialDocument) -> OfficialDocumentRevocation | None:
    try:
        return doc.revocation
    except OfficialDocumentRevocation.DoesNotExist:
        return None


def status_of(doc: OfficialDocument, today: datetime.date | None = None) -> str:
    if revocation_of(doc) is not None:
        return STATUS_REVOKED
    today = today or timezone.localdate()
    if doc.valid_until and doc.valid_until < today:
        return STATUS_EXPIRED
    return STATUS_VALID


def _content_hash(payload: dict) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False, default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def sealed_payload(doc: OfficialDocument) -> dict:
    return {
        "numero": doc.number,
        "code": doc.verification_code,
        "type": doc.kind,
        "titre": doc.title,
        "objet": doc.object,
        "titulaire": doc.holder_name,
        "titulaireId": str(doc.holder_id),
        "delivreLe": doc.issued_at.isoformat(),
        "valableJusquAu": doc.valid_until.isoformat() if doc.valid_until else None,
        "origine": {"type": doc.source_type, "id": doc.source_id} if doc.source_type else None,
        "pieceJointe": str(doc.attachment_id) if doc.attachment_id else None,
        "metadonnees": doc.metadata,
    }


# --- Emission ---------------------------------------------------------------------------------------------------


def issue(
    *,
    holder: User,
    kind: str,
    title: str,
    object: str,
    valid_until: datetime.date | None = None,
    holder_name: str | None = None,
    source_type: str = "",
    source_id: str = "",
    metadata: dict | None = None,
    attachment: Document | None = None,
    issued_by_id=None,
) -> OfficialDocument:
    if kind not in K.values:
        raise ValidationError("Type de document officiel inconnu.")
    now = timezone.now()
    if valid_until is None and kind in DEFAULT_VALIDITY_YEARS:
        today = timezone.localdate(now)
        years = DEFAULT_VALIDITY_YEARS[kind]
        try:
            valid_until = today.replace(year=today.year + years)
        except ValueError:  # 29 fevrier
            valid_until = today.replace(year=today.year + years, day=28)
    with transaction.atomic():
        doc = OfficialDocument(
            number=_next_number(prefix_for(kind), timezone.localdate(now).year),
            verification_code=new_verification_code(),
            kind=kind,
            title=title.strip()[:220],
            object=object.strip(),
            holder=holder,
            holder_name=(holder_name or default_holder_name(holder, kind)).strip()[:220],
            issued_at=now,
            valid_until=valid_until,
            source_type=source_type,
            source_id=str(source_id) if source_id else "",
            attachment=attachment,
            metadata=metadata or {},
            issued_by_id=issued_by_id,
        )
        doc.content_hash = _content_hash(sealed_payload(doc))
        doc.save(force_insert=True)
        write_audit_log(
            user_id=issued_by_id,
            action="official_document.issued",
            resource_type="OfficialDocument",
            resource_id=doc.id,
            after={"number": doc.number, "kind": kind, "holderId": str(holder.id), "source": source_type or None},
        )
        enqueue_notification(
            user_id=holder.id,
            type="STATUS_CHANGED",
            channel="IN_APP",
            title="Nouveau document officiel",
            body=f"« {doc.title} » (n° {doc.number}) est disponible dans votre espace « Mes documents ».",
            metadata={"kind": "OFFICIAL_DOCUMENT_ISSUED", "officialDocumentId": str(doc.id)},
        )
    return doc


def _already_issued(kind: str, source_type: str, source_id: str) -> OfficialDocument | None:
    return OfficialDocument.objects.filter(kind=kind, source_type=source_type, source_id=str(source_id)).first()


def issue_application_receipt(application_id) -> OfficialDocument | None:
    """Accuse de reception de candidature, delivre une seule fois par candidature soumise."""
    from applications.models import Application

    application = Application.objects.select_related("user", "guichet", "problem__company").filter(id=application_id).first()
    if application is None or application.submitted_at is None:
        return None
    existing = _already_issued(K.ACCUSE_RECEPTION, "Application", application.id)
    if existing:
        return existing
    subject = f"Candidature au guichet « {application.guichet.name} »"
    if application.problem_id:
        subject += f", en réponse au verrou « {application.problem.title} »"
    submitted = timezone.localtime(application.submitted_at).strftime("%d/%m/%Y à %H:%M")
    try:
        return issue(
            holder=application.user,
            kind=K.ACCUSE_RECEPTION,
            title="Accusé de réception de candidature",
            object=f"{subject}. Candidature soumise sur la plateforme le {submitted}.",
            source_type="Application",
            source_id=str(application.id),
            metadata={"applicationId": str(application.id), "guichet": application.guichet.name},
        )
    except IntegrityError:  # emission concurrente : la contrainte d'unicite garantit un seul accuse
        return _already_issued(K.ACCUSE_RECEPTION, "Application", application.id)


def issue_tco_report(version_id) -> OfficialDocument | None:
    """Rapport TCO d'une version acceptee par le Jury Special, range dans l'espace de son porteur."""
    from tco import engine
    from tco.models import TcoVersion
    from tco.pdf import TOOL_VERSION

    version = TcoVersion.objects.select_related("dossier__owner").filter(id=version_id).first()
    if version is None:
        return None
    existing = _already_issued(K.RAPPORT_TCO, "TcoVersion", version.id)
    if existing:
        return existing
    dossier = version.dossier
    try:
        return issue(
            holder=dossier.owner,
            kind=K.RAPPORT_TCO,
            title=f"Rapport TCO : {engine.TOOL_LABELS[dossier.tool]}",
            object=(
                f"« {dossier.title} » ({engine.TAB_LABELS[dossier.tab]}), version {version.number} acceptée par le Jury Spécial. "
                f"Empreinte SHA-256 : {version.fingerprint}. Version de l'outil : {TOOL_VERSION} ; "
                f"paramètres de référence v{version.params_version}."
            ),
            holder_name=version.author_organisation or dossier.owner.full_name,
            source_type="TcoVersion",
            source_id=str(version.id),
            metadata={
                "dossierId": str(dossier.id),
                "version": version.number,
                "fingerprint": version.fingerprint,
                "paramsVersion": version.params_version,
                "toolVersion": TOOL_VERSION,
                "tool": dossier.tool,
            },
        )
    except IntegrityError:
        return _already_issued(K.RAPPORT_TCO, "TcoVersion", version.id)


def safely(func, *args) -> None:
    """Un declencheur automatique ne doit jamais faire echouer l'action metier qui l'a provoque."""
    try:
        func(*args)
    except Exception:
        logger.exception("Emission automatique d'un document officiel impossible", extra={"trigger": func.__name__})


# --- Revocation -------------------------------------------------------------------------------------------------


def revoke(doc_id, reason: str, user_id) -> OfficialDocumentRevocation:
    reason = (reason or "").strip()
    if len(reason) < 5:
        raise ValidationError("Motivez la révocation (5 caractères au moins).")
    with transaction.atomic():
        doc = OfficialDocument.objects.select_for_update().filter(id=doc_id).first()
        if doc is None:
            raise NotFoundError("Document officiel introuvable.")
        if revocation_of(doc) is not None:
            raise ConflictError("Ce document est déjà révoqué.")
        revocation = OfficialDocumentRevocation.objects.create(document=doc, reason=reason, revoked_by_id=user_id)
        write_audit_log(
            user_id=user_id,
            action="official_document.revoked",
            resource_type="OfficialDocument",
            resource_id=doc.id,
            after={"number": doc.number, "reason": reason},
        )
        enqueue_notification(
            user_id=doc.holder_id,
            type="STATUS_CHANGED",
            channel="IN_APP",
            title="Document officiel révoqué",
            body=f"« {doc.title} » (n° {doc.number}) a été révoqué : {reason}",
            metadata={"kind": "OFFICIAL_DOCUMENT_REVOKED", "officialDocumentId": str(doc.id)},
        )
    return revocation


# --- Lecture ------------------------------------------------------------------------------------------------------


def find_by_code(code: str) -> OfficialDocument:
    normalized = normalize_code(code)
    doc = OfficialDocument.objects.select_related("revocation").filter(verification_code=normalized).first() if normalized else None
    if doc is None:
        raise NotFoundError("Aucun document ne correspond à ce code.")
    return doc


def public_view(doc: OfficialDocument) -> dict:
    """Seules donnees exposees par la page publique : titulaire, objet, delivrance, validite, statut."""
    status = status_of(doc)
    return {
        "code": doc.verification_code,
        "holder": doc.holder_name,
        "title": doc.title,
        "object": doc.object,
        "issued_at": doc.issued_at.date().isoformat(),
        "valid_until": doc.valid_until.isoformat() if doc.valid_until else None,
        "status": status,
        "status_label": STATUS_LABELS[status],
    }


def document_json(doc: OfficialDocument, *, admin: bool = False) -> dict:
    status = status_of(doc)
    revocation = revocation_of(doc)
    data = {
        "id": str(doc.id),
        "number": doc.number,
        "verification_code": doc.verification_code,
        "kind": doc.kind,
        "kind_label": K(doc.kind).label,
        "title": doc.title,
        "object": doc.object,
        "holder_name": doc.holder_name,
        "issued_at": doc.issued_at.isoformat(),
        "valid_until": doc.valid_until.isoformat() if doc.valid_until else None,
        "status": status,
        "status_label": STATUS_LABELS[status],
        "revoked_at": revocation.revoked_at.isoformat() if revocation else None,
        "revocation_reason": revocation.reason if revocation else None,
        "has_attachment": bool(doc.attachment_id),
        "source_type": doc.source_type or None,
    }
    if admin:
        data.update(
            {
                "holder_id": str(doc.holder_id),
                "holder_email": doc.holder.email,
                "content_hash": doc.content_hash,
                "issued_by_name": doc.issued_by.full_name if doc.issued_by_id else None,
            }
        )
    return data
