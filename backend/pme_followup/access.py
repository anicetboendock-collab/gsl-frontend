"""
Controle d'acces objet par objet au suivi du Parcours MPME (API-07 anti-BOLA).

- La permission de la fonction est exigee a chaque appel : `pme-followup:read` (lecture),
  `pme-followup:manage` (actions du suivi), `pme-followup:decide` (decision de l'Incubateur sur
  un dossier d'Attestation GCL). La double authentification est exigee en amont par
  `core.internal_access.InternalApiView`.
- Un parcours n'existe que pour une entite de type SME rattachee : un identifiant inconnu, mal
  forme, celui d'un donneur d'ordre ou d'un parcours detache repond 404.
- Chaque sous-objet (action, formation, referencement, dossier d'attestation) est resolu par son
  parcours : il n'est jamais modifie a travers le parcours d'une autre MPME.
- Donnees personnelles du dirigeant (nom, e-mail, telephone) : reservees aux fonctions qui
  agissent sur le parcours (`pme-followup:manage`) ; les beneficiaires effectifs ne sont jamais
  exposes par ce module.
"""

from applications.services import parse_uuid
from arbitrage.models import EntityKind
from core.errors import NotFoundError
from core.permissions import AuthContext, assert_permission
from pme_followup.models import AttestationDossier, PmeJourney

READ, MANAGE, DECIDE = "pme-followup:read", "pme-followup:manage", "pme-followup:decide"
NOT_FOUND = "Parcours MPME introuvable."


def _journeys():
    return PmeJourney.objects.select_related("entity__owner").filter(entity__isnull=False, entity__kind=EntityKind.SME)


def get_journey(auth: AuthContext, journey_id, *, permission: str = READ, lock: bool = False) -> PmeJourney:
    assert_permission(auth, permission)
    pk = parse_uuid(journey_id)
    queryset = _journeys()
    if lock:
        queryset = queryset.select_for_update(of=("self",))
    journey = queryset.filter(id=pk).first() if pk else None
    if journey is None:
        raise NotFoundError(NOT_FOUND)
    return journey


def get_child(auth: AuthContext, model, child_id, *, message: str, permission: str = MANAGE, lock: bool = True, via: str = "journey"):
    """Sous-objet d'un parcours (verrouille), resolu puis rattache a son parcours accessible."""
    assert_permission(auth, permission)
    pk = parse_uuid(child_id)
    queryset = model.objects.all()
    if lock:
        queryset = queryset.select_for_update()
    obj = queryset.filter(id=pk).first() if pk else None
    if obj is None:
        raise NotFoundError(message)
    journey_id = getattr(obj, f"{via}_id") if via == "journey" else obj.plan.journey_id
    try:
        journey = get_journey(auth, journey_id, permission=permission, lock=lock)
    except NotFoundError as exc:
        raise NotFoundError(message) from exc
    return obj, journey


def get_dossier(auth: AuthContext, dossier_id, *, permission: str = READ, lock: bool = False) -> tuple[AttestationDossier, PmeJourney]:
    dossier, journey = get_child(
        auth, AttestationDossier, dossier_id, message="Dossier d'Attestation GCL introuvable.", permission=permission, lock=lock
    )
    return dossier, journey


def sees_personal_data(auth: AuthContext) -> bool:
    return auth.has(MANAGE)
