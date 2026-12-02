"""
Vue de base de toutes les routes /api/v1 : reproduit l'ancien `apiHandler`.

- F1 (audit du 9 novembre 2026) : refus par defaut. Chaque vue declare son acces
  (`public = True` ou `required_permission`, voir l'en-tete de `core/permissions.py`) ;
  une methode non declaree est refusee. `required_permission` est verifiee avant toute
  logique metier.
- API-03 / AUTH-08 / F4 : limites de `core.throttling` (DEFAULT_THROTTLE_CLASSES) : par
  utilisateur authentifie (RATE_LIMIT_USER_PER_MINUTE, ou `authenticated_rate_limit`), par IP
  pour tout le trafic anonyme, et `anonymous_rate_limit = (limite, fenetre_s)` par route.
"""
from rest_framework.views import APIView

from core.permissions import PUBLIC, AllowAny, AuthContext, DeclaredAccess, declared_policy
from core.ratelimit import AUTHENTICATED_USER_LIMIT


class ApiView(APIView):
    public = False
    anonymous_rate_limit: tuple[int, int] | None = None
    # Declaration d'acces obligatoire (PUBLIC, AUTHENTICATED, permission(s), ou dict par methode HTTP).
    required_permission: str | tuple | dict | None = None
    # Limite par utilisateur authentifie ; relevee pour la synchronisation des brigades.
    authenticated_rate_limit: tuple[int, int] = AUTHENTICATED_USER_LIMIT
    # KYU-INS-11 : un etudiant dont le dossier KYU n'est pas valide n'accede qu'aux routes
    # marquees `kyu_gate_exempt` (session, MFA, notifications, parcours KYU) ; 403 KYU_PENDING sinon.
    kyu_gate_exempt = False

    def get_permissions(self):
        if self.public:
            return [AllowAny()]
        return [DeclaredAccess()]

    def check_permissions(self, request):
        auth = request.user if isinstance(request.user, AuthContext) else None
        if auth and "STUDENT" in auth.roles and not self.kyu_gate_exempt and not self._is_public_route():
            from kyu.gate import enforce_gate

            enforce_gate(auth)
        super().check_permissions(request)

    def _is_public_route(self) -> bool:
        # Une route ouverte aux anonymes n'est pas fermee a l'etudiant : il y accederait sans ses cookies.
        if declared_policy(self, self.request.method) == PUBLIC:
            return True
        return any(isinstance(p, AllowAny) for p in self.get_permissions())

    def perform_authentication(self, request):
        super().perform_authentication(request)
        # Audit F4 : limite de debit evaluee AVANT le controle d'acces (les refus 401/403 consomment le quota).
        self.check_throttles(request)
        self._throttles_checked = True

    def check_throttles(self, request):
        # DRF rappelle check_throttles apres check_permissions : deja fait juste apres l'authentification.
        if getattr(self, "_throttles_checked", False):
            return
        super().check_throttles(request)

    @property
    def auth(self) -> AuthContext | None:
        user = self.request.user
        return user if isinstance(user, AuthContext) else None
