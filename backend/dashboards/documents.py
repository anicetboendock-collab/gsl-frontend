"""
Espace « Mes documents » d'un tableau de bord : rubriques « A consulter », « A deposer » et
« Mes documents officiels » (dossier des contenus v7.5, Partie C, p. 153 a 162).

Les pieces sont deposees en deux temps : televersement par POST /documents (verification du
type reel, neutralisation, chiffrement, antivirus), puis rattachement a la piece attendue
(controle du format et de la taille propres a la piece). L'administration les examine
(`document:review-pieces`) : validee, ou a corriger avec un motif ; le titulaire est prevenu.
"""

import logging

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from accounts.models import User
from core.audit import write_audit_log
from core.enums import ScanStatus
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.internal_access import enforce_internal_mfa
from core.permissions import AuthContext
from dashboards import catalog
from dashboards.models import PieceStatus, PieceSubmission
from dashboards.spaces import Space
from documents import official
from documents.library_files import RESTRICTED_CODES, VALIDATED_CODES
from documents.models import Document, LibraryDocument, OfficialDocument, OfficialDocumentKind
from documents.templates_builder import TEMPLATES, template_path
from notifications.services import enqueue_notification

logger = logging.getLogger("dashboards")

TO_SUBMIT, PROVIDED = "TO_SUBMIT", "PROVIDED"
STATUS_LABELS = {
    TO_SUBMIT: "À déposer",
    PieceStatus.IN_REVIEW: "En vérification",
    PieceStatus.VALIDATED: "Validée",
    PieceStatus.CORRECTION: "À corriger",
    PROVIDED: "Fournie",
}
FORMAT_LABELS = {
    "application/pdf": "PDF",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word (.docx)",
}
LIBRARY_DOWNLOAD = "/api/v1/bibliotheque/{id}/fichier"
LIBRARY_CODE_DOWNLOAD = "/api/v1/bibliotheque/code/{code}/fichier"
TEMPLATE_DOWNLOAD = "/api/v1/modeles/{code}"
# Travaux des candidats que l'encadreur et le centre d'accueil peuvent relire.
WORK_PIECES = ("resume-projet", "plan-recherche", "rapport-mi-parcours", "memoire-final", "livrable-technique")


def _mb(size: int) -> str:
    return f"{size // (1024 * 1024)} Mo"


# --- A consulter ------------------------------------------------------------------------------------------


def _library_entry(code: str) -> LibraryDocument | None:
    entry = (
        LibraryDocument.objects.select_related("document")
        .filter(code=code, is_published=True, document__isnull=False)
        .order_by("-updated_at")
        .first()
    )
    if entry is None or not entry.document.is_usable:
        return None
    return entry


def _library_json(entry: LibraryDocument) -> dict:
    return {
        "library_id": str(entry.id),
        "href": LIBRARY_DOWNLOAD.format(id=entry.id),
        "version": entry.version or None,
        "file_name": entry.document.original_name,
        "size_bytes": entry.document.size_bytes,
    }


def audience_of(user: User | None, space: Space) -> str:
    """Institutions : autorite ("") ou acheteur public ; les autres profils voient toutes leurs lignes."""
    if space.profile == "institution":
        return catalog.institution_audience(user)
    return catalog.ACHETEUR


def purpose_of(code: str) -> list[str] | None:
    """Encadre « A quoi sert ce document ? » (tableaux de bord MPME et donneurs d'ordre)."""
    return list(catalog.PURPOSES[code]) if code else None


def download_href(target: str) -> str:
    return target if target.startswith("/") else LIBRARY_CODE_DOWNLOAD.format(code=target)


def consult_items(space: Space, audience: str = catalog.ACHETEUR) -> list[dict]:
    items = []
    for item in catalog.CONSULT.get(space.profile, []):
        if item.spaces and space.code not in item.spaces:
            continue
        if item.audience and item.audience != audience:
            continue
        row = {
            "code": item.code,
            "title": item.title,
            "kind": item.kind,
            "status": "AVAILABLE",
            "href": None,
            "companion": None,
            "links": [{"label": label, "href": href} for label, href in item.links],
            "purpose": purpose_of(item.purpose),
        }
        if item.kind == "request":
            # Pack Maturite 2027, offre de services : remis sur demande, jamais telechargeable ici.
            row.update({"status": "ON_REQUEST", "href": "/contact"})
        elif item.kind == "public" and not item.href:
            # Plusieurs fichiers publics sur la meme ligne : `links` seulement.
            if not item.links:
                row["status"] = "COMING_SOON"
        elif item.kind == "library":
            entry = _library_entry(item.code)
            if entry:
                row.update(_library_json(entry))
            else:
                row["status"] = "COMING_SOON"
        elif item.kind == "template":
            template = TEMPLATES[item.href]
            if template_path(item.href) is None:
                row["status"] = "COMING_SOON"
            else:
                row.update({"href": TEMPLATE_DOWNLOAD.format(code=item.href), "file_name": template.filename})
        else:
            row["href"] = item.href.replace("{base}", space.base)
        if item.companion:
            entry = _library_entry(item.companion)
            row["companion"] = {
                "code": item.companion,
                "title": item.companion_title,
                "status": "AVAILABLE" if entry else "COMING_SOON",
                **(_library_json(entry) if entry else {"href": None}),
            }
        items.append(row)
    # Documents supplementaires publies par l'administration pour cet espace.
    known = set(catalog.LIBRARY_CODES) | set(catalog.TOOL_DOWNLOADS)
    # Fiches a acces restreint (modele economique) : servies par leur propre rubrique, jamais ici.
    known |= set(RESTRICTED_CODES)
    extras = (
        LibraryDocument.objects.select_related("document")
        .filter(is_published=True, document__isnull=False)
        .exclude(code__in=known)
        .order_by("title")
    )
    for entry in extras:
        if entry.audiences and space.code not in entry.audiences:
            continue
        if not entry.document.is_usable:
            continue
        items.append(
            {
                "code": entry.code or f"bibliotheque-{entry.id}",
                "title": entry.title,
                "kind": "library",
                "status": "AVAILABLE",
                "companion": None,
                "description": entry.description or None,
                **_library_json(entry),
            }
        )
    return items


def can_read_library(auth: AuthContext, entry: LibraryDocument) -> bool:
    from dashboards.spaces import spaces_of

    if entry.code in RESTRICTED_CODES:
        # Roles admis seulement (ADMIN compris s'il est cite) ; MFA exigee des roles internes (Economiste en chef).
        if not any(role in RESTRICTED_CODES[entry.code] for role in auth.roles):
            return False
        if entry.code in VALIDATED_CODES:
            # Note GCL-SITE-2026-11-TRA : budget du Programme, comptes valides par la Coordination Generale seulement.
            from documents.partner_access import is_validated_partner

            if not is_validated_partner(auth):
                return False
        enforce_internal_mfa(auth)
        return (entry.is_published and entry.document_id is not None) or auth.is_admin()
    if not entry.is_published or entry.document_id is None:
        return auth.is_admin()
    if auth.is_admin():
        return True
    user_spaces = spaces_of(auth.roles)
    if entry.code in catalog.BUYER_DOWNLOADS and "PUBLIC_BUYER" in auth.roles:
        return True
    if entry.code in catalog.TOOL_DOWNLOADS:
        return any(s.profile in catalog.TOOL_DOWNLOADS[entry.code] for s in user_spaces)
    if entry.code in catalog.LIBRARY_CODES:
        # Document du catalogue : ouvert aux profils dont la rubrique « A consulter » le cite.
        profiles = {
            profile for profile, items in catalog.CONSULT.items() for item in items if item.code == entry.code or item.companion == entry.code
        }
        return any(s.profile in profiles for s in user_spaces)
    return bool(user_spaces) and (not entry.audiences or any(s.code in entry.audiences for s in user_spaces))


def can_read_template(auth: AuthContext, code: str) -> bool:
    from dashboards.spaces import profiles_of

    if auth.is_admin():
        return True
    return bool(profiles_of(auth.roles) & set(catalog.TEMPLATE_PROFILES.get(code, ())))


# --- A deposer --------------------------------------------------------------------------------------------


def _latest_submissions(user_id, profile: str) -> dict[str, PieceSubmission]:
    latest: dict[str, PieceSubmission] = {}
    rows = (
        PieceSubmission.objects.select_related("document")
        .filter(user_id=user_id, profile=profile)
        .exclude(status=PieceStatus.REPLACED)
        .order_by("-created_at")
    )
    for row in rows:
        latest.setdefault(row.piece_code, row)
    return latest


def _kyu_validated(user_id) -> bool:
    try:
        from kyu.models import KyuDossier

        return KyuDossier.objects.filter(user_id=user_id, status="VALIDATED").exists()
    except Exception:  # module KYU indisponible : la piece reste a deposer
        logger.exception("Etat KYU indisponible")
        return False


def reused_piece(piece: catalog.Piece, user: User, space: Space) -> str | None:
    """Piece deja recueillie ailleurs sur la plateforme : libelle a afficher a la place du depot."""
    if piece.reuse == "kyu" and space.code == "etudiant" and _kyu_validated(user.id):
        # Les pieces KYU ne sont jamais exposees ici : seule la mention de leur verification l'est.
        return "Fournie lors de la vérification KYU"
    if piece.reuse == "supervisor":
        from applications.models import ApplicationEndorsement

        endorsement = (
            ApplicationEndorsement.objects.select_related("user")
            .filter(application__user_id=user.id, kind="SUPERVISOR", status="ACCEPTED")
            .order_by("-decided_at")
            .first()
        )
        if endorsement and endorsement.user_id:
            return f"Accord donné sur la plateforme par {endorsement.user.full_name}"
    if piece.reuse.startswith("tech-"):
        return _technology_reuse(piece.reuse[5:], user)
    if piece.reuse == "fiche-enregistrement":
        return _registration_reuse(user, space)
    if piece.reuse == "endorsements":
        from applications.models import ApplicationEndorsement

        count = ApplicationEndorsement.objects.filter(user_id=user.id, kind="SUPERVISOR", status="ACCEPTED").count()
        if count:
            return f"Accord donné sur la plateforme pour {count} étudiant{'s' if count > 1 else ''}"
    return None


# Profil de pieces -> fiche d'enregistrement remplie en ligne (« Ma fiche d'enregistrement »).
REGISTRATION_KIND_BY_PROFILE = {
    "candidat": "ETUDIANT",
    "donneur-ordre": "DONNEUR_ORDRES",
    "institution": "DONNEUR_ORDRES",
    "laboratoire": "LABORATOIRE",
}


def _registration_reuse(user: User, space: Space) -> str | None:
    kind = REGISTRATION_KIND_BY_PROFILE.get(space.profile)
    if kind is None:
        return None
    try:
        from registration.services import reused_label
    except ImportError:  # module des fiches absent : la piece reste a deposer
        return None
    return reused_label(user.id, kind)


def _technology_reuse(what: str, user: User) -> str | None:
    """Pieces du detenteur deja recueillies par le Guichet international (accord signe en ligne, fiche, pieces jointes)."""
    try:
        from technologies import services as tech
        from technologies.models import Technology, TechnologyDocument
    except ImportError:
        return None
    if what == "nda":
        acceptance = tech.current_acceptance(user.id)
        if acceptance is None:
            return None
        return f"Signé en ligne le {timezone.localtime(acceptance.accepted_at).strftime('%d/%m/%Y')}"
    if what == "fiche":
        technology = Technology.objects.filter(owner_id=user.id).exclude(status="DRAFT").order_by("-updated_at").first()
        return f"Fiche remplie en ligne : « {technology.title} »" if technology else None
    kinds = {"LICENCE_TERMS": ("LICENCE_TERMS", "COMPANY")}.get(what, (what,))
    link = (
        TechnologyDocument.objects.select_related("technology")
        .filter(technology__owner_id=user.id, kind__in=kinds)
        .order_by("-created_at")
        .first()
    )
    return f"Fournie avec votre technologie « {link.technology.title} »" if link else None


def _document_json(doc: Document) -> dict:
    return {
        "id": str(doc.id),
        "original_name": doc.original_name,
        "size_bytes": doc.size_bytes,
        "mime_type": doc.mime_type,
        "scan_status": doc.scan_status,
        "created_at": doc.created_at.isoformat(),
    }


def piece_states(user: User, space: Space) -> list[dict]:
    latest = _latest_submissions(user.id, space.profile)
    pieces = catalog.pieces_for(space.profile, space.code, audience_of(user, space))
    today = timezone.localdate()
    gate = next((p for p in pieces if p.gate), None)
    gate_open = gate is None or gate.code in latest or reused_piece(gate, user, space) is not None
    out = []
    for piece in pieces:
        submission = latest.get(piece.code)
        reuse = reused_piece(piece, user, space)
        status = PROVIDED if reuse and submission is None else (submission.status if submission else TO_SUBMIT)
        locked = not gate_open and not piece.gate
        not_yet = piece.available_from is not None and today < piece.available_from
        locked_reason = f"Déposez d'abord : {gate.label}" if locked and gate else None
        if not_yet:
            locked_reason = piece.closed_message or f"Ouverture le {piece.available_from.strftime('%d/%m/%Y')}"
        out.append(
            {
                "code": piece.code,
                "label": piece.label,
                "nature": piece.nature,
                "optional": piece.optional,
                "formats": list(piece.formats),
                "formats_label": " ou ".join(FORMAT_LABELS[f] for f in piece.formats),
                "max_bytes": piece.max_bytes,
                "max_size_label": _mb(piece.max_bytes),
                "status": status,
                "status_label": STATUS_LABELS[status],
                "reason": submission.reason or None if submission and submission.status == PieceStatus.CORRECTION else None,
                "reuse_label": reuse,
                "can_upload": reuse is None and not locked and not not_yet,
                "locked_reason": locked_reason,
                "hint": piece.hint or None,
                "download": {"label": piece.download_label, "href": download_href(piece.download)} if piece.download else None,
                "purpose": purpose_of(piece.purpose),
                "document": _document_json(submission.document) if submission else None,
                "submitted_at": submission.created_at.isoformat() if submission else None,
                "reviewed_at": submission.reviewed_at.isoformat() if submission and submission.reviewed_at else None,
            }
        )
    return out


def deposit(auth: AuthContext, space: Space, code: str, document_id) -> PieceSubmission:
    user = User.objects.get(id=auth.user_id)
    piece = catalog.find_piece(space.profile, space.code, code, audience_of(user, space))
    if piece is None:
        raise NotFoundError("Pièce inconnue pour cet espace.")
    if piece.available_from is not None and timezone.localdate() < piece.available_from:
        raise ConflictError(piece.closed_message or f"Ce dépôt ouvre le {piece.available_from.strftime('%d/%m/%Y')}.")
    if reused_piece(piece, user, space):
        raise ConflictError("Cette pièce a déjà été fournie sur la plateforme.")
    latest = _latest_submissions(user.id, space.profile)
    gate = next((p for p in catalog.pieces_for(space.profile, space.code) if p.gate), None)
    if gate and not piece.gate and gate.code not in latest and reused_piece(gate, user, space) is None:
        raise ConflictError(f"Déposez d'abord : {gate.label}")
    document = Document.objects.filter(id=document_id, owner_id=auth.user_id).first()
    if document is None:
        raise ValidationError("Document introuvable : téléversez d'abord le fichier.")
    if document.scan_status in (ScanStatus.INFECTED, ScanStatus.SCAN_ERROR):
        raise ValidationError("Ce fichier a été bloqué par l'analyse antivirale.")
    if document.mime_type not in piece.formats:
        raise ValidationError(f"Format refusé pour cette pièce : {' ou '.join(FORMAT_LABELS[f] for f in piece.formats)} attendu.")
    if document.size_bytes > piece.max_bytes:
        raise ValidationError(f"Fichier trop volumineux pour cette pièce ({_mb(piece.max_bytes)} au plus).")
    if PieceSubmission.objects.filter(document=document).exists():
        raise ConflictError("Ce fichier est déjà rattaché à une pièce.")
    with transaction.atomic():
        PieceSubmission.objects.filter(user_id=user.id, profile=space.profile, piece_code=piece.code, status=PieceStatus.IN_REVIEW).update(
            status=PieceStatus.REPLACED
        )
        submission = PieceSubmission.objects.create(user=user, profile=space.profile, piece_code=piece.code, document=document)
        write_audit_log(
            user_id=auth.user_id,
            action="piece.submitted",
            resource_type="PieceSubmission",
            resource_id=submission.id,
            after={"profile": space.profile, "piece": piece.code, "documentId": str(document.id)},
        )
    return submission


# --- Examen par l'administration --------------------------------------------------------------------------


def review_queue(status: str | None = None, search: str | None = None):
    qs = PieceSubmission.objects.select_related("user", "document", "reviewed_by").exclude(status=PieceStatus.REPLACED)
    if status:
        qs = qs.filter(status=status)
    if search:
        qs = qs.filter(Q(user__full_name__icontains=search) | Q(user__email__icontains=search))
    return qs.order_by("created_at" if status == PieceStatus.IN_REVIEW else "-created_at")


def submission_json(s: PieceSubmission) -> dict:
    return {
        "id": str(s.id),
        "user_id": str(s.user_id),
        "user_name": s.user.full_name,
        "user_email": s.user.email,
        "profile": s.profile,
        "piece_code": s.piece_code,
        "piece_label": catalog.piece_label(s.profile, s.piece_code),
        "status": s.status,
        "status_label": PieceStatus(s.status).label,
        "reason": s.reason or None,
        "document": _document_json(s.document),
        "reviewed_by_name": s.reviewed_by.full_name if s.reviewed_by_id else None,
        "reviewed_at": s.reviewed_at.isoformat() if s.reviewed_at else None,
        "created_at": s.created_at.isoformat(),
    }


def review(auth: AuthContext, submission_id, decision: str, reason: str) -> PieceSubmission:
    reason = (reason or "").strip()
    if decision == "REQUEST_CORRECTION" and len(reason) < 5:
        raise ValidationError("Indiquez le motif de la correction (5 caractères au moins).")
    with transaction.atomic():
        submission = PieceSubmission.objects.select_for_update().filter(id=submission_id).first()
        if submission is None:
            raise NotFoundError("Dépôt introuvable.")
        if submission.status != PieceStatus.IN_REVIEW:
            raise ConflictError("Ce dépôt a déjà été examiné ou remplacé.")
        submission.status = PieceStatus.VALIDATED if decision == "VALIDATE" else PieceStatus.CORRECTION
        submission.reason = reason if decision == "REQUEST_CORRECTION" else ""
        submission.reviewed_by_id = auth.user_id
        submission.reviewed_at = timezone.now()
        submission.save(update_fields=["status", "reason", "reviewed_by", "reviewed_at"])
        label = catalog.piece_label(submission.profile, submission.piece_code)
        write_audit_log(
            user_id=auth.user_id,
            action="piece.reviewed",
            resource_type="PieceSubmission",
            resource_id=submission.id,
            after={"status": submission.status, "piece": submission.piece_code, "reason": submission.reason or None},
        )
        if submission.status == PieceStatus.VALIDATED:
            title, body = "Pièce validée", f"Votre pièce « {label} » a été validée."
        else:
            title, body = "Pièce à corriger", f"Votre pièce « {label} » est à corriger : {reason}"
        enqueue_notification(
            user_id=submission.user_id,
            type="STATUS_CHANGED",
            channel="IN_APP",
            title=title,
            body=body,
            metadata={"kind": "PIECE_REVIEWED", "pieceSubmissionId": str(submission.id), "status": submission.status},
        )
    return submission


# --- Travaux des etudiants suivis (encadreur, centre d'accueil) ---------------------------------------------


def _followed_application_users(auth: AuthContext, space: Space) -> dict:
    """{user_id: nom} des candidats suivis : encadrement accepte, ou accueil accepte par le centre de l'appelant."""
    from applications.models import ApplicationEndorsement

    if space.profile == "encadreur":
        qs = ApplicationEndorsement.objects.filter(kind="SUPERVISOR", status="ACCEPTED", user_id=auth.user_id)
    elif space.profile == "laboratoire":
        from research.models import ResearchCenterMember

        centers = ResearchCenterMember.objects.filter(user_id=auth.user_id).values("center_id")
        qs = ApplicationEndorsement.objects.filter(kind="RESEARCH_CENTER", status="ACCEPTED", research_center_id__in=centers)
    else:
        return {}
    return {
        row["application__user_id"]: row["application__user__full_name"]
        for row in qs.exclude(application__status="REJECTED").values("application__user_id", "application__user__full_name")
    }


def student_works(auth: AuthContext, space: Space) -> list[dict]:
    followed = _followed_application_users(auth, space)
    if not followed:
        return []
    rows = (
        PieceSubmission.objects.select_related("document", "user")
        .filter(user_id__in=followed.keys(), profile="candidat", piece_code__in=WORK_PIECES)
        .exclude(status=PieceStatus.REPLACED)
        .order_by("-created_at")[:100]
    )
    return [
        {
            "id": str(s.id),
            "student_name": s.user.full_name,
            "piece_label": catalog.piece_label("candidat", s.piece_code),
            "piece_code": s.piece_code,
            "status": s.status,
            "status_label": PieceStatus(s.status).label,
            "file_name": s.document.original_name,
            "submitted_at": s.created_at.isoformat(),
            "href": f"/api/v1/tableau-de-bord/{space.code}/travaux/{s.id}/fichier",
        }
        for s in rows
    ]


def student_work(auth: AuthContext, space: Space, submission_id) -> PieceSubmission:
    followed = _followed_application_users(auth, space)
    submission = (
        PieceSubmission.objects.select_related("document")
        .filter(id=submission_id, profile="candidat", piece_code__in=WORK_PIECES, user_id__in=followed.keys())
        .first()
    )
    if submission is None:
        raise NotFoundError("Document introuvable.")
    if not submission.document.is_usable:
        raise ConflictError("Ce document est en cours d'analyse antivirale ou a été bloqué.")
    return submission


# --- Mes documents officiels ------------------------------------------------------------------------------


def official_sections(user: User, space: Space) -> dict:
    audience = audience_of(user, space)
    slots = [s for s in catalog.OFFICIAL_KINDS.get(space.profile, []) if not s.audience or s.audience == audience]
    docs = list(OfficialDocument.objects.select_related("revocation").filter(holder_id=user.id).order_by("-issued_at"))
    slot_kinds = {s.kind for s in slots}
    if space.profile in catalog.TCO_PROFILES and OfficialDocumentKind.RAPPORT_TCO not in slot_kinds:
        if any(d.kind == OfficialDocumentKind.RAPPORT_TCO for d in docs):
            slots.append(catalog.OfficialSlot(OfficialDocumentKind.RAPPORT_TCO, "Rapports TCO validés par le Jury Spécial"))
            slot_kinds.add(OfficialDocumentKind.RAPPORT_TCO)
    # Types propres aux autres profils de l'utilisateur : affiches dans leur espace, pas ici.
    from dashboards.spaces import profiles_of

    roles = list(user.roles.values_list("role", flat=True))
    other_kinds = {s.kind for p in profiles_of(roles) if p != space.profile for s in catalog.OFFICIAL_KINDS.get(p, [])} - slot_kinds
    sections = [
        {
            "kind": s.kind,
            "label": s.label,
            "purpose": purpose_of(s.purpose),
            "documents": [official.document_json(d) for d in docs if d.kind == s.kind],
        }
        for s in slots
    ]
    others = [official.document_json(d) for d in docs if d.kind not in slot_kinds and d.kind not in other_kinds]
    return {"sections": sections, "others": others}


def my_documents(auth: AuthContext, space: Space) -> dict:
    user = User.objects.select_related("company_profile").get(id=auth.user_id)
    with_purpose = space.profile in catalog.PURPOSE_PROFILES
    data = {
        "space": space.code,
        "profile": space.profile,
        # Encadre « A quoi sert ce document ? » (MPME et donneurs d'ordre) : message permanent et fiche PDF.
        "once_message": catalog.ONCE_MESSAGE if with_purpose else None,
        "purpose_sheet": dict(catalog.PURPOSE_SHEET) if with_purpose else None,
        "consult": consult_items(space, audience_of(user, space)),
        "pieces": piece_states(user, space),
        "official": official_sections(user, space),
        "student_works": student_works(auth, space) if space.profile in ("encadreur", "laboratoire") else None,
    }
    return data


def assert_official_access(auth: AuthContext, doc: OfficialDocument) -> None:
    if str(doc.holder_id) == auth.user_id or auth.has("official-document:issue"):
        return
    raise ForbiddenError("Accès à ce document refusé.")
