"""
Comptes d'agents KYU : approbation des roles et controle d'acces des routes de revue.

Trois verrous successifs protegent l'acces aux pieces (KYU-SEC-05/06) :
1. le role KYU_VERIFIER / KYU_SUPERVISOR (attribue par un administrateur, qui
   ne peut pas le cumuler avec ADMIN : `assert_role_compatible`) ;
2. l'approbation de cette attribution par un AUTRE superviseur deja approuve
   (`KyuRoleApproval`), tracee au journal d'audit ;
3. une assertion WebAuthn recente, liee a la session (kyu.webauthn_auth).
"""

from dataclasses import dataclass

from django.conf import settings
from django.db import transaction

from accounts.models import User, UserRoleAssignment
from core.audit import write_audit_log
from core.errors import ConflictError, NotFoundError
from core.permissions import AuthContext
from kyu import errors
from kyu.enums import KYU_REVIEWER_ROLES
from kyu.models import KyuRoleApproval, WebAuthnCredential

SUPERVISOR, VERIFIER = "KYU_SUPERVISOR", "KYU_VERIFIER"


def assert_role_compatible(user_id, role: str) -> None:
    """Section 2 : le verificateur est distinct de l'administrateur ; aucun agent ne cumule les deux fonctions."""
    held = set(UserRoleAssignment.objects.filter(user_id=user_id).values_list("role", flat=True))
    if role in KYU_REVIEWER_ROLES and "ADMIN" in held:
        raise ConflictError("Un administrateur ne peut pas recevoir un rôle de vérification KYU.")
    if role == "ADMIN" and held & set(KYU_REVIEWER_ROLES):
        raise ConflictError("Un agent de vérification KYU ne peut pas recevoir le rôle administrateur.")


def approved_roles(user_id) -> set[str]:
    return set(
        UserRoleAssignment.objects.filter(user_id=user_id, role__in=KYU_REVIEWER_ROLES, kyu_approval__isnull=False).values_list(
            "role", flat=True
        )
    )


def approved_supervisor_ids() -> list:
    return list(
        UserRoleAssignment.objects.filter(role=SUPERVISOR, kyu_approval__isnull=False, user__status="ACTIVE").values_list("user_id", flat=True)
    )


@dataclass
class Reviewer:
    user: User
    roles: set[str]

    @property
    def is_supervisor(self) -> bool:
        return SUPERVISOR in self.roles

    @property
    def id(self):
        return self.user.id


def require_reviewer(auth: AuthContext, *, supervisor: bool = False, check_webauthn: bool = True) -> Reviewer:
    if auth.is_admin():
        raise errors.access_denied("L'administrateur n'a pas accès aux dossiers KYU (KYU-SEC-06).")
    roles = approved_roles(auth.user_id)
    if not roles or (supervisor and SUPERVISOR not in roles):
        raise errors.agent_not_approved()
    if check_webauthn:
        from kyu.webauthn_auth import session_is_verified

        if settings.KYU_WEBAUTHN_REQUIRED:
            if not WebAuthnCredential.objects.filter(user_id=auth.user_id).exists():
                raise errors.webauthn_enrollment_required()
            if not session_is_verified(auth):
                raise errors.webauthn_required()
    return Reviewer(user=User.objects.get(id=auth.user_id), roles=roles)


def list_agents() -> list[dict]:
    assignments = (
        UserRoleAssignment.objects.filter(role__in=KYU_REVIEWER_ROLES)
        .select_related("user", "kyu_approval", "kyu_approval__approved_by")
        .order_by("user__full_name", "role")
    )
    keys = {}
    for user_id in WebAuthnCredential.objects.values_list("user_id", flat=True):
        keys[user_id] = keys.get(user_id, 0) + 1
    rows = []
    for a in assignments:
        approval = getattr(a, "kyu_approval", None)
        rows.append(
            {
                "assignment_id": str(a.id),
                "user_id": str(a.user_id),
                "email": a.user.email,
                "full_name": a.user.full_name,
                "status": a.user.status,
                "role": a.role,
                "assigned_at": a.created_at,
                "approved": approval is not None,
                "approved_at": approval.approved_at if approval else None,
                "approved_by": (
                    {"id": str(approval.approved_by_id), "full_name": approval.approved_by.full_name}
                    if approval and approval.approved_by_id
                    else None
                ),
                "bootstrap": bool(approval and approval.bootstrap),
                "security_keys": keys.get(a.user_id, 0),
                "last_login_at": a.user.last_login_at,
            }
        )
    return rows


def approve_assignment(assignment_id, approver: Reviewer) -> dict:
    """Approbation par un superviseur approuve, different du beneficiaire (tracee)."""
    with transaction.atomic():
        assignment = UserRoleAssignment.objects.select_for_update().filter(id=assignment_id, role__in=KYU_REVIEWER_ROLES).first()
        if not assignment:
            raise NotFoundError("Attribution de rôle KYU introuvable.")
        if assignment.user_id == approver.id:
            raise ConflictError("Un agent ne peut pas approuver son propre rôle.")
        if KyuRoleApproval.objects.filter(assignment=assignment).exists():
            raise ConflictError("Cette attribution est déjà approuvée.")
        KyuRoleApproval.objects.create(assignment=assignment, approved_by=approver.user)
        write_audit_log(
            user_id=approver.id,
            action="kyu.agent_role_approved",
            resource_type="UserRoleAssignment",
            resource_id=assignment.id,
            after={"userId": str(assignment.user_id), "role": assignment.role, "approvedBy": approver.user.full_name},
        )
    return next(r for r in list_agents() if r["assignment_id"] == str(assignment.id))


def bootstrap_supervisor(user: User, *, force: bool = False) -> KyuRoleApproval:
    """Amorcage du premier superviseur (commande `kyu_bootstrap_supervisor`, executee sur le serveur)."""
    if approved_supervisor_ids() and not force:
        raise ConflictError("Un superviseur approuvé existe déjà : l'approbation doit passer par lui.")
    assert_role_compatible(user.id, SUPERVISOR)
    with transaction.atomic():
        assignment, _ = UserRoleAssignment.objects.get_or_create(user=user, role=SUPERVISOR, guichet=None)
        approval, created = KyuRoleApproval.objects.get_or_create(assignment=assignment, defaults={"bootstrap": True})
        if created:
            write_audit_log(
                user_id=None,
                action="kyu.agent_role_bootstrap",
                resource_type="UserRoleAssignment",
                resource_id=assignment.id,
                after={"userId": str(user.id), "role": SUPERVISOR, "email": user.email},
            )
    return approval
