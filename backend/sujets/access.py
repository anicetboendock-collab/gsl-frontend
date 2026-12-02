"""
Controle d'acces du module Sujets (plan d'integration §4, « Règles transversales » ; §6.1).

- Drapeau `SUJETS_ENABLED` faux : toute route repond 404 `SUJETS_DISABLED` (rien n'est visible).
- Visibilite et action sont distinctes (GCL-SPEC-DASH-2026-01 §2) : `can_view` decide de la lecture, les fonctions
  `can_*` des actions ; chaque action est verifiee cote serveur. Le Lot 0 fixe les regles generales (statut, guichet
  sensible, permission) ; les Lots 1 et 2 les completent (compte verifie, conflit d'interets, age, niveau).
- Guichet sensible (GCL-DSEC, decision Q4) : fiche visible aux comptes connectes, jamais d'action en ligne.
"""

from __future__ import annotations

from django.conf import settings

from core.errors import CodedError
from core.permissions import AuthContext
from sujets.models import NiveauInvestissement, Sujet, SujetStatut

MANAGE = "sujet:manage"
READ_ALL = "sujet:read-all"
OFFICER = "sujet:officer"
COMMITTEE = "sujet:committee"
VALIDATE = "sujet:validate"
INSTITUTION_VALIDATE = "sujet:institution-validate"
CAPACITY = "sujet:capacity"
FOLLOW = "sujet:follow"
COMMIT_APPORT = "sujet:commit-apport"
STAFF_PERMISSIONS = (MANAGE, READ_ALL, OFFICER, COMMITTEE)

VALIDATION_STATUTS = (SujetStatut.A_VALIDER, SujetStatut.VALIDATION_RECUE, SujetStatut.A_MODIFIER)


def enabled() -> bool:
    return bool(getattr(settings, "SUJETS_ENABLED", False))


def assert_enabled() -> None:
    if not enabled():
        raise CodedError(404, "SUJETS_DISABLED", "Le module des sujets n'est pas encore ouvert.")


def has(auth: AuthContext | None, permission: str) -> bool:
    return bool(auth) and auth.has(permission)


def is_staff(auth: AuthContext | None) -> bool:
    """Administration, coordonnateur, responsables de suivi, comite technique : tous les sujets, publies ou non."""
    return any(has(auth, p) for p in STAFF_PERMISSIONS)


def visible_queryset(auth: AuthContext | None):
    """Sujets lisibles : tous pour le personnel ; sinon les sujets publies (hors guichet sensible sans session)."""
    qs = Sujet.objects.all()
    if is_staff(auth):
        return qs
    qs = qs.filter(publie=True)
    return qs if auth else qs.filter(hors_ligne=False)


def can_view(auth: AuthContext | None, sujet: Sujet) -> bool:
    if is_staff(auth):
        return True
    return sujet.publie and (auth is not None or not sujet.hors_ligne)


def can_validate(auth: AuthContext | None, sujet: Sujet) -> bool:
    """Validation en ligne par un donneur d'ordre ou une institution (Lot 1a : compte verifie, conflit d'interets)."""
    return has(auth, VALIDATE) and sujet.publie and not sujet.hors_ligne and sujet.statut in VALIDATION_STATUTS


def can_institution_validate(auth: AuthContext | None, sujet: Sujet) -> bool:
    return has(auth, INSTITUTION_VALIDATE) and sujet.institution_requise and can_validate(auth, sujet)


def can_apply(auth: AuthContext | None, sujet: Sujet) -> bool:
    """Candidature etudiant ou chercheur (Lot 2b : age, niveau) : sujet ouvert, rattache a un guichet, en ligne."""
    roles = set(auth.roles) if auth else set()
    return (
        bool(roles & {"STUDENT", "RESEARCHER"}) and sujet.statut == SujetStatut.OUVERT and sujet.guichet_id is not None and not sujet.hors_ligne
    )


def can_carry(auth: AuthContext | None, sujet: Sujet) -> bool:
    """Porter un sujet ouvert : MPME et start-up (moyens et lourds), centres de recherche ; jamais hors ligne."""
    if sujet.statut != SujetStatut.OUVERT or sujet.hors_ligne or not auth:
        return False
    if has(auth, CAPACITY):
        return sujet.niveau in (NiveauInvestissement.MOYEN, NiveauInvestissement.LOURD)
    return "RESEARCH_CENTER" in auth.roles


def can_follow(auth: AuthContext | None, sujet: Sujet) -> bool:
    """Suivre un sujet publie (liste d'attente), ou se declarer capable de le realiser (MPME)."""
    return (has(auth, FOLLOW) or has(auth, CAPACITY)) and sujet.publie and not sujet.hors_ligne


def actions(auth: AuthContext | None, sujet: Sujet) -> dict[str, bool]:
    return {
        "valider": can_validate(auth, sujet),
        "validerInstitution": can_institution_validate(auth, sujet),
        "candidater": can_apply(auth, sujet),
        "porter": can_carry(auth, sujet),
        "suivre": can_follow(auth, sujet),
        "administrer": has(auth, MANAGE),
    }
