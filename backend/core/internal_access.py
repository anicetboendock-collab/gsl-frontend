"""
Tableaux de bord internes de l'Incubateur (dossier v3.1, Partie C, « Regles communes ») :
double authentification obligatoire.

Un utilisateur titulaire d'un role interne (responsables du suivi du Memoire-projet, du Parcours
MPME et des jurys) n'accede a aucune route des modules internes tant que sa double authentification
(TOTP, `accounts`) n'est pas activee : 403 `MFA_REQUIRED`. L'etat est lu en base a chaque appel
(et non dans le jeton) : une MFA activee pendant la session est prise en compte aussitot, une MFA
retiree par l'administration l'est aussi. Les routes de session, de MFA et de notifications ne
sont pas concernees (elles n'heritent pas de `InternalApiView`) : l'utilisateur peut donc
toujours activer sa MFA.
"""

from core.errors import CodedError
from core.permissions import AuthContext
from core.views import ApiView

INTERNAL_ROLES = ("FOLLOWUP_OFFICER", "PME_OFFICER", "JURY_OFFICER")
# Dossier v7.5 : equipe d'ecoute et organes du RUP (comptes nominatifs, double authentification).
INTERNAL_ROLES += ("LISTENING_TEAM", "ETHICS_CELL", "ANTICORRUPTION_CELL")
# Module « Foi et Prospérité » : equipe GCL, validateur religieux (back-office) et jury independant du Prix.
INTERNAL_ROLES += ("DCL_OFFICER", "DCL_RELIGIOUS_VALIDATOR", "DCL_JURY")
# Economiste en chef du projet : modele economique interne.
INTERNAL_ROLES += ("CHIEF_ECONOMIST",)
# Module Sujets : comite technique (decisions sur preuves, plafond de 20 %).
INTERNAL_ROLES += ("TECH_COMMITTEE",)
# Index public LSO : Comite d'evaluation LSO du Programme.
INTERNAL_ROLES += ("LSO_COMMITTEE",)
# Module Documents : Secretariat General, administrateurs du Conseil, F4, Referent protection des donnees, audit interne.
INTERNAL_ROLES += ("SECRETARIAT_GENERAL", "BOARD_MEMBER", "IT_ADMIN", "DATA_PROTECTION_OFFICER", "INTERNAL_AUDITOR")
MFA_REQUIRED = "MFA_REQUIRED"
MFA_MESSAGE = (
    "La double authentification est obligatoire pour les tableaux de bord internes de l'Incubateur : "
    "activez-la depuis votre espace avant de continuer."
)


def requires_mfa(auth: AuthContext | None) -> bool:
    return bool(auth) and any(role in INTERNAL_ROLES for role in auth.roles)


def has_mfa(user_id) -> bool:
    from accounts.models import User

    return User.objects.filter(id=user_id, mfa_enabled=True).exists()


def enforce_internal_mfa(auth: AuthContext | None) -> None:
    if requires_mfa(auth) and not has_mfa(auth.user_id):
        raise CodedError(403, MFA_REQUIRED, MFA_MESSAGE)


class InternalApiView(ApiView):
    """Vue d'un module interne : la MFA est exigee des roles internes avant toute logique metier."""

    def check_permissions(self, request):
        super().check_permissions(request)
        enforce_internal_mfa(request.user if isinstance(request.user, AuthContext) else None)
