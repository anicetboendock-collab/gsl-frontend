"""
Suivi-evaluation du Parcours MPME : regles metier.

Parcours de chaque MPME (entite SME du moteur d'arbitrage) : inscription, diagnostic IVP-MPME et
classe, plan de mise a niveau, formations, Attestation GCL, suivi annuel, referencement aupres des
donneurs d'ordre, contrats obtenus. L'etape « atteinte » est la plus avancee dont la date est
connue ; les clotures du diagnostic, de la mise a niveau et des formations sont validees sur
pieces par le responsable du suivi.

Regles communes des tableaux de bord internes (dossier v3.1, Partie C) :
- aucune validation par la personne qui a depose ou prepare l'element : une cloture n'est pas
  validee par qui a televerse l'une de ses pieces ; un dossier d'Attestation GCL n'est
  pas decide par qui l'a prepare, soumis ou y a verse une piece ;
- chaque action est horodatee, inscrite dans l'historique du parcours (`JourneyEvent`, ajout seul)
  et dans le journal d'audit chaine.
"""

import datetime
import logging
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation

from django.db import IntegrityError, transaction
from django.db.models import Max
from django.utils import timezone

from accounts.models import UserRoleAssignment
from applications.services import parse_uuid
from arbitrage.models import EntityKind, EvaluatedEntity, Evaluation, EvaluationStatus
from core.audit import write_audit_log
from core.enums import NotificationChannel, NotificationType
from core.errors import CodedError, ConflictError, NotFoundError, ValidationError
from core.permissions import AuthContext
from documents import official
from documents.models import Document, OfficialDocument, OfficialDocumentKind
from notifications.services import enqueue_notification
from pme_followup import access, rules
from pme_followup.models import (
    STEP_ORDER,
    ActionStatus,
    AlertKind,
    AnnualReview,
    AttestationDecision,
    AttestationDossier,
    AttestationPiece,
    ClosableStep,
    ClosureOutcome,
    DeclaredContract,
    DeclaredJobs,
    DossierStatus,
    JourneyEvent,
    PmeJourney,
    Referral,
    ReferralStatus,
    Step,
    StepClosure,
    StepPiece,
    TrainingAttendance,
    TrainingStatus,
    UpgradeAction,
    UpgradePlan,
)

logger = logging.getLogger("pme_followup")

MIN_REASON = 5
SEPARATION = "SEPARATION_DES_TACHES"
OPEN_DOSSIER = (DossierStatus.PREPARE, DossierStatus.SOUMIS)
PENDING_ACTIONS = (ActionStatus.A_FAIRE, ActionStatus.EN_COURS)
CLOSURE_FIELD = {
    ClosableStep.DIAGNOSTIC: "diagnostic_closed_at",
    ClosableStep.MISE_A_NIVEAU: "upgrade_closed_at",
    ClosableStep.FORMATION: "training_closed_at",
}
CENT = Decimal("0.01")


# --- Outils -----------------------------------------------------------------------------------------------


def today() -> datetime.date:
    return timezone.localdate()


def _date_fr(day) -> str:
    return day.strftime("%d/%m/%Y") if day else "-"


def _reason(value: str | None, message: str) -> str:
    text = (value or "").strip()
    if len(text) < MIN_REASON:
        raise ValidationError(message)
    return text


def _decimal(value, label: str) -> Decimal:
    try:
        amount = Decimal(str(value)).quantize(CENT)
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise ValidationError(f"Montant invalide ({label}).") from exc
    if amount < 0:
        raise ValidationError(f"Le montant ne peut pas être négatif ({label}).")
    return amount


def _jsonable(value):
    if isinstance(value, datetime.date | Decimal | datetime.datetime):
        return str(value)
    if isinstance(value, Document):
        return str(value.id)
    return value


def _audit(auth: AuthContext | None, action: str, resource_type: str, resource_id, before=None, after=None) -> None:
    write_audit_log(
        user_id=auth.user_id if auth else None,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        before=before,
        after=after,
    )


def _event(journey: PmeJourney, kind: str, auth: AuthContext | None, summary: str, payload: dict | None = None) -> JourneyEvent:
    """Ligne d'historique (ajout seul) et date de derniere activite du parcours."""
    now = timezone.now()
    PmeJourney.objects.filter(id=journey.id).update(last_activity_at=now, updated_at=now)
    journey.last_activity_at = now
    return JourneyEvent.objects.create(
        journey=journey, kind=kind, summary=summary[:300], payload=payload or {}, actor_id=auth.user_id if auth else None
    )


def _notify(user_ids, type_: str, title: str, body: str, metadata: dict | None = None) -> None:
    for user_id in dict.fromkeys(str(u) for u in user_ids if u):
        enqueue_notification(user_id=user_id, type=type_, channel=NotificationChannel.EMAIL, title=title, body=body, metadata=metadata or {})


def _meta(journey: PmeJourney, **extra) -> dict:
    return {"kind": "PME_FOLLOWUP", "journeyId": str(journey.id), **{k: str(v) for k, v in extra.items()}}


def officer_ids() -> list:
    """Responsables du suivi-evaluation du Parcours MPME actifs."""
    return list(UserRoleAssignment.objects.filter(role="PME_OFFICER", user__status="ACTIVE").values_list("user_id", flat=True))


def decider_ids() -> list:
    """Titulaires de la decision de l'Incubateur (`pme-followup:decide`) : l'administration."""
    return list(UserRoleAssignment.objects.filter(role="ADMIN", user__status="ACTIVE").values_list("user_id", flat=True))


def _separation(message: str):
    return CodedError(403, SEPARATION, message)


def _usable_document(auth: AuthContext, journey: PmeJourney, document_id) -> Document:
    """Piece televersee par l'appelant ou par la MPME elle-meme ; jamais celle d'un tiers."""
    pk = parse_uuid(document_id)
    document = Document.objects.filter(id=pk).first() if pk else None
    allowed = {str(auth.user_id), str(journey.entity.owner_id)}
    if document is None or str(document.owner_id) not in allowed:
        raise NotFoundError("Document introuvable.")
    if not document.is_usable:
        raise ConflictError("Ce fichier est en cours d'analyse antivirale ou a été bloqué ; réessayez dans quelques instants.")
    return document


def _optional_document(auth: AuthContext, journey: PmeJourney, data: dict, key: str) -> Document | None:
    return _usable_document(auth, journey, data[key]) if data.get(key) else None


# --- Ouverture des parcours ---------------------------------------------------------------------------------


def sync_journeys() -> int:
    """
    Un parcours par MPME inscrite (entite SME) ; l'inscription date de l'enregistrement de l'entite.
    Idempotent (contrainte d'unicite) : appele par la liste, les indicateurs et la tache des alertes.
    """
    missing = EvaluatedEntity.objects.filter(kind=EntityKind.SME, pme_journey__isnull=True)
    rows = [PmeJourney(entity=e, entity_name=e.name, registered_at=e.created_at, last_activity_at=e.created_at) for e in missing]
    if rows:
        PmeJourney.objects.bulk_create(rows, ignore_conflicts=True)
    return len(rows)


def journeys_queryset():
    return (
        PmeJourney.objects.filter(entity__isnull=False, entity__kind=EntityKind.SME)
        .select_related("entity__owner", "plan")
        .prefetch_related("plan__actions", "trainings", "annual_reviews", "referrals", "contracts", "jobs", "attestation_dossiers")
    )


# --- Etat calcule d'un parcours -----------------------------------------------------------------------------


def ivp_diagnostics(entity_id) -> list[Evaluation]:
    """Diagnostics IVP-MPME valides de la MPME, du plus ancien au plus recent (lecture du moteur d'arbitrage)."""
    return list(
        Evaluation.objects.filter(entity_id=entity_id, grid__code="IVP", status=EvaluationStatus.VALIDATED).order_by(
            "validated_at", "created_at"
        )
    )


def attestations_of(journey: PmeJourney) -> list[OfficialDocument]:
    """Attestations GCL du titulaire, de la plus recente a la plus ancienne (delivrees par ce module ou manuellement)."""
    return list(
        OfficialDocument.objects.filter(kind=OfficialDocumentKind.ATTESTATION_GCL, holder_id=journey.entity.owner_id).order_by("-issued_at")
    )


@dataclass
class JourneyState:
    journey: PmeJourney
    day: datetime.date
    diagnostics: list = field(default_factory=list)
    attestations: list = field(default_factory=list)
    attestation: OfficialDocument | None = None
    attestation_status: str | None = None
    completions: dict = field(default_factory=dict)
    last_activity: datetime.datetime | None = None
    overdue_actions: list = field(default_factory=list)

    @property
    def latest(self) -> Evaluation | None:
        return self.diagnostics[-1] if self.diagnostics else None

    @property
    def classification(self) -> str:
        return self.latest.classification if self.latest else ""

    @property
    def step(self) -> str:
        """Etape atteinte : la plus avancee dont la date est connue."""
        reached = [s for s in STEP_ORDER if self.completions.get(s)]
        return reached[-1] if reached else Step.INSCRIPTION

    @property
    def next_step(self) -> str | None:
        return next((s for s in STEP_ORDER if not self.completions.get(s)), None)

    @property
    def days_left(self) -> int | None:
        if self.attestation is None or self.attestation.valid_until is None:
            return None
        return (self.attestation.valid_until - self.day).days

    @property
    def is_attested(self) -> bool:
        return self.attestation_status == official.STATUS_VALID

    def alerts(self) -> list[dict]:
        alerts = []
        j = self.journey
        if self.attestation is not None and self.attestation_status != official.STATUS_REVOKED and self.days_left is not None:
            if self.days_left <= rules.renewal_window_days():
                expired = self.days_left < 0
                alerts.append(
                    {
                        "kind": AlertKind.ATTESTATION_A_RENOUVELER,
                        "keys": [f"{self.attestation.id}"],
                        "message": (
                            f"L'Attestation GCL de {j.entity_name} a expiré le {_date_fr(self.attestation.valid_until)}."
                            if expired
                            else f"L'Attestation GCL de {j.entity_name} expire le {_date_fr(self.attestation.valid_until)} "
                            f"(dans {self.days_left} jour{'s' if self.days_left > 1 else ''})."
                        ),
                        "due_date": self.attestation.valid_until,
                    }
                )
        if self.last_activity is not None:
            idle = (self.day - timezone.localdate(self.last_activity)).days
            if idle >= rules.inactivity_days():
                last = timezone.localdate(self.last_activity)
                alerts.append(
                    {
                        "kind": AlertKind.PME_INACTIVE,
                        "keys": [last.isoformat()],
                        "message": f"{j.entity_name} n'a aucune activité depuis le {_date_fr(last)} ({idle} jours).",
                        "due_date": last,
                    }
                )
        if self.overdue_actions:
            n = len(self.overdue_actions)
            first = min(a.due_date for a in self.overdue_actions)
            alerts.append(
                {
                    "kind": AlertKind.PLAN_EN_RETARD,
                    "keys": [f"{a.id}:{a.due_date.isoformat()}" for a in self.overdue_actions],
                    "message": (
                        f"{n} action{'s' if n > 1 else ''} du plan de mise à niveau de {j.entity_name} "
                        f"en retard (échéance la plus ancienne : {_date_fr(first)})."
                    ),
                    "due_date": first,
                }
            )
        return alerts


def _latest_pme_piece(owner_id):
    from dashboards.models import PieceSubmission

    return PieceSubmission.objects.filter(user_id=owner_id, profile="pme").aggregate(last=Max("created_at"))["last"]


def journey_state(journey: PmeJourney, day: datetime.date | None = None) -> JourneyState:
    day = day or today()
    entity = journey.entity
    state = JourneyState(journey=journey, day=day)
    state.diagnostics = ivp_diagnostics(entity.id)
    state.attestations = attestations_of(journey)
    current = next((d for d in state.attestations if official.revocation_of(d) is None), None)
    state.attestation = current or (state.attestations[0] if state.attestations else None)
    state.attestation_status = official.status_of(state.attestation, day) if state.attestation else None

    first_attested = [d.issued_at for d in state.attestations] + ([journey.first_attested_at] if journey.first_attested_at else [])
    reviews = [r.review_date for r in journey.annual_reviews.all()]
    referrals = [r.referred_on for r in journey.referrals.all()]
    contracts = [c.signed_on for c in journey.contracts.all()]
    state.completions = {
        Step.INSCRIPTION: journey.registered_at,
        Step.DIAGNOSTIC: journey.diagnostic_closed_at,
        Step.MISE_A_NIVEAU: journey.upgrade_closed_at,
        Step.FORMATION: journey.training_closed_at,
        Step.ATTESTATION: min(first_attested) if first_attested else None,
        Step.SUIVI_ANNUEL: min(reviews) if reviews else None,
        Step.REFERENCEMENT: min(referrals) if referrals else None,
        Step.CONTRATS: min(contracts) if contracts else None,
    }

    activity = [journey.last_activity_at]
    if state.diagnostics:
        activity.append(max(e.updated_at for e in state.diagnostics))
    latest_piece = _latest_pme_piece(entity.owner_id)
    if latest_piece:
        activity.append(latest_piece)
    state.last_activity = max(a for a in activity if a)

    plan = _plan_of(journey)
    if plan is not None:
        limit = day - datetime.timedelta(days=rules.upgrade_grace_days())
        state.overdue_actions = [a for a in plan.actions.all() if a.status in PENDING_ACTIONS and a.due_date < limit]
    return state


def _plan_of(journey: PmeJourney) -> UpgradePlan | None:
    try:
        return journey.plan
    except UpgradePlan.DoesNotExist:
        return None


# --- Liste et filtres ---------------------------------------------------------------------------------------------


def list_states(filters: dict) -> list[JourneyState]:
    sync_journeys()
    queryset = journeys_queryset()
    if filters.get("sector"):
        queryset = queryset.filter(entity__sector=filters["sector"])
    if filters.get("territory"):
        queryset = queryset.filter(entity__territory=filters["territory"])
    if filters.get("search"):
        queryset = queryset.filter(entity__name__icontains=filters["search"].strip())
    day = today()
    states = [journey_state(j, day) for j in queryset.order_by("entity_name")[:1000]]
    if filters.get("step"):
        states = [s for s in states if s.step == filters["step"]]
    if filters.get("classification"):
        wanted = filters["classification"]
        states = [s for s in states if (s.classification or "NON_DIAGNOSTIQUEE") == wanted]
    if filters.get("alert"):
        states = [s for s in states if any(a["kind"] == filters["alert"] for a in s.alerts())]
    return states


# --- Pieces et clotures d'etape ---------------------------------------------------------------------------------


def _closed(journey: PmeJourney, step: str) -> bool:
    return bool(getattr(journey, CLOSURE_FIELD[step]))


def add_piece(auth: AuthContext, journey_id, step: str, document_id, note: str = "") -> StepPiece:
    with transaction.atomic():
        journey = access.get_journey(auth, journey_id, permission=access.MANAGE, lock=True)
        if _closed(journey, step):
            raise ConflictError("Cette étape est déjà clôturée : aucune pièce ne peut plus y être versée.")
        document = _usable_document(auth, journey, document_id)
        if StepPiece.objects.filter(journey=journey, step=step, document=document).exists():
            raise ConflictError("Cette pièce est déjà versée au dossier de l'étape.")
        piece = StepPiece.objects.create(
            journey=journey, step=step, document=document, note=(note or "").strip()[:3000], deposited_by_id=auth.user_id
        )
        label = ClosableStep(step).label
        _event(journey, "PIECE_ADDED", auth, f"Pièce versée : {document.original_name} ({label})", {"pieceId": str(piece.id), "step": step})
        _audit(
            auth,
            "pme_followup.piece_added",
            "StepPiece",
            piece.id,
            after={"journeyId": str(journey.id), "step": step, "documentId": str(document.id)},
        )
    return piece


def _depositors(pieces) -> set[str]:
    """Personnes qui ont depose (televerse) les pieces : elles ne valident pas l'element qu'elles fondent."""
    return {str(piece.document.owner_id) for piece in pieces}


def _diagnostic_snapshot(journey: PmeJourney) -> dict:
    diagnostics = ivp_diagnostics(journey.entity_id)
    if not diagnostics:
        raise ConflictError("Aucun diagnostic IVP-MPME validé pour cette MPME : la clôture du diagnostic est impossible.")
    latest = diagnostics[-1]
    return {
        "evaluationId": str(latest.id),
        "period": latest.period,
        "score": str(latest.total_score) if latest.total_score is not None else None,
        "classification": latest.classification,
    }


def _upgrade_snapshot(journey: PmeJourney) -> dict:
    if not journey.diagnostic_closed_at:
        raise ConflictError("Clôturez d'abord l'étape du diagnostic IVP-MPME.")
    plan = _plan_of(journey)
    actions = list(plan.actions.all()) if plan else []
    if not actions:
        raise ConflictError("Le plan de mise à niveau ne comporte aucune action.")
    pending = [a for a in actions if a.status in PENDING_ACTIONS]
    if pending:
        raise ConflictError(f"{len(pending)} action(s) du plan de mise à niveau restent à réaliser.")
    if not any(a.status == ActionStatus.REALISEE for a in actions):
        raise ConflictError("Aucune action du plan n'a été réalisée.")
    return {"actions": [{"id": str(a.id), "title": a.title, "status": a.status} for a in actions]}


def _training_snapshot(journey: PmeJourney) -> dict:
    done = list(journey.trainings.filter(status=TrainingStatus.SUIVIE))
    if not done:
        raise ConflictError("Aucune formation suivie n'est enregistrée pour cette MPME.")
    return {"trainings": [{"id": str(t.id), "title": t.title} for t in done]}


SNAPSHOTS = {
    ClosableStep.DIAGNOSTIC: _diagnostic_snapshot,
    ClosableStep.MISE_A_NIVEAU: _upgrade_snapshot,
    ClosableStep.FORMATION: _training_snapshot,
}


def close_step(auth: AuthContext, journey_id, data: dict) -> StepClosure:
    """Validation (ou refus motive) de la cloture d'une etape, sur les pieces versees a son dossier."""
    step, outcome = data["step"], data["outcome"]
    with transaction.atomic():
        journey = access.get_journey(auth, journey_id, permission=access.MANAGE, lock=True)
        if _closed(journey, step):
            raise ConflictError("Cette étape est déjà clôturée.")
        pieces = StepPiece.objects.select_related("document").filter(journey=journey, step=step)
        wanted = [str(p) for p in data.get("piece_ids") or []]
        if wanted:
            pieces = pieces.filter(id__in=wanted)
            if pieces.count() != len(set(wanted)):
                raise NotFoundError("Pièce introuvable dans le dossier de cette étape.")
        pieces = list(pieces)
        if not pieces:
            raise ConflictError("La clôture d'une étape se valide sur pièces : versez au moins une pièce à son dossier.")
        if str(auth.user_id) in _depositors(pieces):
            raise _separation("Séparation des tâches : vous avez déposé une pièce de ce dossier, un autre responsable doit statuer.")
        if outcome == ClosureOutcome.VALIDEE:
            snapshot = SNAPSHOTS[step](journey)
            motivation = (data.get("motivation") or "").strip() or "Clôture validée sur pièces."
        else:
            snapshot = {}
            motivation = _reason(data.get("motivation"), "Motivez le refus de clôture (5 caractères au moins).")
        try:
            with transaction.atomic():
                closure = StepClosure.objects.create(
                    journey=journey, step=step, outcome=outcome, motivation=motivation[:5000], snapshot=snapshot, validated_by_id=auth.user_id
                )
        except IntegrityError as exc:  # validation concurrente
            raise ConflictError("Cette étape est déjà clôturée.") from exc
        closure.pieces.set(pieces)
        label = ClosableStep(step).label
        if outcome == ClosureOutcome.VALIDEE:
            setattr(journey, CLOSURE_FIELD[step], closure.created_at)
            journey.save(update_fields=[CLOSURE_FIELD[step], "updated_at"])
        _event(
            journey,
            "STEP_CLOSED" if outcome == ClosureOutcome.VALIDEE else "STEP_CLOSURE_REJECTED",
            auth,
            f"{label} : {ClosureOutcome(outcome).label.lower()}",
            {"closureId": str(closure.id), "step": step, "pieces": [str(p.id) for p in pieces]},
        )
        _audit(
            auth,
            "pme_followup.step_closed" if outcome == ClosureOutcome.VALIDEE else "pme_followup.step_closure_rejected",
            "StepClosure",
            closure.id,
            after={"journeyId": str(journey.id), "step": step, "outcome": outcome, "snapshot": snapshot},
        )
        title = f"{label} : étape clôturée" if outcome == ClosureOutcome.VALIDEE else f"{label} : pièces à compléter"
        body = (
            f"L'étape « {label} » de votre Parcours MPME est clôturée."
            if outcome == ClosureOutcome.VALIDEE
            else f"La clôture de l'étape « {label} » n'a pas été validée : {motivation}"
        )
        _notify([journey.entity.owner_id], NotificationType.STATUS_CHANGED, title, body, _meta(journey, closureId=closure.id))
        if outcome == ClosureOutcome.VALIDEE and step in (ClosableStep.DIAGNOSTIC, ClosableStep.MISE_A_NIVEAU):
            closure_pk = closure.id
            transaction.on_commit(lambda: official.safely(issue_step_document, closure_pk))
    return closure


# --- Plan de mise a niveau --------------------------------------------------------------------------------------


def save_plan(auth: AuthContext, journey_id, data: dict) -> UpgradePlan:
    with transaction.atomic():
        journey = access.get_journey(auth, journey_id, permission=access.MANAGE, lock=True)
        if journey.upgrade_closed_at:
            raise ConflictError("L'étape de mise à niveau est clôturée : le plan ne change plus.")
        diagnostics = ivp_diagnostics(journey.entity_id)
        if not diagnostics:
            raise ConflictError("Le plan de mise à niveau s'établit à partir d'un diagnostic IVP-MPME validé.")
        plan = _plan_of(journey)
        before = None
        if plan is None:
            plan = UpgradePlan(journey=journey, evaluation_id=diagnostics[-1].id, created_by_id=auth.user_id)
        else:
            before = {"summary": plan.summary, "targetClass": plan.target_class, "establishedOn": str(plan.established_on)}
        plan.summary = (data.get("summary") or plan.summary or "").strip()[:5000]
        if "target_class" in data:
            plan.target_class = data["target_class"] or ""
        plan.established_on = data.get("established_on") or plan.established_on or today()
        plan.save()
        after = {"summary": plan.summary, "targetClass": plan.target_class, "establishedOn": str(plan.established_on)}
        _event(journey, "PLAN_SAVED", auth, "Plan de mise à niveau établi" if before is None else "Plan de mise à niveau mis à jour")
        _audit(auth, "pme_followup.plan_saved", "UpgradePlan", plan.id, before=before, after=after)
    return plan


def add_action(auth: AuthContext, journey_id, data: dict) -> UpgradeAction:
    with transaction.atomic():
        journey = access.get_journey(auth, journey_id, permission=access.MANAGE, lock=True)
        if journey.upgrade_closed_at:
            raise ConflictError("L'étape de mise à niveau est clôturée : le plan ne change plus.")
        plan = _plan_of(journey)
        if plan is None:
            raise ConflictError("Établissez d'abord le plan de mise à niveau.")
        title = (data.get("title") or "").strip()
        if not title:
            raise ValidationError("L'action doit avoir un intitulé.")
        order = (plan.actions.aggregate(m=Max("order"))["m"] or 0) + 1
        action = UpgradeAction.objects.create(
            plan=plan,
            order=order,
            title=title[:220],
            area=data.get("area") or "AUTRE",
            due_date=data["due_date"],
            note=(data.get("note") or "").strip(),
        )
        _event(journey, "ACTION_ADDED", auth, f"Action ajoutée au plan : {action.title}", {"actionId": str(action.id)})
        _audit(auth, "pme_followup.action_added", "UpgradeAction", action.id, after={"title": action.title, "dueDate": str(action.due_date)})
    return action


def update_action(auth: AuthContext, action_id, data: dict) -> UpgradeAction:
    with transaction.atomic():
        action, journey = access.get_child(auth, UpgradeAction, action_id, message="Action introuvable.", via="plan")
        if journey.upgrade_closed_at:
            raise ConflictError("L'étape de mise à niveau est clôturée : ses actions ne changent plus.")
        before, after = {}, {}

        def setf(name: str, value) -> None:
            if getattr(action, name) != value:
                before[name], after[name] = _jsonable(getattr(action, name)), _jsonable(value)
                setattr(action, name, value)

        if "title" in data:
            title = (data["title"] or "").strip()
            if not title:
                raise ValidationError("L'action doit avoir un intitulé.")
            setf("title", title[:220])
        if "area" in data:
            setf("area", data["area"])
        if "due_date" in data and data["due_date"] != action.due_date:
            _reason(data.get("note"), "Motivez le report de l'échéance (5 caractères au moins).")
            setf("due_date", data["due_date"])
        if "proof_document_id" in data:
            setf("proof_document", _optional_document(auth, journey, data, "proof_document_id"))
        if "status" in data:
            status = data["status"]
            if status == ActionStatus.ABANDONNEE:
                _reason(data.get("note"), "Motivez l'abandon de l'action (5 caractères au moins).")
            setf("status", status)
            setf("done_on", (data.get("done_on") or today()) if status == ActionStatus.REALISEE else None)
        if "note" in data:
            setf("note", (data["note"] or "").strip())
        if not after:
            return action
        action.save()
        _event(
            journey,
            "ACTION_UPDATED",
            auth,
            f"Action mise à jour : {action.title} ({ActionStatus(action.status).label.lower()})",
            {"actionId": str(action.id)},
        )
        _audit(auth, "pme_followup.action_updated", "UpgradeAction", action.id, before=before, after=after)
    return action


# --- Formations ---------------------------------------------------------------------------------------------------------


def add_training(auth: AuthContext, journey_id, data: dict) -> TrainingAttendance:
    with transaction.atomic():
        journey = access.get_journey(auth, journey_id, permission=access.MANAGE, lock=True)
        if journey.training_closed_at:
            raise ConflictError("L'étape des formations est clôturée.")
        title = (data.get("title") or "").strip()
        if not title:
            raise ValidationError("La formation doit avoir un intitulé.")
        training = TrainingAttendance.objects.create(
            journey=journey,
            title=title[:220],
            provider=(data.get("provider") or "").strip()[:200],
            start_date=data["start_date"],
            end_date=data.get("end_date"),
            hours=data.get("hours"),
            status=data.get("status") or TrainingStatus.INSCRITE,
            certificate_document=_optional_document(auth, journey, data, "certificate_document_id"),
            created_by_id=auth.user_id,
        )
        _event(journey, "TRAINING_ADDED", auth, f"Formation enregistrée : {training.title}", {"trainingId": str(training.id)})
        _audit(
            auth, "pme_followup.training_added", "TrainingAttendance", training.id, after={"title": training.title, "status": training.status}
        )
    return training


def update_training(auth: AuthContext, training_id, data: dict) -> TrainingAttendance:
    with transaction.atomic():
        training, journey = access.get_child(auth, TrainingAttendance, training_id, message="Formation introuvable.")
        if journey.training_closed_at:
            raise ConflictError("L'étape des formations est clôturée.")
        before = {"status": training.status, "endDate": str(training.end_date or ""), "hours": training.hours}
        for name in ("status", "end_date", "hours"):
            if name in data:
                setattr(training, name, data[name])
        if "certificate_document_id" in data:
            training.certificate_document = _optional_document(auth, journey, data, "certificate_document_id")
        if training.end_date and training.end_date < training.start_date:
            raise ValidationError("La date de fin précède la date de début.")
        training.save()
        _event(journey, "TRAINING_UPDATED", auth, f"Formation mise à jour : {training.title} ({TrainingStatus(training.status).label.lower()})")
        _audit(
            auth,
            "pme_followup.training_updated",
            "TrainingAttendance",
            training.id,
            before=before,
            after={"status": training.status, "endDate": str(training.end_date or ""), "hours": training.hours},
        )
    return training


# --- Suivi annuel, referencement, contrats, emplois -------------------------------------------------------------------


def add_annual_review(auth: AuthContext, journey_id, data: dict) -> AnnualReview:
    with transaction.atomic():
        journey = access.get_journey(auth, journey_id, permission=access.MANAGE, lock=True)
        if not journey.first_attested_at and not attestations_of(journey):
            raise ConflictError("Le suivi annuel concerne les MPME attestées : aucune Attestation GCL pour cette MPME.")
        if AnnualReview.objects.filter(journey=journey, year=data["year"]).exists():
            raise ConflictError(f"Le suivi annuel {data['year']} est déjà enregistré.")
        review = AnnualReview.objects.create(
            journey=journey,
            year=data["year"],
            review_date=data.get("review_date") or today(),
            summary=_reason(data.get("summary"), "Résumez le suivi annuel (5 caractères au moins)."),
            recommendations=(data.get("recommendations") or "").strip(),
            reviewed_by_id=auth.user_id,
        )
        _event(journey, "ANNUAL_REVIEW", auth, f"Suivi annuel {review.year} enregistré", {"reviewId": str(review.id)})
        _audit(auth, "pme_followup.annual_review", "AnnualReview", review.id, after={"year": review.year, "reviewDate": str(review.review_date)})
        review_pk = review.id
        transaction.on_commit(lambda: official.safely(issue_annual_report, review_pk))
    return review


def _principal(principal_id) -> EvaluatedEntity:
    pk = parse_uuid(principal_id)
    principal = EvaluatedEntity.objects.filter(id=pk, kind=EntityKind.PRINCIPAL).first() if pk else None
    if principal is None:
        raise NotFoundError("Donneur d'ordre introuvable.")
    return principal


def add_referral(auth: AuthContext, journey_id, data: dict) -> Referral:
    with transaction.atomic():
        journey = access.get_journey(auth, journey_id, permission=access.MANAGE, lock=True)
        principal = _principal(data.get("principal_id"))
        if Referral.objects.filter(journey=journey, principal=principal).exists():
            raise ConflictError(f"La MPME est déjà référencée auprès de {principal.name}.")
        referral = Referral.objects.create(
            journey=journey,
            principal=principal,
            principal_name=principal.name,
            referred_on=data.get("referred_on") or today(),
            note=(data.get("note") or "").strip(),
            created_by_id=auth.user_id,
        )
        _event(journey, "REFERRAL_ADDED", auth, f"Dossier de référencement transmis à {principal.name}", {"referralId": str(referral.id)})
        _audit(auth, "pme_followup.referral_added", "Referral", referral.id, after={"principalId": str(principal.id)})
        referral_pk = referral.id
        transaction.on_commit(lambda: official.safely(issue_referral_document, referral_pk))
    return referral


def update_referral(auth: AuthContext, referral_id, data: dict) -> Referral:
    with transaction.atomic():
        referral, journey = access.get_child(auth, Referral, referral_id, message="Référencement introuvable.")
        before = {"status": referral.status, "note": referral.note}
        if "status" in data:
            referral.status = data["status"]
        if "note" in data:
            referral.note = (data["note"] or "").strip()
        referral.save()
        _event(
            journey,
            "REFERRAL_UPDATED",
            auth,
            f"Référencement auprès de {referral.principal_name} : {ReferralStatus(referral.status).label.lower()}",
        )
        _audit(
            auth,
            "pme_followup.referral_updated",
            "Referral",
            referral.id,
            before=before,
            after={"status": referral.status, "note": referral.note},
        )
    return referral


def add_contract(auth: AuthContext, journey_id, data: dict) -> DeclaredContract:
    with transaction.atomic():
        journey = access.get_journey(auth, journey_id, permission=access.MANAGE, lock=True)
        referral = None
        if data.get("referral_id"):
            pk = parse_uuid(data["referral_id"])
            referral = Referral.objects.filter(id=pk, journey=journey).first() if pk else None
            if referral is None:
                raise NotFoundError("Référencement introuvable pour cette MPME.")
        principal = _principal(data["principal_id"]) if data.get("principal_id") else (referral.principal if referral else None)
        name = principal.name if principal else (referral.principal_name if referral else (data.get("principal_name") or "").strip())
        if not name:
            raise ValidationError("Indiquez le donneur d'ordre du contrat.")
        title = (data.get("title") or "").strip()
        if not title:
            raise ValidationError("Le contrat doit avoir un intitulé.")
        amount = _decimal(data["amount"], "montant du contrat") if data.get("amount") is not None else None
        currency = data.get("currency") or ""
        if amount is not None and not currency:
            raise ValidationError("Précisez la devise du montant.")
        if data["signed_on"] > today():
            raise ValidationError("La date de signature ne peut pas être dans le futur.")
        contract = DeclaredContract.objects.create(
            journey=journey,
            referral=referral,
            principal=principal,
            principal_name=name[:200],
            title=title[:220],
            signed_on=data["signed_on"],
            amount=amount,
            currency=currency if amount is not None else "",
            proof_document=_optional_document(auth, journey, data, "proof_document_id"),
            declared_by_id=auth.user_id,
        )
        _event(journey, "CONTRACT_DECLARED", auth, f"Contrat de sous-traitance signé avec {name}", {"contractId": str(contract.id)})
        _audit(
            auth,
            "pme_followup.contract_declared",
            "DeclaredContract",
            contract.id,
            after={
                "principal": name,
                "signedOn": str(contract.signed_on),
                "amount": str(amount) if amount is not None else None,
                "currency": currency,
            },
        )
    return contract


def declare_jobs(auth: AuthContext, journey_id, data: dict) -> DeclaredJobs:
    with transaction.atomic():
        journey = access.get_journey(auth, journey_id, permission=access.MANAGE, lock=True)
        existing = DeclaredJobs.objects.select_for_update().filter(journey=journey, year=data["year"]).first()
        before = {"jobsCount": existing.jobs_count} if existing else None
        row = existing or DeclaredJobs(journey=journey, year=data["year"])
        row.jobs_count = data["jobs_count"]
        row.note = (data.get("note") or "").strip()
        row.declared_by_id = auth.user_id
        row.save()
        _event(journey, "JOBS_DECLARED", auth, f"Emplois déclarés pour {row.year} : {row.jobs_count}")
        _audit(auth, "pme_followup.jobs_declared", "DeclaredJobs", row.id, before=before, after={"year": row.year, "jobsCount": row.jobs_count})
    return row


# --- Dossiers d'Attestation GCL ----------------------------------------------------------------------------------------


def prepare_dossier(auth: AuthContext, journey_id, data: dict) -> AttestationDossier:
    with transaction.atomic():
        journey = access.get_journey(auth, journey_id, permission=access.MANAGE, lock=True)
        missing = [ClosableStep(s).label.lower() for s, f in CLOSURE_FIELD.items() if not getattr(journey, f)]
        if missing:
            raise ConflictError("Avant de préparer le dossier d'Attestation GCL, clôturez : " + ", ".join(missing) + ".")
        if journey.entity.is_blocked:
            raise ConflictError("Compte bloqué par le disjoncteur d'intégrité (IIAC) : aucune Attestation GCL ne peut être préparée.")
        # Registre GCL de la propriete reelle (Partie F §7) : delivrance et renouvellement bloques sans dossier verifie.
        from ownership_registry.services import assert_attestation_allowed

        assert_attestation_allowed(journey.entity.owner_id)
        if journey.attestation_dossiers.filter(status__in=OPEN_DOSSIER).exists():
            raise ConflictError("Un dossier d'Attestation GCL est déjà en cours pour cette MPME.")
        diagnostics = ivp_diagnostics(journey.entity_id)
        latest = diagnostics[-1] if diagnostics else None
        if latest is None or latest.classification not in rules.attestation_classes():
            classes = ", ".join(rules.attestation_classes())
            raise ConflictError(f"Le niveau requis n'est pas atteint : le dernier diagnostic IVP-MPME validé doit être de classe {classes}.")
        state = journey_state(journey)
        if state.is_attested and state.days_left is not None and state.days_left > rules.renewal_window_days():
            raise ConflictError(
                f"L'Attestation GCL en cours est valable jusqu'au {_date_fr(state.attestation.valid_until)} : trop tôt pour la renouveler."
            )
        previous = journey.attestation_dossiers.filter(status=DossierStatus.ACCORDEE).order_by("-decided_at").first()
        dossier = AttestationDossier.objects.create(
            journey=journey,
            summary=(data.get("summary") or "").strip()[:5000],
            evaluation_id=latest.id,
            score=latest.total_score,
            classification=latest.classification,
            renewal_of=previous,
            prepared_by_id=auth.user_id,
        )
        kind = "renouvellement" if previous else "première demande"
        _event(journey, "DOSSIER_PREPARED", auth, f"Dossier d'Attestation GCL en préparation ({kind})", {"dossierId": str(dossier.id)})
        _audit(
            auth,
            "pme_followup.attestation_prepared",
            "AttestationDossier",
            dossier.id,
            after={"journeyId": str(journey.id), "classification": dossier.classification, "renewalOf": str(previous.id) if previous else None},
        )
    return dossier


def add_dossier_piece(auth: AuthContext, dossier_id, document_id, note: str = "") -> AttestationPiece:
    with transaction.atomic():
        dossier, journey = access.get_dossier(auth, dossier_id, permission=access.MANAGE, lock=True)
        if dossier.status != DossierStatus.PREPARE:
            raise ConflictError("Le dossier est soumis ou décidé : aucune pièce ne peut plus y être versée.")
        document = _usable_document(auth, journey, document_id)
        if AttestationPiece.objects.filter(dossier=dossier, document=document).exists():
            raise ConflictError("Cette pièce est déjà versée au dossier.")
        piece = AttestationPiece.objects.create(
            dossier=dossier, document=document, note=(note or "").strip()[:3000], deposited_by_id=auth.user_id
        )
        _event(
            journey,
            "DOSSIER_PIECE_ADDED",
            auth,
            f"Pièce versée au dossier d'Attestation GCL : {document.original_name}",
            {"dossierId": str(dossier.id)},
        )
        _audit(
            auth,
            "pme_followup.attestation_piece_added",
            "AttestationPiece",
            piece.id,
            after={"dossierId": str(dossier.id), "documentId": str(document.id)},
        )
    return piece


def submit_dossier(auth: AuthContext, dossier_id) -> AttestationDossier:
    with transaction.atomic():
        dossier, journey = access.get_dossier(auth, dossier_id, permission=access.MANAGE, lock=True)
        if dossier.status != DossierStatus.PREPARE:
            raise ConflictError("Ce dossier a déjà été soumis à l'Incubateur.")
        if not dossier.pieces.exists():
            raise ConflictError("Versez au moins une pièce au dossier avant de le soumettre.")
        dossier.status = DossierStatus.SOUMIS
        dossier.submitted_by_id = auth.user_id
        dossier.submitted_at = timezone.now()
        dossier.save(update_fields=["status", "submitted_by", "submitted_at", "updated_at"])
        _event(
            journey, "DOSSIER_SUBMITTED", auth, "Dossier d'Attestation GCL soumis à la décision de l'Incubateur", {"dossierId": str(dossier.id)}
        )
        _audit(
            auth,
            "pme_followup.attestation_submitted",
            "AttestationDossier",
            dossier.id,
            before={"status": "PREPARE"},
            after={"status": "SOUMIS"},
        )
        _notify(
            [u for u in decider_ids() if str(u) not in (str(dossier.prepared_by_id), str(auth.user_id))],
            NotificationType.STATUS_CHANGED,
            "Dossier d'Attestation GCL à décider",
            f"Le dossier d'Attestation GCL de {journey.entity_name} (classe {dossier.classification}) attend la décision de l'Incubateur.",
            _meta(journey, dossierId=dossier.id),
        )
    return dossier


def decide_dossier(auth: AuthContext, dossier_id, data: dict) -> AttestationDecision:
    """Decision de l'Incubateur ; une attestation accordee est delivree (valable deux ans) dans « Mes documents officiels »."""
    outcome = data["outcome"]
    with transaction.atomic():
        dossier, journey = access.get_dossier(auth, dossier_id, permission=access.DECIDE, lock=True)
        if dossier.status != DossierStatus.SOUMIS:
            raise ConflictError("Seul un dossier soumis à l'Incubateur peut être décidé.")
        involved = {str(dossier.prepared_by_id), str(dossier.submitted_by_id)}
        pieces = list(dossier.pieces.select_related("document"))
        # Preparer le dossier, c'est aussi y verser des pieces : leur auteur ne decide pas.
        involved |= _depositors(pieces) | {str(p.deposited_by_id) for p in pieces}
        if str(auth.user_id) in involved:
            raise _separation("Séparation des tâches : vous avez préparé, soumis ou alimenté ce dossier, vous ne pouvez pas le décider.")
        motivation = _reason(data.get("motivation"), "Motivez la décision (5 caractères au moins).")
        decision = AttestationDecision.objects.create(dossier=dossier, outcome=outcome, motivation=motivation[:5000], decided_by_id=auth.user_id)
        dossier.status = outcome
        dossier.decided_at = decision.created_at
        if outcome == DossierStatus.ACCORDEE:
            from ownership_registry.services import assert_attestation_allowed

            assert_attestation_allowed(journey.entity.owner_id)  # Partie F §7 (Registre de la propriete reelle)
            doc = _issue_attestation(dossier, journey, auth)
            dossier.official_document = doc
            dossier.valid_until = doc.valid_until
            if not journey.first_attested_at:
                journey.first_attested_at = decision.created_at
                journey.save(update_fields=["first_attested_at", "updated_at"])
        dossier.save()
        _event(
            journey,
            "DOSSIER_DECIDED",
            auth,
            f"Attestation GCL {'accordée' if outcome == DossierStatus.ACCORDEE else 'refusée'} par l'Incubateur",
            {"dossierId": str(dossier.id), "outcome": outcome},
        )
        _audit(
            auth,
            "pme_followup.attestation_decided",
            "AttestationDossier",
            dossier.id,
            before={"status": "SOUMIS"},
            after={
                "status": outcome,
                "officialDocumentId": str(dossier.official_document_id or ""),
                "validUntil": str(dossier.valid_until or ""),
            },
        )
        if outcome == DossierStatus.ACCORDEE:
            owner_body = (
                f"L'Attestation GCL de {journey.entity_name} est délivrée, valable jusqu'au {_date_fr(dossier.valid_until)}. "
                "Retrouvez-la dans « Mes documents officiels »."
            )
        else:
            owner_body = f"Votre dossier d'Attestation GCL n'a pas été retenu par l'Incubateur : {motivation}"
        title = "Attestation GCL accordée" if outcome == DossierStatus.ACCORDEE else "Attestation GCL refusée"
        _notify([journey.entity.owner_id], NotificationType.STATUS_CHANGED, title, owner_body, _meta(journey, dossierId=dossier.id))
        _notify(
            [dossier.prepared_by_id, *officer_ids()],
            NotificationType.STATUS_CHANGED,
            f"{title} : {journey.entity_name}",
            f"Décision de l'Incubateur sur le dossier de {journey.entity_name} : {motivation}",
            _meta(journey, dossierId=dossier.id),
        )
    return decision


# --- Documents officiels ------------------------------------------------------------------------------------------------


def _issue_once(kind: str, source_type: str, source_id, **kwargs) -> OfficialDocument:
    existing = OfficialDocument.objects.filter(kind=kind, source_type=source_type, source_id=str(source_id)).first()
    if existing:
        return existing
    try:
        with transaction.atomic():
            return official.issue(kind=kind, source_type=source_type, source_id=str(source_id), **kwargs)
    except IntegrityError:  # pragma: no cover - emission concurrente
        return OfficialDocument.objects.filter(kind=kind, source_type=source_type, source_id=str(source_id)).first()


def _issue_attestation(dossier: AttestationDossier, journey: PmeJourney, auth: AuthContext) -> OfficialDocument:
    valid_until = rules.add_years(today(), rules.ATTESTATION_VALIDITY_YEARS)
    return _issue_once(
        OfficialDocumentKind.ATTESTATION_GCL,
        "PmeAttestationDossier",
        dossier.id,
        holder=journey.entity.owner,
        holder_name=journey.entity_name,
        title="Attestation GCL",
        object=(
            f"Attestation GCL délivrée à {journey.entity_name} à l'issue du Parcours MPME : diagnostic IVP-MPME de classe "
            f"{dossier.classification}, plan de mise à niveau et formations clôturés ; valable deux ans, avec un suivi annuel. "
            "Évaluation privée selon une méthode publiée ; elle ne remplace pas l'enregistrement auprès de l'ARSP."
        ),
        valid_until=valid_until,
        metadata={"entityId": str(journey.entity_id), "dossierId": str(dossier.id), "classification": dossier.classification},
        issued_by_id=auth.user_id,
    )


def issue_step_document(closure_id):
    closure = StepClosure.objects.select_related("journey__entity__owner").get(id=closure_id)
    journey = closure.journey
    if journey.entity is None:
        return None
    if closure.step == ClosableStep.DIAGNOSTIC:
        snap = closure.snapshot
        return _issue_once(
            OfficialDocumentKind.RAPPORT_DIAGNOSTIC_IVP,
            "StepClosure",
            closure.id,
            holder=journey.entity.owner,
            holder_name=journey.entity_name,
            title="Rapport de diagnostic IVP-MPME",
            object=(
                f"Diagnostic IVP-MPME de {journey.entity_name} (période {snap.get('period')}) : score {snap.get('score')}/100, "
                f"classe {snap.get('classification')}. Clôture validée sur pièces le {_date_fr(timezone.localdate(closure.created_at))}."
            ),
            metadata={"entityId": str(journey.entity_id), "evaluationId": snap.get("evaluationId")},
            issued_by_id=closure.validated_by_id,
        )
    actions = closure.snapshot.get("actions", [])
    done = [a["title"] for a in actions if a["status"] == ActionStatus.REALISEE]
    return _issue_once(
        OfficialDocumentKind.PLAN_MISE_A_NIVEAU,
        "StepClosure",
        closure.id,
        holder=journey.entity.owner,
        holder_name=journey.entity_name,
        title="Plan de mise à niveau réalisé",
        object=f"Plan de mise à niveau de {journey.entity_name} mené à son terme : " + "; ".join(done) + ".",
        metadata={"entityId": str(journey.entity_id)},
        issued_by_id=closure.validated_by_id,
    )


def issue_annual_report(review_id):
    review = AnnualReview.objects.select_related("journey__entity__owner").get(id=review_id)
    journey = review.journey
    return _issue_once(
        OfficialDocumentKind.RAPPORT_SUIVI,
        "PmeAnnualReview",
        review.id,
        holder=journey.entity.owner,
        holder_name=journey.entity_name,
        title=f"Rapport de suivi annuel {review.year}",
        object=f"Suivi annuel {review.year} de {journey.entity_name} réalisé le {_date_fr(review.review_date)} : {review.summary}",
        metadata={"entityId": str(journey.entity_id), "year": review.year},
        issued_by_id=review.reviewed_by_id,
    )


def issue_referral_document(referral_id):
    referral = Referral.objects.select_related("journey__entity__owner").get(id=referral_id)
    journey = referral.journey
    return _issue_once(
        OfficialDocumentKind.DOSSIER_REFERENCEMENT,
        "PmeReferral",
        referral.id,
        holder=journey.entity.owner,
        holder_name=journey.entity_name,
        title="Dossier de référencement fournisseur",
        object=f"Dossier de référencement de {journey.entity_name} transmis à {referral.principal_name} le {_date_fr(referral.referred_on)}.",
        metadata={"entityId": str(journey.entity_id), "principal": referral.principal_name},
        issued_by_id=referral.created_by_id,
    )


def dossiers_queryset(status: str | None = None):
    queryset = AttestationDossier.objects.select_related(
        "journey__entity", "prepared_by", "submitted_by", "official_document", "decision__decided_by"
    ).filter(journey__entity__isnull=False, journey__entity__kind=EntityKind.SME)
    if status:
        queryset = queryset.filter(status=status)
    return queryset.order_by("-created_at")
