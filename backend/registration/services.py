"""
Fiches d'enregistrement : espace du candidat (« Ma fiche d'enregistrement ») et examen par
l'administration (« Cadre réservé à GCL »).

Regles :
- une fiche par type et par compte ouverte a la fois (brouillon ou en examen) ; le brouillon
  s'enregistre automatiquement, champ par champ ; la soumission exige toutes les rubriques
  obligatoires de la fiche (conditions « Obligatoire si... » comprises), les pieces et les
  declarations (jamais pre-cochees), et attribue le N° de dossier (FE-ETU-2026-000123) ;
- une fiche soumise n'est plus modifiable par le candidat ; ajournee, elle peut etre reprise
  dans une nouvelle fiche « Resoumission après ajournement », qui cite le dossier precedent ;
- le Cadre réservé n'est jamais expose au candidat : il ne voit que la decision (recevabilite),
  sa date, le message que l'administration lui adresse, et le « Statut dans le parcours » ;
- chaque ecriture est journalisee ; le candidat est notifie de chaque decision.

Controles d'acces faits ici (API-07) : un candidat ne voit que ses propres fiches.
"""

from __future__ import annotations

import uuid

from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone

from accounts.models import User
from core import cellule_ecoute
from core.audit import write_audit_log
from core.crypto import decrypt_text, encrypt_text
from core.enums import NotificationChannel, NotificationType
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.serialization import model_dict
from documents.models import Document
from notifications.services import enqueue_notification
from registration import linked as linked_values
from registration import params
from registration.definitions import BY_SLUG, CURRENT, definition_for, kinds_for_roles
from registration.definitions.base import FicheDefinition, When
from registration.models import (
    ApplicationType,
    CandidateStatus,
    Decision,
    FicheStatus,
    RegistrationCounter,
    RegistrationFiche,
    RegistrationFicheDocument,
    RegistrationReview,
)
from registration.validation import PRECISION_SUFFIX, progress_of, requirements, validate_answers, validate_review

NOT_FOUND = "Fiche d'enregistrement introuvable."
MAX_DOCUMENTS = 30
HEADER_FIELDS = ("source", "source_precision", "application_type", "previous_reference", "signatory_name", "signatory_function")
DOCUMENT_ONLY = ("id", "original_name", "mime_type", "size_bytes", "scan_status", "created_at")
SPACE_BASES = {
    # Espace de l'appelant -> page « Ma fiche d'enregistrement ».
    "STUDENT": "/etudiant",
    "RESEARCHER": "/chercheur",
    "PROFESSOR": "/professeur",
    "RESEARCH_CENTER": "/centre-recherche",
    "COMPANY": "/entreprise",
    "PRINCIPAL": "/tableau-de-bord/donneur-ordre",
    "INSTITUTION": "/institution",
}
FICHE_PAGE = "fiche-enregistrement"


def _now():
    return timezone.now()


def parse_uuid(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        return None


def _iso(instance, name):
    return model_dict(instance, only=(name,))[name]


def roles_of(user_id) -> list[str]:
    from accounts.models import UserRoleAssignment

    return list(UserRoleAssignment.objects.filter(user_id=user_id).values_list("role", flat=True))


def candidate_status_for(roles) -> str | None:
    if "STUDENT" in roles:
        return CandidateStatus.ETUDIANT
    if "RESEARCHER" in roles:
        return CandidateStatus.INDEPENDANT
    return None


def fiche_href(user_roles, kind: str) -> str | None:
    """Page « Ma fiche d'enregistrement » de l'espace de l'appelant pour ce type de fiche."""
    definition = CURRENT[kind]
    for role in definition.roles:
        if role in user_roles and role in SPACE_BASES:
            return f"{SPACE_BASES[role]}/{FICHE_PAGE}"
    return None


def definition_by_slug(slug: str) -> FicheDefinition:
    definition = BY_SLUG.get(slug)
    if definition is None:
        raise NotFoundError("Type de fiche inconnu.")
    return definition


def assert_can_fill(definition: FicheDefinition, roles) -> None:
    if not any(r in definition.roles for r in roles):
        raise ForbiddenError("Cette fiche d'enregistrement ne correspond pas à votre profil.")


# --- Chiffrement des donnees bancaires ----------------------------------------------------------------------


def _sensitive_names(definition: FicheDefinition) -> set[str]:
    return {f.name for f in definition.all_fields() if f.sensitive}


def _seal(definition: FicheDefinition, values: dict) -> dict:
    sensitive = _sensitive_names(definition)
    return {k: ({"enc": encrypt_text(str(v))} if k in sensitive and v not in (None, "") else v) for k, v in values.items()}


def _open(definition: FicheDefinition, answers: dict) -> dict:
    out = dict(answers or {})
    for name in _sensitive_names(definition):
        value = out.get(name)
        if isinstance(value, dict) and value.get("enc"):
            try:
                out[name] = decrypt_text(value["enc"])
            except Exception:  # cle tournee ou valeur alteree : jamais d'erreur serveur a la lecture
                out[name] = None
    return out


# --- Lecture ------------------------------------------------------------------------------------------------


def _documents(fiche: RegistrationFiche | None) -> list[dict]:
    if fiche is None:
        return []
    rows = fiche.documents.select_related("document").order_by("created_at")
    return [{"id": str(r.id), "slot": r.slot, "document": model_dict(r.document, only=DOCUMENT_ONLY)} for r in rows]


def _document_counts(fiche: RegistrationFiche | None) -> dict[str, int]:
    if fiche is None:
        return {}
    counts: dict[str, int] = {}
    for link in fiche.documents.select_related("document"):
        if link.document.scan_status not in ("INFECTED", "SCAN_ERROR"):
            counts[link.slot] = counts.get(link.slot, 0) + 1
    return counts


def _reused_slots(definition: FicheDefinition, linked: linked_values.Linked) -> dict[str, str]:
    """Pieces deja recueillies par le KYU de l'etudiant (jamais exposees ici : seule la mention l'est)."""
    if not linked.kyu_reference:
        return {}
    return {s.code: f"Fournie lors de la vérification KYU (dossier {linked.kyu_reference})" for s in definition.documents if s.kyu_reuse}


def _context(fiche: RegistrationFiche | None, answers: dict, linked: linked_values.Linked, candidate_status) -> dict:
    ctx = dict(answers)
    ctx.update({k: v for k, v in linked.values.items()})
    ctx["candidate_status"] = candidate_status
    return ctx


def _evaluate(definition, fiche, answers, linked, candidate_status, header):
    ctx = _context(fiche, answers, linked, candidate_status)
    items = requirements(definition, ctx, documents=_document_counts(fiche), reused_slots=set(_reused_slots(definition, linked)), header=header)
    return items, progress_of(items)


def _header(fiche: RegistrationFiche | None) -> dict:
    if fiche is None:
        return {"application_type": ApplicationType.FIRST}
    return {k: getattr(fiche, k) for k in HEADER_FIELDS}


def _decision_public(fiche: RegistrationFiche) -> dict | None:
    if not fiche.decision:
        return None
    return {
        "decision": fiche.decision,
        "label": Decision(fiche.decision).label,
        "decided_at": _iso(fiche, "decided_at"),
        "message": fiche.applicant_message or None,
    }


def _public_review(definition: FicheDefinition, fiche: RegistrationFiche) -> list[dict]:
    """« Statut dans le parcours — Réservé au suivi GCL » : visible du candidat, en lecture seule."""
    out = []
    for name in definition.public_review_fields:
        f = next((x for x in definition.review_fields if x.name == name), None)
        value = (fiche.review_answers or {}).get(name)
        if f is None or not value:
            continue
        option = next((o for o in f.options if o.value == value), None)
        out.append({"field": name, "label": f.label, "value": option.label if option else str(value)})
    return out


def fiche_dict(definition: FicheDefinition, fiche: RegistrationFiche | None, user: User, roles, *, admin: bool = False) -> dict:
    candidate_status = (fiche.candidate_status if fiche else None) or candidate_status_for(roles)
    linked = linked_values.resolve(definition, user, candidate_status=candidate_status, roles=roles)
    answers = _open(definition, fiche.answers if fiche else {})
    header = _header(fiche)
    items, progress = _evaluate(definition, fiche, answers, linked, candidate_status, header)
    status = fiche.status if fiche else "NOT_STARTED"
    editable = fiche is None or fiche.status == FicheStatus.DRAFT
    data = {
        "id": str(fiche.id) if fiche else None,
        "kind": definition.kind,
        "form_code": definition.form_code,
        "schema_version": fiche.schema_version if fiche else definition.version,
        "reference": fiche.reference if fiche else None,
        "status": status,
        "status_label": FicheStatus(status).label if fiche else "Non commencée",
        "candidate_status": candidate_status,
        "source": header.get("source"),
        "source_precision": header.get("source_precision"),
        "application_type": header.get("application_type") or ApplicationType.FIRST,
        "previous_reference": header.get("previous_reference"),
        "signatory_name": header.get("signatory_name") or "",
        "signatory_function": header.get("signatory_function") or "",
        "answers": answers,
        "linked_answers": linked.values,
        "readonly_fields": sorted(linked.readonly),
        "linked_origins": [{"field": k, "label": v} for k, v in sorted(linked.origins.items())],
        "kyu_reference": linked.kyu_reference,
        "documents": _documents(fiche),
        "reused_documents": [{"slot": k, "label": v} for k, v in _reused_slots(definition, linked).items()],
        "progress": progress,
        "missing": [{k: i[k] for k in ("field", "label", "section")} for i in items if not i["filled"]],
        "editable": editable and not admin,
        "can_resubmit": bool(fiche) and fiche.status == FicheStatus.AJOURNEE and not admin,
        "submitted_at": _iso(fiche, "submitted_at") if fiche else None,
        "decision": _decision_public(fiche) if fiche else None,
        "parcours": _public_review(definition, fiche) if fiche else [],
        "created_at": _iso(fiche, "created_at") if fiche else None,
        "updated_at": _iso(fiche, "updated_at") if fiche else None,
    }
    return data


def latest_fiche(user_id, kind: str) -> RegistrationFiche | None:
    return RegistrationFiche.objects.filter(user_id=user_id, kind=kind).order_by("-created_at").first()


def my_fiche(user_id, slug: str) -> dict:
    definition = definition_by_slug(slug)
    roles = roles_of(user_id)
    assert_can_fill(definition, roles)
    user = User.objects.get(id=user_id)
    fiche = latest_fiche(user_id, definition.kind)
    definition = definition_for(definition.kind, fiche.schema_version if fiche else None)
    return {"definition": definition_dict(definition), "fiche": fiche_dict(definition, fiche, user, roles)}


def overview(user_id) -> list[dict]:
    """Fiches attendues de l'appelant (une par type correspondant a ses roles) et leur etat."""
    roles = roles_of(user_id)
    out = []
    for kind in kinds_for_roles(roles):
        definition = CURRENT[kind]
        fiche = latest_fiche(user_id, kind)
        out.append(
            {
                "kind": kind,
                "slug": definition.slug,
                "form_code": definition.form_code,
                "title": definition.title,
                "status": fiche.status if fiche else "NOT_STARTED",
                "reference": fiche.reference if fiche else None,
                "progress": fiche.progress if fiche else 0,
                "href": fiche_href(roles, kind),
            }
        )
    return out


# --- Brouillon ---------------------------------------------------------------------------------------------


def _summary_columns(definition: FicheDefinition, fiche: RegistrationFiche, ctx: dict) -> None:
    name = ctx.get(definition.display_name_field) if definition.display_name_field else None
    fiche.display_name = (str(name).strip() if name else "")[:200] or fiche.user.full_name[:200]
    fiche.domain = str(ctx.get(definition.domain_field) or "")[:40] if definition.domain_field else ""


def _get_or_create_draft(definition: FicheDefinition, user: User, roles) -> RegistrationFiche:
    fiche = RegistrationFiche.objects.select_for_update().filter(user_id=user.id, kind=definition.kind).order_by("-created_at").first()
    if fiche is not None and fiche.status in (FicheStatus.DRAFT,):
        return fiche
    if fiche is not None and fiche.status != FicheStatus.AJOURNEE:
        raise ConflictError("Votre fiche d'enregistrement a été soumise : elle n'est plus modifiable.")
    if fiche is not None:
        raise ConflictError("Votre fiche a été ajournée : reprenez-la avec « Soumettre à nouveau ».")
    try:
        with transaction.atomic():
            fiche = RegistrationFiche.objects.create(
                user=user,
                kind=definition.kind,
                form_code=definition.form_code,
                schema_version=definition.version,
                candidate_status=candidate_status_for(roles) if definition.kind == "ETUDIANT" else None,
                source="PORTAIL" if any(o.value == "PORTAIL" for o in definition.source_options) else None,
                research_center=linked_values.center_of(user.id) if definition.kind == "LABORATOIRE" else None,
                display_name=user.full_name[:200],
            )
    except IntegrityError as exc:  # double creation simultanee : la premiere fait foi
        raise ConflictError("Fiche déjà ouverte : rechargez la page.") from exc
    write_audit_log(
        user_id=user.id,
        action="registration.create",
        resource_type="RegistrationFiche",
        resource_id=fiche.id,
        after={"kind": fiche.kind, "formCode": fiche.form_code, "version": fiche.schema_version},
    )
    return fiche


def _clean_header(definition: FicheDefinition, data: dict) -> dict:
    out = {}
    if "source" in data:
        value = data.get("source") or None
        if value is not None and value not in {o.value for o in definition.source_options}:
            raise ValidationError("Source de la candidature inconnue.")
        out["source"] = value
    if "source_precision" in data:
        out["source_precision"] = (data.get("source_precision") or "").strip()[:200] or None
    if "application_type" in data and definition.has_application_type:
        value = data.get("application_type") or ApplicationType.FIRST
        if value not in ApplicationType.values:
            raise ValidationError("Type de candidature inconnu.")
        out["application_type"] = value
    if "previous_reference" in data and definition.has_application_type:
        out["previous_reference"] = (data.get("previous_reference") or "").strip()[:40] or None
    for key in ("signatory_name", "signatory_function"):
        if key in data:
            out[key] = (data.get(key) or "").strip()[:200]
    return out


def save_draft(user_id, slug: str, data: dict) -> dict:
    """Enregistrement automatique : uniquement les reponses et colonnes d'en-tete envoyees."""
    definition = definition_by_slug(slug)
    roles = roles_of(user_id)
    assert_can_fill(definition, roles)
    header = _clean_header(definition, data)
    raw_answers = data.get("answers") or {}
    with transaction.atomic():
        user = User.objects.select_for_update().get(id=user_id)
        fiche = _get_or_create_draft(definition, user, roles)
        definition = definition_for(fiche.kind, fiche.schema_version)
        values = validate_answers(definition, raw_answers)
        linked = linked_values.resolve(definition, user, candidate_status=fiche.candidate_status, roles=roles)
        readonly = [k for k in values if k in linked.readonly or k.removesuffix(PRECISION_SUFFIX) in linked.readonly]
        if readonly:
            raise ValidationError("Ce champ est repris de votre dossier vérifié et ne se modifie pas ici.")
        updates = {k: (linked.writable[k], values.pop(k)) for k in list(values) if k in linked.writable}
        linked_values.write(user, updates)
        answers = dict(fiche.answers or {})
        for key, value in _seal(definition, values).items():
            if value in (None, "", [], {}):
                answers.pop(key, None)
            else:
                answers[key] = value
        fiche.answers = answers
        for key, value in header.items():
            setattr(fiche, key, value)
        if fiche.application_type == ApplicationType.FIRST and fiche.previous_fiche_id is None:
            fiche.previous_reference = None
        linked = linked_values.resolve(definition, user, candidate_status=fiche.candidate_status, roles=roles)
        opened = _open(definition, answers)
        _summary_columns(definition, fiche, _context(fiche, opened, linked, fiche.candidate_status))
        _, fiche.progress = _evaluate(definition, fiche, opened, linked, fiche.candidate_status, _header(fiche))
        fiche.save()
    return {"definition": definition_dict(definition), "fiche": fiche_dict(definition, fiche, user, roles)}


def _own_open(user_id, definition: FicheDefinition, *, lock=True) -> RegistrationFiche:
    qs = RegistrationFiche.objects.select_for_update() if lock else RegistrationFiche.objects
    fiche = qs.filter(user_id=user_id, kind=definition.kind).order_by("-created_at").first()
    if fiche is None:
        raise NotFoundError(NOT_FOUND)
    return fiche


def attach_document(user_id, slug: str, document_id, slot: str) -> dict:
    definition = definition_by_slug(slug)
    roles = roles_of(user_id)
    assert_can_fill(definition, roles)
    if slot not in {s.code for s in definition.documents}:
        raise ValidationError("Rubrique de pièce inconnue pour cette fiche.")
    with transaction.atomic():
        user = User.objects.get(id=user_id)
        fiche = _get_or_create_draft(definition, user, roles)
        pk = parse_uuid(document_id)
        document = Document.objects.filter(id=pk, owner_id=user_id).first() if pk else None
        if document is None:
            raise ValidationError("Document introuvable ou déposé par un autre compte.")
        if document.scan_status in ("INFECTED", "SCAN_ERROR"):
            raise ValidationError("Ce document a été bloqué par l'analyse antivirale.")
        if fiche.documents.count() >= MAX_DOCUMENTS:
            raise ValidationError(f"{MAX_DOCUMENTS} pièces au plus par fiche.")
        RegistrationFicheDocument.objects.get_or_create(fiche=fiche, document=document, defaults={"slot": slot})
        _refresh_progress(definition, fiche, user, roles)
        write_audit_log(
            user_id=user_id,
            action="registration.document_attach",
            resource_type="RegistrationFiche",
            resource_id=fiche.id,
            after={"documentId": str(document.id), "slot": slot},
        )
    return {"definition": definition_dict(definition), "fiche": fiche_dict(definition, fiche, user, roles)}


def detach_document(user_id, slug: str, link_id) -> dict:
    definition = definition_by_slug(slug)
    roles = roles_of(user_id)
    assert_can_fill(definition, roles)
    with transaction.atomic():
        user = User.objects.get(id=user_id)
        fiche = _own_open(user_id, definition)
        if fiche.status != FicheStatus.DRAFT:
            raise ConflictError("Les pièces d'une fiche soumise ne peuvent plus être retirées.")
        link = RegistrationFicheDocument.objects.filter(id=parse_uuid(link_id), fiche=fiche).first() if parse_uuid(link_id) else None
        if link is None:
            raise NotFoundError("Pièce introuvable.")
        write_audit_log(
            user_id=user_id,
            action="registration.document_detach",
            resource_type="RegistrationFiche",
            resource_id=fiche.id,
            before={"documentId": str(link.document_id), "slot": link.slot},
        )
        link.delete()
        _refresh_progress(definition, fiche, user, roles)
    return {"definition": definition_dict(definition), "fiche": fiche_dict(definition, fiche, user, roles)}


def _refresh_progress(definition, fiche, user, roles) -> None:
    linked = linked_values.resolve(definition, user, candidate_status=fiche.candidate_status, roles=roles)
    _, fiche.progress = _evaluate(definition, fiche, _open(definition, fiche.answers), linked, fiche.candidate_status, _header(fiche))
    fiche.save(update_fields=["progress", "updated_at"])


def _next_reference(prefix: str) -> str:
    year = _now().year
    counter, _ = RegistrationCounter.objects.select_for_update().get_or_create(prefix=prefix, year=year)
    counter.value += 1
    counter.save(update_fields=["value"])
    return f"{prefix}-{year}-{counter.value:06d}"


def submit(user_id, slug: str) -> dict:
    definition = definition_by_slug(slug)
    roles = roles_of(user_id)
    assert_can_fill(definition, roles)
    with transaction.atomic():
        user = User.objects.get(id=user_id)
        fiche = _own_open(user_id, definition)
        if fiche.status != FicheStatus.DRAFT:
            raise ConflictError("Cette fiche a déjà été soumise.")
        definition = definition_for(fiche.kind, fiche.schema_version)
        linked = linked_values.resolve(definition, user, candidate_status=fiche.candidate_status, roles=roles)
        answers = _open(definition, fiche.answers)
        items, progress = _evaluate(definition, fiche, answers, linked, fiche.candidate_status, _header(fiche))
        missing = [i["label"] for i in items if not i["filled"]]
        if missing:
            more = f" (et {len(missing) - 3} autre{'s' if len(missing) > 4 else ''})" if len(missing) > 3 else ""
            raise ValidationError("Fiche incomplète : " + " ; ".join(m[:90] for m in missing[:3]) + more + ".")
        fiche.status = FicheStatus.SUBMITTED
        fiche.submitted_at = _now()
        fiche.progress = progress
        if not fiche.reference:
            fiche.reference = _next_reference(definition.reference_prefix)
        fiche.save()
        _sync_profile(definition, fiche, user, answers)
        write_audit_log(
            user_id=user_id,
            action="registration.submit",
            resource_type="RegistrationFiche",
            resource_id=fiche.id,
            after={"reference": fiche.reference, "formCode": fiche.form_code, "version": fiche.schema_version},
        )
        enqueue_notification(
            user_id=user_id,
            type=NotificationType.STATUS_CHANGED,
            channel=NotificationChannel.IN_APP,
            title="Fiche d'enregistrement soumise",
            body=f"Votre fiche {fiche.form_code} a été transmise au Programme GCL (dossier n° {fiche.reference}).",
            metadata={"link": fiche_href(roles, fiche.kind)},
        )
    return {"definition": definition_dict(definition), "fiche": fiche_dict(definition, fiche, user, roles)}


def resubmit(user_id, slug: str) -> dict:
    """Fiche ajournee : nouvelle fiche « Resoumission après ajournement », reponses et pieces reprises."""
    definition = definition_by_slug(slug)
    roles = roles_of(user_id)
    assert_can_fill(definition, roles)
    with transaction.atomic():
        user = User.objects.get(id=user_id)
        previous = _own_open(user_id, definition)
        if previous.status != FicheStatus.AJOURNEE:
            raise ConflictError("Seule une fiche ajournée peut être soumise à nouveau.")
        current = CURRENT[definition.kind]
        fiche = RegistrationFiche.objects.create(
            user=user,
            kind=previous.kind,
            form_code=current.form_code,
            schema_version=current.version,
            candidate_status=candidate_status_for(roles) if previous.kind == "ETUDIANT" else None,
            source=previous.source,
            source_precision=previous.source_precision,
            application_type=ApplicationType.RESUBMISSION,
            previous_fiche=previous,
            previous_reference=previous.reference,
            display_name=previous.display_name,
            domain=previous.domain,
            research_center=previous.research_center,
            # Reponses reprises si la version de la fiche est inchangee ; sinon, elles sont revalidees a la saisie.
            answers=dict(previous.answers) if previous.schema_version == current.version else {},
            signatory_name="",
        )
        for link in previous.documents.all():
            RegistrationFicheDocument.objects.create(fiche=fiche, document_id=link.document_id, slot=link.slot)
        # Les declarations sont a renouveler : jamais reprises d'office.
        fiche.answers = {k: v for k, v in fiche.answers.items() if not k.startswith("decl_")}
        _refresh_progress(current, fiche, user, roles)
        fiche.save()
        write_audit_log(
            user_id=user_id,
            action="registration.resubmit",
            resource_type="RegistrationFiche",
            resource_id=fiche.id,
            after={"previousReference": previous.reference},
        )
    return {"definition": definition_dict(current), "fiche": fiche_dict(current, fiche, user, roles)}


# --- Profil : donnees cles reprises a la soumission ------------------------------------------------------------


def _option_label(definition: FicheDefinition, name: str, answers: dict, ctx: dict | None = None) -> str | None:
    f = definition.get_field(name)
    value = (ctx or answers).get(name)
    if f is None or value in (None, ""):
        return None
    option = next((o for o in f.options if o.value == value), None)
    if option is None:
        return str(value)
    precision = (ctx or answers).get(name + PRECISION_SUFFIX)
    return precision.strip() if option.precision and precision else option.label


def _sync_profile(definition: FicheDefinition, fiche: RegistrationFiche, user: User, answers: dict) -> None:
    """Colonnes de profil alimentees par la fiche soumise (affiliation, domaines, secteur)."""
    from accounts.models import CompanyProfile, MentorProfile, ResearcherProfile, StudentProfile

    domain = _option_label(definition, definition.domain_field, answers) if definition.domain_field else None
    if fiche.kind == "ETUDIANT" and fiche.candidate_status == CandidateStatus.INDEPENDANT:
        profile, _ = ResearcherProfile.objects.get_or_create(user=user)
        institution = _option_label(definition, "universite", answers)
        if institution:
            profile.institution = institution[:200]
        if domain:
            domains = [d for d in (profile.research_domains or []) if d != domain]
            profile.research_domains = [domain, *domains][:15]
        profile.save()
    elif fiche.kind == "ETUDIANT":
        profile, _ = StudentProfile.objects.get_or_create(user=user)
        if not profile.program and answers.get("filiere"):
            profile.program = str(answers["filiere"])[:150]
        if domain and not profile.skills:
            profile.skills = [domain]
        profile.save()
    elif fiche.kind == "ENCADREUR":
        mentor = MentorProfile.objects.filter(user=user).first()
        if mentor:
            organization = _option_label(definition, "universite", answers)
            if organization:
                mentor.organization = organization[:200]
            areas = [a for a in (domain, answers.get("sous_specialite")) if a]
            if areas:
                mentor.expertise_areas = areas
            mentor.save()
    elif fiche.kind == "LABORATOIRE":
        center = linked_values.center_of(user.id)
        if center and answers.get("axes") and not center.description:
            center.description = str(answers["axes"])[:3000]
            center.save(update_fields=["description", "updated_at"])
    elif fiche.kind == "DONNEUR_ORDRES":
        company = CompanyProfile.objects.filter(user=user).first()
        if company and domain:
            company.sector = domain[:120]
            company.save(update_fields=["sector", "updated_at"])


# --- Pieces deja fournies ailleurs (espace « Mes documents ») --------------------------------------------------


def submitted_reference(user_id, kind: str) -> str | None:
    fiche = (
        RegistrationFiche.objects.filter(user_id=user_id, kind=kind, reference__isnull=False)
        .exclude(status=FicheStatus.DRAFT)
        .order_by("-submitted_at")
        .first()
    )
    return fiche.reference if fiche else None


def reused_label(user_id, kind: str) -> str | None:
    reference = submitted_reference(user_id, kind)
    return f"Fiche remplie en ligne (dossier n° {reference})" if reference else None


# --- Moteur de bienvenue -------------------------------------------------------------------------------------


def next_step(user_id, kind: str, roles) -> tuple[str, str, str, str] | None:
    """(etape, action, lien, libelle) tant que la fiche n'est pas soumise ; None ensuite."""
    href = fiche_href(roles, kind)
    if href is None:
        return None
    fiche = latest_fiche(user_id, kind)
    label = "Compléter ma fiche d'enregistrement"
    if fiche is None:
        return ("votre fiche d'enregistrement n'est pas encore commencée", "compléter votre fiche d'enregistrement", href, label)
    if fiche.status == FicheStatus.DRAFT:
        return (f"votre fiche d'enregistrement est complète à {fiche.progress} %", "la compléter et la soumettre", href, label)
    if fiche.status == FicheStatus.AJOURNEE:
        return ("votre fiche d'enregistrement a été ajournée", "la reprendre et la soumettre à nouveau", href, label)
    return None


# --- Definition servie au front ------------------------------------------------------------------------------


def _when(when: When | None):
    return when.as_dict() if when else None


def _field_dict(f) -> dict:
    return {
        "name": f.name,
        "label": f.label,
        "type": f.type,
        "required": f.required is True,
        "required_if": _when(f.required) if isinstance(f.required, When) else None,
        "show_if": _when(f.show_if),
        "help": f.help or None,
        "options": [
            {"value": o.value, "label": o.label, "precision": o.precision, "precision_label": o.precision_label or None} for o in f.options
        ],
        "rows": [{"name": r.name, "label": r.label, "input": r.input} for r in f.rows],
        "columns": [{"name": c.name, "label": c.label, "options": [{"value": o.value, "label": o.label} for o in c.options]} for c in f.columns],
        "row_header": f.row_header or None,
        "max_length": f.max_length,
        "minimum": f.minimum,
        "maximum": f.maximum,
        "sensitive": f.sensitive,
        "linked": bool(f.source),
        "placeholder": f.placeholder or None,
    }


def definition_dict(definition: FicheDefinition) -> dict:
    notices = params.public_values()
    return {
        "kind": definition.kind,
        "slug": definition.slug,
        "form_code": definition.form_code,
        "version": definition.version,
        "title": definition.title,
        "subtitle": definition.subtitle,
        "confidentiality": definition.confidentiality,
        "source_options": [{"value": o.value, "label": o.label, "precision": o.precision} for o in definition.source_options],
        "has_application_type": definition.has_application_type,
        "sections": [
            {
                "id": s.id,
                "title": s.title,
                "badge": s.badge or None,
                "intro": s.intro or None,
                "level": s.level,
                "show_if": _when(s.show_if),
                "notice": notices.get(s.notice_param) if s.notice_param else None,
                "notes": [{"title": n.title, "text": n.text} for n in s.notes],
                "fields": [_field_dict(f) for f in s.fields],
            }
            for s in definition.sections
        ],
        "documents_title": definition.documents_title,
        "documents": [
            {
                "code": d.code,
                "label": d.label,
                "required": d.required is True,
                "required_if": _when(d.required) if isinstance(d.required, When) else None,
            }
            for d in definition.documents
        ],
        "declarations_title": definition.declarations_title,
        "declarations": [{"name": d.name, "label": d.label} for d in definition.declarations],
        "declaration_fields": [_field_dict(f) for f in definition.declaration_fields],
        "signature_label": definition.signature_label,
        "signature_function_label": definition.signature_function_label or None,
    }


def review_definition_dict(definition: FicheDefinition) -> dict:
    return {
        "decisions": [{"value": d.value, "label": d.label} for d in Decision],
        "fields": [_field_dict(f) for f in definition.review_fields],
        "source_options": [{"value": o.value, "label": o.label, "precision": o.precision} for o in definition.source_options],
    }


# --- Administration -------------------------------------------------------------------------------------------


def admin_list(*, kind: str | None = None, status: str | None = None, query: str | None = None) -> list[dict]:
    qs = RegistrationFiche.objects.select_related("user").annotate(n_documents=Count("documents"))
    if kind in CURRENT:
        qs = qs.filter(kind=kind)
    if status in FicheStatus.values:
        qs = qs.filter(status=status)
    else:
        qs = qs.exclude(status=FicheStatus.DRAFT)
    if query and query.strip():
        q = query.strip()[:100]
        qs = qs.filter(Q(reference__icontains=q) | Q(display_name__icontains=q) | Q(user__email__icontains=q) | Q(user__full_name__icontains=q))
    out = []
    for fiche in qs.order_by("-submitted_at", "-updated_at")[:500]:
        definition = definition_for(fiche.kind, fiche.schema_version)
        out.append(
            {
                "id": str(fiche.id),
                "kind": fiche.kind,
                "form_code": fiche.form_code,
                "reference": fiche.reference,
                "status": fiche.status,
                "status_label": FicheStatus(fiche.status).label,
                "display_name": fiche.display_name or fiche.user.full_name,
                "email": fiche.user.email,
                "candidate_status": fiche.candidate_status,
                "domain_label": _option_label(definition, definition.domain_field, {definition.domain_field: fiche.domain})
                if definition.domain_field and fiche.domain
                else None,
                "application_type": fiche.application_type,
                "progress": fiche.progress,
                "documents_count": fiche.n_documents,
                "submitted_at": _iso(fiche, "submitted_at"),
                "decided_at": _iso(fiche, "decided_at"),
            }
        )
    return out


def _admin_fiche(fiche_id) -> RegistrationFiche:
    pk = parse_uuid(fiche_id)
    fiche = RegistrationFiche.objects.select_related("user", "decided_by").filter(id=pk).first() if pk else None
    if fiche is None:
        raise NotFoundError(NOT_FOUND)
    return fiche


def admin_detail(fiche_id) -> dict:
    fiche = _admin_fiche(fiche_id)
    definition = definition_for(fiche.kind, fiche.schema_version)
    roles = roles_of(fiche.user_id)
    data = fiche_dict(definition, fiche, fiche.user, roles, admin=True)
    reviews = fiche.reviews.select_related("reviewer").order_by("created_at")
    data.update(
        {
            "user": {"id": str(fiche.user_id), "full_name": fiche.user.full_name, "email": fiche.user.email, "roles": roles},
            "review": {
                "decision": fiche.decision,
                "review_answers": fiche.review_answers or {},
                "follow_up": fiche.follow_up,
                "applicant_message": fiche.applicant_message,
                "decided_at": _iso(fiche, "decided_at"),
                "decided_by": fiche.decided_by.full_name if fiche.decided_by else None,
            },
            "history": [
                {
                    "id": str(r.id),
                    "decision": r.decision,
                    "decision_label": Decision(r.decision).label,
                    "reviewer": r.reviewer.full_name if r.reviewer else None,
                    "follow_up": r.follow_up,
                    "applicant_message": r.applicant_message,
                    "notified": r.notified,
                    "created_at": _iso(r, "created_at"),
                }
                for r in reviews
            ],
            "previous_fiche_id": str(fiche.previous_fiche_id) if fiche.previous_fiche_id else None,
        }
    )
    return {"definition": definition_dict(definition), "review_definition": review_definition_dict(definition), "fiche": data}


DECISION_TEXT = {
    Decision.RECEVABLE: "a été jugée recevable par le Programme GCL.",
    Decision.AJOURNEE: "a été ajournée. Vous pouvez la reprendre et la soumettre à nouveau depuis votre espace.",
    Decision.REJETEE: "n'a pas été retenue par le Programme GCL.",
}


def admin_decide(fiche_id, data: dict, admin_id) -> dict:
    decision = data.get("decision")
    if decision not in Decision.values:
        raise ValidationError("Recevabilité requise : Recevable, Ajournée ou Rejetée.")
    with transaction.atomic():
        fiche = RegistrationFiche.objects.select_for_update().filter(id=parse_uuid(fiche_id)).first() if parse_uuid(fiche_id) else None
        if fiche is None:
            raise NotFoundError(NOT_FOUND)
        if fiche.status == FicheStatus.DRAFT:
            raise ConflictError("Une fiche en brouillon n'est pas encore soumise : aucune décision possible.")
        if RegistrationFiche.objects.filter(previous_fiche=fiche).exists():
            raise ConflictError("Cette fiche a été reprise dans une nouvelle soumission : examinez la plus récente.")
        definition = definition_for(fiche.kind, fiche.schema_version)
        review_answers = validate_review(definition, data.get("review_answers") or {})
        review_answers = {k: v for k, v in review_answers.items() if v not in (None, "", [], {})}
        before = {"decision": fiche.decision, "status": fiche.status, "source": fiche.source}
        changed = fiche.decision != decision
        if "source" in data:
            header = _clean_header(definition, {"source": data.get("source"), "source_precision": data.get("source_precision")})
            fiche.source, fiche.source_precision = header.get("source"), header.get("source_precision")
        fiche.decision = decision
        fiche.status = decision
        fiche.review_answers = review_answers
        fiche.follow_up = (data.get("follow_up") or "").strip()[:5000]
        message = (data.get("applicant_message") or "").strip()[:3000]
        notify = changed or message != fiche.applicant_message
        fiche.applicant_message = message
        fiche.decided_at = _now()
        fiche.decided_by_id = admin_id
        fiche.save()
        RegistrationReview.objects.create(
            fiche=fiche,
            reviewer_id=admin_id,
            decision=decision,
            review_answers=review_answers,
            follow_up=fiche.follow_up,
            applicant_message=message,
            notified=notify,
        )
        write_audit_log(
            user_id=admin_id,
            action="registration.decide" if changed else "registration.review_update",
            resource_type="RegistrationFiche",
            resource_id=fiche.id,
            before=before,
            after={"decision": decision, "reference": fiche.reference, "reviewFields": sorted(review_answers), "source": fiche.source},
        )
        if notify:
            roles = roles_of(fiche.user_id)
            body = f"Votre fiche {fiche.form_code} (dossier n° {fiche.reference}) {DECISION_TEXT[Decision(decision)]}"
            if message:
                body += f"\n\nMessage du Programme : {message}"
            for channel in (NotificationChannel.IN_APP, NotificationChannel.EMAIL):
                enqueue_notification(
                    user_id=fiche.user_id,
                    type=NotificationType.STATUS_CHANGED,
                    channel=channel,
                    title=f"Fiche d'enregistrement : {Decision(decision).label.lower()}",
                    # Note GCL-SITE-2026-11-SM : ligne de la cellule d'ecoute en bas du courriel (confirmation d'inscription).
                    body=cellule_ecoute.with_email_footer(body) if channel == NotificationChannel.EMAIL else body,
                    metadata={"link": fiche_href(roles, fiche.kind)},
                )
    return admin_detail(fiche.id)
