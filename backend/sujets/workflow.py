"""
Machine d'etats des sujets (plan d'integration §5.1 ; GCL-SPEC-DASH-2026-01 §5 ; GCL-SPEC-VAL-2026-01 §3).

Une seule porte : `transition(sujet, vers, ...)`. Elle refuse tout passage absent de `sujets.states.TRANSITIONS`,
met a jour `statut` et `phase`, ecrit UNE ligne d'historique (ajout seul) et UNE entree du journal d'audit chaine
(`sujet.transition`). La publication (`publier`, `depublier`) ne change pas le statut : elle change la phase affichee
(« Proposé » / « Publié »), avec sa propre ligne d'historique et son entree d'audit ; elle n'envoie AUCUNE notification
(decision Q11 du 8 novembre 2026 : jamais d'envoi en nombre a la publication).

`synchroniser(sujet)` applique la regle d'ouverture : le statut cible est calcule par
`sujets.validation.statut_cible` (double validation si le sujet l'exige) ; il ne s'applique qu'aux statuts du circuit
de validation (A_VALIDER, VALIDATION_RECUE, A_MODIFIER). Les statuts suivants (comite, apport, suivi) appartiennent
aux Lots 3a et 3b.
"""

from __future__ import annotations

from django.db import transaction
from django.utils import timezone

from core.audit import write_audit_log
from core.errors import CodedError, ConflictError
from sujets import history
from sujets.models import Evenement, Sujet, SujetStatut
from sujets.states import can_transition, phase_for

CIRCUIT_VALIDATION = (SujetStatut.A_VALIDER, SujetStatut.VALIDATION_RECUE, SujetStatut.A_MODIFIER)


def lock(sujet_or_code) -> Sujet:
    """Relit le sujet sous verrou de ligne (toute ecriture d'etat passe par la)."""
    code = sujet_or_code.code if isinstance(sujet_or_code, Sujet) else sujet_or_code
    return Sujet.objects.select_for_update(of=("self",)).select_related("version_courante", "guichet").get(code=code)


@transaction.atomic
def transition(
    sujet: Sujet,
    vers: str,
    *,
    acteur_id=None,
    motif: str = "",
    version=None,
    details: dict | None = None,
    evenement: str = Evenement.TRANSITION,
) -> Sujet:
    """Applique `sujet.statut -> vers` ; leve 409 `TRANSITION_INTERDITE` si le passage n'est pas permis."""
    de_statut, de_phase = sujet.statut, sujet.phase
    if de_statut == vers:
        return sujet
    if not can_transition(de_statut, vers):
        raise CodedError(
            409,
            "TRANSITION_INTERDITE",
            f"Passage impossible de « {SujetStatut(de_statut).label} » à « {SujetStatut(vers).label} ».",
        )
    sujet.statut = vers
    sujet.phase = phase_for(vers, sujet.publie)
    sujet.save(update_fields=["statut", "phase", "updated_at"])
    version = version or sujet.version_courante
    history.record(
        sujet,
        evenement=evenement,
        acteur_id=acteur_id,
        motif=motif,
        de_statut=de_statut,
        de_phase=de_phase,
        version=version,
        details=details,
    )
    write_audit_log(
        action="sujet.transition",
        resource_type="sujet",
        resource_id=sujet.id,
        user_id=acteur_id,
        before={"code": sujet.code, "statut": de_statut, "phase": de_phase},
        after={
            "code": sujet.code,
            "statut": vers,
            "phase": sujet.phase,
            "version": version.numero if version else None,
            "motif": motif,
        },
    )
    return sujet


@transaction.atomic
def synchroniser(sujet: Sujet, *, acteur_id=None, motif: str = "") -> Sujet:
    """Fait suivre au statut la regle d'ouverture (validations requises obtenues ou non) ; sans effet hors circuit."""
    from sujets.validation import statut_cible

    sujet = lock(sujet)
    if sujet.statut not in CIRCUIT_VALIDATION:
        return sujet
    cible, raison = statut_cible(sujet)
    if cible == sujet.statut:
        return sujet
    if not can_transition(sujet.statut, cible):
        # A_VALIDER -> A_MODIFIER ou VALIDE : passage obligatoire par « validation reçue » (deux lignes d'historique).
        transition(sujet, SujetStatut.VALIDATION_RECUE, acteur_id=acteur_id, motif=motif or raison)
    return transition(sujet, cible, acteur_id=acteur_id, motif=motif or raison, details={"regle": raison})


@transaction.atomic
def publier(code: str, *, acteur_id, motif: str = "") -> Sujet:
    """Publie un sujet « Proposé » (A_VALIDER non publie) : il devient visible selon le routage. Aucune notification."""
    sujet = lock(code)
    if sujet.publie:
        raise ConflictError("Ce sujet est déjà publié.")
    if sujet.statut == SujetStatut.PROPOSE_ENTREPRISE:
        raise ConflictError("Un sujet proposé par une entreprise est publié par la revue de recevabilité.")
    return _set_publie(sujet, True, acteur_id=acteur_id, motif=motif or "Publication par l'administrateur.")


@transaction.atomic
def depublier(code: str, *, acteur_id, motif: str) -> Sujet:
    """Retire un sujet de la publication : seulement s'il est « à valider » et qu'aucune validation n'est en cours."""
    sujet = lock(code)
    if not sujet.publie:
        raise ConflictError("Ce sujet n'est pas publié.")
    if sujet.statut != SujetStatut.A_VALIDER or sujet.validations.exists():
        raise ConflictError("Un sujet qui a reçu une validation ne peut plus être retiré de la publication.")
    return _set_publie(sujet, False, acteur_id=acteur_id, motif=motif)


def _set_publie(sujet: Sujet, publie: bool, *, acteur_id, motif: str) -> Sujet:
    de_phase = sujet.phase
    sujet.publie = publie
    sujet.phase = phase_for(sujet.statut, publie)
    if publie:
        sujet.publie_le = timezone.now()
    sujet.save(update_fields=["publie", "phase", "publie_le", "updated_at"])
    history.record(sujet, evenement=Evenement.PUBLICATION, acteur_id=acteur_id, motif=motif, de_statut=sujet.statut, de_phase=de_phase)
    write_audit_log(
        action="sujet.publish" if publie else "sujet.unpublish",
        resource_type="sujet",
        resource_id=sujet.id,
        user_id=acteur_id,
        before={"code": sujet.code, "publie": not publie, "phase": de_phase},
        after={"code": sujet.code, "publie": publie, "phase": sujet.phase, "motif": motif},
    )
    return sujet
