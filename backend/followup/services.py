"""
Suivi des boursiers et versements par livrable : regles metier.

Parcours : la candidature retenue (VALIDATED) donne lieu a un dossier EN_PREPARATION (convention,
bourse, plan de livrables). La convention ne peut etre marquee signee que si la somme des tranches
egale le montant de la bourse. Le boursier depose ses livrables.

Paiement des tranches (dossier v3.1, Partie C section 1 et Partie E) : une tranche ne devient payable
que lorsque le livrable est depose ET valide par le directeur de memoire (avis « valider » sur la
derniere version, grille comprise) et, si la convention le prevoit (`tutor_validation_required`), par
le tuteur industriel. Le responsable du suivi verifie alors la conformite et valide la tranche : la
demande de paiement est creee aussitot dans le circuit de la depense (followup.finance_bridge), qui
suit la validation financiere et le paiement via le logiciel comptable ; le versement est enregistre
a reception du signal `payment_executed`. Le responsable du suivi ne modifie jamais le montant prevu
(pas de `followup:manage`) et ne paie pas (aucune route d'enregistrement de versement) ; personne ne
valide un element qu'il a depose ou deja valide. Tout refus est motive et notifie a l'etudiant et a
son directeur de memoire avec les corrections attendues. Un dossier suspendu ou abandonne bloque
toute nouvelle validation.

Chaque ecriture verifie la relation de l'appelant avec le dossier (followup.access) et laisse une
trace dans le journal d'audit chaine ; transitions, avenants et ajustements ont aussi leur ligne
d'historique (`FollowUpEvent`, en ajout seul).
"""

import datetime
import logging
import re
from decimal import Decimal, InvalidOperation

from django.db import IntegrityError, transaction
from django.db.models import Q, Sum
from django.utils import timezone

from accounts.models import User, UserRoleAssignment
from applications.models import Application, EndorsementKind, EndorsementStatus
from applications.services import parse_uuid
from core.audit import write_audit_log
from core.enums import ApplicationStatus, NotificationChannel, NotificationType
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext, assert_permission
from core.serialization import to_json_value
from documents import official
from documents.models import Document, OfficialDocumentKind
from followup import access, finance_bridge, outcomes, rules
from followup.models import (
    DecisionOutcome,
    Deliverable,
    DeliverableDecision,
    DeliverableOpinion,
    DeliverableStatus,
    DeliverableType,
    DeliverableVersion,
    EvaluationGrid,
    FollowUp,
    FollowUpEvent,
    FollowUpStatus,
    FunderKind,
    Payment,
    PaymentKind,
)
from notifications.services import enqueue_external_email, enqueue_notification

logger = logging.getLogger("followup")

S = FollowUpStatus
D = DeliverableStatus

# Dossiers ouverts aux depots, aux avis et aux decisions.
ACTIVE = (S.CONVENTION_SIGNEE, S.EN_COURS)
# Dossiers dont la bourse est engagee (indicateurs).
COMMITTED = (S.CONVENTION_SIGNEE, S.EN_COURS, S.SUSPENDU, S.TERMINE)
# Dossiers dans lesquels une tranche validee peut etre versee.
PAYABLE = (S.CONVENTION_SIGNEE, S.EN_COURS, S.TERMINE)

TRANSITIONS = {
    S.EN_PREPARATION: {S.CONVENTION_SIGNEE, S.ABANDONNE},
    S.CONVENTION_SIGNEE: {S.EN_COURS, S.SUSPENDU, S.ABANDONNE},
    S.EN_COURS: {S.SUSPENDU, S.TERMINE, S.ABANDONNE},
    S.SUSPENDU: {S.EN_COURS, S.ABANDONNE},
}
# Transitions qui exigent un motif (le retour en cours apres une suspension aussi).
REASON_REQUIRED = {S.SUSPENDU, S.ABANDONNE}

DEPOSITABLE = (D.A_VENIR, D.A_CORRIGER, D.DEPOSE)
REVIEWABLE = (D.DEPOSE, D.EN_EVALUATION)
LATE_STATUSES = (D.A_VENIR, D.A_CORRIGER)

# Statuts d'une tranche (dossier v3.1) : en attente, livrable depose, valide, paye, refuse.
TRANCHE_EN_ATTENTE, TRANCHE_DEPOSE, TRANCHE_VALIDE, TRANCHE_PAYE, TRANCHE_REFUSE = "EN_ATTENTE", "LIVRABLE_DEPOSE", "VALIDE", "PAYE", "REFUSE"
TRANCHE_LABELS = {
    TRANCHE_EN_ATTENTE: "En attente",
    TRANCHE_DEPOSE: "Livrable déposé",
    TRANCHE_VALIDE: "Validé",
    TRANCHE_PAYE: "Payé",
    TRANCHE_REFUSE: "Refusé",
}
TRANCHE_STATES = list(TRANCHE_LABELS)

CENT = Decimal("0.01")
MIN_REASON = 5


# --- Outils -----------------------------------------------------------------------------------------------


def today() -> datetime.date:
    return timezone.localdate()


def _decimal(value, field: str) -> Decimal:
    try:
        amount = Decimal(str(value)).quantize(CENT)
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise ValidationError(f"Montant invalide ({field}).") from exc
    if amount < 0:
        raise ValidationError(f"Le montant ne peut pas être négatif ({field}).")
    return amount


def _reason(value: str | None, message: str) -> str:
    text = (value or "").strip()
    if len(text) < MIN_REASON:
        raise ValidationError(message)
    return text


def _money(amount: Decimal, currency: str) -> str:
    whole = f"{amount:,.2f}".replace(",", " ").replace(".", ",")
    return f"{whole} {currency}"


def _date_fr(day: datetime.date | None) -> str:
    return day.strftime("%d/%m/%Y") if day else "-"


def _event(follow_up: FollowUp, kind: str, actor_id, *, reason: str = "", from_status: str = "", to_status: str = "", payload=None):
    return FollowUpEvent.objects.create(
        follow_up=follow_up,
        kind=kind,
        actor_id=actor_id,
        reason=reason,
        from_status=from_status,
        to_status=to_status,
        payload=payload or {},
    )


def _audit(auth_or_id, action: str, resource_type: str, resource_id, before=None, after=None) -> None:
    user_id = auth_or_id.user_id if isinstance(auth_or_id, AuthContext) else auth_or_id
    write_audit_log(user_id=user_id, action=action, resource_type=resource_type, resource_id=resource_id, before=before, after=after)


def active_grid() -> EvaluationGrid:
    grid = EvaluationGrid.objects.filter(is_active=True).order_by("-version").first()
    if grid is None:
        raise ConflictError("Aucune grille d'évaluation active : publiez-en une avant d'ouvrir un dossier.")
    return grid


def paid_amount(deliverable: Deliverable) -> Decimal:
    total = deliverable.payments.aggregate(total=Sum("amount"))["total"]
    return Decimal(total or 0)


def tranche_state(deliverable: Deliverable, follow_up: FollowUp, paid: Decimal | None = None) -> str:
    paid = paid_amount(deliverable) if paid is None else paid
    if deliverable.tranche_amount > 0 and paid >= deliverable.tranche_amount:
        return TRANCHE_PAYE
    if deliverable.status == D.VALIDE:
        return TRANCHE_VALIDE
    if deliverable.status in (D.A_CORRIGER, D.REJETE):
        return TRANCHE_REFUSE
    if deliverable.status in REVIEWABLE:
        return TRANCHE_DEPOSE
    return TRANCHE_EN_ATTENTE


def supervision_status(follow_up: FollowUp, deliverable: Deliverable, version: DeliverableVersion | None = None, opinions=None) -> dict:
    """
    Validations du directeur de memoire et, si la convention le prevoit, du tuteur industriel sur la
    derniere version deposee. `complete` : la tranche est payable (le responsable du suivi peut valider).
    """
    if version is None:
        versions = list(deliverable.versions.all())  # prechargees par les listes
        version = max(versions, key=lambda v: v.number) if versions else None
    if version is None:
        given = {}
    else:
        rows = opinions if opinions is not None else list(deliverable.opinions.all())
        given = {o.role: o.recommendation for o in rows if o.version_id == version.id}
    director = given.get("ENCADREUR")
    tutor = given.get("TUTEUR")
    required = bool(follow_up.tutor_validation_required)
    complete = (
        version is not None
        and deliverable.status in REVIEWABLE
        and bool(follow_up.supervisor_id)
        and director == "VALIDER"
        and (not required or tutor == "VALIDER")
    )
    return {
        "director": director,
        "tutor": tutor,
        "tutor_required": required,
        "has_director": bool(follow_up.supervisor_id),
        "complete": complete,
    }


def is_late(deliverable: Deliverable, follow_up: FollowUp, day: datetime.date | None = None) -> bool:
    day = day or today()
    return follow_up.status in ACTIVE and deliverable.status in LATE_STATUSES and deliverable.due_date < day


# --- Notifications -------------------------------------------------------------------------------------------


def _notify(user_ids, type_: str, title: str, body: str, metadata: dict | None = None) -> None:
    for user_id in dict.fromkeys(u for u in user_ids if u):
        enqueue_notification(user_id=user_id, type=type_, channel=NotificationChannel.EMAIL, title=title, body=body, metadata=metadata or {})


def manager_ids(follow_up: FollowUp) -> list:
    """Gestionnaire du dossier (l'administrateur qui l'a ouvert), a defaut tous les administrateurs actifs."""
    if follow_up.created_by_id:
        return [follow_up.created_by_id]
    return list(UserRoleAssignment.objects.filter(role="ADMIN", user__status="ACTIVE").values_list("user_id", flat=True))


def center_member_ids(follow_up: FollowUp) -> list:
    if not follow_up.research_center_id:
        return []
    from research.models import ResearchCenterMember

    return list(ResearchCenterMember.objects.filter(center_id=follow_up.research_center_id).values_list("user_id", flat=True))


def funder_side_ids(follow_up: FollowUp) -> list:
    """Tuteur industriel designe (compte), a defaut l'entreprise qui finance."""
    if follow_up.tutor_id:
        return [follow_up.tutor_id]
    if follow_up.funder_kind == FunderKind.COMPANY and follow_up.funder_company_id:
        return [follow_up.funder_company.user_id]
    return []


def _notify_external_tutor(follow_up: FollowUp, title: str, body: str) -> None:
    if follow_up.tutor_id or not follow_up.tutor_email:
        return
    enqueue_external_email(email=follow_up.tutor_email, title=title, body=body)


def _meta(follow_up: FollowUp, deliverable: Deliverable | None = None) -> dict:
    data = {"kind": "FOLLOWUP", "followUpId": str(follow_up.id)}
    if deliverable is not None:
        data["deliverableId"] = str(deliverable.id)
    return data


# --- Candidatures eligibles et ouverture du dossier --------------------------------------------------------


def eligible_applications() -> list[Application]:
    return list(
        Application.objects.filter(status=ApplicationStatus.VALIDATED, follow_up__isnull=True)
        .select_related("user", "guichet", "problem__company")
        .order_by("-decided_at", "-created_at")
    )


def _accepted(application: Application, kind: str):
    return (
        application.endorsements.filter(kind=kind, status=EndorsementStatus.ACCEPTED)
        .select_related("user", "research_center")
        .order_by("-decided_at")
        .first()
    )


def _resolve_tutor(email: str):
    """Un tuteur qui a un compte entreprise (COMPANY ou PRINCIPAL) y est rattache ; sinon il est prevenu par e-mail."""
    email = (email or "").strip().lower()
    if not email:
        return None
    user = User.objects.filter(email=email).first()
    if user and user.roles.filter(role__in=["COMPANY", "PRINCIPAL"]).exists():
        return user
    return None


def _resolve_officer(officer_id) -> User | None:
    """Responsable du suivi attitre : compte actif titulaire du role FOLLOWUP_OFFICER."""
    if not officer_id:
        return None
    pk = parse_uuid(officer_id)
    user = User.objects.filter(id=pk, status="ACTIVE", roles__role="FOLLOWUP_OFFICER").first() if pk else None
    if user is None:
        raise ValidationError("Responsable du suivi introuvable (compte actif avec le rôle de responsable du suivi du Mémoire-projet).")
    return user


def _usable_document(auth: AuthContext, document_id, *, owner_id=None) -> Document:
    pk = parse_uuid(document_id)
    document = Document.objects.filter(id=pk).first() if pk else None
    if document is None or str(document.owner_id) != str(owner_id or auth.user_id):
        raise NotFoundError("Document introuvable.")
    if not document.is_usable:
        raise ConflictError("Ce fichier est en cours d'analyse antivirale ou a été bloqué ; réessayez dans quelques instants.")
    return document


def _plan_from_rules(follow_up: FollowUp) -> None:
    plan = rules.default_plan()
    start = follow_up.start_date or today()
    amounts = rules.split_amount(follow_up.total_amount, [p.share for p in plan])
    for index, (item, amount) in enumerate(zip(plan, amounts, strict=True), start=1):
        Deliverable.objects.create(
            follow_up=follow_up,
            order=index,
            type=item.type,
            title=item.title,
            expected_content=item.expected_content,
            due_date=rules.add_months(start, item.month),
            tranche_amount=amount,
        )


def create_follow_up(auth: AuthContext, data: dict) -> FollowUp:
    assert_permission(auth, "followup:manage")
    pk = parse_uuid(data.get("application_id"))
    with transaction.atomic():
        application = (
            Application.objects.select_for_update(of=("self",)).select_related("user", "guichet", "problem__company").filter(id=pk).first()
            if pk
            else None
        )
        if application is None:
            raise NotFoundError("Candidature introuvable.")
        if application.status != ApplicationStatus.VALIDATED:
            raise ConflictError("Seule une candidature retenue (validée) peut donner lieu à un dossier de suivi.")
        if FollowUp.objects.filter(application=application).exists():
            raise ConflictError("Cette candidature a déjà un dossier de suivi.")
        supervisor = _accepted(application, EndorsementKind.SUPERVISOR)
        center = _accepted(application, EndorsementKind.RESEARCH_CENTER)
        problem = application.problem
        company = problem.company if problem else None
        funder_kind = data.get("funder_kind") or (FunderKind.COMPANY if company else FunderKind.PROGRAMME)
        if funder_kind == FunderKind.COMPANY and company is None:
            raise ValidationError("Un projet financé par une entreprise doit répondre au verrou de cette entreprise.")
        start = data.get("start_date") or today()
        total = _decimal(data.get("total_amount") or 0, "montant de la bourse")
        tutor_email = (data.get("tutor_email") or "").strip().lower()
        tutor_required = data.get("tutor_validation_required")
        if tutor_required is None:
            tutor_required = funder_kind == FunderKind.COMPANY
        follow_up = FollowUp.objects.create(
            application=application,
            scholar=application.user,
            guichet=application.guichet,
            problem=problem,
            project_title=(data.get("project_title") or (problem.title if problem else f"Mémoire-projet : {application.guichet.name}"))[:300],
            technical_objective=data.get("technical_objective") or "",
            funder_kind=funder_kind,
            funder_company=company if funder_kind == FunderKind.COMPANY else None,
            supervisor=supervisor.user if supervisor else None,
            research_center=center.research_center if center else None,
            tutor=_resolve_tutor(tutor_email),
            tutor_name=(data.get("tutor_name") or "").strip()[:200],
            tutor_email=tutor_email[:255],
            start_date=start,
            planned_end_date=data.get("planned_end_date") or rules.add_months(start, rules.DEFAULT_DURATION_MONTHS),
            total_amount=total,
            currency=data.get("currency") or "USD",
            grid=active_grid(),
            tutor_validation_required=bool(tutor_required),
            promotion=(data.get("promotion") or str(start.year)).strip()[:20],
            officer=_resolve_officer(data.get("officer_id")),
            created_by_id=auth.user_id,
        )
        _plan_from_rules(follow_up)
        _event(follow_up, "CREATED", auth.user_id, to_status=S.EN_PREPARATION, payload={"applicationId": str(application.id)})
        _audit(
            auth,
            "followup.created",
            "FollowUp",
            follow_up.id,
            after={"applicationId": str(application.id), "scholarId": str(application.user_id), "funderKind": funder_kind},
        )
    return follow_up


# --- Fiche du dossier ---------------------------------------------------------------------------------------

HEADER_FIELDS = (
    "project_title",
    "technical_objective",
    "start_date",
    "planned_end_date",
    "amounts_visible_to_supervision",
    "tutor_name",
    "tutor_email",
    "promotion",
)
# Champs figes par la signature de la convention (montant, devise et financeur : par avenant au plan).
SIGNATURE_LOCKED = (
    "total_amount",
    "currency",
    "funder_kind",
    "convention_reference",
    "convention_document_id",
    "convention_signed_at",
    # La convention tripartite dit si le tuteur industriel valide les livrables payants.
    "tutor_validation_required",
)


def _jsonable(value):
    if isinstance(value, Decimal | datetime.date):
        return str(value)
    return value


def update_follow_up(auth: AuthContext, follow_up_id, data: dict) -> FollowUp:
    assert_permission(auth, "followup:manage")
    with transaction.atomic():
        follow_up, _ = access.get_for(auth, follow_up_id, lock=True)
        if follow_up.status in (S.TERMINE, S.ABANDONNE):
            raise ConflictError("Ce dossier est clos : il ne peut plus être modifié.")
        signed = follow_up.status != S.EN_PREPARATION
        locked = [f for f in SIGNATURE_LOCKED if f in data]
        if signed and locked:
            raise ConflictError("La convention est signée : le montant, la devise, le financeur et la convention ne changent que par avenant.")
        before, after = {}, {}

        def setf(field: str, value) -> None:
            current = getattr(follow_up, field)
            if current != value:
                before[field], after[field] = _jsonable(current), _jsonable(value)
                setattr(follow_up, field, value)

        for field in HEADER_FIELDS:
            if field in data:
                value = data[field]
                if field in ("tutor_name", "tutor_email", "project_title", "technical_objective", "promotion"):
                    value = (value or "").strip()
                if field == "tutor_email":
                    value = value.lower()
                if field == "project_title" and not value:
                    raise ValidationError("Le titre du projet est obligatoire.")
                setf(field, value)
        if "tutor_email" in data:
            tutor = _resolve_tutor(follow_up.tutor_email)
            if (tutor.id if tutor else None) != follow_up.tutor_id:
                before["tutor_id"], after["tutor_id"] = str(follow_up.tutor_id or ""), str(tutor.id if tutor else "")
                follow_up.tutor = tutor
        if "total_amount" in data:
            setf("total_amount", _decimal(data["total_amount"], "montant de la bourse"))
        if "currency" in data:
            setf("currency", data["currency"])
        if "funder_kind" in data:
            kind = data["funder_kind"]
            if kind == FunderKind.COMPANY and not (follow_up.problem_id and follow_up.problem.company_id):
                raise ValidationError("Un projet financé par une entreprise doit répondre au verrou de cette entreprise.")
            setf("funder_kind", kind)
            company = follow_up.problem.company if kind == FunderKind.COMPANY else None
            if follow_up.funder_company_id != (company.id if company else None):
                follow_up.funder_company = company
        if "tutor_validation_required" in data:
            setf("tutor_validation_required", bool(data["tutor_validation_required"]))
        if "officer_id" in data:
            officer = _resolve_officer(data["officer_id"])
            if (officer.id if officer else None) != follow_up.officer_id:
                before["officer_id"], after["officer_id"] = str(follow_up.officer_id or ""), str(officer.id if officer else "")
                follow_up.officer = officer
        if "convention_reference" in data:
            setf("convention_reference", (data["convention_reference"] or "").strip()[:80])
        if "convention_signed_at" in data:
            setf("convention_signed_at", data["convention_signed_at"])
        if "convention_document_id" in data:
            document = _usable_document(auth, data["convention_document_id"]) if data["convention_document_id"] else None
            if follow_up.convention_document_id != (document.id if document else None):
                before["convention_document_id"] = str(follow_up.convention_document_id or "")
                after["convention_document_id"] = str(document.id if document else "")
                follow_up.convention_document = document
        if follow_up.start_date and follow_up.planned_end_date and follow_up.planned_end_date < follow_up.start_date:
            raise ValidationError("La date de fin prévue précède la date de début.")
        if not after:
            return follow_up
        follow_up.save()
        reason = (data.get("reason") or "").strip()
        if signed:
            _event(follow_up, "UPDATED", auth.user_id, reason=reason, payload={"before": before, "after": after})
        _audit(auth, "followup.updated", "FollowUp", follow_up.id, before=before, after=after)
    return follow_up


# --- Plan de livrables ----------------------------------------------------------------------------------------


def _frozen(deliverable: Deliverable) -> bool:
    """Un livrable valide, rejete, en paiement ou deja paye garde son type et sa tranche (avenant compris)."""
    return deliverable.status in (D.VALIDE, D.REJETE) or bool(deliverable.payment_request_id) or deliverable.payments.exists()


def _plan_snapshot(follow_up: FollowUp) -> dict:
    return {
        "totalAmount": str(follow_up.total_amount),
        "deliverables": [
            {"id": str(d.id), "type": d.type, "title": d.title, "dueDate": d.due_date.isoformat(), "tranche": str(d.tranche_amount)}
            for d in follow_up.deliverables.order_by("order")
        ],
    }


def plan_sum_matches(follow_up: FollowUp) -> bool:
    total = follow_up.deliverables.aggregate(total=Sum("tranche_amount"))["total"] or Decimal("0")
    return Decimal(total) == follow_up.total_amount


def save_plan(auth: AuthContext, follow_up_id, data: dict) -> FollowUp:
    """
    Avant la signature : plan libre (la somme des tranches n'est exigee qu'a la signature).
    Apres : avenant motive, la somme des tranches devant toujours egaler le montant de la bourse.
    """
    assert_permission(auth, "followup:manage")
    with transaction.atomic():
        follow_up, _ = access.get_for(auth, follow_up_id, lock=True)
        if follow_up.status in (S.TERMINE, S.ABANDONNE):
            raise ConflictError("Ce dossier est clos : son plan ne peut plus être modifié.")
        signed = follow_up.status != S.EN_PREPARATION
        reason = (data.get("reason") or "").strip()
        if signed:
            reason = _reason(reason, "Motivez l'avenant au plan de livrables (5 caractères au moins).")
        items = data.get("deliverables") or []
        if not items:
            raise ValidationError("Le plan doit comporter au moins un livrable.")
        before = _plan_snapshot(follow_up)
        existing = {str(d.id): d for d in follow_up.deliverables.all()}
        kept: set[str] = set()
        if "total_amount" in data and data["total_amount"] is not None:
            follow_up.total_amount = _decimal(data["total_amount"], "montant de la bourse")
        for index, item in enumerate(items, start=1):
            amount = _decimal(item.get("tranche_amount") or 0, f"tranche du livrable {index}")
            title = (item.get("title") or "").strip()
            if not title:
                raise ValidationError(f"Le livrable {index} n'a pas d'intitulé.")
            item_id = str(item["id"]) if item.get("id") else None
            if item_id:
                deliverable = existing.get(item_id)
                if deliverable is None:
                    raise NotFoundError("Livrable introuvable dans ce dossier.")
                if _frozen(deliverable) and (deliverable.type != item["type"] or deliverable.tranche_amount != amount):
                    raise ConflictError(f"« {deliverable.title} » est validé, rejeté ou déjà payé : son type et sa tranche ne changent plus.")
                if amount < paid_amount(deliverable):
                    raise ConflictError(f"La tranche de « {deliverable.title} » ne peut pas être inférieure au montant déjà versé.")
                kept.add(item_id)
            else:
                deliverable = Deliverable(follow_up=follow_up)
            deliverable.order = index
            deliverable.type = item["type"]
            deliverable.title = title[:220]
            deliverable.expected_content = (item.get("expected_content") or "").strip()
            if deliverable.due_date != item["due_date"] and deliverable.pk and deliverable.status in (D.VALIDE, D.REJETE):
                raise ConflictError(f"« {deliverable.title} » est clos : son échéance ne change plus.")
            deliverable.due_date = item["due_date"]
            deliverable.tranche_amount = amount
            deliverable.save()
        for item_id, deliverable in existing.items():
            if item_id in kept:
                continue
            if deliverable.versions.exists() or deliverable.payments.exists():
                raise ConflictError(f"« {deliverable.title} » a déjà des dépôts : il ne peut pas être retiré du plan.")
            deliverable.delete()
        if signed and not plan_sum_matches(follow_up):
            raise ConflictError("La somme des tranches doit être égale au montant total de la bourse.")
        follow_up.save()
        after = _plan_snapshot(follow_up)
        if signed:
            _event(follow_up, "PLAN_AMENDMENT", auth.user_id, reason=reason, payload={"before": before, "after": after})
        _audit(auth, "followup.plan_amended" if signed else "followup.plan_saved", "FollowUp", follow_up.id, before=before, after=after)
    return follow_up


# --- Transitions du dossier ------------------------------------------------------------------------------------


def _check_signature(follow_up: FollowUp) -> None:
    missing = []
    if not follow_up.convention_reference:
        missing.append("la référence de la convention")
    if not follow_up.convention_document_id:
        missing.append("la convention signée (PDF)")
    if not follow_up.convention_signed_at:
        missing.append("la date de signature")
    if not follow_up.start_date or not follow_up.planned_end_date:
        missing.append("les dates de début et de fin prévues")
    if follow_up.total_amount <= 0:
        missing.append("le montant de la bourse")
    if not follow_up.deliverables.exists():
        missing.append("le plan de livrables")
    if missing:
        raise ConflictError("Avant de marquer la convention signée, renseignez " + ", ".join(missing) + ".")
    if not plan_sum_matches(follow_up):
        raise ConflictError("La somme des tranches doit être égale au montant total de la bourse avant la signature de la convention.")


STATUS_MESSAGES = {
    S.CONVENTION_SIGNEE: ("Convention signée", "La convention tripartite du projet « {title} » est signée. Le suivi des livrables commence."),
    S.EN_COURS: ("Projet en cours", "Le projet « {title} » est en cours. Retrouvez vos livrables et leurs échéances dans votre espace."),
    S.SUSPENDU: ("Projet suspendu", "Le projet « {title} » est suspendu : {reason}"),
    S.TERMINE: ("Projet terminé", "Le projet « {title} » est terminé. Félicitations !"),
    S.ABANDONNE: ("Projet arrêté", "Le projet « {title} » est arrêté : {reason}"),
}


def _set_status(follow_up: FollowUp, to_status: str, actor_id, reason: str, *, automatic: bool = False) -> None:
    previous = follow_up.status
    follow_up.status = to_status
    follow_up.save(update_fields=["status", "updated_at"])
    _event(follow_up, "STATUS_CHANGED", actor_id, reason=reason, from_status=previous, to_status=to_status, payload={"automatic": automatic})
    _audit(actor_id, "followup.status", "FollowUp", follow_up.id, before={"status": previous}, after={"status": to_status, "reason": reason})
    title, template = STATUS_MESSAGES[to_status]
    body = template.format(title=follow_up.project_title, reason=reason or "-")
    recipients = [follow_up.scholar_id, follow_up.supervisor_id, *funder_side_ids(follow_up)]
    _notify(recipients, NotificationType.FOLLOWUP_STATUS_CHANGED, title, body, _meta(follow_up))
    _notify_external_tutor(follow_up, title, body)


def change_status(auth: AuthContext, follow_up_id, to_status: str, reason: str | None) -> FollowUp:
    assert_permission(auth, "followup:manage")
    with transaction.atomic():
        follow_up, _ = access.get_for(auth, follow_up_id, lock=True)
        allowed = TRANSITIONS.get(follow_up.status, set())
        if to_status not in allowed:
            raise ConflictError(f"Transition impossible : {S(follow_up.status).label} → {S(to_status).label}.")
        text = (reason or "").strip()
        if to_status in REASON_REQUIRED or (follow_up.status == S.SUSPENDU and to_status == S.EN_COURS):
            text = _reason(text, "Motivez ce changement de statut (5 caractères au moins).")
        if to_status == S.CONVENTION_SIGNEE:
            _check_signature(follow_up)
        if to_status == S.TERMINE:
            pending = follow_up.deliverables.exclude(status__in=[D.VALIDE, D.REJETE])
            if pending.exists():
                raise ConflictError("Tous les livrables doivent être validés (ou rejetés) avant de clore le projet.")
        _set_status(follow_up, to_status, auth.user_id, text)
        follow_up_pk = follow_up.id
        if to_status == S.CONVENTION_SIGNEE:
            transaction.on_commit(lambda: official.safely(issue_convention, follow_up_pk))
        if to_status == S.TERMINE:
            transaction.on_commit(lambda: official.safely(issue_completion, follow_up_pk))
    return follow_up


# --- Depot d'une version -------------------------------------------------------------------------------------


def _get_deliverable(deliverable_id, *, lock: bool = False) -> Deliverable:
    pk = parse_uuid(deliverable_id)
    queryset = Deliverable.objects.all()
    if lock:
        queryset = queryset.select_for_update()
    deliverable = queryset.filter(id=pk).first() if pk else None
    if deliverable is None:
        raise NotFoundError("Livrable introuvable.")
    return deliverable


def _deliverable_for(auth: AuthContext, deliverable_id, *, lock: bool = True) -> tuple[Deliverable, FollowUp, set[str]]:
    deliverable = _get_deliverable(deliverable_id, lock=lock)
    try:
        follow_up, rel = access.get_for(auth, deliverable.follow_up_id, lock=lock)
    except NotFoundError as exc:
        raise NotFoundError("Livrable introuvable.") from exc
    return deliverable, follow_up, rel


def latest_version(deliverable: Deliverable) -> DeliverableVersion | None:
    return deliverable.versions.order_by("-number").first()


def deposit(auth: AuthContext, deliverable_id, document_id, note: str = "") -> DeliverableVersion:
    assert_permission(auth, "followup:deposit-own")
    with transaction.atomic():
        deliverable, follow_up, rel = _deliverable_for(auth, deliverable_id)
        if access.SCHOLAR not in rel:
            raise NotFoundError("Livrable introuvable.")
        if follow_up.status not in ACTIVE:
            raise ConflictError("Le dossier n'accepte pas de dépôt dans son état actuel (suspendu ou clos).")
        if deliverable.status not in DEPOSITABLE:
            raise ConflictError("Ce livrable est en cours d'évaluation ou déjà décidé : aucun nouveau dépôt n'est possible.")
        document = _usable_document(auth, document_id, owner_id=follow_up.scholar_id)
        if DeliverableVersion.objects.filter(document=document).exists():
            raise ConflictError("Ce fichier a déjà été déposé.")
        number = deliverable.versions.count() + 1
        version = DeliverableVersion.objects.create(
            deliverable=deliverable, number=number, document=document, note=(note or "").strip()[:3000], deposited_by_id=auth.user_id
        )
        deliverable.status = D.DEPOSE
        deliverable.save(update_fields=["status", "updated_at"])
        _audit(auth, "followup.deposited", "Deliverable", deliverable.id, after={"version": number, "documentId": str(document.id)})
        if follow_up.status == S.CONVENTION_SIGNEE:
            _set_status(follow_up, S.EN_COURS, auth.user_id, "Premier dépôt de livrable", automatic=True)
        title = "Livrable déposé : avis attendu"
        body = (
            f"{follow_up.scholar.full_name} a déposé « {deliverable.title} » (version {number}) pour le projet "
            f"« {follow_up.project_title} ». Votre avis est attendu dans l'espace « Suivi des boursiers »."
        )
        _notify(
            [follow_up.supervisor_id, *funder_side_ids(follow_up)],
            NotificationType.DELIVERABLE_DEPOSITED,
            title,
            body,
            _meta(follow_up, deliverable),
        )
        _notify_external_tutor(follow_up, title, body)
        _notify(
            [*manager_ids(follow_up), *outcomes.officer_ids(follow_up)],
            NotificationType.DELIVERABLE_DEPOSITED,
            "Livrable déposé",
            f"« {deliverable.title} » de {follow_up.scholar.full_name} est déposé (version {number}).",
            _meta(follow_up, deliverable),
        )
    return version


# --- Avis des evaluateurs ------------------------------------------------------------------------------------


def _validated_scores(grid: EvaluationGrid, scores) -> dict:
    if not isinstance(scores, dict):
        raise ValidationError("Notes de la grille invalides.")
    expected = {c["code"]: int(c["max"]) for c in grid.criteria}
    if set(scores) != set(expected):
        raise ValidationError("Notez chaque critère de la grille.")
    clean = {}
    for code, maximum in expected.items():
        value = scores[code]
        if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= maximum:
            raise ValidationError(f"Note invalide pour « {code} » (0 à {maximum}).")
        clean[code] = value
    return clean


def give_opinion(auth: AuthContext, deliverable_id, data: dict) -> DeliverableOpinion:
    if not (auth.has("followup:review-supervised") or auth.has("followup:review-funded")):
        raise ForbiddenError("Permission manquante : followup:review-supervised")
    with transaction.atomic():
        deliverable, follow_up, rel = _deliverable_for(auth, deliverable_id)
        role = access.opinion_role(rel)
        if role is None:
            raise NotFoundError("Livrable introuvable.")
        if follow_up.status not in ACTIVE:
            raise ConflictError("Le dossier n'est pas ouvert aux avis dans son état actuel.")
        if deliverable.status not in REVIEWABLE:
            raise ConflictError("Ce livrable n'attend pas d'avis (aucune version déposée ou décision déjà rendue).")
        version = latest_version(deliverable)
        if str(version.deposited_by_id) == str(auth.user_id):
            raise ForbiddenError("Vous ne pouvez pas valider un livrable que vous avez déposé.")
        if DeliverableOpinion.objects.filter(version=version, role=role).exists():
            raise ConflictError("Un avis a déjà été donné à ce titre sur cette version.")
        comment = _reason(data.get("comment"), "Rédigez un commentaire (5 caractères au moins).")
        opinion = DeliverableOpinion.objects.create(
            deliverable=deliverable,
            version=version,
            role=role,
            author_id=auth.user_id,
            scores=_validated_scores(follow_up.grid, data.get("scores")),
            grid_version=follow_up.grid.version,
            comment=comment[:5000],
            recommendation=data["recommendation"],
        )
        if deliverable.status == D.DEPOSE:
            deliverable.status = D.EN_EVALUATION
            deliverable.save(update_fields=["status", "updated_at"])
        _audit(
            auth,
            "followup.opinion",
            "Deliverable",
            deliverable.id,
            after={"role": role, "version": version.number, "recommendation": opinion.recommendation},
        )
        _notify(
            [*manager_ids(follow_up), *outcomes.officer_ids(follow_up)],
            NotificationType.DELIVERABLE_OPINION,
            "Avis reçu sur un livrable",
            f"Avis ({opinion.get_role_display().lower()}) reçu sur « {deliverable.title} » de {follow_up.scholar.full_name} : "
            f"{opinion.get_recommendation_display().lower()}.",
            _meta(follow_up, deliverable),
        )
        if supervision_status(follow_up, deliverable, version)["complete"]:
            _notify(
                outcomes.officer_ids(follow_up),
                NotificationType.DELIVERABLE_OPINION,
                "Tranche de bourse à valider",
                f"« {deliverable.title} » de {follow_up.scholar.full_name} est validé par la supervision : vérifiez sa conformité "
                "et validez la tranche depuis le tableau de bord du suivi du Mémoire-projet.",
                _meta(follow_up, deliverable),
            )
    return opinion


def missing_opinions(follow_up: FollowUp, deliverable: Deliverable, version: DeliverableVersion | None) -> list[str]:
    if version is None:
        return rules.expected_opinion_roles(follow_up)
    given = set(version.opinions.values_list("role", flat=True))
    return [r for r in rules.expected_opinion_roles(follow_up) if r not in given]


# --- Decision du Programme -----------------------------------------------------------------------------------


DECISION_TITLES = {
    DecisionOutcome.VALIDE: "Tranche validée",
    DecisionOutcome.A_CORRIGER: "Livrable refusé : corrections attendues",
    DecisionOutcome.REJETE: "Livrable rejeté",
}


def can_decide(auth: AuthContext, follow_up: FollowUp, version: DeliverableVersion | None, opinions=None) -> str | None:
    """
    Motif d'empechement du controle de conformite par l'appelant, ou None. Separation des taches :
    ni le deposant, ni un validateur de la version, ni une partie au projet ; droits par projet : seul
    le responsable du suivi attitre (ou l'administration) decide.
    """
    if not auth.has("followup:decide"):
        return "Permission manquante : followup:decide"
    user_id = str(auth.user_id)
    if follow_up.officer_id and str(follow_up.officer_id) != user_id and not auth.is_admin():
        return "Seul le responsable du suivi attitré à ce projet peut valider ses tranches."
    if user_id in {str(follow_up.scholar_id), str(follow_up.supervisor_id or ""), str(follow_up.tutor_id or "")}:
        return "Une partie au projet ne peut pas valider ses tranches (séparation des tâches)."
    if version is not None:
        if str(version.deposited_by_id) == user_id:
            return "Vous ne pouvez pas valider un livrable que vous avez déposé."
        authors = {str(o.author_id) for o in (opinions if opinions is not None else version.opinions.all()) if o.version_id == version.id}
        if user_id in authors:
            return "Vous avez déjà validé ce livrable au titre de la supervision : un autre responsable doit en vérifier la conformité."
    return None


def decide(auth: AuthContext, deliverable_id, data: dict) -> DeliverableDecision:
    """
    Controle de conformite du responsable du suivi sur la derniere version deposee :
    - VALIDE : exige la validation du directeur de memoire (et du tuteur si la convention le prevoit) ;
      cree la demande de paiement de la tranche prevue dans le circuit de la depense ;
    - A_CORRIGER (refus avec corrections attendues) ou REJETE : motif obligatoire, notifie a l'etudiant
      et a son directeur de memoire.
    """
    assert_permission(auth, "followup:decide")
    with transaction.atomic():
        deliverable, follow_up, rel = _deliverable_for(auth, deliverable_id)
        if access.ADMIN not in rel:
            raise NotFoundError("Livrable introuvable.")
        if follow_up.status not in ACTIVE:
            raise ConflictError("Le dossier n'est pas ouvert aux décisions dans son état actuel (suspendu ou clos).")
        if deliverable.status not in REVIEWABLE:
            raise ConflictError("Ce livrable n'a pas de version en attente de décision.")
        version = latest_version(deliverable)
        blocked = can_decide(auth, follow_up, version)
        if blocked:
            raise ForbiddenError(blocked)
        outcome = data["outcome"]
        motivation = _reason(data.get("motivation"), "Motivez la décision (5 caractères au moins).")
        corrections = (data.get("corrections") or "").strip()
        if outcome == DecisionOutcome.A_CORRIGER:
            corrections = _reason(corrections, "Précisez les corrections attendues (5 caractères au moins).")
        new_due = data.get("new_due_date") if outcome == DecisionOutcome.A_CORRIGER else None
        request_id = request_status = ""
        if outcome == DecisionOutcome.VALIDE:
            supervision = supervision_status(follow_up, deliverable, version)
            if not supervision["has_director"]:
                raise ConflictError("Aucun directeur de mémoire n'est rattaché au projet : la tranche ne peut pas devenir payable.")
            if supervision["director"] != "VALIDER":
                raise ConflictError("Tranche non payable : le directeur de mémoire n'a pas validé cette version du livrable.")
            if supervision["tutor_required"] and supervision["tutor"] != "VALIDER":
                raise ConflictError("Tranche non payable : la convention exige aussi la validation du tuteur industriel.")
            if deliverable.tranche_amount > 0:
                if deliverable.payment_request_id:
                    raise ConflictError("Une demande de paiement existe déjà pour cette tranche.")
                requester = User.objects.get(id=auth.user_id)
                request_id, request_status = finance_bridge.request_payment(deliverable=deliverable, follow_up=follow_up, requested_by=requester)
        decision = DeliverableDecision.objects.create(
            deliverable=deliverable,
            version=version,
            outcome=outcome,
            motivation=motivation[:5000],
            corrections=corrections[:5000],
            new_due_date=new_due,
            payment_request_id=request_id,
            decided_by_id=auth.user_id,
        )
        before = {"status": deliverable.status, "dueDate": deliverable.due_date.isoformat()}
        deliverable.status = {DecisionOutcome.VALIDE: D.VALIDE, DecisionOutcome.A_CORRIGER: D.A_CORRIGER, DecisionOutcome.REJETE: D.REJETE}[
            outcome
        ]
        if outcome == DecisionOutcome.VALIDE:
            deliverable.validated_at = timezone.now()
            if request_id:
                deliverable.payment_request_id = request_id
                deliverable.payment_request_status = request_status
                deliverable.payment_requested_at = timezone.now()
        if outcome == DecisionOutcome.A_CORRIGER:
            deliverable.correction_reason = f"{motivation}\nCorrections attendues : {corrections}"
            if new_due:
                _event(
                    follow_up,
                    "DUE_DATE_CHANGED",
                    auth.user_id,
                    reason=motivation,
                    payload={"deliverableId": str(deliverable.id), "before": deliverable.due_date.isoformat(), "after": new_due.isoformat()},
                )
                deliverable.due_date = new_due
        deliverable.save()
        if request_id:
            _event(
                follow_up,
                "PAYMENT_REQUESTED",
                auth.user_id,
                payload={"deliverableId": str(deliverable.id), "paymentRequestId": request_id, "amount": str(deliverable.tranche_amount)},
            )
        _audit(
            auth,
            "followup.decision",
            "Deliverable",
            deliverable.id,
            before=before,
            after={
                "status": deliverable.status,
                "outcome": outcome,
                "version": version.number,
                "dueDate": deliverable.due_date.isoformat(),
                "paymentRequestId": request_id or None,
            },
        )
        title = DECISION_TITLES[outcome]
        body = f"Décision du responsable du suivi sur « {deliverable.title} » (version {version.number}) : {motivation}"
        if corrections:
            body += f"\nCorrections attendues : {corrections}"
        if outcome == DecisionOutcome.A_CORRIGER:
            body += f"\nNouvelle version attendue avant le {_date_fr(deliverable.due_date)}."
        if outcome == DecisionOutcome.VALIDE and request_id:
            scholar_body = body + "\nLa demande de paiement de votre tranche est transmise au circuit de la dépense."
        else:
            scholar_body = body
        _notify([follow_up.scholar_id], NotificationType.DELIVERABLE_DECISION, title, scholar_body, _meta(follow_up, deliverable))
        _notify(
            [follow_up.supervisor_id, *funder_side_ids(follow_up)],
            NotificationType.DELIVERABLE_DECISION,
            title,
            body,
            _meta(follow_up, deliverable),
        )
        if outcome == DecisionOutcome.VALIDE:
            deliverable_pk = deliverable.id
            transaction.on_commit(lambda: official.safely(issue_deliverable_attestation, deliverable_pk))
    return decision


# --- Versements --------------------------------------------------------------------------------------------------
#
# Le versement n'est jamais saisi sur la plateforme : il est enregistre a la reception du signal
# `finance.signals.payment_executed` (followup.finance_bridge). Seule la contre-passation d'un versement
# errone reste possible (administration), en ajout seul.


def reverse_payment(auth: AuthContext, payment_id, reason: str | None) -> Payment:
    assert_permission(auth, "followup:pay")
    pk = parse_uuid(payment_id)
    with transaction.atomic():
        original = Payment.objects.select_for_update().filter(id=pk).first() if pk else None
        if original is None:
            raise NotFoundError("Versement introuvable.")
        access.get_for(auth, original.follow_up_id)
        if original.kind != PaymentKind.VERSEMENT:
            raise ConflictError("Une contre-passation ne se contre-passe pas : enregistrez un nouveau versement.")
        if Payment.objects.filter(reverses=original).exists():
            raise ConflictError("Ce versement a déjà été contre-passé.")
        text = _reason(reason, "Motivez la contre-passation (5 caractères au moins).")
        try:
            with transaction.atomic():
                reversal = Payment.objects.create(
                    follow_up_id=original.follow_up_id,
                    deliverable_id=original.deliverable_id,
                    kind=PaymentKind.CONTREPASSATION,
                    amount=-original.amount,
                    currency=original.currency,
                    paid_on=today(),
                    means=original.means,
                    reference=original.reference,
                    reason=text[:3000],
                    reverses=original,
                    source=original.source,
                    recorded_by_id=auth.user_id,
                )
        except IntegrityError as exc:  # contre-passation concurrente
            raise ConflictError("Ce versement a déjà été contre-passé.") from exc
        _audit(
            auth,
            "followup.payment_reversed",
            "Payment",
            reversal.id,
            before={"paymentId": str(original.id), "amount": str(original.amount)},
            after={"amount": str(reversal.amount), "reason": text},
        )
    return reversal


# --- Grilles d'evaluation --------------------------------------------------------------------------------------

CODE_RE = re.compile(r"^[a-z][a-z0-9_]{1,39}$")


def create_grid(auth: AuthContext, criteria: list[dict], note: str = "") -> EvaluationGrid:
    """Nouvelle version de la grille, aussitot active ; les dossiers deja ouverts gardent la leur."""
    assert_permission(auth, "followup:manage")
    if not 1 <= len(criteria) <= 12:
        raise ValidationError("La grille comporte de 1 à 12 critères.")
    clean, codes = [], set()
    for item in criteria:
        code, label, maximum = item.get("code", ""), (item.get("label") or "").strip(), item.get("max")
        if not CODE_RE.match(code or "") or code in codes:
            raise ValidationError("Chaque critère a un code unique (minuscules, chiffres et _).")
        if not label:
            raise ValidationError("Chaque critère a un libellé.")
        if maximum not in (5, 20):
            raise ValidationError("Chaque critère est noté sur 5 ou sur 20.")
        codes.add(code)
        clean.append({"code": code, "label": label[:120], "max": maximum})
    with transaction.atomic():
        last = EvaluationGrid.objects.select_for_update().order_by("-version").first()
        EvaluationGrid.objects.filter(is_active=True).update(is_active=False)
        grid = EvaluationGrid.objects.create(
            version=(last.version + 1) if last else 1,
            criteria=clean,
            note=(note or "").strip()[:300],
            is_active=True,
            created_by_id=auth.user_id,
        )
        _audit(auth, "followup.grid_published", "EvaluationGrid", grid.id, after={"version": grid.version, "criteria": clean})
    return grid


# --- Documents officiels -----------------------------------------------------------------------------------------


def _funder_public_name(follow_up: FollowUp) -> str:
    """Nom imprime sur un document verifiable publiquement : jamais le nom d'une entreprise anonyme."""
    if follow_up.funder_kind != FunderKind.COMPANY or not follow_up.funder_company_id:
        return "le Programme Génération Contenu Local"
    if follow_up.problem_id and follow_up.problem.is_anonymous:
        return "l'entreprise partenaire"
    return follow_up.funder_company.name


def _issue_once(kind: str, source_type: str, source_id, **kwargs):
    from documents.models import OfficialDocument

    existing = OfficialDocument.objects.filter(kind=kind, source_type=source_type, source_id=str(source_id)).first()
    if existing:
        return existing
    try:
        return official.issue(kind=kind, source_type=source_type, source_id=str(source_id), **kwargs)
    except IntegrityError:
        return OfficialDocument.objects.filter(kind=kind, source_type=source_type, source_id=str(source_id)).first()


def issue_convention(follow_up_id):
    """Convention signee rangee dans « Mes documents officiels » du boursier (fichier televerse, non regenere)."""
    follow_up = FollowUp.objects.select_related("scholar", "guichet", "problem", "funder_company", "convention_document").get(id=follow_up_id)
    return _issue_once(
        OfficialDocumentKind.CONVENTION_TRIPARTITE,
        "FollowUp",
        follow_up.id,
        holder=follow_up.scholar,
        title="Convention tripartite signée",
        object=(
            f"Convention n° {follow_up.convention_reference} relative au projet « {follow_up.project_title} » "
            f"(guichet {follow_up.guichet.name}), signée le {_date_fr(follow_up.convention_signed_at)} ; projet financé par "
            f"{_funder_public_name(follow_up)}."
        ),
        attachment=follow_up.convention_document,
        metadata={"followUpId": str(follow_up.id), "reference": follow_up.convention_reference},
        issued_by_id=follow_up.created_by_id,
    )


def issue_deliverable_attestation(deliverable_id):
    deliverable = Deliverable.objects.select_related("follow_up__scholar").get(id=deliverable_id)
    follow_up = deliverable.follow_up
    validated = timezone.localdate(deliverable.validated_at) if deliverable.validated_at else today()
    return _issue_once(
        OfficialDocumentKind.ATTESTATION_LIVRABLE,
        "Deliverable",
        deliverable.id,
        holder=follow_up.scholar,
        title="Attestation de validation de livrable",
        object=(
            f"Livrable « {deliverable.title} » ({DeliverableType(deliverable.type).label.lower()}) du projet "
            f"« {follow_up.project_title} », validé par le Programme le {_date_fr(validated)}."
        ),
        metadata={"followUpId": str(follow_up.id), "deliverableId": str(deliverable.id), "type": deliverable.type},
    )


def issue_completion(follow_up_id):
    follow_up = FollowUp.objects.select_related("scholar").get(id=follow_up_id)
    validated = follow_up.deliverables.filter(status=D.VALIDE).count()
    return _issue_once(
        OfficialDocumentKind.ATTESTATION_FIN_PARCOURS,
        "FollowUp",
        follow_up.id,
        holder=follow_up.scholar,
        title="Attestation de fin de parcours",
        object=(
            f"Parcours de recherche « {follow_up.project_title} » mené à son terme : {validated} livrable"
            f"{'s' if validated > 1 else ''} validé{'s' if validated > 1 else ''} par le Programme ; projet clos le {_date_fr(today())}."
        ),
        metadata={"followUpId": str(follow_up.id)},
    )


# --- Indicateurs ---------------------------------------------------------------------------------------------------


def kpis() -> dict:
    day = today()
    running = FollowUp.objects.filter(status__in=ACTIVE).count()
    active_deliverables = Deliverable.objects.filter(follow_up__status__in=ACTIVE)
    late = active_deliverables.filter(status__in=LATE_STATUSES, due_date__lt=day).count()
    to_review = active_deliverables.filter(status__in=REVIEWABLE).count()
    # Tranches validees dont le paiement est en cours dans le circuit de la depense.
    to_pay = 0
    for deliverable in Deliverable.objects.filter(status=D.VALIDE, follow_up__status__in=PAYABLE).select_related("follow_up"):
        if tranche_state(deliverable, deliverable.follow_up) == TRANCHE_VALIDE and deliverable.tranche_amount > 0:
            to_pay += 1
    to_validate = 0
    for deliverable in active_deliverables.filter(status__in=REVIEWABLE).select_related("follow_up").prefetch_related("opinions"):
        if supervision_status(deliverable.follow_up, deliverable)["complete"]:
            to_validate += 1
    amounts = {}
    for row in FollowUp.objects.filter(status__in=COMMITTED).values("currency").annotate(total=Sum("total_amount")):
        amounts[row["currency"]] = {"committed": Decimal(row["total"] or 0), "paid": Decimal("0")}
    paid_rows = Payment.objects.filter(follow_up__status__in=COMMITTED).values("currency").annotate(total=Sum("amount"))
    for row in paid_rows:
        amounts.setdefault(row["currency"], {"committed": Decimal("0"), "paid": Decimal("0")})["paid"] = Decimal(row["total"] or 0)
    return {
        "running": running,
        "late_deliverables": late,
        "deliverables_to_review": to_review,
        "tranches_to_pay": to_pay,
        "tranches_to_validate": to_validate,
        "eligible_applications": Application.objects.filter(status=ApplicationStatus.VALIDATED, follow_up__isnull=True).count(),
        "amounts": [
            {
                "currency": currency,
                "committed": to_json_value(v["committed"]),
                "paid": to_json_value(v["paid"]),
                "remaining": to_json_value(v["committed"] - v["paid"]),
            }
            for currency, v in sorted(amounts.items())
        ],
    }


def admin_queryset(filters: dict):
    queryset = FollowUp.objects.select_related("scholar", "guichet", "funder_company", "problem").prefetch_related("deliverables")
    if filters.get("status"):
        queryset = queryset.filter(status=filters["status"])
    if filters.get("guichet"):
        pk = parse_uuid(filters["guichet"])
        queryset = queryset.filter(guichet_id=pk) if pk else queryset.none()
    if filters.get("application"):
        pk = parse_uuid(filters["application"])
        queryset = queryset.filter(application_id=pk) if pk else queryset.none()
    funder = filters.get("funder")
    if funder == "PROGRAMME":
        queryset = queryset.filter(funder_kind=FunderKind.PROGRAMME)
    elif funder:
        pk = parse_uuid(funder)
        queryset = queryset.filter(funder_kind=FunderKind.COMPANY, funder_company_id=pk) if pk else queryset.none()
    if filters.get("search"):
        term = filters["search"].strip()
        queryset = queryset.filter(Q(scholar__full_name__icontains=term) | Q(project_title__icontains=term))
    return queryset.order_by("-created_at")
