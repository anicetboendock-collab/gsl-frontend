"""
Tableau de bord du responsable du suivi du Memoire-projet (dossier v3.1, Partie C, section 1) :
vue d'ensemble filtrable, fil d'echanges par projet et annuaire des interlocuteurs.

Les validations de tranches passent par `followup.services.decide` (controle de conformite) ; ce
module ne porte que la lecture et les echanges.
"""

from django.db import transaction
from django.db.models import Q

from accounts.models import User
from applications.services import parse_uuid
from core.enums import NotificationType
from core.errors import ConflictError, NotFoundError, ValidationError
from core.permissions import AuthContext
from followup import access, outcomes, services
from followup.models import FollowUp, FunderKind, MessageKind, ProjectMessage

MAX_MESSAGE = 5000


# --- Vue d'ensemble -------------------------------------------------------------------------------------------


def university_of(follow_up: FollowUp):
    """Universite du projet : celle de l'etudiant, a defaut celle du laboratoire d'accueil."""
    profile = getattr(follow_up.scholar, "student_profile", None)
    if profile is not None and profile.university_id:
        return profile.university
    if follow_up.research_center_id and follow_up.research_center.university_id:
        return follow_up.research_center.university
    return None


def overview_queryset(filters: dict):
    queryset = FollowUp.objects.select_related(
        "scholar__student_profile__university",
        "guichet",
        "funder_company",
        "problem",
        "supervisor",
        "research_center__university",
        "tutor",
        "officer",
    ).prefetch_related("deliverables__opinions", "deliverables__versions", "deliverables__payments")
    if filters.get("status"):
        queryset = queryset.filter(status=filters["status"])
    for key, field in (("guichet", "guichet_id"), ("laboratoire", "research_center_id"), ("officer", "officer_id")):
        if filters.get(key):
            pk = parse_uuid(filters[key])
            queryset = queryset.filter(**{field: pk}) if pk else queryset.none()
    if filters.get("universite"):
        pk = parse_uuid(filters["universite"])
        queryset = (
            queryset.filter(Q(scholar__student_profile__university_id=pk) | Q(research_center__university_id=pk)) if pk else queryset.none()
        )
    company = filters.get("entreprise")
    if company == "PROGRAMME":
        queryset = queryset.filter(funder_kind=FunderKind.PROGRAMME)
    elif company:
        pk = parse_uuid(company)
        queryset = queryset.filter(funder_kind=FunderKind.COMPANY, funder_company_id=pk) if pk else queryset.none()
    if filters.get("promotion"):
        queryset = queryset.filter(promotion=filters["promotion"].strip())
    if filters.get("search"):
        term = filters["search"].strip()
        queryset = queryset.filter(Q(scholar__full_name__icontains=term) | Q(project_title__icontains=term))
    return queryset.order_by("-created_at")


def facets() -> dict:
    """Valeurs des filtres de la vue d'ensemble (seulement celles qui ont au moins un projet)."""
    from accounts.models import CompanyProfile
    from guichets.models import Guichet, University
    from research.models import ResearchCenter

    guichets = Guichet.objects.filter(follow_ups__isnull=False).distinct().order_by("order", "code")
    companies = CompanyProfile.objects.filter(funded_follow_ups__isnull=False).distinct().order_by("name")
    centers = ResearchCenter.objects.filter(follow_ups__isnull=False).distinct().order_by("name")
    universities = (
        University.objects.filter(Q(student_profiles__user__follow_ups__isnull=False) | Q(research_centers__follow_ups__isnull=False))
        .distinct()
        .order_by("name")
    )
    promotions = sorted({p for p in FollowUp.objects.exclude(promotion="").values_list("promotion", flat=True)}, reverse=True)
    officers = User.objects.filter(roles__role="FOLLOWUP_OFFICER", status="ACTIVE").distinct().order_by("full_name")
    return {
        "guichets": [{"value": str(g.id), "label": f"{g.code} · {g.name}"} for g in guichets],
        "entreprises": [{"value": "PROGRAMME", "label": "Programme (sans entreprise)"}]
        + [{"value": str(c.id), "label": c.name} for c in companies],
        "laboratoires": [{"value": str(c.id), "label": c.name} for c in centers],
        "universites": [{"value": str(u.id), "label": u.name} for u in universities],
        "promotions": [{"value": p, "label": p} for p in promotions],
        "etapes": [{"value": code, "label": label} for code, label in outcomes.STEPS],
        "officers": [{"value": str(u.id), "label": u.full_name} for u in officers],
    }


# --- Fil d'echanges -------------------------------------------------------------------------------------------

AUTHOR_ROLE = {
    access.ADMIN: "SUIVI",
    access.SCHOLAR: "ETUDIANT",
    access.SUPERVISOR: "DIRECTEUR",
    access.CENTER: "LABORATOIRE",
    access.FUNDER: "ENTREPRISE",
    access.TUTOR: "TUTEUR",
}
AUTHOR_ROLE_LABELS = {
    "SUIVI": "Responsable du suivi",
    "ETUDIANT": "Étudiant-chercheur",
    "DIRECTEUR": "Directeur de mémoire",
    "LABORATOIRE": "Laboratoire",
    "ENTREPRISE": "Entreprise partenaire",
    "TUTEUR": "Tuteur industriel",
    "SYSTEME": "Plateforme",
}


def participant_ids(follow_up: FollowUp) -> list:
    return [
        follow_up.scholar_id,
        follow_up.supervisor_id,
        *services.funder_side_ids(follow_up),
        *services.center_member_ids(follow_up),
        *outcomes.officer_ids(follow_up),
    ]


def _author_role(auth: AuthContext, rel: set[str]) -> str:
    # Une partie au projet ecrit a ce titre, meme si elle a aussi un droit de lecture global.
    for relation in (access.SCHOLAR, access.SUPERVISOR, access.TUTOR, access.FUNDER, access.CENTER, access.ADMIN):
        if relation in rel:
            return AUTHOR_ROLE[relation]
    return "SUIVI"  # pragma: no cover - une relation existe toujours ici


def can_post(auth: AuthContext, rel: set[str], follow_up: FollowUp) -> bool:
    if rel - {access.ADMIN}:
        return True
    return access.ADMIN in rel and auth.has("followup:message")


def post_message(auth: AuthContext, follow_up_id, data: dict) -> ProjectMessage:
    with transaction.atomic():
        follow_up, rel = access.get_for(auth, follow_up_id)
        if not can_post(auth, rel, follow_up):
            raise NotFoundError(access.NOT_FOUND)
        body = (data.get("body") or "").strip()
        if len(body) < 2:
            raise ValidationError("Rédigez votre message.")
        kind = data.get("kind") or MessageKind.MESSAGE
        if kind not in (MessageKind.MESSAGE, MessageKind.COMPTE_RENDU):
            raise ValidationError("Type de message invalide.")
        attachment = services._usable_document(auth, data["attachment_document_id"]) if data.get("attachment_document_id") else None
        if kind == MessageKind.COMPTE_RENDU and data.get("meeting_date") is None:
            raise ValidationError("Indiquez la date de la réunion du compte rendu.")
        if attachment is not None and ProjectMessage.objects.filter(attachment=attachment).exists():
            raise ConflictError("Ce fichier est déjà joint à un message.")
        message = ProjectMessage.objects.create(
            follow_up=follow_up,
            kind=kind,
            author_id=auth.user_id,
            author_role=_author_role(auth, rel),
            body=body[:MAX_MESSAGE],
            attachment=attachment,
            meeting_date=data.get("meeting_date") if kind == MessageKind.COMPTE_RENDU else None,
        )
        services._audit(
            auth,
            "followup.message",
            "ProjectMessage",
            message.id,
            after={"followUpId": str(follow_up.id), "kind": kind, "attachment": str(attachment.id) if attachment else None},
        )
        author = User.objects.get(id=auth.user_id)
        label = "Compte rendu de réunion" if kind == MessageKind.COMPTE_RENDU else "Nouveau message"
        recipients = [u for u in participant_ids(follow_up) if u and str(u) != str(auth.user_id)]
        services._notify(
            recipients,
            NotificationType.FOLLOWUP_STATUS_CHANGED,
            f"{label} : {follow_up.project_title}"[:200],
            f"{author.full_name} : {body[:300]}",
            {**services._meta(follow_up), "messageId": str(message.id)},
        )
    return message


def system_reminder(follow_up: FollowUp, body: str) -> ProjectMessage:
    """Relance automatique (retard) ajoutee au fil d'echanges du projet."""
    return ProjectMessage.objects.create(
        follow_up=follow_up, kind=MessageKind.RELANCE, author=None, author_role="SYSTEME", body=body[:MAX_MESSAGE]
    )


def messages_for(auth: AuthContext, follow_up_id) -> tuple[FollowUp, set[str], list[ProjectMessage]]:
    follow_up, rel = access.get_for(auth, follow_up_id)
    rows = list(follow_up.messages.select_related("author", "attachment").order_by("created_at"))
    services._audit(auth, "followup.messages_read", "FollowUp", follow_up.id)
    return follow_up, rel, rows


def message_attachment(auth: AuthContext, message_id):
    pk = parse_uuid(message_id)
    message = ProjectMessage.objects.select_related("attachment").filter(id=pk).first() if pk else None
    if message is None or message.attachment is None:
        raise NotFoundError("Document introuvable.")
    try:
        access.get_for(auth, message.follow_up_id)
    except NotFoundError as exc:
        raise NotFoundError("Document introuvable.") from exc
    return message


# --- Annuaire des interlocuteurs ------------------------------------------------------------------------------


def _project_ref(follow_up: FollowUp) -> dict:
    return {
        "id": str(follow_up.id),
        "title": follow_up.project_title,
        "scholar_name": follow_up.scholar.full_name,
        "status": follow_up.status,
        "step": outcomes.step_of(follow_up),
        "step_label": outcomes.STEP_LABELS[outcomes.step_of(follow_up)],
        "promotion": follow_up.promotion or None,
    }


def _contact(name: str, role: str, email: str | None) -> dict:
    return {"name": name, "role": role, "email": email or None}


def directory(kind: str | None = None) -> list[dict]:
    """
    Interlocuteurs par universite, entreprise et centre de recherche, avec l'historique des projets
    communs (tous statuts). Reserve aux fonctions du suivi (`followup:officer`).
    """
    from research.models import ResearchCenterMember

    rows = list(
        FollowUp.objects.select_related(
            "scholar__student_profile__university",
            "supervisor",
            "research_center__university",
            "funder_company__user",
            "tutor",
            "problem",
        )
        .prefetch_related("deliverables")
        .order_by("-created_at")
    )
    groups: dict[tuple, dict] = {}

    def group(key: tuple, kind_: str, name: str) -> dict:
        return groups.setdefault(key, {"kind": kind_, "id": str(key[1]), "name": name, "contacts": [], "projects": [], "_seen": set()})

    def add_contact(entry: dict, contact: dict) -> None:
        marker = (contact["name"], contact["role"], contact["email"])
        if marker not in entry["_seen"]:
            entry["_seen"].add(marker)
            entry["contacts"].append(contact)

    members: dict = {}
    center_ids = {f.research_center_id for f in rows if f.research_center_id}
    for member in ResearchCenterMember.objects.filter(center_id__in=center_ids).select_related("user"):
        members.setdefault(member.center_id, []).append(member.user)

    for follow_up in rows:
        ref = _project_ref(follow_up)
        university = university_of(follow_up)
        if university is not None and kind in (None, "UNIVERSITE"):
            entry = group(("UNIVERSITE", university.id), "UNIVERSITE", university.name)
            entry["projects"].append(ref)
            if follow_up.supervisor_id:
                add_contact(entry, _contact(follow_up.supervisor.full_name, "Directeur de mémoire", follow_up.supervisor.email))
        if follow_up.funder_kind == FunderKind.COMPANY and follow_up.funder_company_id and kind in (None, "ENTREPRISE"):
            company = follow_up.funder_company
            entry = group(("ENTREPRISE", company.id), "ENTREPRISE", company.name)
            entry["projects"].append(ref)
            add_contact(entry, _contact(company.user.full_name, "Responsable de l'entreprise", company.user.email))
            tutor_name = follow_up.tutor.full_name if follow_up.tutor_id else follow_up.tutor_name
            tutor_email = follow_up.tutor.email if follow_up.tutor_id else follow_up.tutor_email
            if tutor_name or tutor_email:
                add_contact(entry, _contact(tutor_name or tutor_email, "Tuteur industriel", tutor_email))
        if follow_up.research_center_id and kind in (None, "CENTRE"):
            center = follow_up.research_center
            entry = group(("CENTRE", center.id), "CENTRE", center.name)
            entry["projects"].append(ref)
            if center.contact_email:
                add_contact(entry, _contact(center.name, "Contact du laboratoire", center.contact_email))
            for user in members.get(center.id, []):
                add_contact(entry, _contact(user.full_name, "Membre du laboratoire", user.email))
    result = []
    for entry in sorted(groups.values(), key=lambda g: (g["kind"], g["name"].lower())):
        entry.pop("_seen")
        entry["project_count"] = len(entry["projects"])
        result.append(entry)
    return result
