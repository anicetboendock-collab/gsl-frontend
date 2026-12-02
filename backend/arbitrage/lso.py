"""
Index public des Licences Sociales d'Operer (specification GCL-LSO-2026-01-DEV ; precision du client du 12 novembre 2026).

Regles garanties ici, pour l'interface comme pour l'API :

- L'index (`index_lso_publie`) n'est JAMAIS active automatiquement : il est devoile pendant la ceremonie du Local Content
  Share Award (30 juin 2028, Kinshasa) par une activation manuelle a double validation (deux comptes distincts de la
  Coordination Generale), impossible avant le 30 juin 2028 a 00 h 00, heure de Kinshasa. La desactivation exige la meme
  double validation et un motif. Chaque demande, confirmation ou annulation est journalisee (`IndexActivation` et
  journal d'audit chaine).
- Une repetition (la veille de la ceremonie) rejoue le meme geste a double validation, a toute date, mais ne publie
  rien : l'index public reste « avant publication », aucun numero n'est attribue, aucun courriel n'est envoye. Seuls
  les comptes internes voient l'apercu (`index_preview`).
- Aucune decision n'est publiee avant la fin de la contradiction de 30 jours, ni sans decision motivee validee du
  Comite d'evaluation LSO du Programme, ni si la somme des piliers differe de la note totale. Les decisions des classes
  C et D (clause eliminatoire comprise) ne sont jamais publiees et ne recoivent jamais de numero d'attestation.
- Le numero d'attestation GCL-LSO-AAAA-NNNNN est attribue par le systeme a la publication (annee de la decision,
  sequence annuelle sur cinq chiffres), jamais saisi.
"""
import csv
import io
import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from arbitrage.models import (
    AttestationCounter,
    AttestationStatus,
    Decision,
    DecisionHistory,
    DecisionObservation,
    HistoryKind,
    IndexAction,
    IndexActionStatus,
    IndexActivation,
    LsoSector,
    LsoStage,
    PlatformSetting,
)
from core.audit import write_audit_log
from core.enums import NotificationChannel, NotificationType
from core.errors import CodedError, ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.internal_access import MFA_MESSAGE, MFA_REQUIRED, has_mfa
from core.permissions import AuthContext
from notifications.services import enqueue_notification

KINSHASA = ZoneInfo("Africa/Kinshasa")
# Plancher d'activation (specification, section 4) : constante du code, jamais une variable d'environnement.
INDEX_OPENING_AT = datetime(2028, 6, 30, 0, 0, tzinfo=KINSHASA)
CONTRADICTION_DAYS = 30
VALIDITY_YEARS = 2
# Une demande non confirmee expire : une activation ne peut pas etre confirmee des semaines apres avoir ete demandee.
PENDING_TTL = timedelta(hours=2)
PAGE_SIZE = 25
NUMBER_PATTERN = re.compile(r"^GCL-LSO-\d{4}-\d{5}$")

PUBLISHED_KEY = "index_lso_publie"
REHEARSAL_KEY = "index_lso_repetition"
ALERT_SENT_KEY = "index_lso_alerte_envoyee"

PILLARS = (
    ("P1", "Retombées locales"),
    ("P2", "Dialogue et équité"),
    ("P3", "Respect des engagements"),
    ("P4", "Plaintes et impacts"),
    ("P5", "Confiance des parties prenantes"),
)
PILLAR_MAX = 20
INDICATORS_PER_PILLAR = 4
INDICATOR_MAX = 5
# Regle d'equilibre (note methodologique GCL-LSO-2026-01, section 6) : pas de compensation entre piliers.
PILLAR_MIN_FOR_A = 10
PILLAR_MIN_FOR_B = 6
CLASS_A_MIN, CLASS_B_MIN, CLASS_C_MIN = 85, 60, 35

DEGREES = {"A": "Confiance et approbation", "B": "Acceptation", "C": "Acceptation fragile", "D": "Rejet"}
ATTESTED = {"A", "B"}
GCL_GROUP_MENTION = "Lien déclaré avec GCL Group SAS : évaluation confiée à une équipe distincte"
REASON_REEVALUATION = "LSO non attestée à la suite d'une réévaluation"
REASON_CLAUSE = "Clause éliminatoire"
FOOTER_MENTION = (
    "La Licence Sociale d'Opérer est un outil méthodologique propre au Programme Génération Contenu Local. Elle n'est ni "
    "une autorisation administrative, ni une certification, et elle ne remplace aucune décision de l'ARSP ni d'une autre "
    "autorité publique. Génération Contenu Local est une initiative portée par l'Incubateur Génération Contenu Local."
)
NOT_FOUND_MESSAGE = (
    "Aucune attestation LSO ne porte ce numéro. Vérifiez la saisie. Une attestation dont le numéro ne figure pas dans "
    "cet index n'a pas été délivrée par le Programme."
)


def _now():
    return timezone.now()


def _today() -> date:
    return timezone.localtime(_now(), KINSHASA).date()


def decision_label(classification: str) -> str:
    return "LSO attestée" if classification in ATTESTED else "LSO non attestée"


def lso_class(total: int | None, pillars: list[int], eliminatory: bool) -> str:
    """Classe d'un site : clause eliminatoire -> D ; sinon bareme 85 / 60 / 35 et regle d'equilibre des piliers."""
    if eliminatory or total is None:
        return "D"
    low = min(pillars) if pillars else 0
    if total >= CLASS_A_MIN and low >= PILLAR_MIN_FOR_A:
        return "A"
    if total >= CLASS_B_MIN and low >= PILLAR_MIN_FOR_B:
        return "B"
    if total >= CLASS_C_MIN:
        return "C"
    return "D"


def contradiction_ends_on(decision: Decision) -> date | None:
    return decision.project_notified_on + timedelta(days=CONTRADICTION_DAYS) if decision.project_notified_on else None


def _add_years(day: date, years: int) -> date:
    try:
        return day.replace(year=day.year + years)
    except ValueError:  # 29 fevrier
        return day.replace(year=day.year + years, day=28)


# --- Etat de l'index ---------------------------------------------------------------------------------------------------


def _setting(key: str):
    row = PlatformSetting.objects.filter(key=key).first()
    return row.value if row else None


def _set(key: str, value, user_id) -> None:
    PlatformSetting.objects.update_or_create(key=key, defaults={"value": value, "updated_by_id": user_id})


def activation_allowed(now=None) -> bool:
    return (now or _now()) >= INDEX_OPENING_AT


def index_published() -> bool:
    """Index ouvert au public : parametre active ET date d'ouverture atteinte (double garde, jamais l'un sans l'autre)."""
    return _setting(PUBLISHED_KEY) is True and activation_allowed()


def rehearsal_active() -> bool:
    return _setting(REHEARSAL_KEY) is True and not index_published()


def _require_coordination(auth: AuthContext) -> None:
    if not auth.has("arbitrage:index-activate"):
        raise ForbiddenError("Action réservée à la Coordination Générale.")
    if not has_mfa(auth.user_id):
        raise CodedError(403, MFA_REQUIRED, MFA_MESSAGE)


def _expire_pending() -> None:
    IndexActivation.objects.filter(status=IndexActionStatus.PENDING, expires_at__lte=_now()).update(
        status=IndexActionStatus.EXPIRED, closed_at=_now()
    )


def activation_state(auth: AuthContext) -> dict:
    if not auth.has("arbitrage:index-activate"):
        raise ForbiddenError("Action réservée à la Coordination Générale.")
    _expire_pending()
    return {
        "published": index_published(),
        "rehearsal": rehearsal_active(),
        "openingAt": INDEX_OPENING_AT.isoformat(),
        "activationAllowed": activation_allowed(),
        "pending": IndexActivation.objects.filter(status=IndexActionStatus.PENDING).select_related("requested_by").first(),
        "journal": list(IndexActivation.objects.select_related("requested_by", "confirmed_by", "closed_by")[:30]),
    }


def _check_action_possible(action: str) -> None:
    published = index_published()
    if action == IndexAction.ACTIVATE:
        if not activation_allowed():
            raise ConflictError("Activation impossible avant le 30 juin 2028 à 00 h 00, heure de Kinshasa.")
        if published:
            raise ConflictError("L'index public est déjà ouvert.")
    elif action == IndexAction.DEACTIVATE:
        if not published:
            raise ConflictError("L'index public n'est pas ouvert.")
    elif action == IndexAction.REHEARSAL_START:
        if published:
            raise ConflictError("L'index public est déjà ouvert : aucune répétition possible.")
        if rehearsal_active():
            raise ConflictError("Une répétition est déjà en cours.")
    elif action == IndexAction.REHEARSAL_END:
        if not rehearsal_active():
            raise ConflictError("Aucune répétition en cours.")


@transaction.atomic
def request_index_action(auth: AuthContext, action: str, reason: str = "") -> IndexActivation:
    """Premiere validation. La fin de repetition, sans effet public, s'execute aussitot (journalisee)."""
    _require_coordination(auth)
    reason = (reason or "").strip()
    if action == IndexAction.DEACTIVATE and len(reason) < 10:
        raise ValidationError("Le motif de la désactivation est obligatoire (10 caractères au moins).")
    _expire_pending()
    _check_action_possible(action)
    now = _now()
    if action == IndexAction.REHEARSAL_END:
        entry = IndexActivation.objects.create(
            action=action, status=IndexActionStatus.CONFIRMED, reason=reason, requested_by_id=auth.user_id,
            requested_at=now, expires_at=now, closed_by_id=auth.user_id, closed_at=now,
        )
        _set(REHEARSAL_KEY, False, auth.user_id)
        write_audit_log(user_id=auth.user_id, action="arbitrage.index_rehearsal_ended", resource_type="IndexActivation", resource_id=entry.id)
        return entry
    if IndexActivation.objects.filter(status=IndexActionStatus.PENDING).exists():
        raise ConflictError("Une demande attend déjà sa seconde validation : confirmez-la ou annulez-la.")
    entry = IndexActivation.objects.create(
        action=action, reason=reason, requested_by_id=auth.user_id, requested_at=now, expires_at=now + PENDING_TTL
    )
    write_audit_log(
        user_id=auth.user_id, action="arbitrage.index_action_requested", resource_type="IndexActivation", resource_id=entry.id,
        after={"action": action, "reason": reason},
    )
    return entry


def _pending(entry_id) -> IndexActivation:
    entry = IndexActivation.objects.select_for_update().filter(id=entry_id).first()
    if not entry:
        raise NotFoundError("Demande introuvable.")
    if entry.status != IndexActionStatus.PENDING:
        raise ConflictError("Cette demande n'attend plus de validation.")
    return entry


def confirm_index_action(auth: AuthContext, entry_id) -> IndexActivation:
    """Seconde validation, par un compte distinct de la Coordination Generale ; execute l'action."""
    _require_coordination(auth)
    _expire_pending()  # transaction propre : une demande perimee reste marquee expiree meme si la confirmation echoue
    with transaction.atomic():
        return _confirm(auth, entry_id)


def _confirm(auth: AuthContext, entry_id) -> IndexActivation:
    entry = _pending(entry_id)
    if str(entry.requested_by_id) == str(auth.user_id):
        raise ForbiddenError("La seconde validation doit être donnée par un autre compte de la Coordination Générale.")
    _check_action_possible(entry.action)
    now = _now()
    entry.status, entry.confirmed_by_id, entry.confirmed_at = IndexActionStatus.CONFIRMED, auth.user_id, now
    entry.save(update_fields=["status", "confirmed_by", "confirmed_at"])
    if entry.action == IndexAction.ACTIVATE:
        _set(PUBLISHED_KEY, True, auth.user_id)
        _set(REHEARSAL_KEY, False, auth.user_id)
        from arbitrage.tasks import send_index_open_alerts

        transaction.on_commit(lambda: send_index_open_alerts.delay())
    elif entry.action == IndexAction.DEACTIVATE:
        _set(PUBLISHED_KEY, False, auth.user_id)
    elif entry.action == IndexAction.REHEARSAL_START:
        _set(REHEARSAL_KEY, True, auth.user_id)
    write_audit_log(
        user_id=auth.user_id, action="arbitrage.index_action_confirmed", resource_type="IndexActivation", resource_id=entry.id,
        after={"action": entry.action, "requestedBy": str(entry.requested_by_id), "confirmedBy": str(auth.user_id), "reason": entry.reason},
    )
    return entry


def cancel_index_action(auth: AuthContext, entry_id) -> IndexActivation:
    _require_coordination(auth)
    _expire_pending()
    with transaction.atomic():
        return _cancel(auth, entry_id)


def _cancel(auth: AuthContext, entry_id) -> IndexActivation:
    entry = _pending(entry_id)
    entry.status, entry.closed_by_id, entry.closed_at = IndexActionStatus.CANCELLED, auth.user_id, _now()
    entry.save(update_fields=["status", "closed_by", "closed_at"])
    write_audit_log(user_id=auth.user_id, action="arbitrage.index_action_cancelled", resource_type="IndexActivation", resource_id=entry.id)
    return entry


# --- Cycle d'une decision (Comite d'evaluation LSO du Programme) -------------------------------------------------------------


def _committee(auth: AuthContext) -> None:
    if not auth.has("arbitrage:lso-committee"):
        raise ForbiddenError("Action réservée au Comité d'évaluation LSO du Programme.")


def _decision(decision_id, lock=True) -> Decision:
    qs = Decision.objects.select_related("entity")
    decision = (qs.select_for_update(of=("self",)) if lock else qs).filter(id=decision_id).first()
    if not decision:
        raise NotFoundError("Décision introuvable.")
    return decision


def _snapshot(d: Decision) -> dict:
    keys = (
        "site", "province", "lso_sector", "eliminatory_clause", "total_note", "pillar_notes", "indicator_notes", "gcl_group_link",
        "classification", "stage", "project_notified_on", "committee_decided_on", "attestation_number", "attestation_status",
    )
    return {k: (str(getattr(d, k)) if isinstance(getattr(d, k), date) else getattr(d, k)) for k in keys}


def _audit(auth: AuthContext, action: str, decision: Decision, before: dict | None = None) -> None:
    write_audit_log(
        user_id=auth.user_id if auth else None, action=f"arbitrage.lso_{action}", resource_type="Decision", resource_id=decision.id,
        before=before, after=_snapshot(decision),
    )


@transaction.atomic
def save_dossier(auth: AuthContext, decision_id, data: dict) -> Decision:
    _committee(auth)
    decision = _decision(decision_id)
    if decision.stage != LsoStage.DRAFT:
        raise ConflictError("Le dossier n'est modifiable qu'à l'état brouillon.")
    before = _snapshot(decision)
    for key in ("site", "province", "lso_sector", "eliminatory_clause", "gcl_group_link"):
        if key in data:
            setattr(decision, key, data[key])
    if "pillar_notes" in data:
        decision.pillar_notes = list(data["pillar_notes"] or [])
    if "total_note" in data:
        decision.total_note = data["total_note"]
    if "indicator_notes" in data:
        decision.indicator_notes = list(data["indicator_notes"] or [])
    if decision.indicator_notes:
        groups = [sum(decision.indicator_notes[i * INDICATORS_PER_PILLAR:(i + 1) * INDICATORS_PER_PILLAR]) for i in range(len(PILLARS))]
        if decision.pillar_notes and groups != decision.pillar_notes:
            raise ValidationError("Chaque note de pilier doit être la somme de ses quatre indicateurs.")
        decision.pillar_notes = decision.pillar_notes or groups
    if not decision.eliminatory_clause and decision.pillar_notes and decision.total_note is not None:
        if sum(decision.pillar_notes) != decision.total_note:
            raise ValidationError("La somme des notes des piliers doit être égale à la note totale.")
    if "supersedes_id" in data:
        target = data["supersedes_id"]
        if target is None:
            decision.supersedes = None
        else:
            old = Decision.objects.filter(id=target, entity_id=decision.entity_id, stage=LsoStage.PUBLISHED).first()
            if not old or old.id == decision.id:
                raise ValidationError("La réévaluation doit porter sur une attestation publiée de la même entreprise.")
            decision.supersedes = old
    decision.classification = lso_class(decision.total_note, decision.pillar_notes, decision.eliminatory_clause)
    decision.save()
    _audit(auth, "dossier_saved", decision, before)
    return decision


def _complete(decision: Decision) -> bool:
    if not (decision.site and decision.province and decision.lso_sector):
        return False
    return decision.eliminatory_clause or (len(decision.pillar_notes) == len(PILLARS) and decision.total_note is not None)


@transaction.atomic
def notify_project(auth: AuthContext, decision_id, notified_on: date | None) -> Decision:
    """Secretariat du Comite : date de notification du projet de decision ; ouvre la contradiction de 30 jours."""
    _committee(auth)
    decision = _decision(decision_id)
    if decision.stage != LsoStage.DRAFT:
        raise ConflictError("Seul un dossier à l'état brouillon peut être notifié.")
    if not _complete(decision):
        raise ConflictError("Dossier incomplet : site, province, secteur et notes (ou clause éliminatoire) sont requis.")
    notified_on = notified_on or _today()
    if notified_on > _today():
        raise ValidationError("La date de notification ne peut pas être dans le futur.")
    before = _snapshot(decision)
    decision.project_notified_on, decision.stage = notified_on, LsoStage.NOTIFIED
    decision.save(update_fields=["project_notified_on", "stage"])
    _audit(auth, "project_notified", decision, before)
    enqueue_notification(
        user_id=decision.entity.owner_id,
        type=NotificationType.LSO_DECISION,
        channel=NotificationChannel.EMAIL,
        title="Projet de décision LSO notifié",
        body=(
            f"Le projet de décision LSO du site {decision.site} vous est notifié. Vous disposez de {CONTRADICTION_DAYS} jours, "
            f"jusqu'au {contradiction_ends_on(decision):%d/%m/%Y}, pour présenter vos observations depuis votre tableau de bord."
        ),
        metadata={"decisionId": str(decision.id)},
    )
    return decision


@transaction.atomic
def add_observation(auth: AuthContext, decision_id, body: str) -> DecisionObservation:
    decision = _decision(decision_id)
    is_owner = str(decision.entity.owner_id) == str(auth.user_id)
    if not is_owner and not auth.has("arbitrage:lso-committee"):
        raise NotFoundError("Décision introuvable.")
    if decision.stage != LsoStage.NOTIFIED:
        raise ConflictError("Les observations se déposent pendant la contradiction, après notification du projet.")
    if is_owner and _today() >= contradiction_ends_on(decision):
        raise ConflictError("Le délai de contradiction de 30 jours est écoulé.")
    observation = DecisionObservation.objects.create(decision=decision, author_id=auth.user_id, body=body.strip())
    write_audit_log(user_id=auth.user_id, action="arbitrage.lso_observation_added", resource_type="Decision", resource_id=decision.id)
    return observation


@transaction.atomic
def record_committee_decision(auth: AuthContext, decision_id, decided_on: date, reasons: str) -> Decision:
    _committee(auth)
    decision = _decision(decision_id)
    if decision.stage != LsoStage.NOTIFIED:
        raise ConflictError("Le projet de décision doit d'abord être notifié.")
    ends = contradiction_ends_on(decision)
    if _today() < ends or decided_on < ends:
        raise ConflictError("Délai de contradiction non écoulé")
    if decided_on > _today():
        raise ValidationError("La date de décision ne peut pas être dans le futur.")
    before = _snapshot(decision)
    decision.committee_decided_on, decision.committee_reasons, decision.stage = decided_on, reasons.strip(), LsoStage.DECIDED
    decision.committee_validated_by, decision.committee_validated_at = None, None
    decision.save(update_fields=["committee_decided_on", "committee_reasons", "stage", "committee_validated_by", "committee_validated_at"])
    _audit(auth, "committee_decision_recorded", decision, before)
    return decision


@transaction.atomic
def validate_committee_decision(auth: AuthContext, decision_id) -> Decision:
    """President du Comite : valide la decision (et, pour les classes A et B, en demande la publication)."""
    _committee(auth)
    decision = _decision(decision_id)
    if decision.stage != LsoStage.DECIDED:
        raise ConflictError("Aucune décision motivée à valider.")
    if decision.committee_validated_at:
        raise ConflictError("Décision déjà validée.")
    before = _snapshot(decision)
    decision.committee_validated_by_id, decision.committee_validated_at = auth.user_id, _now()
    decision.save(update_fields=["committee_validated_by", "committee_validated_at"])
    old = decision.supersedes
    if old and decision.classification not in ATTESTED and old.attestation_number and old.attestation_status not in (
        AttestationStatus.WITHDRAWN,
        AttestationStatus.REPLACED,
    ):
        _withdraw(old, REASON_CLAUSE if decision.eliminatory_clause else REASON_REEVALUATION, auth)
    _audit(auth, "committee_decision_validated", decision, before)
    enqueue_notification(
        user_id=decision.entity.owner_id,
        type=NotificationType.LSO_DECISION,
        channel=NotificationChannel.EMAIL,
        title=f"Décision LSO du site {decision.site} : {decision_label(decision.classification)}",
        body=(
            f"Le Comité d'évaluation LSO du Programme a rendu sa décision motivée : classe {decision.classification} "
            f"({DEGREES[decision.classification]}). Le détail des notes, les motifs et, le cas échéant, le plan d'action "
            "sont consultables dans votre tableau de bord."
        ),
        metadata={"decisionId": str(decision.id)},
    )
    return decision


@transaction.atomic
def step_back(auth: AuthContext, decision_id, reason: str) -> Decision:
    """Retour en arriere (journalise) : decision rendue -> projet notifie -> brouillon. Jamais apres publication."""
    _committee(auth)
    decision = _decision(decision_id)
    before = _snapshot(decision)
    if decision.stage == LsoStage.DECIDED:
        decision.stage = LsoStage.NOTIFIED
        decision.committee_decided_on, decision.committee_reasons = None, ""
        decision.committee_validated_by, decision.committee_validated_at = None, None
    elif decision.stage == LsoStage.NOTIFIED:
        decision.stage, decision.project_notified_on = LsoStage.DRAFT, None
    else:
        raise ConflictError("Aucun retour en arrière possible à cet état.")
    decision.save()
    write_audit_log(
        user_id=auth.user_id, action="arbitrage.lso_stage_back", resource_type="Decision", resource_id=decision.id,
        before={**before, "reason": reason}, after=_snapshot(decision),
    )
    return decision


# --- Publication et vie de l'attestation (Coordination Generale) ---------------------------------------------------------


def _coordination(auth: AuthContext) -> None:
    if not auth.has("arbitrage:index-publish"):
        raise ForbiddenError("Action réservée à la Coordination Générale.")


def publication_blockers(decision: Decision, check_index: bool = True) -> list[str]:
    """Motifs de refus de publication (section 5.2), dans l'ordre ; liste vide si la decision est publiable."""
    if decision.stage == LsoStage.PUBLISHED or decision.attestation_number:
        return ["Décision déjà publiée."]
    if decision.eliminatory_clause or decision.classification not in ATTESTED:
        return ["Les décisions des classes C et D (LSO non attestée) ne sont jamais publiées."]
    blockers = []
    if check_index and not index_published():
        blockers.append("L'index public n'est pas ouvert.")
    if not decision.project_notified_on:
        blockers.append("Date de notification du projet de décision non enregistrée.")
    elif _today() < contradiction_ends_on(decision):
        blockers.append("Délai de contradiction non écoulé")
    if decision.stage != LsoStage.DECIDED or not decision.committee_validated_at:
        blockers.append("Décision motivée du Comité non enregistrée ou non validée.")
    if len(decision.pillar_notes) != len(PILLARS) or decision.total_note is None or sum(decision.pillar_notes) != decision.total_note:
        blockers.append("La somme des notes des piliers diffère de la note totale.")
    if not (decision.site and decision.province and decision.lso_sector):
        blockers.append("Site, province ou secteur non renseigné.")
    return blockers


def _next_number(year: int) -> str:
    counter, _ = AttestationCounter.objects.select_for_update().get_or_create(year=year)
    counter.last += 1
    counter.save(update_fields=["last"])
    return f"GCL-LSO-{year}-{counter.last:05d}"


def _history(decision: Decision, kind: str, summary: str, auth: AuthContext | None, reason: str = "", before=None, after=None):
    DecisionHistory.objects.create(
        decision=decision, kind=kind, summary=summary, reason=reason, before=before or {}, after=after or {},
        actor_id=auth.user_id if auth else None,
    )


@transaction.atomic
def publish(auth: AuthContext, decision_id) -> Decision:
    _coordination(auth)
    decision = _decision(decision_id)
    blockers = publication_blockers(decision)
    if blockers:
        raise ConflictError(blockers[0])
    before = _snapshot(decision)
    now = _now()
    decision.attestation_number = _next_number(decision.committee_decided_on.year)
    decision.published_at, decision.published_by_id = now, auth.user_id
    decision.valid_until = _add_years(decision.committee_decided_on, VALIDITY_YEARS)
    decision.attestation_status, decision.stage = AttestationStatus.IN_FORCE, LsoStage.PUBLISHED
    if decision.valid_until <= _today():
        decision.attestation_status = AttestationStatus.EXPIRED
    decision.save()
    _history(decision, HistoryKind.PUBLICATION, "Inscription à l'index public.", auth)
    old = decision.supersedes
    if old and old.attestation_number and old.attestation_status not in (AttestationStatus.WITHDRAWN, AttestationStatus.REPLACED):
        old_before = _snapshot(old)
        old.attestation_status = AttestationStatus.REPLACED
        old.save(update_fields=["attestation_status"])
        _history(old, HistoryKind.REPLACEMENT, f"Décision remplacée par la décision {decision.attestation_number}.", auth)
        _audit(auth, "attestation_replaced", old, old_before)
    _audit(auth, "decision_published", decision, before)
    return decision


def _withdraw(decision: Decision, reason: str, auth: AuthContext | None) -> None:
    before = _snapshot(decision)
    decision.attestation_status, decision.withdrawn_at, decision.withdrawal_reason = AttestationStatus.WITHDRAWN, _now(), reason
    decision.save(update_fields=["attestation_status", "withdrawn_at", "withdrawal_reason"])
    _history(decision, HistoryKind.WITHDRAWAL, "Attestation retirée.", auth, reason=reason)
    _audit(auth, "attestation_withdrawn", decision, before)


def _published(decision_id) -> Decision:
    decision = _decision(decision_id)
    if not decision.attestation_number:
        raise ConflictError("Aucune attestation publiée pour cette décision.")
    return decision


@transaction.atomic
def withdraw(auth: AuthContext, decision_id, reason: str) -> Decision:
    _coordination(auth)
    decision = _published(decision_id)
    if decision.attestation_status in (AttestationStatus.WITHDRAWN, AttestationStatus.REPLACED):
        raise ConflictError("Attestation déjà retirée ou remplacée.")
    _withdraw(decision, reason.strip(), auth)
    return decision


CORRECTABLE = ("site", "province", "lso_sector", "gcl_group_link")


@transaction.atomic
def correct(auth: AuthContext, decision_id, changes: dict, reason: str) -> Decision:
    """Correction d'une erreur apres publication : la valeur corrigee remplace l'ancienne, une ligne datee est ajoutee."""
    _coordination(auth)
    decision = _published(decision_id)
    changes = {k: v for k, v in changes.items() if k in CORRECTABLE and getattr(decision, k) != v}
    if not changes:
        raise ValidationError("Aucune valeur à corriger.")
    before = {k: getattr(decision, k) for k in changes}
    for key, value in changes.items():
        setattr(decision, key, value)
    decision.save(update_fields=list(changes))
    _history(decision, HistoryKind.CORRECTION, "Correction d'une erreur.", auth, reason=reason.strip(), before=before, after=changes)
    _audit(auth, "attestation_corrected", decision, before)
    return decision


@transaction.atomic
def start_reevaluation(auth: AuthContext, decision_id, reason: str) -> Decision:
    if not (auth.has("arbitrage:index-publish") or auth.has("arbitrage:lso-committee")):
        raise ForbiddenError()
    decision = _published(decision_id)
    if decision.attestation_status != AttestationStatus.IN_FORCE:
        raise ConflictError("Seule une attestation en vigueur peut être réévaluée.")
    before = _snapshot(decision)
    decision.attestation_status = AttestationStatus.UNDER_REVIEW
    decision.save(update_fields=["attestation_status"])
    _history(decision, HistoryKind.REEVALUATION, "Réévaluation engagée.", auth, reason=reason.strip())
    _audit(auth, "reevaluation_started", decision, before)
    return decision


def expire_attestations(today: date | None = None) -> int:
    """A la date de fin de validite, le statut passe a « expirée » (tache quotidienne, rattrapee aussi a la lecture)."""
    today = today or _today()
    count = 0
    for decision in Decision.objects.filter(
        attestation_status__in=(AttestationStatus.IN_FORCE, AttestationStatus.UNDER_REVIEW), valid_until__lte=today
    ):
        with transaction.atomic():
            updated = Decision.objects.filter(id=decision.id, attestation_status=decision.attestation_status).update(
                attestation_status=AttestationStatus.EXPIRED
            )
            if updated:
                _history(decision, HistoryKind.EXPIRY, f"Attestation expirée le {decision.valid_until:%d/%m/%Y}.", None)
                count += 1
    return count


# --- Lecture publique -----------------------------------------------------------------------------------------------------


def public_decisions():
    """Seules les attestations publiees A et B, sans clause eliminatoire (defense en profondeur)."""
    return Decision.objects.select_related("entity").filter(
        stage=LsoStage.PUBLISHED, attestation_number__isnull=False, classification__in=sorted(ATTESTED), eliminatory_clause=False
    )


CURRENT_STATUSES = (AttestationStatus.IN_FORCE, AttestationStatus.UNDER_REVIEW)
SORTS = {
    "date": ("-committee_decided_on", "-published_at"),
    "entreprise": ("entity__name", "site"),
    "classe": ("classification", "-committee_decided_on"),
}


def filtered_index(params: dict, queryset=None, by_status: bool = True):
    qs = queryset if queryset is not None else public_decisions()
    q = (params.get("q") or "").strip()
    if q:
        qs = qs.filter(Q(entity__name__icontains=q) | Q(site__icontains=q) | Q(attestation_number__icontains=q))
    if params.get("province"):
        qs = qs.filter(province=params["province"])
    if params.get("secteur"):
        qs = qs.filter(lso_sector=params["secteur"])
    if params.get("classe") in ATTESTED:
        qs = qs.filter(classification=params["classe"])
    if not by_status:
        pass
    elif params.get("statut"):
        qs = qs.filter(attestation_status=params["statut"])
    elif not params.get("historique"):
        qs = qs.filter(attestation_status__in=CURRENT_STATUSES)
    return qs.order_by(*SORTS.get(params.get("tri") or "date", SORTS["date"]))


def public_index(params: dict) -> dict:
    published = index_published()
    base = {"published": published, "openingAt": INDEX_OPENING_AT.isoformat(), "pageSize": PAGE_SIZE}
    if not published:
        return {**base, "items": [], "total": 0, "page": 1}
    expire_attestations()
    qs = filtered_index(params)
    total = qs.count()
    page = max(1, min(int(params.get("page") or 1), max(1, -(-total // PAGE_SIZE))))
    items = list(qs[(page - 1) * PAGE_SIZE: page * PAGE_SIZE])
    return {**base, "items": items, "total": total, "page": page}


def get_attestation(number: str) -> Decision:
    """Numero inconnu, non publie, classe C ou D, ou index ferme : meme reponse (jamais d'indice sur un dossier)."""
    number = (number or "").strip().upper()
    if not NUMBER_PATTERN.match(number) or not index_published():
        raise NotFoundError(NOT_FOUND_MESSAGE)
    expire_attestations()
    decision = public_decisions().filter(attestation_number=number).first()
    if not decision:
        raise NotFoundError(NOT_FOUND_MESSAGE)
    return decision


def preview(auth: AuthContext, params: dict) -> dict:
    """Apercu interne pendant la repetition : ce que l'index montrerait, sans rien publier ni numeroter."""
    if not (auth.has("arbitrage:index-activate") or auth.has("arbitrage:lso-committee")):
        raise ForbiddenError()
    if not (rehearsal_active() or index_published()):
        raise ConflictError("Aucune répétition en cours.")
    candidate_ids = [
        d.id
        for d in Decision.objects.select_related("entity").filter(stage=LsoStage.DECIDED, classification__in=sorted(ATTESTED))
        if not publication_blockers(d, check_index=False)
    ]
    # Candidats a la publication : sans numero ni statut (attribues seulement a la vraie publication).
    candidates = list(filtered_index(params, Decision.objects.select_related("entity").filter(id__in=candidate_ids), by_status=False))
    items = candidates + list(filtered_index(params)[:200])
    return {"published": index_published(), "rehearsal": rehearsal_active(), "openingAt": INDEX_OPENING_AT.isoformat(), "items": items}


def verification_url(number: str) -> str:
    return f"{settings.APP_URL.rstrip('/')}/lso/verifier/{number}"


def _fmt_date(value) -> str:
    return value.strftime("%d/%m/%Y") if value else ""


def _fmt_datetime(value) -> str:
    return timezone.localtime(value, KINSHASA).strftime("%d/%m/%Y %H:%M") if value else ""


def export_csv(params: dict) -> tuple[bytes, str]:
    if not index_published():
        raise ConflictError("L'index public n'est pas encore ouvert.")
    expire_attestations()
    out = io.StringIO()
    writer = csv.writer(out, delimiter=";")
    writer.writerow(
        ["Numéro d'attestation", "Entreprise", "Site", "Province", "Secteur", "Classe", "Degré", "Décision", "Note totale"]
        + [f"Pilier {i + 1} : {label}" for i, (_, label) in enumerate(PILLARS)]
        + ["Date de décision", "Date de publication (heure de Kinshasa)", "Fin de validité", "Statut", "Mention", "Page de vérification"]
    )
    for d in filtered_index(params):
        writer.writerow(
            [
                d.attestation_number, d.entity.name, d.site, d.province, LsoSector(d.lso_sector).label if d.lso_sector else "",
                d.classification, DEGREES[d.classification], decision_label(d.classification), d.total_note,
                *d.pillar_notes, _fmt_date(d.committee_decided_on), _fmt_datetime(d.published_at), _fmt_date(d.valid_until),
                AttestationStatus(d.attestation_status).label, GCL_GROUP_MENTION if d.gcl_group_link else "",
                verification_url(d.attestation_number),
            ]
        )
    stamp = timezone.localtime(_now(), KINSHASA).strftime("%Y-%m-%d-%Hh%M")
    return ("﻿" + out.getvalue()).encode("utf-8"), f"index-lso-{stamp}.csv"


def public_json(d: Decision, with_history: bool = False) -> dict:
    replaced_by = None
    if d.attestation_status == AttestationStatus.REPLACED:
        newer = d.superseded_by.filter(attestation_number__isnull=False).order_by("-published_at").first()
        replaced_by = newer.attestation_number if newer else None
    data = {
        "attestationNumber": d.attestation_number,
        "entityName": d.entity.name,
        "site": d.site,
        "province": d.province,
        "sector": d.lso_sector,
        "sectorLabel": LsoSector(d.lso_sector).label if d.lso_sector else "",
        "classification": d.classification,
        "degree": DEGREES.get(d.classification, ""),
        "decision": decision_label(d.classification),
        "totalNote": d.total_note,
        "pillars": [{"code": code, "label": label, "note": note} for (code, label), note in zip(PILLARS, d.pillar_notes, strict=False)],
        "decisionDate": d.committee_decided_on.isoformat() if d.committee_decided_on else None,
        "publishedAt": d.published_at.isoformat() if d.published_at else None,
        "validUntil": d.valid_until.isoformat() if d.valid_until else None,
        "status": d.attestation_status or None,
        "statusLabel": AttestationStatus(d.attestation_status).label if d.attestation_status else "",
        "withdrawnAt": d.withdrawn_at.isoformat() if d.withdrawn_at else None,
        "withdrawalReason": d.withdrawal_reason,
        "replacedBy": replaced_by,
        "gclGroupMention": GCL_GROUP_MENTION if d.gcl_group_link else None,
    }
    if with_history:
        data["history"] = [
            {"date": h.created_at.isoformat(), "kind": h.kind, "label": HistoryKind(h.kind).label, "summary": h.summary, "reason": h.reason}
            for h in d.history.all()
        ]
    return data
