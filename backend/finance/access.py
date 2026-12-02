"""
Controle d'acces du module financier (Partie E §2 et §6).

- Droits par role (`core.permissions.ROLE_PERMISSIONS`, permissions `finance:*`), puis par objet :
  le chef de projet ne voit et n'engage que SES projets (`ProjectAssignment`), le partenaire ne voit
  que les conventions de SON organisation (`PartnerMember`), l'auditeur seulement pendant sa fenetre
  d'acces (`AuditorAccess`), les responsables du suivi seulement leur dispositif.
- Double authentification obligatoire pour tous ces roles : sans MFA, 403 `MFA_REQUIRED`.
- L'administrateur technique gere les comptes et les droits, sans AUCUN droit de saisie financiere :
  toute ecriture financiere lui est refusee, meme s'il cumule un role financier.
- Revocation immediate : affectations, adhesions et fenetres d'acces sont relues a chaque requete.
"""

from dataclasses import dataclass, field

from django.db.models import Q
from django.utils import timezone

from core.errors import CodedError, ForbiddenError, NotFoundError
from core.permissions import AuthContext, role_has_permission
from finance.models import AuditorAccess, Convention, DispositifCode, FinanceProject, PartnerMember, ProjectAssignment

FINANCE_ROLES = ("FINANCE_MANAGER", "PROJECT_MANAGER", "FINANCE_VALIDATOR", "COORDINATOR", "FINANCE_AUDITOR")
# Ecritures financieres : jamais pour l'administrateur technique.
WRITE_PERMISSIONS = {
    "finance:entry",
    "finance:commit",
    "finance:commit-own-project",
    "finance:validate",
    "finance:validate-final",
    "finance:pay",
    "finance:budget-manage",
    "finance:budget-activate",
    "finance:reallocate",
    "finance:configure",
}
# Responsables du suivi (Partie C) : lecture de l'execution financiere de leur seul dispositif.
OFFICER_DISPOSITIFS = {
    "FOLLOWUP_OFFICER": {DispositifCode.MEMOIRE_PROJET},
    "PME_OFFICER": {DispositifCode.PARCOURS_PME},
    "JURY_OFFICER": {DispositifCode.MEMOIRE_PROJET, DispositifCode.PARCOURS_PME, DispositifCode.TRANSVERSAL},
}

MFA_MESSAGE = (
    "La double authentification est obligatoire pour accéder aux données financières. Activez-la depuis votre espace, puis reconnectez-vous."
)


def mfa_ok(auth: AuthContext) -> bool:
    """Jeton emis apres une connexion avec code TOTP, ou MFA activee en base pendant la session (meme regle que
    `core.internal_access` : l'etat est relu a chaque appel, une MFA retiree est prise en compte aussitot)."""
    from accounts.models import User

    return User.objects.filter(id=auth.user_id, mfa_enabled=True).exists()


def mfa_required_error() -> CodedError:
    return CodedError(403, "MFA_REQUIRED", MFA_MESSAGE)


def active_auditor_access(user_id) -> AuditorAccess | None:
    now = timezone.now()
    return (
        AuditorAccess.objects.filter(user_id=user_id, revoked_at__isnull=True, valid_from__lte=now, valid_until__gt=now)
        .order_by("-valid_until")
        .first()
    )


def effective_roles(auth: AuthContext) -> list[str]:
    """Roles qui comptent pour le module : l'auditeur hors de sa fenetre d'acces n'en a plus."""
    roles = list(auth.roles)
    if "FINANCE_AUDITOR" in roles and active_auditor_access(auth.user_id) is None:
        roles.remove("FINANCE_AUDITOR")
    return roles


def has(auth: AuthContext, permission: str) -> bool:
    if permission in WRITE_PERMISSIONS and auth.is_admin():
        return False
    return any(role_has_permission(r, permission) for r in effective_roles(auth))


def assert_access(auth: AuthContext, *permissions: str) -> None:
    """Au moins une des permissions, puis MFA (l'appelant sans role recoit FORBIDDEN, pas MFA_REQUIRED)."""
    if not any(has(auth, p) for p in permissions):
        if any(p in WRITE_PERMISSIONS for p in permissions) and auth.is_admin():
            raise ForbiddenError("L'administrateur technique n'a aucun droit de saisie ni de validation financière.")
        if "FINANCE_AUDITOR" in auth.roles and any(role_has_permission("FINANCE_AUDITOR", p) for p in permissions):
            raise CodedError(403, "AUDIT_ACCESS_EXPIRED", "Votre période d'accès d'auditeur est terminée ou n'a pas commencé.")
        raise ForbiddenError(f"Permission manquante : {permissions[0]}")
    if not mfa_ok(auth):
        raise mfa_required_error()


@dataclass
class Scope:
    """Perimetre de lecture d'un utilisateur interne. `None` : aucune restriction sur cet axe."""

    kind: str
    project_ids: set | None = None
    dispositif_codes: set | None = None
    convention_ids: set | None = None
    roles: list[str] = field(default_factory=list)

    @property
    def is_global(self) -> bool:
        return self.kind == "ALL"

    def line_filter(self, prefix: str = "") -> Q:
        """Filtre sur les lignes budgetaires (ou les objets qui en portent une, avec `prefix`)."""
        query = Q()
        if self.project_ids is not None:
            query &= Q(**{f"{prefix}project_id__in": self.project_ids})
        if self.dispositif_codes is not None:
            query &= Q(**{f"{prefix}dispositif__code__in": self.dispositif_codes})
        if self.convention_ids is not None:
            query &= Q(**{f"{prefix}convention_id__in": self.convention_ids})
        return query


def assigned_project_ids(user_id) -> set:
    return set(ProjectAssignment.objects.filter(user_id=user_id, revoked_at__isnull=True).values_list("project_id", flat=True))


def internal_scope(auth: AuthContext) -> Scope:
    """Perimetre de lecture interne ; role financier ou de suivi exige, puis double authentification."""
    roles = effective_roles(auth)
    if has(auth, "finance:read-all"):
        scope = Scope("ALL", roles=roles)
    elif has(auth, "finance:read-own-project"):
        scope = Scope("PROJECTS", project_ids=assigned_project_ids(auth.user_id), roles=roles)
    else:
        codes: set = set()
        for role, dispositifs in OFFICER_DISPOSITIFS.items():
            if role in auth.roles:
                codes |= {str(c) for c in dispositifs}
        if not codes:
            if "FINANCE_AUDITOR" in auth.roles:
                raise CodedError(403, "AUDIT_ACCESS_EXPIRED", "Votre période d'accès d'auditeur est terminée ou n'a pas commencé.")
            raise ForbiddenError("Accès réservé aux fonctions financières de l'Incubateur.")
        scope = Scope("DISPOSITIFS", dispositif_codes=codes, roles=roles)
    if not mfa_ok(auth):
        raise mfa_required_error()
    return scope


def partner_conventions(auth: AuthContext):
    """Conventions de l'organisation du partenaire connecte (adhesion active), jamais celles d'un autre."""
    assert_access(auth, "finance:transparency-read")
    member = PartnerMember.objects.select_related("partner").filter(user_id=auth.user_id, revoked_at__isnull=True).first()
    if member is None:
        raise ForbiddenError("Votre compte n'est rattaché à aucun partenaire financier.")
    return member, Convention.objects.filter(partner_id=member.partner_id).select_related("partner").order_by("reference")


def partner_convention(auth: AuthContext, convention_id) -> tuple[PartnerMember, Convention]:
    from applications.services import parse_uuid

    member, conventions = partner_conventions(auth)
    pk = parse_uuid(convention_id) if convention_id else None
    convention = conventions.filter(id=pk).first() if pk else conventions.first()
    if convention is None:
        raise NotFoundError("Convention introuvable.")
    return member, convention


def assert_project_in_scope(scope: Scope, project: FinanceProject | None) -> None:
    if scope.project_ids is None:
        return
    if project is None or project.id not in scope.project_ids:
        raise NotFoundError("Projet introuvable.")
