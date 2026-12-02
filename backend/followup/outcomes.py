"""
Etapes du Memoire-projet et liens avec le module des jurys (dossier v3.1, Partie C, sections 1 et 3).

Etapes suivies (dernier jalon franchi) : candidature (retenue, sans dossier), mise en relation
(dossier ouvert), convention signee, plan de recherche valide, rapport a mi-parcours valide,
livrable final valide, Jury Special (dossier inscrit a une session), issue (creation d'entreprise,
embauche ou Bootcamp de renforcement).

Contrat avec `juries` (ces fonctions sont son seul point d'entree dans le suivi) :
- `jury_ready_follow_ups()` : dossiers prets pour le Jury Special ;
- `mark_jury_scheduled(follow_up_id, session_ref=..., actor_id=...)` : dossier inscrit a une session ;
- `record_outcome(follow_up_id, outcome=..., actor_id=..., session_ref=...)` : publication de la
  decision dans les tableaux de bord de l'etudiant, de l'entreprise partenaire et du responsable du suivi.
"""

import datetime

from django.db import transaction
from django.utils import timezone

from core.audit import write_audit_log
from core.enums import NotificationType
from core.errors import NotFoundError, ValidationError
from followup.models import DeliverableStatus, DeliverableType, FollowUp, FollowUpEvent, FollowUpStatus, FunderKind, Outcome

D = DeliverableStatus

CANDIDATURE, MISE_EN_RELATION, CONVENTION_SIGNEE = "CANDIDATURE", "MISE_EN_RELATION", "CONVENTION_SIGNEE"
PLAN_RECHERCHE, MI_PARCOURS, LIVRABLE_FINAL = "PLAN_RECHERCHE", "MI_PARCOURS", "LIVRABLE_FINAL"
JURY_SPECIAL, ISSUE = "JURY_SPECIAL", "ISSUE"
STEPS = (
    (CANDIDATURE, "Candidature"),
    (MISE_EN_RELATION, "Mise en relation"),
    (CONVENTION_SIGNEE, "Convention signée"),
    (PLAN_RECHERCHE, "Plan de recherche"),
    (MI_PARCOURS, "Rapport à mi-parcours"),
    (LIVRABLE_FINAL, "Livrable final"),
    (JURY_SPECIAL, "Jury Spécial"),
    (ISSUE, "Issue"),
)
STEP_LABELS = dict(STEPS)
STEP_CODES = [code for code, _ in STEPS]
FINAL_TYPES = (DeliverableType.MEMOIRE, DeliverableType.LIVRABLE_TECHNIQUE)
CLOSED = (FollowUpStatus.ABANDONNE,)


def step_of(follow_up: FollowUp, deliverables=None) -> str:
    """Dernier jalon franchi par le projet (les livrables peuvent etre passes deja charges)."""
    if follow_up.outcome:
        return ISSUE
    if follow_up.jury_session_ref:
        return JURY_SPECIAL
    if follow_up.status == FollowUpStatus.EN_PREPARATION:
        return MISE_EN_RELATION
    deliverables = list(follow_up.deliverables.all()) if deliverables is None else deliverables
    validated = {d.type for d in deliverables if d.status == D.VALIDE}
    finals = [d for d in deliverables if d.type in FINAL_TYPES]
    if finals and all(d.status == D.VALIDE for d in finals):
        return LIVRABLE_FINAL
    if DeliverableType.RAPPORT_MI_PARCOURS in validated:
        return MI_PARCOURS
    if DeliverableType.PLAN_RECHERCHE in validated:
        return PLAN_RECHERCHE
    return CONVENTION_SIGNEE


def officer_ids(follow_up: FollowUp | None = None) -> list:
    """Responsable du suivi attitre au projet, a defaut tous les responsables du suivi actifs."""
    from accounts.models import UserRoleAssignment

    if follow_up is not None and follow_up.officer_id:
        return [follow_up.officer_id]
    return list(UserRoleAssignment.objects.filter(role="FOLLOWUP_OFFICER", user__status="ACTIVE").values_list("user_id", flat=True).distinct())


# --- Contrat avec le module des jurys ---------------------------------------------------------------------------


def jury_ready_follow_ups():
    """Dossiers dont le livrable final est valide, pas encore inscrits a une session ni decides."""
    rows = (
        FollowUp.objects.exclude(status__in=[FollowUpStatus.EN_PREPARATION, *CLOSED])
        .filter(jury_session_ref="", outcome="")
        .select_related("scholar", "guichet", "funder_company", "supervisor", "research_center")
        .prefetch_related("deliverables")
        .order_by("created_at")
    )
    return [f for f in rows if step_of(f) == LIVRABLE_FINAL]


def _get(follow_up_id, *, lock: bool = True) -> FollowUp:
    from applications.services import parse_uuid

    pk = parse_uuid(follow_up_id)
    queryset = FollowUp.objects.select_for_update() if lock else FollowUp.objects
    follow_up = queryset.filter(id=pk).first() if pk else None
    if follow_up is None:
        raise NotFoundError("Dossier de suivi introuvable.")
    return follow_up


def mark_jury_scheduled(follow_up_id, *, session_ref: str, actor_id, scheduled_for: datetime.datetime | None = None) -> FollowUp:
    """Inscription du dossier a une session du Jury Special (idempotent pour une meme session)."""
    session_ref = str(session_ref or "").strip()[:64]
    if not session_ref:
        raise ValidationError("Référence de session du jury manquante.")
    with transaction.atomic():
        follow_up = _get(follow_up_id)
        if follow_up.jury_session_ref == session_ref:
            return follow_up
        previous = follow_up.jury_session_ref
        follow_up.jury_session_ref = session_ref
        follow_up.jury_scheduled_at = scheduled_for or timezone.now()
        follow_up.save(update_fields=["jury_session_ref", "jury_scheduled_at", "updated_at"])
        FollowUpEvent.objects.create(
            follow_up=follow_up, kind="JURY_SCHEDULED", actor_id=actor_id, payload={"sessionRef": session_ref, "previous": previous}
        )
        write_audit_log(
            user_id=actor_id,
            action="followup.jury_scheduled",
            resource_type="FollowUp",
            resource_id=follow_up.id,
            before={"sessionRef": previous},
            after={"sessionRef": session_ref},
        )
    return follow_up


def record_outcome(follow_up_id, *, outcome: str, actor_id, session_ref: str = "", decided_at: datetime.datetime | None = None) -> FollowUp:
    """
    Issue decidee par le Jury Special : visible du boursier, de l'entreprise partenaire et du responsable
    du suivi (tableaux de bord et notifications). Une nouvelle publication (PV rectificatif) remplace
    l'issue et laisse sa ligne d'historique.
    """
    from followup import services

    if outcome not in Outcome.values:
        raise ValidationError("Issue inconnue (création d'entreprise, embauche ou Bootcamp de renforcement).")
    with transaction.atomic():
        follow_up = _get(follow_up_id)
        if follow_up.outcome == outcome and follow_up.outcome_ref == (session_ref or follow_up.outcome_ref):
            return follow_up
        before = {"outcome": follow_up.outcome, "ref": follow_up.outcome_ref}
        follow_up.outcome = outcome
        follow_up.outcome_at = decided_at or timezone.now()
        follow_up.outcome_ref = str(session_ref or "")[:64]
        if session_ref and not follow_up.jury_session_ref:
            follow_up.jury_session_ref = follow_up.outcome_ref
            follow_up.jury_scheduled_at = follow_up.jury_scheduled_at or follow_up.outcome_at
        follow_up.save()
        FollowUpEvent.objects.create(
            follow_up=follow_up, kind="OUTCOME", actor_id=actor_id, payload={"outcome": outcome, "sessionRef": follow_up.outcome_ref}
        )
        write_audit_log(
            user_id=actor_id,
            action="followup.outcome",
            resource_type="FollowUp",
            resource_id=follow_up.id,
            before=before,
            after={"outcome": outcome, "ref": follow_up.outcome_ref},
        )
        label = Outcome(outcome).label
        title = "Décision du Jury Spécial"
        body = f"Le Jury Spécial a rendu sa décision sur le projet « {follow_up.project_title} » : {label.lower()}."
        company_ids = [follow_up.funder_company.user_id] if follow_up.funder_kind == FunderKind.COMPANY and follow_up.funder_company_id else []
        services._notify(
            [follow_up.scholar_id, follow_up.supervisor_id, follow_up.tutor_id, *company_ids, *officer_ids(follow_up)],
            NotificationType.FOLLOWUP_STATUS_CHANGED,
            title,
            body,
            services._meta(follow_up),
        )
    return follow_up
