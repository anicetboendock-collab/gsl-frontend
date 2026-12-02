"""
Guichet international : espace du detenteur de technologie et administration.

Regles (dossier des contenus v1.8, B3 et Partie C) :
- l'accord de confidentialite en vigueur est signe AVANT tout echange detaille :
  sans acceptation de la version courante, aucune fiche technologie ne peut etre
  creee, modifiee, soumise, ni accompagnee de pieces ou de conditions de licence ;
- la fiche (FE-GCL-BREVET-2026) se remplit en brouillon (enregistrement automatique),
  puis est soumise ; elle n'est plus modifiable par le detenteur une fois soumise, sauf
  si l'administration demande des complements (retour en brouillon) ;
- l'appariement avec les verrous publies est manuel : l'administration choisit les
  verrous et justifie chaque rapprochement, puis publie le « Rapport d'appariement »
  visible du detenteur (statut MATCHED) ;
- les verrous montres au detenteur passent par `problems.anonymity` : une entreprise
  ayant demande l'anonymat reste « Entreprise confidentielle ».

Controles d'acces faits ici (API-07) : un detenteur ne voit que ses propres fiches.
"""
import uuid
from pathlib import Path

from django.db import IntegrityError, transaction
from django.db.models import Count, Max
from django.utils import timezone

from accounts.consent import ip_hash
from accounts.models import User
from core.audit import write_audit_log
from core.enums import NotificationChannel, NotificationType
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.request_context import get_context
from core.serialization import model_dict
from documents.models import Document
from notifications.services import enqueue_notification
from problems import anonymity
from problems.services import published_problems_queryset
from technologies.models import (
    LicenceProposal,
    NdaAcceptance,
    NdaVersion,
    PatentStatus,
    ReviewDecision,
    Sector,
    TechHolderProfile,
    Technology,
    TechnologyDocument,
    TechnologyMatch,
    TechnologyReview,
    TechnologyStatus,
)

FORM_CODE = "FE-GCL-BREVET-2026"
NOT_FOUND = "Technologie introuvable."
NDA_REQUIRED = "Signez d'abord l'accord de confidentialité en vigueur : il précède tout échange détaillé."
EDITABLE_STATUSES = (TechnologyStatus.DRAFT,)
MAX_DOCUMENTS = 15

# Projet de texte — a valider par la direction du Programme avant mise en production.
DEFAULT_NDA_TITLE = "Accord de confidentialité : Guichet international (projet à valider par la direction)"
# Texte de la version 1 : technologies/nda_projet_v1.txt (projet, a valider par la direction).
DEFAULT_NDA_BODY = (Path(__file__).resolve().parent / "nda_projet_v1.txt").read_text(encoding="utf-8").strip()

DRAFT_FIELDS = (
    "title",
    "description",
    "trl",
    "maturity_evidence",
    "applications",
    "sectors",
    "industrial_references",
    "patent_status",
    "patent_title",
    "patent_number",
    "patent_countries",
    "licence_conditions",
    "transfer_support",
)
PROFILE_FIELDS = ("organization", "holder_type", "country", "website", "function", "description")
LICENCE_FIELDS = (
    "licence_type",
    "territory",
    "duration",
    "upfront_fee",
    "royalties",
    "technical_assistance",
    "training",
    "other_conditions",
)


def _now():
    return timezone.now()


def parse_uuid(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        return None


def _iso(instance, field: str):
    return model_dict(instance, only=(field,))[field]


# --- Profil ----------------------------------------------------------------------------------------


def create_holder_profile(user: User, data: dict | None = None) -> TechHolderProfile:
    """Appele a l'inscription (accounts.services._create_profile) : l'organisation par defaut est le nom du compte."""
    data = data or {}
    profile, _ = TechHolderProfile.objects.get_or_create(
        user=user,
        defaults={
            "organization": (data.get("organization") or user.full_name)[:200],
            "holder_type": data.get("holder_type") or None,
            "country": (data.get("country") or None),
        },
    )
    return profile


def _profile(user_id) -> TechHolderProfile:
    profile = TechHolderProfile.objects.filter(user_id=user_id).select_related("user").first()
    if profile is None:
        user = User.objects.filter(id=user_id).first()
        if user is None:
            raise NotFoundError("Utilisateur introuvable.")
        profile = create_holder_profile(user)
    return profile


def profile_dict(profile: TechHolderProfile) -> dict:
    return {
        **model_dict(profile),
        "full_name": profile.user.full_name,
        "email": profile.user.email,
        "phone": profile.user.phone,
    }


def get_profile(user_id) -> dict:
    return profile_dict(_profile(user_id))


def update_profile(user_id, data: dict) -> dict:
    with transaction.atomic():
        profile = _profile(user_id)
        before = model_dict(profile, only=PROFILE_FIELDS)
        for key in PROFILE_FIELDS:
            if key not in data:
                continue
            value = (data[key] or "").strip() or None
            if key == "organization" and value is None:
                continue  # l'organisation reste toujours renseignee
            setattr(profile, key, value)
        profile.save()
        user_fields = []
        if data.get("full_name"):
            profile.user.full_name = data["full_name"].strip()
            user_fields.append("full_name")
        if "phone" in data:
            profile.user.phone = (data.get("phone") or "").strip() or None
            user_fields.append("phone")
        if user_fields:
            profile.user.save(update_fields=[*user_fields, "updated_at"])
        write_audit_log(
            user_id=user_id,
            action="tech_holder.profile_update",
            resource_type="TechHolderProfile",
            resource_id=profile.id,
            before=before,
            after=model_dict(profile, only=PROFILE_FIELDS),
        )
    return profile_dict(profile)


# --- Accord de confidentialite ----------------------------------------------------------------------


def current_nda() -> NdaVersion:
    nda = NdaVersion.objects.filter(is_current=True).first()
    if nda is None:  # base vierge : la version 1 (projet) est creee a la premiere lecture
        with transaction.atomic():
            nda = NdaVersion.objects.select_for_update().filter(is_current=True).first() or NdaVersion.objects.create(
                version=(NdaVersion.objects.aggregate(m=Max("version"))["m"] or 0) + 1,
                title=DEFAULT_NDA_TITLE,
                body=DEFAULT_NDA_BODY,
                note="Projet initial, à valider par la direction.",
                is_current=True,
            )
    return nda


def current_acceptance(user_id) -> NdaAcceptance | None:
    return NdaAcceptance.objects.filter(user_id=user_id, nda_version=current_nda()).first()


def _require_nda(user_id) -> NdaAcceptance:
    acceptance = current_acceptance(user_id)
    if acceptance is None:
        raise ForbiddenError(NDA_REQUIRED)
    return acceptance


def nda_version_dict(nda: NdaVersion) -> dict:
    return model_dict(nda, exclude=("created_by",))


def acceptance_dict(acceptance: NdaAcceptance) -> dict:
    return {
        **model_dict(acceptance, only=("id", "nda_version_id", "signature_name", "organization", "accepted_at")),
        "version": acceptance.nda_version.version,
    }


def nda_status(user_id) -> dict:
    nda = current_nda()
    history = NdaAcceptance.objects.filter(user_id=user_id).select_related("nda_version").order_by("-accepted_at")
    accepted = next((a for a in history if a.nda_version_id == nda.id), None)
    return {
        "current": nda_version_dict(nda),
        "accepted": accepted is not None,
        "acceptance": acceptance_dict(accepted) if accepted else None,
        "history": [acceptance_dict(a) for a in history],
    }


def accept_nda(user_id, *, version: int, signature_name: str) -> dict:
    nda = current_nda()
    if version != nda.version:
        raise ConflictError("Une nouvelle version de l'accord a été publiée : relisez-la avant de signer.")
    profile = _profile(user_id)
    ctx = get_context()
    with transaction.atomic():
        if not NdaAcceptance.objects.filter(user_id=user_id, nda_version=nda).exists():
            try:
                with transaction.atomic():
                    acceptance = NdaAcceptance.objects.create(
                        user_id=user_id,
                        nda_version=nda,
                        signature_name=signature_name.strip()[:200],
                        organization=profile.organization,
                        accepted_at=_now(),
                        ip_hash=ip_hash(),
                        user_agent=((ctx.user_agent or "")[:255] or None) if ctx else None,
                    )
            except IntegrityError:  # double clic : la premiere signature fait foi
                acceptance = None
            if acceptance is not None:
                write_audit_log(
                    user_id=user_id,
                    action="technology.nda_accept",
                    resource_type="NdaAcceptance",
                    resource_id=acceptance.id,
                    after={"version": nda.version, "signatureName": acceptance.signature_name},
                )
    return nda_status(user_id)


# --- Fiches technologie (detenteur) -----------------------------------------------------------------


def _clean_list(values, *, allowed=None, limit=20) -> list[str]:
    seen: list[str] = []
    for value in values or []:
        text = str(value).strip()
        if not text or text in seen:
            continue
        if allowed is not None and text not in allowed:
            raise ValidationError(f"Valeur inconnue : {text}.")
        seen.append(text[:120])
    return seen[:limit]


def _apply_draft(technology: Technology, data: dict) -> None:
    for key in DRAFT_FIELDS:
        if key not in data:
            continue
        value = data[key]
        if key == "sectors":
            value = _clean_list(value, allowed=Sector.values, limit=len(Sector.values))
        elif key == "patent_countries":
            value = _clean_list(value, limit=40)
        elif key in ("patent_status", "patent_title", "patent_number", "trl"):
            value = (value.strip() if isinstance(value, str) else value) or None
        elif isinstance(value, str):
            value = value.strip()
        elif value is None:
            value = ""
        setattr(technology, key, value)


def _documents(technology: Technology) -> list[dict]:
    rows = technology.documents.select_related("document").order_by("created_at")
    return [
        {
            "id": str(link.id),
            "kind": link.kind,
            "document": model_dict(
                link.document,
                only=("id", "original_name", "mime_type", "size_bytes", "confidentiality", "scan_status", "created_at"),
            ),
        }
        for link in rows
    ]


def _match_dict(match: TechnologyMatch, *, reveal: bool) -> dict:
    problem = match.problem
    return {
        "id": str(match.id),
        "rationale": match.rationale,
        "created_at": _iso(match, "created_at"),
        "problem": {
            **anonymity.problem_summary(problem, reveal=reveal),
            "status": problem.status,
            "guichet": model_dict(problem.guichet, only=("id", "name", "code", "slug")),
            "description": problem.description,
            "challenge": problem.challenge,
            "location": problem.location,
            "deadline": _iso(problem, "deadline"),
        },
    }


def match_report(technology: Technology, *, admin: bool = False) -> dict | None:
    """Rapport d'appariement : visible du detenteur une fois publie ; l'administration voit aussi le brouillon."""
    if not admin and technology.match_published_at is None:
        return None
    matches = technology.matches.select_related("problem__company", "problem__guichet").order_by("created_at")
    return {
        "summary": technology.match_summary,
        "published_at": _iso(technology, "match_published_at"),
        "matches": [_match_dict(m, reveal=admin) for m in matches],
    }


def _licence_dict(technology: Technology) -> dict | None:
    try:
        proposal = technology.licence_proposal
    except LicenceProposal.DoesNotExist:
        proposal = None
    return model_dict(proposal, exclude=("technology",)) if proposal else None


def technology_dict(technology: Technology, *, admin: bool = False) -> dict:
    data = model_dict(technology, exclude=("match_published_by", "reviewed_by", "match_summary", "match_published_at"))
    reviews = technology.reviews.order_by("created_at")
    data.update(
        {
            "form_code": FORM_CODE,
            "documents": _documents(technology),
            "reviews": [
                model_dict(r, only=("id", "decision", "comment", "created_at")) for r in reviews
            ],
            "match_report": match_report(technology, admin=admin),
            "licence_proposal": _licence_dict(technology),
            "missing_for_submission": missing_for_submission(technology),
        }
    )
    return data


def missing_for_submission(technology: Technology) -> list[str]:
    """Rubriques obligatoires de la fiche avant soumission (libelles affichables)."""
    missing = []
    if len(technology.title.strip()) < 5:
        missing.append("Titre de la technologie")
    if len(technology.description.strip()) < 50:
        missing.append("Description (50 caractères au moins)")
    if not technology.trl:
        missing.append("Niveau de maturité (TRL)")
    if len(technology.applications.strip()) < 10:
        missing.append("Applications")
    if not technology.sectors:
        missing.append("Filières concernées")
    if len(technology.industrial_references.strip()) < 10:
        missing.append("Références industrielles")
    if not technology.patent_status:
        missing.append("Situation du brevet")
    elif technology.patent_status != PatentStatus.NONE and not (technology.patent_title or technology.patent_number):
        missing.append("Titre ou numéro du brevet")
    if len(technology.licence_conditions.strip()) < 10:
        missing.append("Conditions de licence et de transfert envisagées")
    return missing


def _own(technology_id, user_id, *, lock: bool = False) -> Technology:
    pk = parse_uuid(technology_id)
    qs = Technology.objects.select_for_update() if lock else Technology.objects
    technology = qs.filter(id=pk, owner_id=user_id).first() if pk else None
    if technology is None:
        raise NotFoundError(NOT_FOUND)
    return technology


def list_own(user_id) -> list[dict]:
    rows = Technology.objects.filter(owner_id=user_id).annotate(n_matches=Count("matches")).order_by("-created_at")
    return [
        {
            **model_dict(t, only=("id", "reference", "title", "trl", "sectors", "status", "submitted_at", "created_at", "updated_at")),
            "matched_problems": t.n_matches if t.match_published_at else 0,
        }
        for t in rows
    ]


def get_own(user_id, technology_id) -> dict:
    return technology_dict(_own(technology_id, user_id))


def create_draft(user_id, data: dict) -> dict:
    acceptance = _require_nda(user_id)
    with transaction.atomic():
        technology = Technology(owner_id=user_id, title=(data.get("title") or "").strip() or "Technologie sans titre")
        _apply_draft(technology, data)
        technology.nda_acceptance = acceptance
        technology.save()
        write_audit_log(
            user_id=user_id,
            action="technology.create",
            resource_type="Technology",
            resource_id=technology.id,
            after={"title": technology.title},
        )
    return technology_dict(technology)


def update_draft(user_id, technology_id, data: dict) -> dict:
    """Enregistrement automatique du brouillon : uniquement les champs envoyes."""
    _require_nda(user_id)
    with transaction.atomic():
        technology = _own(technology_id, user_id, lock=True)
        if technology.status not in EDITABLE_STATUSES:
            raise ConflictError("Cette fiche a été soumise : elle n'est plus modifiable.")
        _apply_draft(technology, data)
        if not technology.title.strip():
            technology.title = "Technologie sans titre"
        technology.save()
    return technology_dict(technology)


def _next_reference() -> str:
    year = _now().year
    prefix = f"BREVET-{year}-"
    last = Technology.objects.filter(reference__startswith=prefix).order_by("-reference").values_list("reference", flat=True).first()
    number = int(last.rsplit("-", 1)[1]) + 1 if last else 1
    return f"{prefix}{number:04d}"


def submit(user_id, technology_id) -> dict:
    acceptance = _require_nda(user_id)
    with transaction.atomic():
        technology = _own(technology_id, user_id, lock=True)
        if technology.status not in EDITABLE_STATUSES:
            raise ConflictError("Cette fiche a déjà été soumise.")
        missing = missing_for_submission(technology)
        if missing:
            raise ValidationError("Fiche incomplète : " + ", ".join(missing) + ".")
        first = technology.submitted_at is None
        technology.status = TechnologyStatus.SUBMITTED
        technology.submitted_at = _now()
        technology.nda_acceptance = acceptance
        if not technology.reference:
            technology.reference = _next_reference()
        technology.save()
        write_audit_log(
            user_id=user_id,
            action="technology.submit",
            resource_type="Technology",
            resource_id=technology.id,
            after={"reference": technology.reference, "ndaVersion": acceptance.nda_version.version, "first": first},
        )
        enqueue_notification(
            user_id=user_id,
            type=NotificationType.STATUS_CHANGED,
            channel=NotificationChannel.IN_APP,
            title="Fiche technologie soumise",
            body=f"Votre fiche « {technology.title} » ({technology.reference}) a été transmise au Guichet international.",
            metadata={"link": f"/detenteur/technologie/{technology.id}"},
        )
    return technology_dict(technology)


def attach_document(user_id, technology_id, document_id, kind: str) -> dict:
    _require_nda(user_id)
    with transaction.atomic():
        technology = _own(technology_id, user_id, lock=True)
        if technology.status in (TechnologyStatus.REJECTED,):
            raise ConflictError("Cette fiche est close.")
        document = Document.objects.filter(id=parse_uuid(document_id), owner_id=user_id).first() if parse_uuid(document_id) else None
        if document is None:
            raise ValidationError("Document introuvable ou déposé par un autre compte.")
        if technology.documents.count() >= MAX_DOCUMENTS:
            raise ValidationError(f"{MAX_DOCUMENTS} pièces au plus par fiche.")
        TechnologyDocument.objects.get_or_create(technology=technology, document=document, defaults={"kind": kind})
        write_audit_log(
            user_id=user_id,
            action="technology.document_attach",
            resource_type="Technology",
            resource_id=technology.id,
            after={"documentId": str(document.id), "kind": kind},
        )
    return technology_dict(technology)


def detach_document(user_id, technology_id, link_id) -> dict:
    with transaction.atomic():
        technology = _own(technology_id, user_id, lock=True)
        if technology.status not in EDITABLE_STATUSES:
            raise ConflictError("Les pièces d'une fiche soumise ne peuvent plus être retirées.")
        deleted, _ = TechnologyDocument.objects.filter(id=parse_uuid(link_id), technology=technology).delete()
        if not deleted:
            raise NotFoundError("Pièce introuvable.")
    return technology_dict(technology)


def save_licence_proposal(user_id, technology_id, data: dict, *, submit_proposal: bool) -> dict:
    _require_nda(user_id)
    with transaction.atomic():
        technology = _own(technology_id, user_id, lock=True)
        if technology.status == TechnologyStatus.REJECTED:
            raise ConflictError("Cette fiche est close.")
        proposal, _ = LicenceProposal.objects.get_or_create(technology=technology)
        for key in LICENCE_FIELDS:
            if key in data:
                value = data[key]
                setattr(proposal, key, value.strip() if isinstance(value, str) else (value or ""))
        if submit_proposal:
            proposal.submitted_at = _now()
        proposal.save()
        write_audit_log(
            user_id=user_id,
            action="technology.licence_proposal_submit" if submit_proposal else "technology.licence_proposal_save",
            resource_type="Technology",
            resource_id=technology.id,
            after={"licenceType": proposal.licence_type},
        )
    technology.refresh_from_db()
    return technology_dict(technology)


# --- Verrous compatibles (detenteur) ----------------------------------------------------------------


def compatible_problems(user_id) -> list[dict]:
    """Verrous rapproches par l'administration de l'une des technologies du detenteur (rapports publies)."""
    matches = (
        TechnologyMatch.objects.filter(technology__owner_id=user_id, technology__match_published_at__isnull=False)
        .select_related("technology", "problem__company", "problem__guichet")
        .order_by("-created_at")
    )
    return [
        {**_match_dict(m, reveal=False), "technology": {"id": str(m.technology_id), "title": m.technology.title}}
        for m in matches
    ]


# --- Administration ---------------------------------------------------------------------------------


def _get(technology_id, *, lock: bool = False) -> Technology:
    pk = parse_uuid(technology_id)
    qs = Technology.objects.select_for_update() if lock else Technology.objects
    technology = qs.filter(id=pk).first() if pk else None
    if technology is None:
        raise NotFoundError(NOT_FOUND)
    return technology


def _holder_summary(user: User) -> dict:
    profile = TechHolderProfile.objects.filter(user=user).first()
    return {
        "id": str(user.id),
        "full_name": user.full_name,
        "email": user.email,
        "organization": profile.organization if profile else None,
        "holder_type": profile.holder_type if profile else None,
        "country": profile.country if profile else None,
    }


def admin_list(status: str | None = None) -> list[dict]:
    qs = Technology.objects.exclude(status=TechnologyStatus.DRAFT).select_related("owner").annotate(n_matches=Count("matches"))
    if status in TechnologyStatus.values:
        qs = Technology.objects.filter(status=status).select_related("owner").annotate(n_matches=Count("matches"))
    return [
        {
            **model_dict(t, only=("id", "reference", "title", "trl", "sectors", "status", "submitted_at", "updated_at")),
            "holder": _holder_summary(t.owner),
            "matches_count": t.n_matches,
            "match_published_at": _iso(t, "match_published_at"),
        }
        for t in qs.order_by("-submitted_at", "-created_at")
    ]


def admin_detail(technology_id) -> dict:
    technology = _get(technology_id)
    acceptance = technology.nda_acceptance
    return {
        **technology_dict(technology, admin=True),
        "holder": _holder_summary(technology.owner),
        "nda_acceptance": acceptance_dict(acceptance) if acceptance else None,
        "reviews": [
            {**model_dict(r, only=("id", "decision", "comment", "created_at")), "reviewer_name": r.reviewer.full_name if r.reviewer else None}
            for r in technology.reviews.select_related("reviewer").order_by("created_at")
        ],
    }


REVIEW_TRANSITIONS = {
    ReviewDecision.UNDER_REVIEW: TechnologyStatus.UNDER_REVIEW,
    ReviewDecision.CHANGES_REQUESTED: TechnologyStatus.DRAFT,
    ReviewDecision.REJECTED: TechnologyStatus.REJECTED,
}
REVIEW_TITLES = {
    ReviewDecision.UNDER_REVIEW: "Votre dossier technique est en cours d'examen",
    ReviewDecision.CHANGES_REQUESTED: "Compléments demandés sur votre fiche technologie",
    ReviewDecision.REJECTED: "Décision sur votre fiche technologie",
    ReviewDecision.COMMENT: "Nouveau commentaire du Guichet international",
}


def admin_review(admin_id, technology_id, decision: str, comment: str | None) -> dict:
    comment = (comment or "").strip()
    if decision in (ReviewDecision.CHANGES_REQUESTED, ReviewDecision.REJECTED, ReviewDecision.COMMENT) and not comment:
        raise ValidationError("Un commentaire est requis pour cette décision.")
    with transaction.atomic():
        technology = _get(technology_id, lock=True)
        if technology.status == TechnologyStatus.DRAFT and decision != ReviewDecision.COMMENT:
            raise ConflictError("Une fiche en brouillon ne peut pas être examinée.")
        before = technology.status
        target = REVIEW_TRANSITIONS.get(decision)
        if target is not None:
            technology.status = target
        technology.review_comment = comment or technology.review_comment
        technology.reviewed_at = _now()
        technology.reviewed_by_id = admin_id
        technology.save()
        TechnologyReview.objects.create(technology=technology, reviewer_id=admin_id, decision=decision, comment=comment)
        write_audit_log(
            user_id=admin_id,
            action="technology.review",
            resource_type="Technology",
            resource_id=technology.id,
            before={"status": before},
            after={"status": technology.status, "decision": decision},
        )
        enqueue_notification(
            user_id=technology.owner_id,
            type=NotificationType.STATUS_CHANGED,
            channel=NotificationChannel.EMAIL,
            title=REVIEW_TITLES[decision],
            body=comment or f"Votre fiche « {technology.title} » est en cours d'examen par le Guichet international.",
            metadata={"link": f"/detenteur/technologie/{technology.id}"},
        )
    return admin_detail(technology.id)


def admin_candidate_problems(technology_id) -> list[dict]:
    """Verrous publies proposables a l'appariement (nom reel, l'administration y a acces), deja rapproches signales."""
    technology = _get(technology_id)
    matched = set(technology.matches.values_list("problem_id", flat=True))
    qs = published_problems_queryset().select_related("company", "guichet").order_by("guichet__code", "-created_at")
    return [
        {
            **anonymity.problem_summary(p, reveal=True),
            "guichet": model_dict(p.guichet, only=("id", "name", "code", "slug")),
            "description": p.description,
            "already_matched": p.id in matched,
        }
        for p in qs
    ]


def admin_add_match(admin_id, technology_id, problem_id, rationale: str) -> dict:
    rationale = (rationale or "").strip()
    if len(rationale) < 10:
        raise ValidationError("Justifiez le rapprochement (10 caractères au moins).")
    with transaction.atomic():
        technology = _get(technology_id, lock=True)
        if technology.status in (TechnologyStatus.DRAFT, TechnologyStatus.REJECTED):
            raise ConflictError("Seule une fiche soumise peut être rapprochée de verrous.")
        problem = published_problems_queryset().filter(id=parse_uuid(problem_id)).first() if parse_uuid(problem_id) else None
        if problem is None:
            raise NotFoundError("Verrou introuvable ou non publié.")
        match, created = TechnologyMatch.objects.get_or_create(
            technology=technology, problem=problem, defaults={"rationale": rationale, "created_by_id": admin_id}
        )
        if not created:
            match.rationale = rationale
            match.save(update_fields=["rationale"])
        write_audit_log(
            user_id=admin_id,
            action="technology.match_add",
            resource_type="Technology",
            resource_id=technology.id,
            after={"problemId": str(problem.id), "matchId": str(match.id)},
        )
    return admin_detail(technology.id)


def admin_remove_match(admin_id, technology_id, match_id) -> dict:
    with transaction.atomic():
        technology = _get(technology_id, lock=True)
        deleted, _ = TechnologyMatch.objects.filter(id=parse_uuid(match_id), technology=technology).delete()
        if not deleted:
            raise NotFoundError("Rapprochement introuvable.")
        write_audit_log(
            user_id=admin_id,
            action="technology.match_remove",
            resource_type="Technology",
            resource_id=technology.id,
            after={"matchId": str(match_id)},
        )
    return admin_detail(technology.id)


def admin_publish_report(admin_id, technology_id, summary: str) -> dict:
    summary = (summary or "").strip()
    if len(summary) < 20:
        raise ValidationError("Rédigez la synthèse du rapport d'appariement (20 caractères au moins).")
    with transaction.atomic():
        technology = _get(technology_id, lock=True)
        if technology.status in (TechnologyStatus.DRAFT, TechnologyStatus.REJECTED):
            raise ConflictError("Seule une fiche soumise peut recevoir un rapport d'appariement.")
        count = technology.matches.count()
        if count == 0:
            raise ConflictError("Rapprochez au moins un verrou avant de publier le rapport.")
        before = technology.status
        technology.match_summary = summary
        technology.match_published_at = _now()
        technology.match_published_by_id = admin_id
        technology.status = TechnologyStatus.MATCHED
        technology.save()
        TechnologyReview.objects.create(
            technology=technology, reviewer_id=admin_id, decision=ReviewDecision.COMMENT, comment="Rapport d'appariement publié."
        )
        write_audit_log(
            user_id=admin_id,
            action="technology.match_report_publish",
            resource_type="Technology",
            resource_id=technology.id,
            before={"status": before},
            after={"status": technology.status, "matches": count},
        )
        enqueue_notification(
            user_id=technology.owner_id,
            type=NotificationType.NEW_OPPORTUNITY,
            channel=NotificationChannel.EMAIL,
            title="Rapport d'appariement disponible",
            body=(
                f"Votre technologie « {technology.title} » correspond à {count} verrou{'s' if count > 1 else ''} "
                "déposé" + ("s" if count > 1 else "") + ". Prochaine action : consulter les besoins."
            ),
            metadata={"link": "/detenteur/verrous"},
        )
    return admin_detail(technology.id)


def admin_list_nda_versions() -> list[dict]:
    current_nda()
    rows = NdaVersion.objects.annotate(n=Count("acceptances")).order_by("-version")
    return [{**nda_version_dict(v), "acceptances_count": v.n} for v in rows]


def admin_publish_nda(admin_id, *, title: str, body: str, note: str | None = None) -> dict:
    """Nouvelle version de l'accord, immediatement en vigueur : chaque detenteur devra la signer avant tout nouveau depot."""
    with transaction.atomic():
        NdaVersion.objects.select_for_update().filter(is_current=True).update(is_current=False)
        version = (NdaVersion.objects.aggregate(m=Max("version"))["m"] or 0) + 1
        nda = NdaVersion.objects.create(
            version=version, title=title.strip(), body=body.strip(), note=(note or "").strip() or None, is_current=True, created_by_id=admin_id
        )
        write_audit_log(
            user_id=admin_id,
            action="technology.nda_publish",
            resource_type="NdaVersion",
            resource_id=nda.id,
            after={"version": version},
        )
    return nda_version_dict(nda)


def holder_overview(user_id) -> dict:
    """Vue d'ensemble de l'espace : accord, fiches, verrous rapproches."""
    techs = Technology.objects.filter(owner_id=user_id)
    profile = _profile(user_id)
    return {
        "nda_accepted": current_acceptance(user_id) is not None,
        "profile_complete": bool(profile.holder_type and profile.country and profile.organization),
        "technologies": techs.count(),
        "submitted": techs.exclude(status=TechnologyStatus.DRAFT).count(),
        "matched_problems": TechnologyMatch.objects.filter(
            technology__owner_id=user_id, technology__match_published_at__isnull=False
        ).count(),
        "latest": list_own(user_id)[:3],
    }

