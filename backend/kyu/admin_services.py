"""
Administration du KYU (section 2, « Administrateur ») : parametres (kyu.params),
referentiel administratif, comptes Verificateur et Superviseur, referentiel des
universites. L'administrateur n'a jamais acces aux pieces ni aux decisions.
"""

import secrets
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Count
from django.utils import timezone

from accounts.models import PasswordResetToken, User, UserRoleAssignment
from core.audit import write_audit_log
from core.crypto import generate_opaque_token, hash_password
from core.enums import NotificationChannel, NotificationType, UserStatus
from core.errors import ConflictError, NotFoundError, ValidationError
from core.serialization import model_dict
from guichets.models import University
from kyu.agents import assert_role_compatible
from kyu.enums import LEVEL_RANK, AdminLevel
from kyu.models import AdminDivision
from notifications.services import enqueue_notification

AGENT_LINK_HOURS = 48


def division_row(d: AdminDivision, children: int | None = None) -> dict:
    row = {
        "id": str(d.id),
        "level": d.level,
        "name": d.name,
        "code": d.code,
        "parent_id": str(d.parent_id) if d.parent_id else None,
        "is_active": d.is_active,
        "to_validate": d.to_validate,
    }
    if children is not None:
        row["children_count"] = children
    return row


def list_divisions(parent_id=None, *, include_inactive: bool = False) -> list[dict]:
    qs = AdminDivision.objects.filter(parent_id=parent_id) if parent_id else AdminDivision.objects.filter(parent__isnull=True)
    if not include_inactive:
        qs = qs.filter(is_active=True)
    qs = qs.annotate(n=Count("children")).order_by("level", "name")
    return [division_row(d, d.n) for d in qs]


def create_division(data: dict, actor_id) -> dict:
    parent = AdminDivision.objects.filter(id=data.get("parent_id")).first() if data.get("parent_id") else None
    if data.get("parent_id") and not parent:
        raise NotFoundError("Division parente introuvable.")
    rank = LEVEL_RANK[data["level"]]
    if (rank == 1) != (parent is None) or (parent and LEVEL_RANK[parent.level] != rank - 1):
        raise ValidationError("Niveau incompatible avec le parent (Province > Ville/Territoire > Commune/Secteur/Chefferie).")
    try:
        with transaction.atomic():
            d = AdminDivision.objects.create(level=data["level"], name=data["name"].strip(), code=data.get("code") or None, parent=parent)
            write_audit_log(
                user_id=actor_id, action="kyu.division_created", resource_type="AdminDivision", resource_id=d.id, after=division_row(d)
            )
    except IntegrityError as exc:
        raise ConflictError("Cette division existe déjà sous ce parent.") from exc
    return division_row(d)


def update_division(division_id, data: dict, actor_id) -> dict:
    with transaction.atomic():
        d = AdminDivision.objects.select_for_update().filter(id=division_id).first()
        if not d:
            raise NotFoundError("Division introuvable.")
        before = division_row(d)
        for key in ("name", "code", "is_active", "to_validate"):
            if key in data:
                setattr(d, key, data[key].strip() if key == "name" else data[key])
        try:
            d.save()
        except IntegrityError as exc:
            raise ConflictError("Cette division existe déjà sous ce parent.") from exc
        write_audit_log(
            user_id=actor_id,
            action="kyu.division_updated",
            resource_type="AdminDivision",
            resource_id=d.id,
            before=before,
            after=division_row(d),
        )
    return division_row(d)


def create_agent(data: dict, actor_id) -> dict:
    """
    Compte nominatif (KYU-ACT-03) : un lien de definition du mot de passe est envoye a l'agent.
    Le role reste inactif jusqu'a l'approbation d'un autre superviseur (kyu.agents).
    """
    email = data["email"]
    with transaction.atomic():
        user = User.objects.filter(email=email).first()
        if user:
            raise ConflictError("Un compte existe déjà avec cet email : attribuez-lui le rôle depuis l'administration des utilisateurs.")
        user = User.objects.create(
            email=email,
            password_hash=hash_password(secrets.token_urlsafe(32)),
            full_name=data["full_name"].strip(),
            phone=data.get("phone") or None,
            status=UserStatus.ACTIVE,
            email_verified_at=timezone.now(),
        )
        assert_role_compatible(user.id, data["role"])
        assignment = UserRoleAssignment.objects.create(user=user, role=data["role"])
        raw, token_hash = generate_opaque_token()
        PasswordResetToken.objects.create(user=user, token_hash=token_hash, expires_at=timezone.now() + timedelta(hours=AGENT_LINK_HOURS))
        link = f"{settings.APP_URL}/reinitialiser/{raw}"
        enqueue_notification(
            user_id=user.id,
            type=NotificationType.ACCOUNT_CREATED,
            channel=NotificationChannel.EMAIL,
            title="Votre compte d'agent KYU",
            body=(
                f"Un compte d'agent KYU a été créé à votre nom. Définissez votre mot de passe (lien valable {AGENT_LINK_HOURS} h) : {link}\n"
                "Votre rôle sera actif après approbation par un superviseur et enregistrement de votre clé de sécurité."
            ),
            metadata={"link": link},
        )
        write_audit_log(
            user_id=actor_id,
            action="kyu.agent_created",
            resource_type="User",
            resource_id=user.id,
            after={"email": email, "role": data["role"], "assignmentId": str(assignment.id)},
        )
    return {"user_id": str(user.id), "assignment_id": str(assignment.id), "email": email, "role": data["role"], "approved": False}


def list_universities(status: str | None = None) -> list[dict]:
    qs = University.objects.all()
    if status:
        qs = qs.filter(status=status)
    return [model_dict(u, exclude=("normalized_name",)) for u in qs.order_by("status", "name")[:500]]


AdminLevelValues = AdminLevel.values
