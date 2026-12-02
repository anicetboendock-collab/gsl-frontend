"""
Controle d'acces du module « Foi et Prospérité » (API-07 anti-BOLA).

- Roles globaux (core.permissions) : FIDELE, DCL_COMMUNITY, DCL_OFFICER (equipe GCL, double
  authentification), DCL_RELIGIOUS_VALIDATOR (validateur religieux, double authentification), DCL_JURY
  (jury independant, lecture seule du classement), ADMIN.
- Roles d'une communaute (`EgliseRole`) : PASTEUR, AMBASSADEUR, REFERENT, TRESORIER, COMPTEUR_EXTERNE,
  relus en base a chaque appel (un role revoque est retire aussitot). Une communaute dont l'appelant n'a
  aucun role repond 404 : son existence n'est pas revelee (un tresorier ne voit pas une autre Eglise).
- L'Ambassadeur GCL n'agit qu'apres avoir accepte la charte ; il ne signe ni tranche ni PV.
"""

from django.conf import settings

from core.errors import ForbiddenError, NotFoundError
from core.permissions import AuthContext
from core.views import ApiView
from dcl.enums import RoleEglise
from dcl.models import Eglise, EgliseRole

GCL = "dcl:gcl"  # equipe GCL : etude, structuration, validation, jalons, communautes, calendrier, kit
KIT_READ = "dcl:kit-read"  # bibliotheque du kit en back-office (toutes versions)
RELIGIOUS = "dcl:validation-religieuse"  # case « Validation religieuse obtenue » (guides du Vendredi)
CONFIGURE = "dcl:configure"  # parametres du module et regles du Prix (administrateur GCL)
PRIX_READ = "dcl:prix-read"  # classement du Prix du Bon Berger (jury, suivi-evaluation)
# Temoignages des fideles (designations du responsable religieux) : Comite du Prix seul (role DCL_JURY).
PRIX_TEMOIGNAGES = "dcl:prix-temoignages"

NOT_FOUND = "Communauté introuvable."


class DclView(ApiView):
    """Toutes les routes du module : 404 quand le module est masque (`DCL_ENABLED=false`)."""

    def initial(self, request, *args, **kwargs):
        if not getattr(settings, "DCL_ENABLED", True):
            raise NotFoundError("Module indisponible.")
        super().initial(request, *args, **kwargs)


def active_roles(user_id, eglise_id=None):
    qs = EgliseRole.objects.filter(user_id=user_id, revoque_le__isnull=True)
    if eglise_id is not None:
        qs = qs.filter(eglise_id=eglise_id)
    return qs


def roles_on(user_id, eglise_id) -> set[str]:
    return set(active_roles(user_id, eglise_id).values_list("role", flat=True))


def effective_roles(user_id, eglise_id) -> set[str]:
    """Roles utilisables : un Ambassadeur qui n'a pas accepte la charte n'agit pas encore comme Ambassadeur."""
    roles = set()
    for role, charte in active_roles(user_id, eglise_id).values_list("role", "charte_acceptee_le"):
        if role == RoleEglise.AMBASSADEUR and charte is None:
            continue
        roles.add(role)
    return roles


def get_eglise_for(auth: AuthContext, eglise_id, *allowed: str, lock: bool = False) -> tuple[Eglise, set[str]]:
    """Communaute ou l'appelant a au moins un des roles `allowed` (tous si vide) ; 404 sans aucun role, 403 sinon."""
    from applications.services import parse_uuid

    pk = parse_uuid(eglise_id)
    qs = Eglise.objects.all()
    if lock:
        qs = qs.select_for_update()
    eglise = qs.filter(id=pk).first() if pk else None
    if eglise is None:
        raise NotFoundError(NOT_FOUND)
    roles = effective_roles(auth.user_id, eglise.id)
    if not roles and not active_roles(auth.user_id, eglise.id).exists():
        raise NotFoundError(NOT_FOUND)
    if allowed and not roles & set(allowed):
        raise ForbiddenError("Votre rôle dans cette communauté ne permet pas cette action.")
    return eglise, roles


def is_gcl(auth: AuthContext | None) -> bool:
    return bool(auth) and auth.has(GCL)


class DclInternalView(DclView):
    """Back-office GCL : double authentification exigee des roles internes (core.internal_access)."""

    def check_permissions(self, request):
        from core.internal_access import enforce_internal_mfa

        super().check_permissions(request)
        enforce_internal_mfa(request.user if isinstance(request.user, AuthContext) else None)
