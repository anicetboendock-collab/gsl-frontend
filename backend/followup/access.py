"""
Controle d'acces objet par objet aux dossiers de suivi (API-07 anti-BOLA).

La permission du role ne suffit jamais : chaque lecture et chaque ecriture verifie la relation
de l'appelant avec CE dossier :
- ADMIN (`followup:read-all`) : tous les dossiers ;
- boursier (`followup:read-own`) : son dossier ;
- encadreur (`followup:review-supervised`, PROFESSOR) : dossiers dont il est l'encadreur retenu ;
- centre (`followup:review-supervised`, RESEARCH_CENTER) : dossiers accueillis par son centre ;
- financeur (`followup:review-funded`) : entreprise titulaire du profil qui finance le projet ;
- tuteur industriel designe (`followup:review-funded`).

Un dossier en preparation n'est visible que du Programme. Les montants ne sont montres qu'au
Programme, au boursier et a l'entreprise qui finance ; a l'encadreur et au centre seulement si le
Programme l'a explicitement decide (`amounts_visible_to_supervision`).
"""

from django.db.models import Q

from core.errors import NotFoundError
from core.permissions import AuthContext
from followup.models import FollowUp, FollowUpStatus, FunderKind

ADMIN, SCHOLAR, FUNDER, TUTOR, SUPERVISOR, CENTER = "ADMIN", "SCHOLAR", "FUNDER", "TUTOR", "SUPERVISOR", "CENTER"
# Ordre de priorite pour la vue principale d'un appelant ayant plusieurs relations.
PRIORITY = (ADMIN, SCHOLAR, FUNDER, TUTOR, SUPERVISOR, CENTER)
OPINION_ROLE = {SUPERVISOR: "ENCADREUR", CENTER: "CENTRE", FUNDER: "TUTEUR", TUTOR: "TUTEUR"}

NOT_FOUND = "Dossier de suivi introuvable."


def _center_ids(user_id) -> list:
    from research.models import ResearchCenterMember

    return list(ResearchCenterMember.objects.filter(user_id=user_id).values_list("center_id", flat=True))


def relations(auth: AuthContext, follow_up: FollowUp) -> set[str]:
    rel: set[str] = set()
    user_id = str(auth.user_id)
    if auth.has("followup:read-all"):
        rel.add(ADMIN)
    if follow_up.status == FollowUpStatus.EN_PREPARATION:
        return rel
    if auth.has("followup:read-own") and str(follow_up.scholar_id) == user_id:
        rel.add(SCHOLAR)
    if auth.has("followup:review-supervised"):
        if "PROFESSOR" in auth.roles and follow_up.supervisor_id and str(follow_up.supervisor_id) == user_id:
            rel.add(SUPERVISOR)
        if "RESEARCH_CENTER" in auth.roles and follow_up.research_center_id and follow_up.research_center_id in _center_ids(user_id):
            rel.add(CENTER)
    if auth.has("followup:review-funded"):
        company = follow_up.funder_company
        if follow_up.funder_kind == FunderKind.COMPANY and company is not None and str(company.user_id) == user_id:
            rel.add(FUNDER)
        if follow_up.tutor_id and str(follow_up.tutor_id) == user_id:
            rel.add(TUTOR)
    return rel


def primary(rel: set[str]) -> str | None:
    return next((r for r in PRIORITY if r in rel), None)


def amounts_visible(rel: set[str], follow_up: FollowUp) -> bool:
    if rel & {ADMIN, SCHOLAR, FUNDER}:
        return True
    return bool(rel & {SUPERVISOR, CENTER}) and follow_up.amounts_visible_to_supervision


def opinion_role(rel: set[str]) -> str | None:
    """Role d'avis de l'appelant : tuteur (entreprise) d'abord, puis encadreur, puis centre."""
    for r in (FUNDER, TUTOR, SUPERVISOR, CENTER):
        if r in rel:
            return OPINION_ROLE[r]
    return None


def scope_filter(auth: AuthContext, scope: str) -> Q:
    """Dossiers d'un perimetre (`own`, `supervised`, `funded`) ; jamais les dossiers en preparation."""
    user_id = auth.user_id
    query = Q(pk__in=[])
    if scope == "own" and auth.has("followup:read-own"):
        query = Q(scholar_id=user_id)
    elif scope == "supervised" and auth.has("followup:review-supervised"):
        if "PROFESSOR" in auth.roles:
            query |= Q(supervisor_id=user_id)
        if "RESEARCH_CENTER" in auth.roles:
            query |= Q(research_center_id__in=_center_ids(user_id))
    elif scope == "funded" and auth.has("followup:review-funded"):
        query = Q(funder_kind=FunderKind.COMPANY, funder_company__user_id=user_id) | Q(tutor_id=user_id)
    return query & ~Q(status=FollowUpStatus.EN_PREPARATION)


def default_scope(auth: AuthContext) -> str:
    if auth.has("followup:read-own"):
        return "own"
    if auth.has("followup:review-funded"):
        return "funded"
    return "supervised"


def get_for(auth: AuthContext, follow_up_id, *, lock: bool = False) -> tuple[FollowUp, set[str]]:
    from applications.services import parse_uuid

    pk = parse_uuid(follow_up_id)
    queryset = FollowUp.objects.select_related(
        "scholar", "guichet", "problem__company", "funder_company", "supervisor", "research_center", "tutor", "grid", "created_by"
    )
    if lock:
        queryset = queryset.select_for_update(of=("self",))
    follow_up = queryset.filter(id=pk).first() if pk else None
    if follow_up is None:
        raise NotFoundError(NOT_FOUND)
    rel = relations(auth, follow_up)
    if not rel:
        raise NotFoundError(NOT_FOUND)
    return follow_up, rel
