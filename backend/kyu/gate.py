"""
Acces du compte etudiant selon son dossier KYU (KYU-INS-11, KYU-ETA-02).

- OPEN : aucun dossier (compte anterieur au KYU, conserve tel quel) ou au moins
  un dossier VALIDATED ;
- PENDING : dossier en cours, rejete ou clos -> seules les routes du parcours,
  de session et de notifications repondent (403 KYU_PENDING ailleurs) ;
- REVOKED : dossier revoque -> plus aucune session, jeton d'acces compris.

Etat mis en cache dans Redis (5 min) et invalide a chaque transition : une
lecture Redis par requete, une requete indexee (kyu_dossiers.user_id) sinon.
"""

from core.ratelimit import get_redis

OPEN, PENDING, REVOKED = "OPEN", "PENDING", "REVOKED"
_TTL = 300


def _key(user_id) -> str:
    return f"kyu:gate:{user_id}"


def compute_state(user_id) -> str:
    from kyu.models import KyuDossier

    statuses = set(KyuDossier.objects.filter(user_id=user_id).values_list("status", flat=True))
    if not statuses:
        return OPEN
    if "REVOKED" in statuses:
        return REVOKED
    if "VALIDATED" in statuses:
        return OPEN
    return PENDING


def gate_state(user_id) -> str:
    client = get_redis()
    cached = client.get(_key(user_id))
    if cached:
        return cached
    state = compute_state(user_id)
    client.set(_key(user_id), state, ex=_TTL)
    return state


def invalidate_gate(user_id) -> None:
    get_redis().delete(_key(user_id))


def enforce_gate(auth) -> None:
    from kyu.errors import kyu_pending

    if gate_state(auth.user_id) != OPEN:
        raise kyu_pending()
