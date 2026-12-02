"""Services du profil Particuliers (fiche FE-GCL-PARTICULIER-2026, rubriques selon les usages)."""

from django.db import IntegrityError, transaction
from django.utils import timezone

from accounts.models import User
from core.audit import write_audit_log
from core.errors import ConflictError, NotFoundError, ValidationError
from core.serialization import to_json_value
from documents.models import Document
from ecoute.access import seal, unseal
from particuliers.models import (
    AuthorizationStatus,
    CashFlowInterest,
    IdeaStatus,
    MentorOffer,
    OfferStatus,
    ParentalAuthorization,
    ParticulierProfile,
    ProjectIdea,
    Usage,
)

FORM_CODE = "FE-GCL-PARTICULIER-2026"
PROFILE_FIELDS = (
    "full_name", "sex", "age_range", "nationality", "residence", "phone", "preferred_language", "faith_community",
    "worship_place", "idea_sector_province", "idea_description", "idea_stage", "mentor_domains", "mentor_experience",
    "mentor_availability_languages", "mentor_company_link", "name_publication", "newsletter",
)  # fmt: skip
CHILD_FIELDS = ("child_name", "child_age_school", "child_relationship")
# Rubriques affichees selon les usages (tableau p. 207). « Mes documents » est commun.
RUBRIQUES = {
    Usage.DONATEUR: ["MES_DONS", "TRANSPARENCE", "MES_DOCUMENTS"],
    Usage.FOI_PROSPERITE: ["MON_PROJET", "MA_COMMUNAUTE", "MES_DOCUMENTS"],
    Usage.PORTEUR_IDEE: ["MON_IDEE", "ORIENTATION"],
    Usage.MENTOR: ["MON_MENTORAT", "MES_DOCUMENTS"],
    Usage.PARENT: ["MON_ENFANT", "MES_DOCUMENTS"],
}
REQUIRED_BY_USAGE = {
    Usage.FOI_PROSPERITE: ("faith_community", "worship_place"),
    Usage.PORTEUR_IDEE: ("idea_sector_province", "idea_description", "idea_stage"),
    Usage.MENTOR: ("mentor_domains", "mentor_experience", "mentor_availability_languages"),
    Usage.PARENT: CHILD_FIELDS,
}
RULES = [
    "Aucune offre de placement. Un don n'est pas un investissement. L'espace ne propose aucun produit financier et ne promet aucun rendement.",
    (
        "Aucun compte au nom d'un mineur. Le Guichet Adolescent passe par le compte du parent ou du tuteur, qui signe "
        "l'autorisation écrite ; l'enfant n'a pas d'identifiant propre."
    ),
    (
        "Données minimales. La pièce d'identité n'est demandée que lorsque l'usage l'exige : projet Foi et Prospérité, don "
        "au-delà d'un seuil fixé par l'Incubateur, mentorat. Le nom d'un donateur n'est jamais publié sans son accord écrit."
    ),
    "Gratuité. L'inscription et l'accompagnement sont gratuits. Personne n'est autorisé à demander un paiement au nom du Programme.",
]


def _iso(value):
    return to_json_value(value)


def _profile(user_id) -> ParticulierProfile | None:
    return ParticulierProfile.objects.filter(user_id=user_id).first()


def profile_dict(profile: ParticulierProfile | None, user: User) -> dict:
    if not profile:
        return {"form_code": FORM_CODE, "completed": False, "email": user.email, "full_name": user.full_name, "phone": user.phone or ""}
    child = unseal(profile.child_encrypted, {})
    return {
        "form_code": FORM_CODE,
        "completed": True,
        "reference": profile.reference,
        "email": user.email,
        **{f: getattr(profile, f) for f in PROFILE_FIELDS},
        **{f: child.get(f, "") for f in CHILD_FIELDS},
        "usages": profile.usages,
        "terms_accepted_at": _iso(profile.terms_accepted_at),
        "created_at": _iso(profile.created_at),
        "updated_at": _iso(profile.updated_at),
    }


def my_fiche(user_id) -> dict:
    user = User.objects.get(id=user_id)
    return profile_dict(_profile(user_id), user)


def _next_reference() -> str:
    last = ParticulierProfile.objects.order_by("-reference").values_list("reference", flat=True).first()
    n = int(last.rsplit("-", 1)[1]) + 1 if last else 1
    return f"{FORM_CODE}-{n:06d}"


def save_fiche(user_id, data: dict) -> dict:
    usages = list(dict.fromkeys(data["usages"]))
    for usage in usages:
        missing = [f for f in REQUIRED_BY_USAGE.get(usage, ()) if not str(data.get(f) or "").strip()]
        if missing:
            raise ValidationError(f"Complétez la rubrique 4 correspondant à l'usage « {Usage(usage).label} ».")
    if Usage.DONATEUR in usages and not data.get("name_publication"):
        raise ValidationError("Donateurs : indiquez si vous acceptez ou refusez la publication de votre nom.")
    user = User.objects.get(id=user_id)
    for _ in range(3):
        try:
            with transaction.atomic():
                profile = ParticulierProfile.objects.select_for_update().filter(user_id=user_id).first()
                created = profile is None
                if created:
                    profile = ParticulierProfile(user=user, reference=_next_reference(), terms_accepted_at=timezone.now())
                for field in PROFILE_FIELDS:
                    if field in data:
                        setattr(profile, field, data[field] if data[field] is not None else "")
                profile.usages = usages
                # Donnees des usages non coches : jamais conservees (donnees minimales).
                for usage, fields in REQUIRED_BY_USAGE.items():
                    if usage not in usages and usage != Usage.PARENT:
                        for f in fields:
                            setattr(profile, f, "")
                if Usage.MENTOR not in usages:
                    profile.mentor_company_link = ""
                if Usage.DONATEUR not in usages:
                    profile.name_publication = ""
                child = {f: (data.get(f) or "").strip() for f in CHILD_FIELDS} if Usage.PARENT in usages else {}
                profile.child_encrypted = seal(child) if any(child.values()) else ""
                profile.save()
                write_audit_log(
                    user_id=user_id,
                    action="particulier.fiche_created" if created else "particulier.fiche_updated",
                    resource_type="ParticulierProfile",
                    resource_id=profile.id,
                    after={"usages": usages},
                )
            break
        except IntegrityError:
            continue
    else:
        raise ConflictError("Enregistrement impossible, veuillez réessayer.")
    return profile_dict(profile, user)


def dashboard(user_id) -> dict:
    user = User.objects.get(id=user_id)
    profile = _profile(user_id)
    usages = profile.usages if profile else []
    rubriques: list[str] = []
    for usage in Usage.values:
        if usage in usages:
            rubriques += [r for r in RUBRIQUES[usage] if r not in rubriques]
    return {
        "fiche": profile_dict(profile, user),
        "usages": usages,
        "rubriques": rubriques,
        "rules": RULES,
        "cash_flow_interest": CashFlowInterest.objects.filter(user_id=user_id).exists(),
        "counts": {
            "donations": len(my_donations(user_id)) if Usage.DONATEUR in usages else 0,
            "ideas": ProjectIdea.objects.filter(user_id=user_id).count(),
            "authorizations": ParentalAuthorization.objects.filter(user_id=user_id).count(),
        },
    }


# --- Mes dons : fiches Contributeur sante (sans paiement) au meme courriel --------------------------------------


def my_donations(user_id) -> list[dict]:
    from contact.models import HealthContribution

    email = User.objects.filter(id=user_id).values_list("email", flat=True).first()
    qs = HealthContribution.objects.filter(email__iexact=email, anonymized_at__isnull=True).order_by("-created_at")
    return [
        {
            "id": str(c.id),
            "reference": c.reference,
            "amount": to_json_value(c.amount),
            "currency": c.currency,
            "nature": c.nature,
            "allocation": c.allocation,
            "admissibility": c.admissibility or None,
            "public_listing": c.public_listing,
            "attestation_id": str(c.attestation_id) if c.attestation_id else None,
            "created_at": _iso(c.created_at),
        }
        for c in qs
    ]


# --- Mon idee ----------------------------------------------------------------------------------------------------


def _own_document(user_id, document_id):
    if not document_id:
        return None
    doc = Document.objects.filter(id=document_id, owner_id=user_id).first()
    if not doc:
        raise NotFoundError("Document introuvable.")
    return doc


def idea_dict(i: ProjectIdea, *, admin: bool = False) -> dict:
    data = {
        "id": str(i.id),
        "sector_province": i.sector_province,
        "description": i.description,
        "stage": i.stage,
        "document_id": str(i.document_id) if i.document_id else None,
        "status": i.status,
        "orientation": i.orientation or None,
        "orientation_note": i.orientation_note,
        "oriented_at": _iso(i.oriented_at),
        "created_at": _iso(i.created_at),
    }
    if admin:
        data["author"] = {"id": str(i.user_id), "full_name": i.user.full_name, "email": i.user.email}
    return data


def my_ideas(user_id) -> list[dict]:
    return [idea_dict(i) for i in ProjectIdea.objects.filter(user_id=user_id).order_by("-created_at")]


def submit_idea(user_id, data: dict) -> dict:
    doc = _own_document(user_id, data.get("document_id"))
    idea = ProjectIdea.objects.create(
        user_id=user_id, sector_province=data["sector_province"], description=data["description"], stage=data["stage"], document=doc
    )
    write_audit_log(user_id=user_id, action="particulier.idea_submitted", resource_type="ProjectIdea", resource_id=idea.id)
    return idea_dict(idea)


def admin_ideas(status: str | None = None) -> list[dict]:
    qs = ProjectIdea.objects.select_related("user").order_by("-created_at")
    if status in IdeaStatus.values:
        qs = qs.filter(status=status)
    return [idea_dict(i, admin=True) for i in qs[:500]]


def orient_idea(admin_id, idea_id, data: dict) -> dict:
    with transaction.atomic():
        idea = ProjectIdea.objects.select_for_update().select_related("user").filter(id=idea_id).first()
        if not idea:
            raise NotFoundError("Idée introuvable.")
        idea.status = IdeaStatus.ORIENTED
        idea.orientation = data["orientation"]
        idea.orientation_note = data.get("note") or ""
        idea.oriented_by_id = admin_id
        idea.oriented_at = timezone.now()
        idea.save()
        write_audit_log(
            user_id=admin_id, action="particulier.idea_oriented", resource_type="ProjectIdea", resource_id=idea.id,
            after={"orientation": idea.orientation},
        )  # fmt: skip
    return idea_dict(idea, admin=True)


# --- Mon mentorat -----------------------------------------------------------------------------------------------


def offer_dict(o: MentorOffer | None, *, admin: bool = False) -> dict | None:
    if not o:
        return None
    data = {
        "id": str(o.id),
        "domains": o.domains,
        "experience": o.experience,
        "availability_languages": o.availability_languages,
        "company_link": o.company_link,
        "confidentiality_signed_at": _iso(o.confidentiality_signed_at),
        "status": o.status,
        "created_at": _iso(o.created_at),
        "updated_at": _iso(o.updated_at),
    }
    if admin:
        data["mentor"] = {"id": str(o.user_id), "full_name": o.user.full_name, "email": o.user.email}
    return data


def my_offer(user_id) -> dict | None:
    return offer_dict(MentorOffer.objects.filter(user_id=user_id).first())


def save_offer(user_id, data: dict) -> dict:
    if not (data["confidentiality_engagement"] and data["no_fee_engagement"]):
        raise ValidationError("L'engagement de confidentialité et la gratuité de l'accompagnement sont requis.")
    now = timezone.now()
    offer, created = MentorOffer.objects.update_or_create(
        user_id=user_id,
        defaults={
            "domains": data["domains"],
            "experience": data["experience"],
            "availability_languages": data["availability_languages"],
            "company_link": data.get("company_link") or "",
            "confidentiality_signed_at": now,
            "no_fee_accepted_at": now,
        },
    )
    write_audit_log(
        user_id=user_id, action="particulier.mentor_offer_saved", resource_type="MentorOffer", resource_id=offer.id,
        after={"created": created},
    )  # fmt: skip
    return offer_dict(offer)


def admin_offers() -> list[dict]:
    return [offer_dict(o, admin=True) for o in MentorOffer.objects.select_related("user").order_by("-created_at")[:500]]


def decide_offer(admin_id, offer_id, status: str) -> dict:
    offer = MentorOffer.objects.select_related("user").filter(id=offer_id).first()
    if not offer:
        raise NotFoundError("Proposition introuvable.")
    offer.status = status
    offer.decided_by_id = admin_id
    offer.decided_at = timezone.now()
    offer.save()
    write_audit_log(
        user_id=admin_id, action="particulier.mentor_offer_decided", resource_type="MentorOffer", resource_id=offer.id, after={"status": status}
    )
    return offer_dict(offer, admin=True)


# --- Mon enfant (Guichet Adolescent) ------------------------------------------------------------------------------


def authorization_dict(a: ParentalAuthorization, *, admin: bool = False) -> dict:
    child = unseal(a.child_encrypted, {})
    data = {
        "id": str(a.id),
        **{f: child.get(f, "") for f in CHILD_FIELDS},
        "signed_at": _iso(a.signed_at),
        "document_id": str(a.document_id) if a.document_id else None,
        "status": a.status,
        "decision_note": a.decision_note,
        "decided_at": _iso(a.decided_at),
        "created_at": _iso(a.created_at),
    }
    if admin:
        data["parent"] = {"id": str(a.user_id), "full_name": a.user.full_name, "email": a.user.email}
    return data


def my_authorizations(user_id) -> list[dict]:
    return [authorization_dict(a) for a in ParentalAuthorization.objects.filter(user_id=user_id).order_by("-created_at")]


def submit_authorization(user_id, data: dict) -> dict:
    if not data["authorize"]:
        raise ValidationError("Cochez l'autorisation écrite pour la transmettre.")
    doc = _own_document(user_id, data.get("document_id"))
    auth = ParentalAuthorization.objects.create(
        user_id=user_id,
        child_encrypted=seal({f: data[f].strip() for f in CHILD_FIELDS}),
        signed_at=timezone.now(),
        document=doc,
    )
    write_audit_log(user_id=user_id, action="particulier.parental_authorization", resource_type="ParentalAuthorization", resource_id=auth.id)
    return authorization_dict(auth)


def admin_authorizations() -> list[dict]:
    qs = ParentalAuthorization.objects.select_related("user").order_by("-created_at")[:500]
    return [authorization_dict(a, admin=True) for a in qs]


def decide_authorization(admin_id, authorization_id, data: dict) -> dict:
    a = ParentalAuthorization.objects.select_related("user").filter(id=authorization_id).first()
    if not a:
        raise NotFoundError("Autorisation introuvable.")
    if data["status"] == AuthorizationStatus.CORRECTION and len((data.get("note") or "").strip()) < 5:
        raise ValidationError("Indiquez le motif de la correction.")
    a.status = data["status"]
    a.decision_note = data.get("note") or ""
    a.decided_by_id = admin_id
    a.decided_at = timezone.now()
    a.save()
    write_audit_log(
        user_id=admin_id, action="particulier.parental_authorization_decided", resource_type="ParentalAuthorization",
        resource_id=a.id, after={"status": a.status},
    )  # fmt: skip
    return authorization_dict(a, admin=True)


# --- Cash-Flow Direct : « Être informé » --------------------------------------------------------------------------


def register_interest(user_id) -> dict:
    CashFlowInterest.objects.get_or_create(user_id=user_id)
    return {"interested": True}


def admin_profiles() -> list[dict]:
    rows = []
    for p in ParticulierProfile.objects.select_related("user").order_by("-created_at")[:500]:
        rows.append(
            {
                "id": str(p.id),
                "reference": p.reference,
                "full_name": p.full_name,
                "email": p.user.email,
                "residence": p.residence,
                "usages": p.usages,
                "created_at": _iso(p.created_at),
            }
        )
    return rows


def admin_summary() -> dict:
    return {
        "profiles": ParticulierProfile.objects.count(),
        "ideas_pending": ProjectIdea.objects.filter(status=IdeaStatus.SUBMITTED).count(),
        "offers_pending": MentorOffer.objects.filter(status=OfferStatus.SUBMITTED).count(),
        "authorizations_pending": ParentalAuthorization.objects.filter(status=AuthorizationStatus.SUBMITTED).count(),
        "cash_flow_interests": CashFlowInterest.objects.count(),
    }
