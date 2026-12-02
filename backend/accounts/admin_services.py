"""
Administration des comptes (back-office ADMIN) : recherche, changement de
statut, attribution/retrait de role (user:manage, GEN-06), consultation du
journal d'audit (audit:read, GEN-08).

Portage de l'ancien `src/modules/admin/users-service.ts` et de la route
`admin/audit`. La permission est verifiee par la vue (AUTH-06).
"""
import uuid

from django.db import IntegrityError, transaction
from django.utils import timezone

from accounts.models import User, UserRoleAssignment
from core.audit import verify_chain, write_audit_log
from core.enums import RoleName, UserStatus
from core.errors import ConflictError, NotFoundError
from core.models import AuditLog
from core.serialization import model_dict, to_json_value
from guichets.models import Guichet

USER_NOT_FOUND = "Utilisateur introuvable."
USER_LIST_LIMIT = 200  # API-02 : limite fixe, pas de pagination (gap documente de l'ancienne API)

# Secrets jamais exposes par l'API, meme a un administrateur. L'ancienne API
# renvoyait la ligne Prisma complete, empreinte Argon2 et secret TOTP compris.
USER_SECRET_FIELDS = ("password_hash", "mfa_secret_encrypted")


def _uuid_or_none(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError):
        return None


def _get_user(user_id) -> User:
    uid = _uuid_or_none(user_id)
    user = User.objects.filter(id=uid).first() if uid else None
    if not user:
        raise NotFoundError(USER_NOT_FOUND)
    return user


def _user_row(user: User) -> dict:
    return model_dict(user, exclude=USER_SECRET_FIELDS)


def _assignment_audit_state(assignment: UserRoleAssignment) -> dict:
    """Etat avant suppression, cles camelCase comme l'objet Prisma serialise par l'ancienne API."""
    return {
        "id": str(assignment.id),
        "userId": str(assignment.user_id),
        "role": assignment.role,
        "guichetId": str(assignment.guichet_id) if assignment.guichet_id else None,
        "createdAt": to_json_value(assignment.created_at),
    }


# --- Utilisateurs ---------------------------------------------------------------


def list_users(*, role: str | None = None, status: str | None = None, search: str | None = None) -> list[dict]:
    qs = User.objects.all()
    if status:
        if status not in UserStatus.values:
            return []
        qs = qs.filter(status=status)
    if role:
        if role not in RoleName.values:
            return []
        qs = qs.filter(id__in=UserRoleAssignment.objects.filter(role=role).values("user_id"))
    if search:
        # MySQL (collation par defaut) comparait sans tenir compte de la casse.
        qs = qs.filter(email__icontains=search) | qs.filter(full_name__icontains=search)
    users = list(qs.order_by("-created_at")[:USER_LIST_LIMIT])
    roles_by_user: dict = {}
    for a in UserRoleAssignment.objects.filter(user_id__in=[u.id for u in users]).order_by("created_at", "id"):
        roles_by_user.setdefault(a.user_id, []).append(
            {"role": a.role, "guichet_id": str(a.guichet_id) if a.guichet_id else None}
        )
    return [
        {
            **model_dict(u, only=("id", "email", "full_name", "status", "created_at", "last_login_at")),
            "roles": roles_by_user.get(u.id, []),
        }
        for u in users
    ]


def get_user_detail(user_id) -> dict:
    uid = _uuid_or_none(user_id)
    user = (
        User.objects.select_related("student_profile", "company_profile", "mentor_profile").filter(id=uid).first()
        if uid
        else None
    )
    if not user:
        raise NotFoundError(USER_NOT_FOUND)

    def profile(name):
        obj = getattr(user, name, None)
        return model_dict(obj) if obj else None

    return {
        **_user_row(user),
        "roles": [model_dict(a) for a in user.roles.order_by("created_at", "id")],
        "student_profile": profile("student_profile"),
        "company_profile": profile("company_profile"),
        "mentor_profile": profile("mentor_profile"),
    }


def update_user_status(user_id, status: str, actor_id: str) -> dict:
    """Reactiver (`ACTIVE`) leve aussi le verrouillage AUTH-03 (`locked_until`, compteur d'echecs)."""
    with transaction.atomic():
        user = _get_user(user_id)
        before_status = user.status
        user.status = status
        if status == UserStatus.ACTIVE:
            user.locked_until = None
            user.failed_login_attempts = 0
        user.disabled_at = timezone.now() if status == UserStatus.DISABLED else None
        user.save(update_fields=["status", "locked_until", "failed_login_attempts", "disabled_at", "updated_at"])
        if status != UserStatus.ACTIVE:
            # Audit F3 : un compte desactive ou verrouille perd aussitot ses sessions, jetons d'acces compris.
            from accounts.models import RefreshToken
            from core.revocation import revoke_user_tokens

            RefreshToken.objects.filter(user_id=user.id, revoked_at__isnull=True).update(revoked_at=timezone.now())
            revoke_user_tokens(user.id)
        write_audit_log(
            user_id=actor_id,
            action="admin.user_status_change",
            resource_type="User",
            resource_id=user.id,
            before={"status": before_status},
            after={"status": status},
        )
    return _user_row(user)


def assign_role(user_id, role: str, guichet_id, actor_id: str) -> dict:
    """GEN-06 : role global (`guichet_id` absent) ou restreint a un guichet."""
    user = _get_user(user_id)
    if guichet_id and not Guichet.objects.filter(id=guichet_id).exists():
        raise NotFoundError("Guichet introuvable.")
    from kyu.agents import assert_role_compatible

    # Section 2 du KYU : aucun agent ne cumule administrateur et verificateur. Un role KYU attribue
    # ici reste inactif tant qu'un autre superviseur ne l'a pas approuve (kyu.agents).
    assert_role_compatible(user.id, role)
    # Dossier v7.5 : equipe d'ecoute et cellules du RUP cloisonnees (jamais cumulees avec un autre role).
    from ecoute.access import assert_compartment_compatible

    assert_compartment_compatible(user.id, role)
    try:
        with transaction.atomic():
            assignment = UserRoleAssignment.objects.create(user=user, role=role, guichet_id=guichet_id)
            after = {"userId": str(user.id), "role": role}
            if guichet_id:
                after["guichetId"] = str(guichet_id)
            write_audit_log(
                user_id=actor_id,
                action="admin.role_assigned",
                resource_type="UserRoleAssignment",
                resource_id=assignment.id,
                after=after,
            )
            # Role cloisonne (ecoute, cellules du RUP) : les membres deja en place sont alertes.
            from ecoute.access import notify_compartment_assignment

            notify_compartment_assignment(user, role, actor_id)
    except IntegrityError as exc:
        raise ConflictError("Ce role est deja attribue a cet utilisateur pour ce guichet.") from exc
    return model_dict(assignment)


def remove_role_assignment(assignment_id, actor_id: str) -> None:
    aid = _uuid_or_none(assignment_id)
    with transaction.atomic():
        assignment = UserRoleAssignment.objects.select_for_update().filter(id=aid).first() if aid else None
        if not assignment:
            raise NotFoundError("Attribution de role introuvable.")
        before = _assignment_audit_state(assignment)
        assignment.delete()
        # Audit F3 : le jeton d'acces porte les roles ; on refuse ceux deja emis. Le rafraichissement relit les roles
        # en base : la personne reste connectee, mais sans le role retire, des la requete suivante.
        from core.revocation import revoke_user_tokens

        user_id = assignment.user_id
        transaction.on_commit(lambda: revoke_user_tokens(user_id))
        write_audit_log(
            user_id=actor_id,
            action="admin.role_removed",
            resource_type="UserRoleAssignment",
            resource_id=aid,
            before=before,
        )


# --- Journal d'audit ------------------------------------------------------------


def list_audit_logs(*, page: int, page_size: int, resource_type: str | None) -> dict:
    qs = AuditLog.objects.all()
    if resource_type:
        qs = qs.filter(resource_type=resource_type)
    offset = (page - 1) * page_size
    rows = qs.select_related("user").order_by("-created_at", "-sequence")[offset : offset + page_size]
    items = [
        {
            # `prev_hash` reste interne ; `sequence` et `entry_hash` remplacent l'ancienne `signature`.
            **model_dict(log, exclude=("prev_hash",)),
            "user": {"full_name": log.user.full_name, "email": log.user.email} if log.user_id and log.user else None,
        }
        for log in rows
    ]
    return {"data": items, "page": page, "page_size": page_size, "total": qs.count()}


def verify_audit_chain() -> dict:
    intact, broken_at = verify_chain()
    return {"intact": intact, "broken_at_sequence": broken_at, "entries": AuditLog.objects.count()}
