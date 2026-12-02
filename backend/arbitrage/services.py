"""
Services du moteur d'arbitrage : persistance autour du moteur pur (engine.py).

Regles d'autorisation propres a ce module (en plus de la matrice RBAC) :
- une MPME ou un donneur d'ordre ne voit et ne note que ses propres entites ;
- l'IIAC est administre par un auditeur invite, le Comite d'evaluation LSO ou l'admin,
  jamais par l'entite evaluee ;
- l'IAC ne se saisit pas : il est calcule a partir d'une campagne recevable ;
- un auditeur n'accede qu'aux entites couvertes par une invitation active.
"""
import hashlib
import json
from datetime import timedelta
from decimal import Decimal
from statistics import median

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from arbitrage import engine
from arbitrage.models import (
    AuditCertification,
    AuditorInvitation,
    Contestation,
    Criterion,
    CriterionScore,
    Decision,
    EntityKind,
    EvaluatedEntity,
    Evaluation,
    EvaluationStatus,
    GridCode,
    GridStatus,
    GridTemplate,
    PlatformSetting,
    RseDotation,
    ThresholdSet,
)
from core.audit import write_audit_log
from core.enums import NotificationChannel, NotificationType
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext
from core.serialization import to_json_value
from notifications.services import enqueue_notification

LSO_AXES_KEY = "lso_axes"
SELF_DECLARED_GRIDS = {EntityKind.SME: {GridCode.IVP, GridCode.SIC}, EntityKind.PRINCIPAL: {GridCode.PCL, GridCode.SIC}}


def _now():
    return timezone.now()


def canonical_hash(payload: dict) -> str:
    return hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str).encode()).hexdigest()


# --- Referentiels -----------------------------------------------------------------


def active_thresholds() -> ThresholdSet:
    ts = ThresholdSet.objects.filter(is_active=True).first()
    if not ts:
        raise ConflictError("Aucun jeu de seuils actif : chargez le referentiel (manage.py load_arbitrage_referentials).")
    return ts


def published_grid(code: str) -> GridTemplate:
    grid = GridTemplate.objects.filter(code=code, status=GridStatus.PUBLISHED).order_by("-version").first()
    if not grid:
        raise NotFoundError(f"Aucune grille {code} publiee.")
    return grid


def criterion_defs(grid: GridTemplate) -> list[engine.CriterionDef]:
    return [
        engine.CriterionDef(c.ref, c.pillar.code, c.max_points, c.sheet_row, c.is_lock)
        for c in grid.criteria.select_related("pillar").order_by("order")
    ]


def pillar_maxima(grid: GridTemplate) -> dict[str, Decimal]:
    return {p.code: p.max_points for p in grid.pillars.all()}


def axes_config() -> list[dict]:
    setting = PlatformSetting.objects.filter(key=LSO_AXES_KEY).first()
    return setting.value if setting and isinstance(setting.value, list) else engine.DEFAULT_AXES


def pillar_minimums(grid: GridTemplate) -> dict[str, Decimal]:
    return {k: Decimal(str(v)) for k, v in (grid.pillar_minimums or {}).items()}


@transaction.atomic
def create_threshold_version(user_id, values: dict, note: str) -> ThresholdSet:
    last = ThresholdSet.objects.order_by("-version").first()
    ThresholdSet.objects.filter(is_active=True).update(is_active=False)
    ts = ThresholdSet.objects.create(
        version=(last.version + 1) if last else 1, is_active=True, note=note, created_by_id=user_id, **values
    )
    write_audit_log(
        user_id=user_id,
        action="arbitrage.thresholds_versioned",
        resource_type="ThresholdSet",
        resource_id=ts.id,
        after={k: to_json_value(v) for k, v in values.items()},
    )
    return ts


@transaction.atomic
def publish_grid_revision(user_id, code: str, changes: dict[str, dict], note: str) -> GridTemplate:
    """
    Publie une nouvelle version d'une grille ; l'ancienne est retiree mais conservee
    (les decisions passees continuent de la referencer). `changes` : {ref: {label?, scale?, max_points?, ...}}.
    Le total de la grille doit rester egal a son maximum.
    """
    current = published_grid(code)
    new = GridTemplate.objects.create(
        code=code,
        version=current.version + 1,
        title=current.title,
        status=GridStatus.PUBLISHED,
        max_total=current.max_total,
        pillar_minimums=current.pillar_minimums,
        source_url=current.source_url,
        change_note=note,
        created_by_id=user_id,
        published_at=_now(),
    )
    total = Decimal("0")
    unknown = set(changes) - set(current.criteria.values_list("ref", flat=True))
    if unknown:
        raise ValidationError(f"Criteres inconnus : {', '.join(sorted(unknown))}")
    for pillar in current.pillars.all():
        new_pillar = type(pillar).objects.create(
            grid=new, code=pillar.code, kind=pillar.kind, title=pillar.title, max_points=pillar.max_points, order=pillar.order
        )
        pillar_total = Decimal("0")
        for c in pillar.criteria.all():
            override = changes.get(c.ref, {})
            max_points = Decimal(str(override.get("max_points", c.max_points)))
            pillar_total += max_points
            Criterion.objects.create(
                grid=new,
                pillar=new_pillar,
                ref=c.ref,
                label=override.get("label", c.label),
                scale=override.get("scale", c.scale),
                max_points=max_points,
                proof=override.get("proof", c.proof),
                control_body=override.get("control_body", c.control_body),
                sheet_row=c.sheet_row,
                is_lock=bool(override.get("is_lock", c.is_lock)),
                order=c.order,
            )
        new_pillar.max_points = pillar_total
        new_pillar.save(update_fields=["max_points"])
        total += pillar_total
    if total != current.max_total:
        raise ValidationError(f"Le total de la grille doit rester egal a {current.max_total} (obtenu : {total}).")
    GridTemplate.objects.filter(id=current.id).update(status=GridStatus.RETIRED)
    write_audit_log(
        user_id=user_id,
        action="arbitrage.grid_versioned",
        resource_type="GridTemplate",
        resource_id=new.id,
        before={"version": current.version},
        after={"version": new.version, "changes": changes, "note": note},
    )
    return new


# --- Entites et acces ------------------------------------------------------------


def active_invitation(auth: AuthContext, entity_id) -> AuditorInvitation | None:
    now = _now()
    return AuditorInvitation.objects.filter(
        auditor_id=auth.user_id, entity_id=entity_id, revoked_at__isnull=True, starts_at__lte=now, expires_at__gt=now
    ).first()


def can_read_entity(auth: AuthContext, entity: EvaluatedEntity) -> bool:
    if auth.has("arbitrage:read-all"):
        return True
    if str(entity.owner_id) == auth.user_id:
        return True
    return auth.has("arbitrage:audit-scoped") and active_invitation(auth, entity.id) is not None


def get_entity_for(auth: AuthContext, entity_id) -> EvaluatedEntity:
    entity = EvaluatedEntity.objects.filter(id=entity_id).first()
    if not entity or not can_read_entity(auth, entity):
        # 404 plutot que 403 : ne pas reveler l'existence d'une entite hors perimetre.
        raise NotFoundError("Entite introuvable.")
    return entity


def entities_for(auth: AuthContext):
    qs = EvaluatedEntity.objects.all()
    if auth.has("arbitrage:read-all"):
        return qs
    invited = AuditorInvitation.objects.filter(
        auditor_id=auth.user_id, revoked_at__isnull=True, starts_at__lte=_now(), expires_at__gt=_now()
    ).values("entity_id")
    return qs.filter(Q(owner_id=auth.user_id) | Q(id__in=invited))


def create_entity(auth: AuthContext, data: dict) -> EvaluatedEntity:
    role_to_kind = {"SME": EntityKind.SME, "PRINCIPAL": EntityKind.PRINCIPAL}
    kinds = [role_to_kind[r] for r in auth.roles if r in role_to_kind]
    if not kinds and not auth.is_admin():
        raise ForbiddenError("Seuls une MPME ou un donneur d'ordre peuvent declarer une entite.")
    kind = data.get("kind") or (kinds[0] if kinds else None)
    if not auth.is_admin() and kind not in kinds:
        raise ForbiddenError("Type d'entite non autorise pour ce compte.")
    # Seul l'ADMIN declare une entite pour un autre compte : sinon une MPME rattacherait une entite (et reecrirait
    # le profil entreprise, `ensure_company_profile`) a un compte tiers.
    if data.get("owner_id") and str(data["owner_id"]) != auth.user_id and not auth.is_admin():
        raise ForbiddenError("Vous ne pouvez declarer une entite que pour votre propre compte.")
    entity =EvaluatedEntity.objects.create(owner_id=data.get("owner_id") or auth.user_id, kind=kind, **{
        k: data.get(k, "") for k in ("name", "rccm", "nif", "arsp_number", "sector", "territory")
    })
    write_audit_log(user_id=auth.user_id, action="arbitrage.entity_created", resource_type="EvaluatedEntity", resource_id=entity.id)
    ensure_company_profile(entity.owner_id, entity)
    return entity


ORGANIZATION_ROLES = ("PRINCIPAL", "SME")
# Longueurs des champs de accounts.CompanyProfile (plus courtes que celles de l'entite pour le secteur).
COMPANY_PROFILE_FIELDS = (("name", 200), ("rccm", 60), ("nif", 60), ("sector", 120))


def ensure_company_profile(user_id, entity: EvaluatedEntity | None = None):
    """
    Un donneur d'ordre (ou une MPME) est avant tout une entreprise : son profil entreprise
    (accounts.CompanyProfile) porte ses problematiques. L'entite evaluee, declaree dans
    l'espace d'arbitrage, fait reference pour son identite legale : raison sociale, RCCM, NIF
    et secteur y sont recopies (le profil entreprise n'est pas modifiable en ligne). Le profil
    est cree au besoin, au nom du compte tant qu'aucune entite n'est declaree.

    Retourne None pour un compte qui n'est ni MPME ni donneur d'ordre.
    """
    from accounts.models import CompanyProfile, User, UserRoleAssignment

    if not UserRoleAssignment.objects.filter(user_id=user_id, role__in=ORGANIZATION_ROLES).exists():
        return None
    if entity is None:
        entity = EvaluatedEntity.objects.filter(owner_id=user_id).order_by("created_at").first()
    profile = CompanyProfile.objects.filter(user_id=user_id).first()
    if profile is None:
        name = entity.name if entity else User.objects.get(id=user_id).full_name
        profile = CompanyProfile.objects.create(user_id=user_id, name=name[:200])
    if entity is None:
        return profile
    changes = {f: getattr(entity, f)[:size] for f, size in COMPANY_PROFILE_FIELDS if getattr(entity, f)}
    changed = [f for f, value in changes.items() if getattr(profile, f) != value]
    if changed:
        for f in changed:
            setattr(profile, f, changes[f])
        profile.save(update_fields=[*changed, "updated_at"])
    return profile


# --- Evaluations -------------------------------------------------------------------


def _can_score(auth: AuthContext, entity: EvaluatedEntity, code: str) -> bool:
    if code == GridCode.IAC:
        return False  # calcule depuis la collecte, jamais saisi
    if code == GridCode.IIAC:
        if str(entity.owner_id) == auth.user_id:
            return False  # jamais par l'entite evaluee
        return auth.has("arbitrage:decide") or (auth.has("arbitrage:audit-scoped") and active_invitation(auth, entity.id))
    if auth.has("arbitrage:decide"):
        return True
    return str(entity.owner_id) == auth.user_id and code in SELF_DECLARED_GRIDS.get(entity.kind, set())


def create_evaluation(auth: AuthContext, entity_id, grid_code: str, period: str) -> Evaluation:
    entity = get_entity_for(auth, entity_id)
    if not _can_score(auth, entity, grid_code):
        raise ForbiddenError("Vous ne pouvez pas renseigner cette grille pour cette entite.")
    if entity.is_blocked:
        raise ConflictError("Entite bloquee par le disjoncteur d'integrite : aucune nouvelle evaluation.")
    grid = published_grid(grid_code)
    open_ = Evaluation.objects.filter(
        entity=entity, grid__code=grid_code, period=period, status__in=[EvaluationStatus.DRAFT, EvaluationStatus.SUBMITTED]
    )
    if open_.exists():
        raise ConflictError("Une evaluation de cette grille est deja en cours pour cette periode.")
    evaluation = Evaluation.objects.create(entity=entity, grid=grid, period=period, created_by_id=auth.user_id)
    write_audit_log(user_id=auth.user_id, action="arbitrage.evaluation_created", resource_type="Evaluation", resource_id=evaluation.id)
    return evaluation


def get_evaluation_for(auth: AuthContext, evaluation_id) -> Evaluation:
    evaluation = Evaluation.objects.select_related("entity", "grid").filter(id=evaluation_id).first()
    if not evaluation or not can_read_entity(auth, evaluation.entity):
        raise NotFoundError("Evaluation introuvable.")
    return evaluation


@transaction.atomic
def save_scores(auth: AuthContext, evaluation_id, scores: dict[str, dict]) -> Evaluation:
    """Enregistre des notes de brouillon : {ref: {"score": n, "comment": "", "evidence": [document_id...]}}."""
    evaluation = get_evaluation_for(auth, evaluation_id)
    if not _can_score(auth, evaluation.entity, evaluation.grid.code):
        raise ForbiddenError("Vous ne pouvez pas renseigner cette grille pour cette entite.")
    if evaluation.status != EvaluationStatus.DRAFT:
        raise ConflictError("Une evaluation soumise ne peut plus etre modifiee : creez une revision motivee.")
    criteria = {c.ref: c for c in evaluation.grid.criteria.all()}
    from documents.models import Document

    for ref, entry in scores.items():
        criterion = criteria.get(ref)
        if not criterion:
            raise ValidationError(f"Critere inconnu : {ref}")
        value = Decimal(str(entry.get("score")))
        if value < 0 or value > criterion.max_points:
            raise ValidationError(f"Note hors bareme pour {ref} (0 a {criterion.max_points}).")
        score, _ = CriterionScore.objects.update_or_create(
            evaluation=evaluation, criterion=criterion, defaults={"score": value, "comment": entry.get("comment", "")}
        )
        evidence_ids = entry.get("evidence") or []
        if evidence_ids:
            docs = list(Document.objects.filter(id__in=evidence_ids))
            if len(docs) != len(set(map(str, evidence_ids))):
                raise ValidationError("Piece justificative introuvable.")
            if any(not d.is_usable for d in docs):
                raise ValidationError("Une piece justificative n'a pas encore ete validee par l'analyse antivirale.")
            if any(str(d.owner_id) != auth.user_id and not auth.has("arbitrage:read-all") for d in docs):
                raise ForbiddenError("Piece justificative non autorisee.")
            score.evidence.set(docs)
    return evaluation


def _compute(evaluation: Evaluation, t: engine.Thresholds) -> engine.GridResult:
    scores = {s.criterion.ref: s.score for s in evaluation.scores.select_related("criterion")}
    try:
        return engine.score_grid(
            criterion_defs(evaluation.grid), scores, t, pillar_minimums=pillar_minimums(evaluation.grid)
        )
    except engine.ScoreError as exc:
        raise ValidationError(str(exc)) from exc


@transaction.atomic
def submit_evaluation(auth: AuthContext, evaluation_id) -> Evaluation:
    evaluation = get_evaluation_for(auth, evaluation_id)
    if not _can_score(auth, evaluation.entity, evaluation.grid.code) and evaluation.grid.code != GridCode.IAC:
        raise ForbiddenError("Vous ne pouvez pas soumettre cette evaluation.")
    if evaluation.status != EvaluationStatus.DRAFT:
        raise ConflictError("Cette evaluation a deja ete soumise.")
    _finalize(evaluation, engine.Thresholds.from_model(active_thresholds()))
    evaluation.status = EvaluationStatus.SUBMITTED
    evaluation.submitted_at = _now()
    evaluation.save()
    write_audit_log(
        user_id=auth.user_id,
        action="arbitrage.evaluation_submitted",
        resource_type="Evaluation",
        resource_id=evaluation.id,
        after={"total": str(evaluation.total_score), "hash": evaluation.content_hash, "checksum": str(evaluation.sumproduct_checksum)},
    )
    return evaluation


def _finalize(evaluation: Evaluation, t: engine.Thresholds) -> None:
    result = _compute(evaluation, t)
    evaluation.total_score = result.total
    evaluation.classification = result.classification
    evaluation.is_disqualified = result.disqualified
    evaluation.lock_reasons = result.lock_reasons
    evaluation.pillar_scores = {k: str(v) for k, v in result.pillar_scores.items()}
    evaluation.sumproduct_checksum = result.sumproduct_checksum
    evaluation.content_hash = canonical_hash(
        {
            "entity": str(evaluation.entity_id),
            "grid": f"{evaluation.grid.code}v{evaluation.grid.version}",
            "period": evaluation.period,
            "scores": {s.criterion.ref: str(s.score) for s in evaluation.scores.select_related("criterion")},
        }
    )


@transaction.atomic
def validate_evaluation(auth: AuthContext, evaluation_id) -> Evaluation:
    evaluation = get_evaluation_for(auth, evaluation_id)
    if not auth.has("arbitrage:decide"):
        raise ForbiddenError("Validation reservee aux comptes habilites a decider (Comite d'evaluation LSO, administration).")
    if evaluation.status not in (EvaluationStatus.SUBMITTED, EvaluationStatus.UNDER_AUDIT):
        raise ConflictError("Seule une evaluation soumise peut etre validee.")
    if evaluation.contestations.filter(status=Contestation.Status.OPEN).exists():
        raise ConflictError("Une contestation est en cours sur cette evaluation.")
    evaluation.status = EvaluationStatus.VALIDATED
    evaluation.validated_by_id = auth.user_id
    evaluation.validated_at = _now()
    evaluation.save()
    if evaluation.revision_of_id:
        Evaluation.objects.filter(id=evaluation.revision_of_id).update(status=EvaluationStatus.SUPERSEDED)
    if evaluation.grid.code == GridCode.IIAC:
        t = engine.Thresholds.from_model(active_thresholds())
        if engine.integrity_gate(evaluation.total_score, evaluation.is_disqualified, t) == engine.GATE_REJECTED:
            # Sas d'integrite (MoU tableau 8) : elimination d'office et blocage du compte, MPME comprises.
            EvaluatedEntity.objects.filter(id=evaluation.entity_id).update(
                is_blocked=True, blocked_reason=f"Disjoncteur d'integrite IIAC ({evaluation.total_score}/100)."
            )
            write_audit_log(
                user_id=auth.user_id, action="arbitrage.entity_blocked", resource_type="EvaluatedEntity",
                resource_id=evaluation.entity_id, after={"iiac": str(evaluation.total_score)},
            )
    write_audit_log(user_id=auth.user_id, action="arbitrage.evaluation_validated", resource_type="Evaluation", resource_id=evaluation.id)
    enqueue_notification(
        user_id=evaluation.entity.owner_id,
        type=NotificationType.EVALUATION_VALIDATED,
        channel=NotificationChannel.IN_APP,
        title=f"Évaluation {evaluation.grid.code} validée",
        body=f"Votre évaluation {evaluation.grid.code} {evaluation.period} est validée : {evaluation.total_score}/100.",
        metadata={"evaluationId": str(evaluation.id)},
    )
    return evaluation


@transaction.atomic
def revise_evaluation(auth: AuthContext, evaluation_id, reason: str) -> Evaluation:
    """Non-repudiation : la note soumise reste intacte ; la correction est une nouvelle evaluation motivee."""
    original = get_evaluation_for(auth, evaluation_id)
    if not _can_score(auth, original.entity, original.grid.code):
        raise ForbiddenError("Vous ne pouvez pas reviser cette evaluation.")
    if original.status not in (EvaluationStatus.SUBMITTED, EvaluationStatus.VALIDATED, EvaluationStatus.CONTESTED):
        raise ConflictError("Seule une evaluation soumise ou validee peut etre revisee.")
    if not reason or len(reason.strip()) < 10:
        raise ValidationError("Une revision doit etre motivee (10 caracteres au moins).")
    revision = Evaluation.objects.create(
        entity=original.entity,
        grid=original.grid,
        period=original.period,
        created_by_id=auth.user_id,
        revision_of=original,
        revision_reason=reason.strip(),
    )
    for s in original.scores.all():
        copy = CriterionScore.objects.create(evaluation=revision, criterion=s.criterion, score=s.score, comment=s.comment)
        copy.evidence.set(s.evidence.all())
    write_audit_log(
        user_id=auth.user_id,
        action="arbitrage.evaluation_revised",
        resource_type="Evaluation",
        resource_id=revision.id,
        before={"evaluationId": str(original.id), "hash": original.content_hash},
        after={"reason": reason.strip()},
    )
    return revision


@transaction.atomic
def contest_evaluation(auth: AuthContext, evaluation_id, reason: str) -> Contestation:
    evaluation = get_evaluation_for(auth, evaluation_id)
    if evaluation.status not in (EvaluationStatus.SUBMITTED, EvaluationStatus.VALIDATED):
        raise ConflictError("Cette evaluation ne peut pas etre contestee.")
    if not reason or len(reason.strip()) < 10:
        raise ValidationError("Une contestation doit etre motivee (10 caracteres au moins).")
    contestation = Contestation.objects.create(evaluation=evaluation, raised_by_id=auth.user_id, reason=reason.strip())
    Evaluation.objects.filter(id=evaluation.id).update(status=EvaluationStatus.CONTESTED)
    write_audit_log(user_id=auth.user_id, action="arbitrage.evaluation_contested", resource_type="Evaluation", resource_id=evaluation.id)
    return contestation


@transaction.atomic
def resolve_contestation(auth: AuthContext, contestation_id, accepted: bool, resolution: str) -> Contestation:
    if not auth.has("arbitrage:decide"):
        raise ForbiddenError()
    contestation = Contestation.objects.select_related("evaluation").filter(id=contestation_id).first()
    if not contestation:
        raise NotFoundError("Contestation introuvable.")
    if contestation.status != Contestation.Status.OPEN:
        raise ConflictError("Contestation deja traitee.")
    contestation.status = Contestation.Status.ACCEPTED if accepted else Contestation.Status.REJECTED
    contestation.resolution = resolution
    contestation.resolved_by_id = auth.user_id
    contestation.resolved_at = _now()
    contestation.save()
    # Contestation acceptee : l'evaluation reste contestee jusqu'a une revision ; rejetee : retour a « soumise ».
    if not accepted:
        # Retour a l'etat d'avant la contestation : une evaluation deja validee le reste.
        previous = EvaluationStatus.VALIDATED if contestation.evaluation.validated_at else EvaluationStatus.SUBMITTED
        Evaluation.objects.filter(id=contestation.evaluation_id).update(status=previous)
    write_audit_log(
        user_id=auth.user_id,
        action="arbitrage.contestation_resolved",
        resource_type="Contestation",
        resource_id=contestation.id,
        after={"accepted": accepted},
    )
    return contestation


# --- Decision LSO --------------------------------------------------------------------


def _latest_validated(entity, code: str, period: str) -> Evaluation | None:
    return (
        Evaluation.objects.filter(entity=entity, grid__code=code, period=period, status=EvaluationStatus.VALIDATED)
        .order_by("-validated_at")
        .first()
    )


def rse_overdue(entity: EvaluatedEntity, t: engine.Thresholds, today=None) -> bool:
    today = today or timezone.localdate()
    limit = today - timedelta(days=30 * t.rse_max_delay_months)
    for d in entity.rse_dotations.all():
        if d.amount_paid < d.amount_due and d.due_date < limit:
            return True
    return False


@transaction.atomic
def render_decision(auth: AuthContext, entity_id, period: str) -> Decision:
    if not auth.has("arbitrage:decide"):
        raise ForbiddenError("Decision LSO reservee aux comptes habilites a decider (Comite d'evaluation LSO, administration).")
    entity = get_entity_for(auth, entity_id)
    if entity.kind != EntityKind.PRINCIPAL:
        raise ValidationError("La licence sociale d'operer concerne un donneur d'ordre.")
    iiac = _latest_validated(entity, GridCode.IIAC, period)
    pcl = _latest_validated(entity, GridCode.PCL, period)
    iac = _latest_validated(entity, GridCode.IAC, period)
    if not iiac or not pcl:
        raise ConflictError("Evaluations IIAC et PCL validees requises pour cette periode.")

    ts = active_thresholds()
    t = engine.Thresholds.from_model(ts)
    iiac_result = _compute(iiac, t)
    iac_result = _compute(iac, t) if iac else None
    pcl_scores = {s.criterion.ref: s.score for s in pcl.scores.select_related("criterion")}
    rse_late = rse_overdue(entity, t)
    try:
        outcome = engine.decide_lso(
            iiac=iiac_result,
            pcl_criteria=criterion_defs(pcl.grid),
            pcl_scores=pcl_scores,
            pcl_pillar_minimums=pillar_minimums(pcl.grid),
            iac=iac_result,
            rse_overdue=rse_late,
            t=t,
        )
    except engine.ScoreError as exc:
        raise ConflictError(str(exc)) from exc

    axes = []
    if iac_result:
        pcl_effective = engine.score_grid(
            criterion_defs(pcl.grid),
            pcl_scores,
            t,
            pillar_minimums=pillar_minimums(pcl.grid),
            zeroed_pillars=frozenset({t.rse_zeroed_pcl_pillar}) if rse_late else frozenset(),
        )
        axes = engine.compare_axes(
            axes_config(), pcl_effective.pillar_scores, pillar_maxima(pcl.grid), iac_result.pillar_scores, pillar_maxima(iac.grid), t
        )

    now = _now()
    payload = {
        "entity": str(entity.id),
        "period": period,
        "thresholds": ts.version,
        "evaluations": {"IIAC": iiac.content_hash, "PCL": pcl.content_hash, "IAC": iac.content_hash if iac else None},
        "outcome": outcome.outcome,
        "lso": str(outcome.lso_score),
        "class": outcome.classification,
    }
    decision = Decision.objects.create(
        entity=entity,
        period=period,
        threshold_set=ts,
        iiac_evaluation=iiac,
        pcl_evaluation=pcl,
        iac_evaluation=iac,
        iiac_score=iiac_result.total,
        pcl_score=pcl.total_score,
        pcl_score_effective=outcome.pcl_score_effective,
        iac_score=iac_result.total if iac_result else None,
        lso_score=outcome.lso_score,
        classification=outcome.classification,
        outcome=outcome.outcome,
        integrity_gate=outcome.integrity_gate,
        forensic_audit_required=outcome.forensic_audit_required,
        locks=[{"code": lock.code, "message": lock.message, "authority": lock.authority} for lock in outcome.locks],
        axes=axes,
        rationale="\n".join(outcome.rationale),
        content_hash=canonical_hash(payload),
        decided_by_id=auth.user_id,
        decided_at=now,
    )
    if outcome.integrity_gate == engine.GATE_REJECTED:
        EvaluatedEntity.objects.filter(id=entity.id).update(is_blocked=True, blocked_reason="Disjoncteur d'integrite IIAC.")
    write_audit_log(
        user_id=auth.user_id, action="arbitrage.decision_rendered", resource_type="Decision", resource_id=decision.id, after=payload
    )
    enqueue_notification(
        user_id=entity.owner_id,
        type=NotificationType.LSO_DECISION,
        channel=NotificationChannel.EMAIL,
        title=f"Décision LSO {period} : classe {decision.classification}",
        body="\n".join(outcome.rationale),
        metadata={"decisionId": str(decision.id)},
    )
    if outcome.locks:
        enqueue_notification(
            user_id=entity.owner_id,
            type=NotificationType.LOCK_TRIGGERED,
            channel=NotificationChannel.IN_APP,
            title="Verrou déclenché sur votre dossier",
            body="; ".join(lock.code for lock in outcome.locks),
            metadata={"decisionId": str(decision.id)},
        )
    from arbitrage.tasks import generate_decision_document

    transaction.on_commit(lambda: generate_decision_document.delay(str(decision.id)))
    return decision


def get_decision_for(auth: AuthContext, decision_id) -> Decision:
    decision = Decision.objects.select_related("entity").filter(id=decision_id).first()
    if not decision or not can_read_entity(auth, decision.entity):
        raise NotFoundError("Decision introuvable.")
    return decision


# --- Dotation RSE ----------------------------------------------------------------------


def declare_rse(auth: AuthContext, entity_id, data: dict) -> RseDotation:
    entity = get_entity_for(auth, entity_id)
    if entity.kind != EntityKind.PRINCIPAL:
        raise ValidationError("La dotation RSE concerne un donneur d'ordre.")
    if str(entity.owner_id) != auth.user_id and not auth.has("arbitrage:decide"):
        raise ForbiddenError()
    dotation = RseDotation.objects.create(entity=entity, **data)
    write_audit_log(user_id=auth.user_id, action="arbitrage.rse_declared", resource_type="RseDotation", resource_id=dotation.id)
    return dotation


# --- Auditeurs --------------------------------------------------------------------------


@transaction.atomic
def invite_auditor(auth: AuthContext, auditor_id, entity_id, mission: str, days: int) -> AuditorInvitation:
    if not auth.has("arbitrage:auditor-invite"):
        # Regle du MoU §13.1 : jamais depuis un compte d'entreprise.
        raise ForbiddenError("L'invitation d'un auditeur est reservee a la Coordination Generale ou au Comite d'evaluation LSO.")
    from accounts.models import UserRoleAssignment

    if not UserRoleAssignment.objects.filter(user_id=auditor_id, role="AUDITOR").exists():
        raise ValidationError("Le compte invite n'a pas le role d'auditeur.")
    entity = get_entity_for(auth, entity_id)
    if str(entity.owner_id) == str(auditor_id):
        raise ValidationError("Un auditeur ne peut pas auditer sa propre entite.")
    now = _now()
    invitation = AuditorInvitation.objects.create(
        auditor_id=auditor_id,
        entity=entity,
        issued_by_id=auth.user_id,
        mission=mission,
        starts_at=now,
        expires_at=now + timedelta(days=days),
    )
    write_audit_log(user_id=auth.user_id, action="arbitrage.auditor_invited", resource_type="AuditorInvitation", resource_id=invitation.id)
    enqueue_notification(
        user_id=auditor_id,
        type=NotificationType.AUDITOR_INVITED,
        channel=NotificationChannel.EMAIL,
        title="Invitation à une mission d'audit",
        body=f"Vous êtes invité à auditer « {entity.name} » jusqu'au {invitation.expires_at:%d/%m/%Y}. Mission : {mission}",
        metadata={"invitationId": str(invitation.id)},
    )
    return invitation


def revoke_invitation(auth: AuthContext, invitation_id) -> AuditorInvitation:
    if not auth.has("arbitrage:auditor-invite"):
        raise ForbiddenError()
    invitation = AuditorInvitation.objects.filter(id=invitation_id).first()
    if not invitation:
        raise NotFoundError("Invitation introuvable.")
    invitation.revoked_at = _now()
    invitation.save(update_fields=["revoked_at"])
    write_audit_log(user_id=auth.user_id, action="arbitrage.auditor_revoked", resource_type="AuditorInvitation", resource_id=invitation.id)
    return invitation


@transaction.atomic
def certify(auth: AuthContext, evaluation_id, opinion: str, report: str) -> AuditCertification:
    evaluation = get_evaluation_for(auth, evaluation_id)
    invitation = active_invitation(auth, evaluation.entity_id)
    if not invitation:
        raise ForbiddenError("Aucune mission d'audit active sur cette entite.")
    if evaluation.status == EvaluationStatus.DRAFT:
        raise ConflictError("Une evaluation en brouillon ne peut pas recevoir d'avis d'audit.")
    now = _now()
    certification = AuditCertification.objects.create(
        invitation=invitation,
        evaluation=evaluation,
        opinion=opinion,
        report=report,
        signed_hash=canonical_hash({"evaluation": evaluation.content_hash, "opinion": opinion, "report": report, "at": now.isoformat()}),
        signed_at=now,
    )
    if evaluation.status == EvaluationStatus.SUBMITTED:
        Evaluation.objects.filter(id=evaluation.id).update(status=EvaluationStatus.UNDER_AUDIT)
    write_audit_log(user_id=auth.user_id, action="arbitrage.evaluation_certified", resource_type="Evaluation", resource_id=evaluation.id)
    return certification


# --- Beneficiaires effectifs, listes et tableau de bord --------------------------------


def add_beneficial_owner(auth: AuthContext, entity_id, data: dict):
    from arbitrage.models import BeneficialOwner

    entity = get_entity_for(auth, entity_id)
    if str(entity.owner_id) != auth.user_id and not auth.has("arbitrage:decide"):
        raise ForbiddenError()
    declared = sum((b.share_percent for b in entity.beneficial_owners.all()), Decimal("0"))
    if declared + Decimal(str(data["share_percent"])) > 100:
        raise ValidationError("Le total des parts des beneficiaires effectifs depasse 100 %.")
    owner = BeneficialOwner.objects.create(entity=entity, **data)
    write_audit_log(user_id=auth.user_id, action="arbitrage.beneficial_owner_added", resource_type="EvaluatedEntity", resource_id=entity.id)
    return owner


def invitations_for(auth: AuthContext):
    qs = AuditorInvitation.objects.select_related("entity", "auditor").order_by("-created_at")
    if auth.has("arbitrage:auditor-invite"):
        return qs
    return qs.filter(auditor_id=auth.user_id)


DECISION_DELAY_TARGET_DAYS = 15


def business_days(start, end) -> int:
    """Jours ouvrables (lundi-vendredi) entre deux dates, bornes exclues au depart."""
    days, current = 0, start
    while current < end:
        current += timedelta(days=1)
        if current.weekday() < 5:
            days += 1
    return days


def _dossier_complete_at(decision: Decision):
    moments = [
        e.validated_at for e in (decision.iiac_evaluation, decision.pcl_evaluation, decision.iac_evaluation) if e and e.validated_at
    ]
    return max(moments).date() if moments else decision.decided_at.date()


def _campaign_indicators() -> dict:
    from collecte.models import Campaign
    from collecte.services import campaign_progress

    closed = list(Campaign.objects.filter(status=Campaign.Status.CLOSED))
    receivable = sum(1 for c in closed if campaign_progress(c)["quorumReached"])
    return {
        "closedCampaigns": len(closed),
        "receivableCampaigns": receivable,
        "receivableRate": round(100 * receivable / len(closed), 1) if closed else None,
    }


def dashboard(auth: AuthContext) -> dict:
    """Vue consolidee des decisions LSO : derniere decision par entite, verrous, ecarts PCL / IAC."""
    if not auth.has("arbitrage:read-all"):
        raise ForbiddenError()
    latest: dict = {}
    for d in Decision.objects.select_related("entity", "iiac_evaluation", "pcl_evaluation", "iac_evaluation").order_by(
        "entity_id", "-decided_at"
    ):
        latest.setdefault(d.entity_id, d)
    decisions = list(latest.values())
    by_class: dict[str, int] = {}
    by_outcome: dict[str, int] = {}
    for d in decisions:
        by_class[d.classification] = by_class.get(d.classification, 0) + 1
        by_outcome[d.outcome] = by_outcome.get(d.outcome, 0) + 1
    delays = [business_days(_dossier_complete_at(d), d.decided_at.date()) for d in decisions]
    return {
        "indicators": {
            # MoU tableau 4 : delai dossier complet → decision (cible 15 jours ouvrables) et
            # part des campagnes IAC recevables (cible 100 %).
            "decisionDelayMedianDays": median(delays) if delays else None,
            "decisionsWithinTarget": sum(1 for d in delays if d <= DECISION_DELAY_TARGET_DAYS),
            "decisionDelayTargetDays": DECISION_DELAY_TARGET_DAYS,
            **_campaign_indicators(),
        },
        "entities": EvaluatedEntity.objects.count(),
        "blockedEntities": EvaluatedEntity.objects.filter(is_blocked=True).count(),
        "pendingValidations": Evaluation.objects.filter(status__in=[EvaluationStatus.SUBMITTED, EvaluationStatus.UNDER_AUDIT]).count(),
        "openContestations": Contestation.objects.filter(status=Contestation.Status.OPEN).count(),
        "byClass": by_class,
        "byOutcome": by_outcome,
        "gapAnalysis": [
            {
                "entityId": str(d.entity_id),
                "entityName": d.entity.name,
                "period": d.period,
                "pcl": d.pcl_score_effective,
                "iac": d.iac_score,
                "gap": (d.pcl_score_effective - d.iac_score) if d.iac_score is not None else None,
                "outcome": d.outcome,
                "classification": d.classification,
                "forensicAuditRequired": d.forensic_audit_required,
            }
            for d in sorted(decisions, key=lambda d: d.entity.name)
        ],
    }


def can_read_arbitrage_document(user_id, document_id) -> bool:
    """
    Acces delegue aux pieces du module : document de decision LSO, justificatifs de notes,
    preuves RSE et rapports d'audit sont lisibles par quiconque peut lire l'entite
    concernee (Comite d'evaluation LSO ou lecture globale, auditeur sous invitation active, entite elle-meme).
    """
    from accounts.models import UserRoleAssignment

    entity_ids = set(Decision.objects.filter(decision_document_id=document_id).values_list("entity_id", flat=True))
    entity_ids |= set(CriterionScore.objects.filter(evidence__id=document_id).values_list("evaluation__entity_id", flat=True))
    entity_ids |= set(RseDotation.objects.filter(proof_id=document_id).values_list("entity_id", flat=True))
    entity_ids |= set(AuditCertification.objects.filter(report_document_id=document_id).values_list("evaluation__entity_id", flat=True))
    if not entity_ids:
        return False
    auth = AuthContext(user_id=str(user_id), roles=list(UserRoleAssignment.objects.filter(user_id=user_id).values_list("role", flat=True)))
    return any(can_read_entity(auth, e) for e in EvaluatedEntity.objects.filter(id__in=entity_ids))


# --- Listes transverses (files de travail) ----------------------------------


def evaluations_for(auth: AuthContext, status: str | None = None, grid_code: str | None = None):
    qs = Evaluation.objects.select_related("grid", "entity").filter(entity__in=entities_for(auth)).order_by("-created_at")
    if status:
        qs = qs.filter(status=status)
    if grid_code:
        qs = qs.filter(grid__code=grid_code)
    return qs


def contestations_for(auth: AuthContext, status: str | None = None):
    qs = Contestation.objects.select_related("evaluation__grid", "evaluation__entity").filter(
        evaluation__entity__in=entities_for(auth)
    )
    if status:
        qs = qs.filter(status=status)
    return qs.order_by("-created_at")


def auditors(auth: AuthContext):
    if not auth.has("arbitrage:auditor-invite"):
        raise ForbiddenError()
    from accounts.models import User

    return User.objects.filter(roles__role="AUDITOR", status="ACTIVE").distinct().order_by("full_name")


@transaction.atomic
def unblock_entity(auth: AuthContext, entity_id, reason: str) -> EvaluatedEntity:
    if not auth.has("arbitrage:decide"):
        raise ForbiddenError()
    entity = get_entity_for(auth, entity_id)
    if not entity.is_blocked:
        raise ConflictError("Cette entite n'est pas bloquee.")
    if len(reason.strip()) < 10:
        raise ValidationError("Le deblocage doit etre motive (10 caracteres au moins).")
    before = entity.blocked_reason
    entity.is_blocked = False
    entity.blocked_reason = ""
    entity.save(update_fields=["is_blocked", "blocked_reason", "updated_at"])
    write_audit_log(
        user_id=auth.user_id, action="arbitrage.entity_unblocked", resource_type="EvaluatedEntity", resource_id=entity.id,
        before={"reason": before}, after={"reason": reason.strip()},
    )
    return entity


@transaction.atomic
def trigger_audit(auth: AuthContext, evaluation_id, reason: str) -> Evaluation:
    """Declenchement manuel d'audit par un compte habilite (MoU tableau 13) : l'evaluation passe en audit."""
    if not auth.has("arbitrage:audit-trigger"):
        raise ForbiddenError()
    evaluation = get_evaluation_for(auth, evaluation_id)
    if evaluation.status not in (EvaluationStatus.SUBMITTED, EvaluationStatus.VALIDATED):
        raise ConflictError("Seule une evaluation soumise ou validee peut etre mise en audit.")
    if len(reason.strip()) < 10:
        raise ValidationError("Le declenchement d'audit doit etre motive (10 caracteres au moins).")
    before = evaluation.status
    Evaluation.objects.filter(id=evaluation.id).update(status=EvaluationStatus.UNDER_AUDIT)
    evaluation.status = EvaluationStatus.UNDER_AUDIT
    write_audit_log(
        user_id=auth.user_id, action="arbitrage.audit_triggered", resource_type="Evaluation", resource_id=evaluation.id,
        before={"status": before}, after={"reason": reason.strip()},
    )
    enqueue_notification(
        user_id=evaluation.entity.owner_id,
        type=NotificationType.AUDIT_REQUESTED,
        channel=NotificationChannel.EMAIL,
        title=f"Audit déclenché sur votre évaluation {evaluation.grid.code} {evaluation.period}",
        body=f"Un audit a été déclenché sur votre évaluation : {reason.strip()}",
        metadata={"evaluationId": str(evaluation.id)},
    )
    return evaluation
