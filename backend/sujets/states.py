"""
Etats d'un sujet : statut machine (GCL-SPEC-VAL-2026-01 §3) et phase affichee (GCL-SPEC-DASH-2026-01 §5).

La phase n'est jamais saisie : `phase_for(statut, publie)` la deduit, et `Sujet.phase` n'en est qu'une copie
indexee (filtres des tableaux de bord). `TRANSITIONS` fixe les passages permis ; la fonction de transition elle-meme
(`sujets/workflow.py`, Lot 1a) les applique, ecrit l'historique (`sujets.history.record`) et le journal d'audit.
"""

from __future__ import annotations

from sujets.models import SujetPhase as P
from sujets.models import SujetStatut as S

_PHASES = {
    S.PROPOSE_ENTREPRISE: P.PROPOSE,
    S.VALIDATION_RECUE: P.EN_VALIDATION,
    S.A_MODIFIER: P.EN_VALIDATION,
    S.VALIDE: P.VALIDE,
    S.VALIDE_PROGRAMME: P.VALIDE,
    S.OUVERTURE_PROGRAMMEE: P.VALIDE,
    S.NON_CONFIRME: P.NON_CONFIRME,
    S.OUVERT: P.FINANCE_OUVERT,
    S.ATTRIBUE: P.PORTE,
    S.EN_COURS: P.EN_COURS,
    S.TERMINE: P.CLOTURE,
}


def phase_for(statut: str, publie: bool) -> str:
    """A_VALIDER : « Proposé » tant que le sujet n'est pas publie, « Publié » ensuite ; sinon selon le statut."""
    if statut == S.A_VALIDER:
        return P.PUBLIE if publie else P.PROPOSE
    return _PHASES[S(statut)]


# Passages permis (le Lot 1a les applique ; le Lot 3a calcule ATTRIBUE / EN_COURS / TERMINE depuis le suivi).
TRANSITIONS: dict[str, frozenset[str]] = {
    # Lot 1 : un sujet propose non recevable passe a « Non confirmé » (aucune suppression, doc 2 §7.1).
    S.PROPOSE_ENTREPRISE: frozenset({S.A_VALIDER, S.VALIDE, S.NON_CONFIRME}),
    S.A_VALIDER: frozenset({S.VALIDATION_RECUE, S.VALIDE_PROGRAMME, S.NON_CONFIRME}),
    S.VALIDATION_RECUE: frozenset({S.A_VALIDER, S.A_MODIFIER, S.VALIDE}),
    # Lot 1 : nouvelle version refusee ou validation rejetee pendant la mise a jour : retour en verification.
    S.A_MODIFIER: frozenset({S.VALIDE, S.A_VALIDER, S.VALIDATION_RECUE}),
    S.VALIDE: frozenset({S.OUVERT, S.OUVERTURE_PROGRAMMEE}),
    S.VALIDE_PROGRAMME: frozenset({S.OUVERT, S.OUVERTURE_PROGRAMMEE}),
    S.OUVERTURE_PROGRAMMEE: frozenset({S.OUVERT}),
    S.NON_CONFIRME: frozenset({S.A_VALIDER}),
    S.OUVERT: frozenset({S.ATTRIBUE}),
    S.ATTRIBUE: frozenset({S.EN_COURS}),
    S.EN_COURS: frozenset({S.TERMINE}),
    S.TERMINE: frozenset(),
}


def can_transition(de: str, vers: str) -> bool:
    return vers in TRANSITIONS.get(de, frozenset())


# Lot 3a : annulation d'un engagement d'apport confirme, avant toute candidature et tout suivi (sujets/apport.annuler) :
# le montant est libere et le sujet revient a son statut de validation (« Validé » ou « Validé par le Programme »).
TRANSITIONS[S.OUVERT] = TRANSITIONS[S.OUVERT] | {S.VALIDE, S.VALIDE_PROGRAMME}
