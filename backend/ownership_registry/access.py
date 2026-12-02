"""
Controle d'acces du Registre (Partie F §2, §5.3, §8, §11 ; reglement Art. 5, 18, 19).

- Module desactive (`OWNERSHIP_REGISTRY_ENABLED` faux, valeur de production tant que le reglement n'est pas adopte
  et l'avis juridique recu) : toute route repond 404 `REGISTRY_DISABLED`.
- Permissions par role (`core.permissions`, `registry:*`), puis par dossier : le declarant ne voit que SON
  entreprise ; l'agent, les dossiers qui lui sont affectes ; le Comite de recours, les seuls dossiers en recours ;
  le donneur d'ordres, une declaration decidee et seulement apres l'engagement de confidentialite.
- Double authentification obligatoire pour les agents, le Responsable, le Comite et les donneurs d'ordres.
- L'administrateur technique n'a AUCUN droit de lecture sur les dossiers (aucun super-administrateur metier) ;
  les comptes de GCL Group SAS n'ont pas plus de droits qu'un donneur d'ordres (aucun role interne).
- Chaque ouverture de dossier par un role interne est precedee de la confirmation d'absence de lien (journalisee).
"""

from django.conf import settings

from core.errors import CodedError, ForbiddenError, NotFoundError
from core.permissions import AuthContext, role_has_permission

DECLARE = "registry:declare"
CONSULT = "registry:consult"
INSTRUCT = "registry:instruct"
MANAGE = "registry:manage"
APPEAL = "registry:appeal"

INTERNAL_ROLES = ("REGISTRY_AGENT", "REGISTRY_MANAGER", "APPEALS_COMMITTEE")
MFA_MESSAGE = "La double authentification est obligatoire pour accéder aux dossiers du Registre. Activez-la depuis votre espace."


def enabled() -> bool:
    return bool(getattr(settings, "OWNERSHIP_REGISTRY_ENABLED", False))


def assert_enabled() -> None:
    if not enabled():
        raise CodedError(404, "REGISTRY_DISABLED", "Le Registre GCL de la propriété réelle n'est pas encore ouvert.")


def has(auth: AuthContext | None, permission: str) -> bool:
    if auth is None:
        return False
    return any(role_has_permission(r, permission) for r in auth.roles)


def mfa_ok(auth: AuthContext) -> bool:
    from accounts.models import User

    return User.objects.filter(id=auth.user_id, mfa_enabled=True).exists()


def is_gcl_group_account(auth: AuthContext) -> bool:
    from accounts.models import User

    domains = [d.lower().lstrip("@") for d in getattr(settings, "OWNERSHIP_REGISTRY_GCL_GROUP_DOMAINS", []) if d]
    if not domains:
        return False
    email = (User.objects.filter(id=auth.user_id).values_list("email", flat=True).first() or "").lower()
    return any(email.endswith("@" + d) for d in domains)


def assert_access(auth: AuthContext, *permissions: str, mfa: bool | None = None) -> None:
    """Au moins une des permissions ; MFA exigee pour tout role interne et pour la consultation."""
    assert_enabled()
    if not any(has(auth, p) for p in permissions):
        raise ForbiddenError("Accès réservé : vous n'avez pas de rôle sur le Registre GCL de la propriété réelle.")
    internal = any(p in (INSTRUCT, MANAGE, APPEAL) for p in permissions if has(auth, p))
    if internal and is_gcl_group_account(auth):
        # Art. 5 : GCL Group SAS ne participe ni a la tenue du Registre ni a la verification.
        raise ForbiddenError("Les comptes de GCL Group SAS n'ont aucun droit d'instruction sur le Registre (Art. 5).")
    # Les routes de consultation passent `mfa=True` (donneurs d'ordres) ; la MFA est seulement recommandee aux MPME.
    needs_mfa = internal if mfa is None else mfa
    if needs_mfa and not mfa_ok(auth):
        raise CodedError(403, "MFA_REQUIRED", MFA_MESSAGE)


def is_manager(auth: AuthContext) -> bool:
    return has(auth, MANAGE)


def is_agent(auth: AuthContext) -> bool:
    return has(auth, INSTRUCT)


def is_committee(auth: AuthContext) -> bool:
    return has(auth, APPEAL)


def internal_declaration(auth: AuthContext, declaration_id, *, require_confirmation: bool = True, lock: bool = False):
    """Dossier vu par un role interne, dans son perimetre ; confirmation d'absence de lien exigee avant lecture."""
    from applications.services import parse_uuid
    from ownership_registry.models import AppealStatus, ConflictConfirmation, Declaration, Status

    assert_access(auth, INSTRUCT, MANAGE, APPEAL)
    pk = parse_uuid(declaration_id)
    qs = Declaration.objects.select_related("company")
    if lock:
        qs = qs.select_for_update(of=("self",))
    declaration = qs.filter(id=pk).first() if pk else None
    if declaration is None or declaration.status == Status.BROUILLON:
        raise NotFoundError("Dossier introuvable.")
    allowed = False
    if is_manager(auth):
        allowed = True
    elif is_agent(auth) and str(declaration.assigned_agent_id) == str(auth.user_id):
        allowed = True
    if not allowed and is_committee(auth):
        allowed = declaration.appeals.filter(status=AppealStatus.DEPOSE).exists() or declaration.status == Status.EN_RECOURS
    if not allowed:
        raise NotFoundError("Dossier introuvable.")
    if require_confirmation and not ConflictConfirmation.objects.filter(declaration=declaration, user_id=auth.user_id).exists():
        raise CodedError(
            409,
            "CONFLICT_CHECK_REQUIRED",
            "Avant d'ouvrir ce dossier, confirmez l'absence de lien avec l'entreprise et ses bénéficiaires effectifs (Art. 18).",
        )
    return declaration
