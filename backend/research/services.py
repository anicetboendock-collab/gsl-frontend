"""
Centres de recherche, recherche d'encadreurs et invitations a rejoindre la plateforme.

- La recherche d'encadreurs n'expose jamais l'adresse e-mail d'un professeur (seuls
  le nom, le titre, l'organisation et le departement servent a le reconnaitre).
- Les invitations portent un jeton opaque a usage unique (30 jours) dont seule
  l'empreinte SHA-256 est stockee ; le compte cree avec le lien doit porter
  l'adresse invitee, ce qui vaut verification de l'adresse.
- Un compte existant invite (meme adresse) est rattache directement : aucune
  inscription, le role manquant lui est attribue.
- Les comptes « Institutions » (dossier v3.1, Partie C) ne s'obtiennent que par une
  invitation de l'administration (`admin_invite_institution`) : aucune inscription libre.
"""
import re
import uuid
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Q
from django.utils import timezone

from accounts.models import CompanyProfile, MentorProfile, User, UserRoleAssignment
from core.audit import write_audit_log
from core.crypto import generate_opaque_token, sha256_hex
from core.enums import UserStatus
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.serialization import model_dict
from core.text import normalize_text
from notifications.services import enqueue_external_email
from research.models import (
    InvitationKind,
    PlatformInvitation,
    ResearchCenter,
    ResearchCenterMember,
    ResearchCenterStatus,
)

INVITATION_TTL_DAYS = 30
SEARCH_MIN_LENGTH = 2
SEARCH_LIMIT = 20
INVALID_INVITATION = "Invitation invalide ou expirée."
ROLE_BY_INVITATION = {
    InvitationKind.SUPERVISOR: "PROFESSOR",
    InvitationKind.RESEARCH_CENTER: "RESEARCH_CENTER",
    InvitationKind.INSTITUTION: "INSTITUTION",
    InvitationKind.PARRAIN: "PARRAIN",
}


def _now():
    return timezone.now()


def parse_uuid(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        return None


# --- Recherche (type-ahead du formulaire de candidature) --------------------------------------------


def _search_terms(query: str | None) -> list[str]:
    text = re.sub(r"\s+", " ", (query or "")).strip()
    if len(text) < SEARCH_MIN_LENGTH:
        raise ValidationError(f"Saisissez au moins {SEARCH_MIN_LENGTH} caractères.")
    return text[:100].split(" ")[:5]


def search_supervisors(query: str | None, *, exclude_user_id=None) -> list[dict]:
    """Professeurs actifs dont le nom, l'organisation ou le departement contient chaque terme saisi."""
    terms = _search_terms(query)
    qs = User.objects.filter(roles__role="PROFESSOR", status=UserStatus.ACTIVE)
    for term in terms:
        qs = qs.filter(
            Q(full_name__icontains=term)
            | Q(mentor_profile__organization__icontains=term)
            | Q(mentor_profile__department__icontains=term)
        )
    if exclude_user_id:
        qs = qs.exclude(id=exclude_user_id)
    rows = qs.select_related("mentor_profile").distinct().order_by("full_name")[:SEARCH_LIMIT]
    return [supervisor_summary(user) for user in rows]


def supervisor_summary(user: User) -> dict:
    """Ce qu'un candidat voit d'un encadreur : jamais son adresse e-mail."""
    profile = getattr(user, "mentor_profile", None)
    return {
        "id": str(user.id),
        "full_name": user.full_name,
        "title": profile.title if profile else None,
        "organization": profile.organization if profile else None,
        "department": profile.department if profile else None,
    }


def search_centers(query: str | None) -> list[dict]:
    """Centres verifies (ACTIVE) dont le nom, le sigle, l'universite ou la ville contient chaque terme."""
    terms = _search_terms(query)
    qs = ResearchCenter.objects.filter(status=ResearchCenterStatus.ACTIVE)
    for term in terms:
        qs = qs.filter(
            Q(normalized_name__contains=normalize_text(term))
            | Q(university__name__icontains=term)
            | Q(city__icontains=term)
        )
    return [center_summary(c) for c in qs.select_related("university").order_by("name")[:SEARCH_LIMIT]]


def center_summary(center: ResearchCenter) -> dict:
    return {
        "id": str(center.id),
        "name": center.name,
        "acronym": center.acronym,
        "university_name": center.university.name if center.university_id else None,
        "city": center.city,
        "status": center.status,
    }


# --- Roles et centres des invites ---------------------------------------------------------------------


def ensure_role(user: User, role: str, *, granted_by=None) -> bool:
    """Attribue `role` (global) s'il manque ; un professeur recoit aussi son profil de mentor."""
    _, created = UserRoleAssignment.objects.get_or_create(user=user, role=role, guichet=None)
    if role == "PROFESSOR":
        MentorProfile.objects.get_or_create(user=user, defaults={"type": "PROFESSOR"})
    if created:
        write_audit_log(
            user_id=granted_by,
            action="user.role_granted_by_invitation",
            resource_type="User",
            resource_id=user.id,
            after={"role": role},
        )
    return created


def center_for_invitee(invitation: PlatformInvitation, user: User) -> ResearchCenter:
    """
    Centre auquel rattacher l'invite : celui de l'invitation s'il existe deja, sinon un centre
    dont il est deja membre sous le meme nom, sinon un nouveau centre PENDING (a verifier par
    l'administrateur) dont il devient le responsable.
    """
    if invitation.research_center_id:
        center = invitation.research_center
    else:
        wanted = normalize_text(f"{invitation.center_name or ''} {invitation.center_acronym or ''}")
        center = (
            ResearchCenter.objects.filter(members__user=user, normalized_name=wanted).order_by("created_at").first()
        )
        if center is None:
            center = ResearchCenter.objects.create(
                name=invitation.center_name or invitation.invited_name,
                acronym=invitation.center_acronym or None,
                contact_email=invitation.email,
                status=ResearchCenterStatus.PENDING,
                created_by=user,
            )
            write_audit_log(
                user_id=user.id,
                action="research_center.create_by_invitation",
                resource_type="ResearchCenter",
                resource_id=center.id,
                after={"name": center.name},
            )
    ResearchCenterMember.objects.get_or_create(center=center, user=user, defaults={"role_label": "Responsable"})
    return center


def institution_profile_for(invitation: PlatformInvitation, user: User) -> CompanyProfile:
    """
    Profil d'organisation de l'institution invitee (il porte ses verrous). Un compte qui en a deja un
    (inscription par le lien, ou entreprise existante) le garde tel quel : seul un profil manquant est cree.
    """
    profile, created = CompanyProfile.objects.get_or_create(
        user=user, defaults={"name": invitation.organization_name or invitation.invited_name}
    )
    if created:
        write_audit_log(
            user_id=user.id,
            action="institution.profile_create_by_invitation",
            resource_type="CompanyProfile",
            resource_id=profile.id,
            after={"name": profile.name, "invitationId": str(invitation.id)},
        )
    return profile


def register_center_for(user: User, *, name: str, acronym: str | None = None) -> ResearchCenter:
    """
    Laboratoire ou centre inscrit de lui-meme (`/inscription?profil=laboratoire`) : meme creation qu'un centre
    propose par invitation (`center_for_invitee`) : centre PENDING, verifie ensuite par l'administration, dont
    le compte devient le responsable.
    """
    center = ResearchCenter.objects.create(
        name=name.strip()[:200],
        acronym=(acronym or "").strip()[:40] or None,
        contact_email=user.email,
        status=ResearchCenterStatus.PENDING,
        created_by=user,
    )
    ResearchCenterMember.objects.create(center=center, user=user, role_label="Responsable")
    write_audit_log(
        user_id=user.id,
        action="research_center.self_register",
        resource_type="ResearchCenter",
        resource_id=center.id,
        after={"name": center.name},
    )
    return center


# --- Invitations ----------------------------------------------------------------------------------------


def invitation_link(raw_token: str) -> str:
    return f"{settings.APP_URL}/inscription?invitation={raw_token}"


def create_invitation(
    *,
    kind: str,
    email: str,
    invited_name: str,
    invited_by_id,
    application=None,
    center_name: str | None = None,
    center_acronym: str | None = None,
    research_center: ResearchCenter | None = None,
    organization_name: str | None = None,
    contact_title: str | None = None,
) -> tuple[PlatformInvitation, str]:
    raw, token_hash = generate_opaque_token()
    invitation = PlatformInvitation.objects.create(
        kind=kind,
        email=email.strip().lower(),
        invited_name=invited_name.strip(),
        center_name=(center_name or "").strip() or None,
        center_acronym=(center_acronym or "").strip() or None,
        research_center=research_center,
        organization_name=(organization_name or "").strip() or None,
        contact_title=(contact_title or "").strip() or None,
        token_hash=token_hash,
        invited_by_id=invited_by_id,
        application=application,
        expires_at=_now() + timedelta(days=INVITATION_TTL_DAYS),
    )
    write_audit_log(
        user_id=invited_by_id,
        action="invitation.create",
        resource_type="PlatformInvitation",
        resource_id=invitation.id,
        after={"kind": kind, "applicationId": str(application.id) if application else None},
    )
    return invitation, raw


def reissue_invitation_token(invitation: PlatformInvitation) -> str:
    """Nouveau jeton (l'ancien lien cesse de fonctionner) et nouvelle echeance de 30 jours."""
    if invitation.accepted_at or invitation.revoked_at:
        raise ConflictError("Cette invitation n'est plus en attente.")
    raw, token_hash = generate_opaque_token()
    invitation.token_hash = token_hash
    invitation.expires_at = _now() + timedelta(days=INVITATION_TTL_DAYS)
    invitation.save(update_fields=["token_hash", "expires_at"])
    return raw


def send_invitation_email(invitation: PlatformInvitation, raw_token: str) -> None:
    if invitation.kind == InvitationKind.INSTITUTION:
        _send_institution_invitation_email(invitation, raw_token)
        return
    if invitation.kind == InvitationKind.PARRAIN:
        from parrains.services import send_parrain_invitation_email

        send_parrain_invitation_email(invitation, raw_token)
        return
    inviter = invitation.invited_by.full_name
    problem = invitation.application.problem if invitation.application_id else None
    subject_line = f" sur la problématique « {problem.title} »" if problem else ""
    if invitation.kind == InvitationKind.SUPERVISOR:
        title = "Invitation à encadrer un mémoire sur la plateforme GCL"
        request = f"{inviter} vous a désigné(e) comme encadreur de son mémoire{subject_line}."
    elif invitation.application_id:
        title = "Invitation à accueillir un mémoire dans votre centre de recherche"
        center = invitation.center_name or (invitation.research_center.name if invitation.research_center_id else "")
        request = f"{inviter} souhaite que son mémoire{subject_line} soit accueilli par le centre de recherche « {center} »."
    else:
        title = "Invitation à rejoindre la plateforme GCL pour votre centre de recherche"
        center = invitation.research_center.name if invitation.research_center_id else (invitation.center_name or "")
        request = f"{inviter} vous invite à représenter le centre de recherche « {center} » sur la plateforme GCL."
    body = (
        f"Bonjour {invitation.invited_name},\n\n{request}\n\n"
        "Créez votre compte avec cette adresse e-mail pour consulter la demande et y répondre "
        f"(lien personnel, valable {INVITATION_TTL_DAYS} jours, à usage unique) :\n{invitation_link(raw_token)}\n\n"
        "Si vous ne connaissez pas cette personne, ignorez simplement ce message."
    )
    enqueue_external_email(email=invitation.email, title=title, body=body)


def _send_institution_invitation_email(invitation: PlatformInvitation, raw_token: str) -> None:
    has_account = User.objects.filter(email=invitation.email).exists()
    action = (
        "Un compte existe déjà avec cette adresse : connectez-vous, puis ouvrez ce lien pour accepter l'invitation"
        if has_account
        else "Créez votre compte avec cette adresse e-mail en suivant ce lien"
    )
    body = (
        f"Bonjour {invitation.invited_name},\n\n"
        "L'équipe du Programme Génération Contenu Local vous invite à ouvrir l'espace « Institutions » de "
        f"« {invitation.organization_name} » sur la plateforme GCL. Vous pourrez y déposer et suivre les verrous de "
        "votre institution et consulter les indicateurs agrégés du Programme.\n\n"
        f"{action} (lien personnel, valable {INVITATION_TTL_DAYS} jours, à usage unique) :\n{invitation_link(raw_token)}\n\n"
        "Si vous n'êtes pas la bonne personne à contacter, ignorez ce message ou répondez à l'équipe du Programme."
    )
    enqueue_external_email(
        email=invitation.email, title="Invitation à ouvrir l'espace de votre institution sur la plateforme GCL", body=body
    )


def _find_invitation(raw_token: str | None, *, lock: bool = False, error=NotFoundError) -> PlatformInvitation:
    if not raw_token or not isinstance(raw_token, str) or len(raw_token) > 128:
        raise error(INVALID_INVITATION)
    qs = PlatformInvitation.objects.all()
    if lock:
        qs = qs.select_for_update()
    invitation = qs.filter(token_hash=sha256_hex(raw_token)).first()
    if not invitation or invitation.accepted_at or invitation.revoked_at or invitation.expires_at < _now():
        raise error(INVALID_INVITATION)
    return invitation


def mask_email(email: str) -> str:
    local, _, domain = email.partition("@")
    visible = local[:1] if len(local) > 1 else ""
    return f"{visible}***@{domain}"


def public_invitation(raw_token: str) -> dict:
    """Ce que la page d'inscription montre d'une invitation valide (adresse masquee)."""
    invitation = _find_invitation(raw_token)
    application = invitation.application
    problem = application.problem if application and application.problem_id else None
    center = invitation.research_center
    return {
        "kind": invitation.kind,
        "role": ROLE_BY_INVITATION[invitation.kind],
        "invited_name": invitation.invited_name,
        "email_hint": mask_email(invitation.email),
        "center_name": center.name if center else invitation.center_name,
        "center_acronym": center.acronym if center else invitation.center_acronym,
        "organization_name": invitation.organization_name,
        "inviter_name": invitation.invited_by.full_name,
        "problem_title": problem.title if problem else None,
        "guichet_name": application.guichet.name if application else None,
        "expires_at": model_dict(invitation, only=("expires_at",))["expires_at"],
    }


def accept_invitation(invitation: PlatformInvitation, user: User) -> None:
    """Rattache l'invite (role, centre, demandes d'encadrement) ; a appeler sous transaction."""
    from applications import endorsements

    ensure_role(user, ROLE_BY_INVITATION[invitation.kind], granted_by=invitation.invited_by_id)
    if invitation.kind == InvitationKind.INSTITUTION:
        institution_profile_for(invitation, user)
        # Dossier v7.5 : type d'institution choisi a l'invitation, a valider par l'Incubateur.
        from research.institution_types import classify_from_invitation

        classify_from_invitation(invitation, user)
    if invitation.kind == InvitationKind.PARRAIN:
        from parrains.services import attach_mandate

        attach_mandate(invitation, user)
    center = center_for_invitee(invitation, user) if invitation.kind == InvitationKind.RESEARCH_CENTER else None
    invitation.accepted_by = user
    invitation.accepted_at = _now()
    invitation.save(update_fields=["accepted_by", "accepted_at"])
    endorsements.attach_invitee(invitation, user=user, center=center)
    write_audit_log(
        user_id=user.id, action="invitation.accept", resource_type="PlatformInvitation", resource_id=invitation.id
    )


def link_pending_invitations(user: User) -> int:
    """Accepte les invitations encore valides adressees a l'e-mail (verifie) du compte."""
    count = 0
    with transaction.atomic():
        pending = PlatformInvitation.objects.select_for_update().filter(
            email=user.email.lower(), accepted_at__isnull=True, revoked_at__isnull=True, expires_at__gt=_now()
        )
        for invitation in pending.order_by("created_at"):
            accept_invitation(invitation, user)
            count += 1
    return count


def register_with_invitation(
    *, raw_token: str, email: str, password: str, full_name: str, phone: str | None, organization: str | None = None
) -> str:
    """
    Inscription par lien d'invitation : le role est celui de l'invitation, l'adresse doit etre
    celle invitee (la possession du lien vaut verification de l'adresse : compte actif d'emblee).
    `organization` : invitation d'une institution seulement, nom de l'institution corrige par l'invite
    (pre-rempli avec celui de l'invitation) ; ignore pour les autres invitations.
    """
    from accounts.services import register_user

    with transaction.atomic():
        invitation = _find_invitation(raw_token, lock=True, error=ValidationError)
        if invitation.email != email.strip().lower():
            raise ValidationError("Utilisez l'adresse e-mail à laquelle l'invitation a été envoyée.")
        if User.objects.filter(email=invitation.email).exists():
            raise ConflictError(
                "Un compte existe déjà avec cette adresse : connectez-vous puis rouvrez le lien d'invitation."
            )
        profile = None
        if invitation.kind == InvitationKind.INSTITUTION:
            profile = {"organization": (organization or "").strip()[:200] or invitation.organization_name}
        user_id = register_user(
            email=invitation.email,
            password=password,
            full_name=full_name,
            role=ROLE_BY_INVITATION[invitation.kind],
            phone=phone,
            email_verified=True,
            profile=profile,
        )
        user = User.objects.get(id=user_id)
        accept_invitation(invitation, user)
    link_pending_invitations(user)
    return user_id


def accept_invitation_as(user_id: str, raw_token: str) -> dict:
    """Compte deja connecte : accepte l'invitation adressee a son e-mail."""
    with transaction.atomic():
        invitation = _find_invitation(raw_token, lock=True)
        user = User.objects.get(id=user_id)
        if user.email.lower() != invitation.email:
            raise ForbiddenError("Cette invitation est adressée à une autre adresse e-mail.")
        accept_invitation(invitation, user)
        kind = invitation.kind
    link_pending_invitations(user)
    return {"kind": kind, "role": ROLE_BY_INVITATION[kind]}


# --- Espace du centre de recherche ------------------------------------------------------------------------


MEMBER_EDITABLE = ("acronym", "city", "province", "contact_email", "description")
PENDING_ONLY_EDITABLE = ("name", "university_id")


def center_detail(center: ResearchCenter, *, with_member_emails: bool = False) -> dict:
    members = center.members.select_related("user").order_by("created_at")
    return {
        **model_dict(center, exclude=("normalized_name", "created_by", "verified_by")),
        "university": {"id": str(center.university_id), "name": center.university.name} if center.university_id else None,
        "members": [
            {
                "id": str(m.id),
                "user_id": str(m.user_id),
                "full_name": m.user.full_name,
                "role_label": m.role_label,
                **({"email": m.user.email} if with_member_emails else {}),
            }
            for m in members
        ],
    }


def my_centers(user_id: str) -> list[dict]:
    centers = ResearchCenter.objects.filter(members__user_id=user_id).select_related("university").order_by("name")
    return [center_detail(c) for c in centers]


def _university(university_id):
    from guichets.models import University

    if university_id is None:
        return None
    university = University.objects.filter(id=parse_uuid(university_id)).first() if parse_uuid(university_id) else None
    if university is None:
        raise NotFoundError("Université introuvable.")
    return university


def update_my_center(user_id: str, center_id, data: dict) -> dict:
    """Membre du centre : coordonnees et presentation ; nom et universite seulement avant verification."""
    pk = parse_uuid(center_id)
    with transaction.atomic():
        center = (
            ResearchCenter.objects.select_for_update().filter(id=pk, members__user_id=user_id).first() if pk else None
        )
        if not center:
            raise NotFoundError("Centre de recherche introuvable.")
        if center.status == ResearchCenterStatus.ACTIVE and any(k in data for k in PENDING_ONLY_EDITABLE):
            raise ConflictError("Le nom et l'université d'un centre vérifié ne sont modifiables que par l'administration.")
        before = model_dict(center, only=MEMBER_EDITABLE + PENDING_ONLY_EDITABLE)
        for key in MEMBER_EDITABLE:
            if key in data:
                setattr(center, key, data[key] or None)
        if "name" in data:
            center.name = data["name"].strip()
        if "university_id" in data:
            center.university = _university(data["university_id"])
        center.save()
    write_audit_log(
        user_id=user_id,
        action="research_center.update",
        resource_type="ResearchCenter",
        resource_id=center.id,
        before=before,
        after=model_dict(center, only=MEMBER_EDITABLE + PENDING_ONLY_EDITABLE),
    )
    return center_detail(center)


# --- Administration des centres ---------------------------------------------------------------------------


def admin_list_centers(status: str | None = None) -> list[dict]:
    qs = ResearchCenter.objects.select_related("university").annotate(
        n_members=Count("members", distinct=True), n_endorsements=Count("endorsements", distinct=True)
    )
    if status in ResearchCenterStatus.values:
        qs = qs.filter(status=status)
    return [
        {
            **center_detail(c, with_member_emails=True),
            "_count": {"members": c.n_members, "endorsements": c.n_endorsements},
            "pending_invitations": [
                model_dict(i, only=("id", "email", "invited_name", "expires_at"))
                for i in c.invitations.filter(accepted_at__isnull=True, revoked_at__isnull=True, expires_at__gt=_now())
            ],
        }
        for c in qs.order_by("status", "name")
    ]


def _invite_responsible(center: ResearchCenter, responsible: dict, admin_id) -> None:
    """Responsable du centre : rattache s'il a deja un compte, sinon invitation par e-mail."""
    email = responsible["email"].strip().lower()
    existing = User.objects.filter(email=email).first()
    invitation, raw = create_invitation(
        kind=InvitationKind.RESEARCH_CENTER,
        email=email,
        invited_name=responsible["full_name"],
        invited_by_id=admin_id,
        research_center=center,
    )
    if existing:
        accept_invitation(invitation, existing)
    else:
        send_invitation_email(invitation, raw)


def admin_create_center(data: dict, admin_id) -> dict:
    with transaction.atomic():
        center = ResearchCenter.objects.create(
            name=data["name"].strip(),
            acronym=(data.get("acronym") or "").strip() or None,
            university=_university(data.get("university_id")),
            city=data.get("city") or None,
            province=data.get("province") or None,
            contact_email=data.get("contact_email") or None,
            description=data.get("description") or None,
            status=ResearchCenterStatus.ACTIVE,
            created_by_id=admin_id,
            verified_by_id=admin_id,
            verified_at=_now(),
        )
        write_audit_log(
            user_id=admin_id,
            action="research_center.create",
            resource_type="ResearchCenter",
            resource_id=center.id,
            after={"name": center.name},
        )
        if data.get("responsible"):
            _invite_responsible(center, data["responsible"], admin_id)
    return center_detail(center, with_member_emails=True)


def admin_update_center(center_id, data: dict, admin_id) -> dict:
    pk = parse_uuid(center_id)
    with transaction.atomic():
        center = ResearchCenter.objects.select_for_update().filter(id=pk).first() if pk else None
        if not center:
            raise NotFoundError("Centre de recherche introuvable.")
        fields = MEMBER_EDITABLE + PENDING_ONLY_EDITABLE + ("status",)
        before = model_dict(center, only=fields)
        for key in MEMBER_EDITABLE:
            if key in data:
                setattr(center, key, data[key] or None)
        if "name" in data:
            center.name = data["name"].strip()
        if "university_id" in data:
            center.university = _university(data["university_id"])
        if "status" in data and data["status"] != center.status:
            center.status = data["status"]
            verified = data["status"] == ResearchCenterStatus.ACTIVE
            center.verified_by_id = admin_id if verified else None
            center.verified_at = _now() if verified else None
        center.save()
        write_audit_log(
            user_id=admin_id,
            action="research_center.admin_update",
            resource_type="ResearchCenter",
            resource_id=center.id,
            before=before,
            after=model_dict(center, only=fields),
        )
        if data.get("responsible"):
            _invite_responsible(center, data["responsible"], admin_id)
    return center_detail(center, with_member_emails=True)


# --- Administration des comptes « Institutions » (dossier v3.1, Partie C) ---------------------------------
#
# Decision de la direction (25 octobre 2026) : pas d'inscription libre, chaque compte est ouvert par une
# invitation nominative de l'administration. L'invite s'inscrit par le lien (role INSTITUTION impose,
# institution pre-remplie) ou, s'il a deja un compte, accepte l'invitation avec ce compte.


def invitation_status(invitation: PlatformInvitation) -> str:
    if invitation.accepted_at:
        return "ACCEPTED"
    if invitation.revoked_at:
        return "REVOKED"
    if invitation.expires_at < _now():
        return "EXPIRED"
    return "PENDING"


INSTITUTION_INVITATION_STATUSES = ("PENDING", "ACCEPTED", "EXPIRED", "REVOKED")


def _institution_invitation_dict(invitation: PlatformInvitation, *, has_account: bool) -> dict:
    accepted_by = invitation.accepted_by
    return {
        **model_dict(
            invitation,
            only=(
                "id", "email", "invited_name", "contact_title", "organization_name", "expires_at", "accepted_at",
                "revoked_at", "created_at", "institution_type",
            ),
        ),
        "status": invitation_status(invitation),
        "invited_by_name": invitation.invited_by.full_name,
        "accepted_by": {"id": str(accepted_by.id), "full_name": accepted_by.full_name, "email": accepted_by.email}
        if accepted_by
        else None,
        "has_account": has_account,
    }  # fmt: skip


def admin_list_institution_invitations(status: str | None = None) -> list[dict]:
    qs = (
        PlatformInvitation.objects.filter(kind=InvitationKind.INSTITUTION)
        .select_related("invited_by", "accepted_by")
        .annotate(has_account=Exists(User.objects.filter(email=OuterRef("email"))))
        .order_by("-created_at")
    )
    now = _now()
    filters = {
        "PENDING": Q(accepted_at__isnull=True, revoked_at__isnull=True, expires_at__gte=now),
        "ACCEPTED": Q(accepted_at__isnull=False),
        "REVOKED": Q(accepted_at__isnull=True, revoked_at__isnull=False),
        "EXPIRED": Q(accepted_at__isnull=True, revoked_at__isnull=True, expires_at__lt=now),
    }
    if status in filters:
        qs = qs.filter(filters[status])
    return [_institution_invitation_dict(i, has_account=i.has_account) for i in qs[:500]]


def admin_invite_institution(data: dict, admin_id) -> dict:
    """
    Invitation d'une institution : e-mail avec le lien d'inscription (ou, si un compte existe deja a cette
    adresse, avec le lien a ouvrir une fois connecte). 409 si une invitation est deja en attente pour cette
    adresse (la renvoyer) ou si le compte est deja une institution.
    """
    email = data["email"].strip().lower()
    with transaction.atomic():
        existing = User.objects.filter(email=email).first()
        if existing and existing.roles.filter(role="INSTITUTION").exists():
            raise ConflictError("Ce compte est déjà un compte « Institutions ».")
        pending = PlatformInvitation.objects.filter(
            kind=InvitationKind.INSTITUTION, email=email, accepted_at__isnull=True, revoked_at__isnull=True,
            expires_at__gte=_now(),
        )  # fmt: skip
        if pending.exists():
            raise ConflictError("Une invitation est déjà en attente pour cette adresse : renvoyez-la plutôt.")
        invitation, raw = create_invitation(
            kind=InvitationKind.INSTITUTION,
            email=email,
            invited_name=data["contact_name"],
            invited_by_id=admin_id,
            organization_name=data["organization_name"],
            contact_title=data.get("contact_title"),
        )
        invitation.institution_type = data.get("institution_type") or "AUTORITE"
        invitation.save(update_fields=["institution_type"])
        write_audit_log(
            user_id=admin_id,
            action="institution.invite",
            resource_type="PlatformInvitation",
            resource_id=invitation.id,
            after={
                "organizationName": invitation.organization_name,
                "contactName": invitation.invited_name,
                "contactTitle": invitation.contact_title,
                "email": invitation.email,
                "existingAccount": bool(existing),
            },
        )
        send_invitation_email(invitation, raw)
    return _institution_invitation_dict(invitation, has_account=bool(existing))


def _institution_invitation(invitation_id) -> PlatformInvitation:
    pk = parse_uuid(invitation_id)
    invitation = (
        PlatformInvitation.objects.select_for_update().filter(id=pk, kind=InvitationKind.INSTITUTION).first() if pk else None
    )
    if not invitation:
        raise NotFoundError("Invitation introuvable.")
    return invitation


def admin_resend_institution_invitation(invitation_id, admin_id) -> dict:
    """Nouveau lien (l'ancien cesse de fonctionner) et 30 jours de plus ; aussi pour une invitation expiree."""
    with transaction.atomic():
        invitation = _institution_invitation(invitation_id)
        raw = reissue_invitation_token(invitation)
        write_audit_log(
            user_id=admin_id,
            action="institution.invite_resend",
            resource_type="PlatformInvitation",
            resource_id=invitation.id,
            after={"email": invitation.email, "expiresAt": invitation.expires_at.isoformat()},
        )
        send_invitation_email(invitation, raw)
    return _institution_invitation_dict(invitation, has_account=User.objects.filter(email=invitation.email).exists())


def admin_revoke_institution_invitation(invitation_id, admin_id) -> dict:
    with transaction.atomic():
        invitation = _institution_invitation(invitation_id)
        if invitation.accepted_at or invitation.revoked_at:
            raise ConflictError("Cette invitation n'est plus en attente.")
        invitation.revoked_at = _now()
        invitation.save(update_fields=["revoked_at"])
        write_audit_log(
            user_id=admin_id,
            action="institution.invite_revoke",
            resource_type="PlatformInvitation",
            resource_id=invitation.id,
            after={"email": invitation.email},
        )
    return _institution_invitation_dict(invitation, has_account=User.objects.filter(email=invitation.email).exists())


def admin_list_institution_accounts() -> list[dict]:
    """Comptes portant le role INSTITUTION et le nom de leur institution (profil d'organisation)."""
    users = (
        User.objects.filter(roles__role="INSTITUTION", roles__guichet__isnull=True)
        .select_related("company_profile")
        .distinct()
        .order_by("-created_at")
    )
    rows = []
    for user in users:
        profile = getattr(user, "company_profile", None)
        rows.append(
            {
                **model_dict(user, only=("id", "email", "full_name", "status", "created_at", "last_login_at")),
                "organization_name": profile.name if profile else None,
                **_classification_dict(user),
            }
        )
    return rows


def _classification_dict(user: User) -> dict:
    from research.institution_types import classification_dict

    return classification_dict(user.id)
