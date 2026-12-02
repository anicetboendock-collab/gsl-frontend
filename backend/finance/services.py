"""
Regles de gestion du module financier (Partie E §3-4 ; protocole PTF-GCL-2026, articles 4 a 6).

Chaque regle est appliquee ICI, par le systeme, et non seulement par l'ecran :
- separation des taches : un meme utilisateur n'engage, ne valide et ne paie jamais la meme depense ;
- piece justificative (PDF ou image, empreinte SHA-256) obligatoire avant paiement ;
- double signature (dont celle de la direction) au-dela du seuil de la convention ;
- preuve de mise en concurrence (au moins trois offres) au-dela du seuil d'achat ;
- paiement en especes bloque au-dela du plafond ;
- disponibilite budgetaire controlee sur la ligne, a l'engagement et a la validation ;
- declaration de conflit d'interets a chaque validation (un interet declare exclut de la decision) ;
- reaffectation au-dela du seuil : accord du partenaire enregistre avant prise d'effet ;
- operation validee immuable : toute tentative de modification est refusee ET tracee ; une erreur
  se corrige par une contre-passation.

Les refus sont journalises (E11) APRES l'annulation de la transaction de l'operation refusee, pour
que la trace survive au refus (`Refused` + `_guarded`).
"""

import datetime
import functools
import hashlib
import uuid
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from accounts.models import User, UserRoleAssignment
from applications.services import parse_uuid
from core.errors import CodedError, ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext
from core.storage import put_encrypted_object
from finance import access, journal
from finance.defaults import MIN_COMPETING_OFFERS, PROVISIONAL_THRESHOLDS
from finance.models import (
    CONSUMING_STATUSES,
    SUPPORTING_KINDS,
    AccessLevel,
    AuditorAccess,
    BudgetAmount,
    BudgetLine,
    BudgetVersion,
    BudgetVersionStatus,
    Convention,
    ConventionInstalment,
    ConventionStatus,
    Counter,
    Currency,
    Dispositif,
    EntryDirection,
    Expense,
    ExpenseDocument,
    ExpenseDocumentKind,
    ExpenseNature,
    ExpensePayment,
    ExpenseSignature,
    ExpenseStatus,
    FinanceProject,
    Partner,
    PartnerMember,
    PaymentKind,
    PaymentMeans,
    PaymentRoute,
    ProjectAssignment,
    Reallocation,
    ReallocationStatus,
    Receipt,
    ReceiptOrigin,
    SignatureDecision,
    SignatureStep,
    StatementImport,
    StatementLine,
    TreasuryAccount,
)
from finance.money import ZERO, cents, rate_fields

PIECE_MIME_TYPES = {"application/pdf", "image/jpeg", "image/png"}
MAX_IMPORT_BYTES = 5 * 1024 * 1024


# --- Acteur, journal, refus -----------------------------------------------------------------------------


class Refused(Exception):
    """Refus d'une regle de gestion : journalise (action `refused.<action>`) puis renvoye en 409/400/403."""

    def __init__(self, code: str, message: str, *, action: str, obj=None, status: int = 409, details=None):
        super().__init__(message)
        self.code, self.message, self.action, self.obj, self.status, self.details = code, message, action, obj, status, details


def _actor_roles(auth: AuthContext | None) -> list[str]:
    return list(auth.roles) if auth else []


def _convention_id_of(obj):
    if obj is None:
        return None
    if isinstance(obj, Convention):
        return obj.id
    return getattr(obj, "convention_id", None)


def log(auth: AuthContext | None, action: str, obj=None, payload=None, *, object_type: str | None = None, convention_id=None):
    return journal.record(
        action=action,
        object_type=object_type or (type(obj).__name__ if obj is not None else "Finance"),
        object_id=getattr(obj, "id", None),
        actor_id=auth.user_id if auth else None,
        actor_roles=_actor_roles(auth),
        convention_id=convention_id or _convention_id_of(obj),
        payload=payload,
    )


def _guarded(fn):
    @functools.wraps(fn)
    def wrapper(auth, *args, **kwargs):
        try:
            return fn(auth, *args, **kwargs)
        except Refused as refusal:
            log(auth, f"refused.{refusal.action}", refusal.obj, {"code": refusal.code, "message": refusal.message, **(refusal.details or {})})
            raise CodedError(refusal.status, refusal.code, refusal.message, refusal.details) from None

    return wrapper


def _require(auth: AuthContext, *permissions: str) -> None:
    access.assert_access(auth, *permissions)


def next_reference(prefix: str) -> str:
    key = f"{prefix}-{timezone.localdate().year}"
    with transaction.atomic():
        Counter.objects.get_or_create(key=key)
        counter = Counter.objects.select_for_update().get(key=key)
        counter.value += 1
        counter.save(update_fields=["value"])
    return f"{key}-{counter.value:04d}"


def _get(model, pk, message: str, **related):
    uid = parse_uuid(pk)
    obj = model.objects.filter(id=uid).select_related(*related.get("select", ())).first() if uid else None
    if obj is None:
        raise NotFoundError(message)
    return obj


def _positive(amount) -> Decimal:
    value = cents(amount)
    if value <= 0:
        raise ValidationError("Le montant doit être strictement positif.")
    return value


def _currency(value: str) -> str:
    if value not in Currency.values:
        raise ValidationError("Devise non prise en charge (USD ou CDF).")
    return value


def _piece(auth: AuthContext, document_id, *, owner_only: bool = True):
    """Piece PDF ou image, analysee (antivirus), televersee par l'appelant lui-meme."""
    from documents.models import Document

    doc = Document.objects.filter(id=parse_uuid(document_id)).first() if parse_uuid(document_id) else None
    if doc is None:
        raise ValidationError("Pièce introuvable : téléversez d'abord le fichier (PDF ou image).")
    if owner_only and str(doc.owner_id) != str(auth.user_id):
        raise ForbiddenError("Seule une pièce que vous avez vous-même téléversée peut être rattachée.")
    if doc.mime_type not in PIECE_MIME_TYPES:
        raise ValidationError("La pièce justificative doit être un PDF ou une image (JPEG, PNG).")
    if not doc.is_usable:
        raise ConflictError("La pièce est en cours d'analyse antivirale ou a été bloquée : elle ne peut pas être rattachée.")
    return doc


# --- Budget : montants prevus et consommes ---------------------------------------------------------------


def active_version(convention: Convention) -> BudgetVersion | None:
    return convention.budget_versions.filter(status=BudgetVersionStatus.ACTIVE).first()


def planned_amount(line: BudgetLine) -> Decimal:
    row = BudgetAmount.objects.filter(line=line, version__status=BudgetVersionStatus.ACTIVE).first()
    return row.amount if row else ZERO


def consumed_amount(line: BudgetLine, *, exclude_expense_id=None) -> Decimal:
    """Engagements en cours ou valides de la ligne + decaissements nes dans le logiciel comptable."""
    from finance.models import AccountingEntry

    expenses = Expense.objects.filter(budget_line=line, status__in=CONSUMING_STATUSES)
    if exclude_expense_id:
        expenses = expenses.exclude(id=exclude_expense_id)
    committed = expenses.aggregate(t=Sum("amount_convention"))["t"] or ZERO
    own = (
        AccountingEntry.objects.filter(budget_line=line, platform_ref="", direction=EntryDirection.DECAISSEMENT).aggregate(
            t=Sum("amount_convention")
        )["t"]
        or ZERO
    )
    return committed + own


def available_amount(line: BudgetLine, *, exclude_expense_id=None) -> Decimal:
    return planned_amount(line) - consumed_amount(line, exclude_expense_id=exclude_expense_id)


# --- Referentiels (E1) ----------------------------------------------------------------------------------


def create_partner(auth: AuthContext, *, name: str, kind: str, publish_name_amount: bool = False, is_example: bool = False) -> Partner:
    _require(auth, "finance:configure")
    with transaction.atomic():
        if Partner.objects.filter(name=name.strip()).exists():
            raise ConflictError("Un partenaire porte déjà ce nom.")
        partner = Partner.objects.create(name=name.strip(), kind=kind, publish_name_amount=publish_name_amount, is_example=is_example)
        log(auth, "partner.created", partner, {"name": partner.name, "kind": kind})
    return partner


CONVENTION_SETTINGS = (
    "title",
    "signed_on",
    "start_date",
    "end_date",
    "access_level",
    "double_signature_threshold_usd",
    "competition_threshold_usd",
    "cash_ceiling_usd",
    "alert_threshold_pct",
    "reallocation_threshold_pct",
    "management_fee_rate_pct",
    "committee_frequency",
    "financial_contact",
    "status",
    "dedicated_account_id",
)
THRESHOLD_FIELDS = tuple(PROVISIONAL_THRESHOLDS)


def create_convention(auth: AuthContext, data: dict) -> Convention:
    _require(auth, "finance:configure")
    partner = _get(Partner, data["partner_id"], "Partenaire introuvable.")
    with transaction.atomic():
        if Convention.objects.filter(reference=data["reference"]).exists():
            raise ConflictError("Une convention porte déjà cette référence.")
        thresholds = {k: data.get(k) if data.get(k) is not None else v for k, v in PROVISIONAL_THRESHOLDS.items()}
        provisional = any(data.get(k) is None for k in THRESHOLD_FIELDS)
        convention = Convention.objects.create(
            partner=partner,
            reference=data["reference"],
            title=data["title"],
            analytic_code=data.get("analytic_code") or data["reference"],
            signed_on=data.get("signed_on"),
            start_date=data.get("start_date"),
            end_date=data.get("end_date"),
            total_amount=_positive(data["total_amount"]),
            currency=_currency(data.get("currency", "USD")),
            access_level=data.get("access_level", AccessLevel.SYNTHESE),
            committee_frequency=data.get("committee_frequency", "Trimestrielle"),
            financial_contact=data.get("financial_contact", ""),
            thresholds_provisional=provisional,
            is_example=data.get("is_example", False),
            created_by_id=auth.user_id,
            dedicated_account_id=data.get("dedicated_account_id"),
            **thresholds,
        )
        codes = data.get("dispositifs") or []
        convention.dispositifs.set(Dispositif.objects.filter(code__in=codes))
        for item in data.get("instalments") or []:
            ConventionInstalment.objects.create(
                convention=convention, due_date=item["due_date"], amount=_positive(item["amount"]), label=item.get("label", "")
            )
        log(
            auth,
            "convention.created",
            convention,
            {"reference": convention.reference, "partner": partner.name, "provisionalThresholds": provisional},
        )
    return convention


def update_convention(auth: AuthContext, convention_id, data: dict) -> Convention:
    _require(auth, "finance:configure")
    with transaction.atomic():
        convention = Convention.objects.select_for_update().filter(id=parse_uuid(convention_id)).first()
        if convention is None:
            raise NotFoundError("Convention introuvable.")
        before = {k: str(getattr(convention, k)) for k in CONVENTION_SETTINGS}
        for key in CONVENTION_SETTINGS:
            if key in data:
                setattr(convention, key, data[key])
        if "thresholds_confirmed" in data:
            convention.thresholds_provisional = not data["thresholds_confirmed"]
        convention.save()
        if "dispositifs" in data:
            convention.dispositifs.set(Dispositif.objects.filter(code__in=data["dispositifs"]))
        after = {k: str(getattr(convention, k)) for k in CONVENTION_SETTINGS}
        changed = {k: {"avant": before[k], "apres": after[k]} for k in CONVENTION_SETTINGS if before[k] != after[k]}
        log(auth, "convention.updated", convention, {"changes": changed, "provisionalThresholds": convention.thresholds_provisional})
    return convention


def create_project(
    auth: AuthContext, *, code: str, name: str, dispositif_code: str, kind: str, guichet_id=None, is_example=False
) -> FinanceProject:
    _require(auth, "finance:configure")
    dispositif = Dispositif.objects.filter(code=dispositif_code).first()
    if dispositif is None:
        raise ValidationError("Dispositif inconnu.")
    with transaction.atomic():
        if FinanceProject.objects.filter(code=code).exists():
            raise ConflictError("Un projet porte déjà ce code.")
        project = FinanceProject.objects.create(
            code=code, name=name, dispositif=dispositif, kind=kind, guichet_id=guichet_id, is_example=is_example
        )
        log(auth, "project.created", project, {"code": code, "dispositif": dispositif_code})
    return project


def create_account(auth: AuthContext, data: dict) -> TreasuryAccount:
    _require(auth, "finance:configure")
    with transaction.atomic():
        if TreasuryAccount.objects.filter(code=data["code"]).exists():
            raise ConflictError("Un compte porte déjà ce code.")
        account = TreasuryAccount.objects.create(
            code=data["code"],
            name=data["name"],
            kind=data["kind"],
            institution=data.get("institution", ""),
            number_masked=data.get("number_masked", ""),
            currency=_currency(data.get("currency", "USD")),
            syscohada_account=data.get("syscohada_account", ""),
            is_example=data.get("is_example", False),
        )
        log(auth, "account.created", account, {"code": account.code, "kind": account.kind})
    return account


def set_payment_route(auth: AuthContext, *, origin: str, project_ref: str, budget_line_id, nature_code: str) -> PaymentRoute:
    """Routage des demandes de paiement d'un module vers une ligne budgetaire (parametrage de la coordination)."""
    _require(auth, "finance:configure")
    line = _get(BudgetLine, budget_line_id, "Ligne budgétaire introuvable.")
    nature = ExpenseNature.objects.filter(code=nature_code).first()
    if nature is None:
        raise ValidationError("Nature de dépense inconnue.")
    with transaction.atomic():
        PaymentRoute.objects.filter(origin=origin, project_ref=project_ref, active=True).update(active=False)
        route = PaymentRoute.objects.create(origin=origin, project_ref=project_ref, budget_line=line, nature=nature, created_by_id=auth.user_id)
        log(auth, "payment_route.set", route, {"origin": origin, "projectRef": project_ref, "line": line.code}, convention_id=line.convention_id)
    return route


# --- Gestion des acces (administrateur technique et coordination) -----------------------------------------


def _user_with_role(user_id, role: str) -> User:
    user = User.objects.filter(id=parse_uuid(user_id)).first() if parse_uuid(user_id) else None
    if user is None:
        raise NotFoundError("Utilisateur introuvable.")
    if not UserRoleAssignment.objects.filter(user=user, role=role).exists():
        raise ValidationError(f"Cet utilisateur n'a pas le rôle {role}.")
    return user


def assign_project(auth: AuthContext, *, user_id, project_id) -> ProjectAssignment:
    _require(auth, "finance:access-manage")
    user = _user_with_role(user_id, "PROJECT_MANAGER")
    project = _get(FinanceProject, project_id, "Projet introuvable.")
    with transaction.atomic():
        if ProjectAssignment.objects.filter(user=user, project=project, revoked_at__isnull=True).exists():
            raise ConflictError("Ce chef de projet est déjà affecté à ce projet.")
        assignment = ProjectAssignment.objects.create(user=user, project=project, assigned_by_id=auth.user_id)
        log(auth, "access.project_assigned", assignment, {"user": user.email, "project": project.code})
    return assignment


def revoke_project(auth: AuthContext, assignment_id) -> ProjectAssignment:
    _require(auth, "finance:access-manage")
    with transaction.atomic():
        assignment = _get(ProjectAssignment, assignment_id, "Affectation introuvable.")
        if assignment.revoked_at is None:
            assignment.revoked_at = timezone.now()
            assignment.save(update_fields=["revoked_at"])
            log(auth, "access.project_revoked", assignment, {"project": assignment.project.code})
    return assignment


def grant_auditor_access(auth: AuthContext, *, user_id, valid_from, valid_until, note: str = "") -> AuditorAccess:
    _require(auth, "finance:access-manage")
    user = _user_with_role(user_id, "FINANCE_AUDITOR")
    if valid_until <= valid_from:
        raise ValidationError("La fin de la période d'accès doit suivre son début.")
    if valid_until - valid_from > datetime.timedelta(days=366):
        raise ValidationError("Une période d'accès d'auditeur ne dépasse pas un an ; renouvelez-la si nécessaire.")
    with transaction.atomic():
        grant = AuditorAccess.objects.create(user=user, valid_from=valid_from, valid_until=valid_until, note=note, granted_by_id=auth.user_id)
        log(auth, "access.auditor_granted", grant, {"user": user.email, "from": valid_from.isoformat(), "until": valid_until.isoformat()})
    return grant


def revoke_auditor_access(auth: AuthContext, grant_id) -> AuditorAccess:
    _require(auth, "finance:access-manage")
    with transaction.atomic():
        grant = _get(AuditorAccess, grant_id, "Accès introuvable.")
        if grant.revoked_at is None:
            grant.revoked_at = timezone.now()
            grant.save(update_fields=["revoked_at"])
            log(auth, "access.auditor_revoked", grant, {"user": grant.user.email})
    return grant


def add_partner_member(auth: AuthContext, *, partner_id, user_id, function: str = "") -> PartnerMember:
    _require(auth, "finance:access-manage")
    user = _user_with_role(user_id, "PARTNER")
    partner = _get(Partner, partner_id, "Partenaire introuvable.")
    with transaction.atomic():
        if PartnerMember.objects.filter(user=user, revoked_at__isnull=True).exists():
            raise ConflictError("Ce compte est déjà rattaché à un partenaire.")
        member = PartnerMember.objects.create(partner=partner, user=user, function=function, granted_by_id=auth.user_id)
        log(auth, "access.partner_member_added", member, {"user": user.email, "partner": partner.name})
    return member


def revoke_partner_member(auth: AuthContext, member_id) -> PartnerMember:
    _require(auth, "finance:access-manage")
    with transaction.atomic():
        member = _get(PartnerMember, member_id, "Accès introuvable.")
        if member.revoked_at is None:
            member.revoked_at = timezone.now()
            member.save(update_fields=["revoked_at"])
            log(auth, "access.partner_member_revoked", member, {"user": member.user.email})
    return member


# --- Budget (E2) ------------------------------------------------------------------------------------------


def create_budget_version(auth: AuthContext, convention_id, *, lines: list[dict], reason: str) -> BudgetVersion:
    """Nouvelle version (projet) : toutes les lignes, montants dans la devise de la convention."""
    _require(auth, "finance:budget-manage")
    convention = _get(Convention, convention_id, "Convention introuvable.")
    if not lines:
        raise ValidationError("Le budget doit comporter au moins une ligne.")
    with transaction.atomic():
        number = (convention.budget_versions.order_by("-number").values_list("number", flat=True).first() or 0) + 1
        version = BudgetVersion.objects.create(convention=convention, number=number, reason=reason, created_by_id=auth.user_id)
        seen = set()
        for order, item in enumerate(lines):
            code = item["code"].strip()
            if code in seen:
                raise ValidationError(f"Ligne en double : {code}.")
            seen.add(code)
            line = BudgetLine.objects.filter(convention=convention, code=code).first()
            if line is None:
                dispositif = Dispositif.objects.filter(code=item.get("dispositif", "")).first()
                if dispositif is None:
                    raise ValidationError(f"Ligne {code} : dispositif inconnu.")
                project = FinanceProject.objects.filter(id=parse_uuid(item.get("project_id"))).first() if item.get("project_id") else None
                nature = ExpenseNature.objects.filter(code=item.get("nature", "")).first() if item.get("nature") else None
                line = BudgetLine.objects.create(
                    convention=convention,
                    code=code,
                    label=item["label"],
                    rubrique=item.get("rubrique") or item["label"],
                    dispositif=dispositif,
                    project=project,
                    nature=nature,
                    syscohada_account=item.get("syscohada_account", "") or (nature.syscohada_account if nature else ""),
                    order=order,
                )
            amount = cents(item["amount"])
            if amount < 0:
                raise ValidationError(f"Ligne {code} : montant négatif.")
            BudgetAmount.objects.create(version=version, line=line, amount=amount)
        missing = convention.budget_lines.exclude(code__in=seen)
        for line in missing:
            BudgetAmount.objects.create(version=version, line=line, amount=ZERO)
        total = sum((a.amount for a in version.amounts.all()), ZERO)
        log(auth, "budget.version_created", version, {"number": number, "total": str(total), "lines": len(seen), "reason": reason})
    return version


@_guarded
def activate_budget_version(auth: AuthContext, version_id, *, partner_agreement_document_id=None) -> BudgetVersion:
    """
    Premiere version : budget valide avec le partenaire. Version suivante (avenant budgetaire) :
    l'accord ecrit du partenaire doit etre joint ; les petites reaffectations passent par
    `request_reallocation`. Aucune ligne ne peut descendre sous ce qu'elle a deja consomme.
    """
    _require(auth, "finance:budget-activate")
    with transaction.atomic():
        version = BudgetVersion.objects.select_for_update().select_related("convention").filter(id=parse_uuid(version_id)).first()
        if version is None:
            raise NotFoundError("Version introuvable.")
        if version.status != BudgetVersionStatus.DRAFT:
            raise Refused("INVALID_STATE", "Seule une version en projet peut être mise en vigueur.", action="budget.activation", obj=version)
        current = active_version(version.convention)
        agreement = None
        if current is not None:
            if not partner_agreement_document_id:
                raise Refused(
                    "PARTNER_AGREEMENT_REQUIRED",
                    "Une révision du budget en vigueur exige l'accord écrit du partenaire, joint avant la mise en vigueur.",
                    action="budget.activation",
                    obj=version,
                )
            agreement = _piece(auth, partner_agreement_document_id)
        for amount in version.amounts.select_related("line"):
            consumed = consumed_amount(amount.line)
            if amount.amount < consumed:
                raise Refused(
                    "BUDGET_BELOW_CONSUMPTION",
                    f"La ligne {amount.line.code} a déjà consommé {consumed} : son nouveau montant ne peut pas être inférieur.",
                    action="budget.activation",
                    obj=version,
                )
        if current is not None:
            current.status = BudgetVersionStatus.SUPERSEDED
            current.save(update_fields=["status"])
        version.status = BudgetVersionStatus.ACTIVE
        version.activated_by_id = auth.user_id
        version.activated_at = timezone.now()
        version.save(update_fields=["status", "activated_by", "activated_at"])
        log(
            auth,
            "budget.version_activated",
            version,
            {
                "number": version.number,
                "replaces": current.number if current else None,
                "partnerAgreementSha256": agreement.checksum_sha256 if agreement else None,
            },
        )
    return version


def _apply_reallocation(auth: AuthContext, realloc: Reallocation) -> BudgetVersion:
    current = active_version(realloc.convention)
    amounts = {a.line_id: a.amount for a in current.amounts.all()}
    if available_amount(realloc.from_line) < realloc.amount:
        raise Refused(
            "BUDGET_INSUFFICIENT",
            "Le disponible de la ligne d'origine ne couvre plus cette réaffectation.",
            action="reallocation.apply",
            obj=realloc,
        )
    current.status = BudgetVersionStatus.SUPERSEDED
    current.save(update_fields=["status"])
    version = BudgetVersion.objects.create(
        convention=realloc.convention,
        number=current.number + 1,
        status=BudgetVersionStatus.ACTIVE,
        reason=f"Réaffectation {realloc.from_line.code} → {realloc.to_line.code} : {realloc.reason}",
        created_by_id=auth.user_id,
        activated_by_id=auth.user_id,
        activated_at=timezone.now(),
    )
    amounts[realloc.from_line_id] = amounts.get(realloc.from_line_id, ZERO) - realloc.amount
    amounts[realloc.to_line_id] = amounts.get(realloc.to_line_id, ZERO) + realloc.amount
    BudgetAmount.objects.bulk_create([BudgetAmount(version=version, line_id=line_id, amount=value) for line_id, value in amounts.items()])
    realloc.status = ReallocationStatus.APPLIED
    realloc.decided_at = timezone.now()
    realloc.resulting_version = version
    realloc.save(update_fields=["status", "decided_at", "resulting_version"])
    log(auth, "reallocation.applied", realloc, {"version": version.number, "amount": str(realloc.amount)})
    return version


@_guarded
def request_reallocation(auth: AuthContext, convention_id, *, from_line_id, to_line_id, amount, reason: str) -> Reallocation:
    _require(auth, "finance:reallocate")
    convention = _get(Convention, convention_id, "Convention introuvable.")
    amount = _positive(amount)
    with transaction.atomic():
        lines = {
            str(line.id): line
            for line in BudgetLine.objects.select_for_update().filter(
                convention=convention, id__in=[parse_uuid(from_line_id), parse_uuid(to_line_id)]
            )
        }
        from_line, to_line = lines.get(str(parse_uuid(from_line_id))), lines.get(str(parse_uuid(to_line_id)))
        if from_line is None or to_line is None or from_line.id == to_line.id:
            raise ValidationError("Choisissez deux lignes distinctes de cette convention.")
        if active_version(convention) is None:
            raise ValidationError("Aucun budget n'est en vigueur pour cette convention.")
        if available_amount(from_line) < amount:
            raise Refused(
                "BUDGET_INSUFFICIENT", "Le disponible de la ligne d'origine est insuffisant.", action="reallocation.request", obj=convention
            )
        threshold = cents(planned_amount(from_line) * convention.reallocation_threshold_pct / Decimal(100))
        requires = amount > threshold
        realloc = Reallocation.objects.create(
            convention=convention,
            from_line=from_line,
            to_line=to_line,
            amount=amount,
            reason=reason,
            requires_partner_agreement=requires,
            # Toujours creee en attente : sous le seuil, `_apply_reallocation` l'applique aussitot (la base fige ensuite la decision).
            status=ReallocationStatus.PENDING_PARTNER,
            requested_by_id=auth.user_id,
        )
        log(
            auth,
            "reallocation.requested",
            realloc,
            {
                "from": from_line.code,
                "to": to_line.code,
                "amount": str(amount),
                "threshold": str(threshold),
                "requiresPartnerAgreement": requires,
            },
        )
        if not requires:
            _apply_reallocation(auth, realloc)
    return realloc


@_guarded
def record_partner_agreement(auth: AuthContext, reallocation_id, *, document_id=None, note: str = "") -> Reallocation:
    """
    Accord du partenaire enregistre AVANT prise d'effet : donne par un utilisateur autorise du
    partenaire lui-meme (espace partenaire), ou consigne par la gestion financiere avec l'accord
    ecrit numerise. La reaffectation est alors appliquee (nouvelle version du budget).
    """
    with transaction.atomic():
        realloc = (
            Reallocation.objects.select_for_update()
            .select_related("convention", "from_line", "to_line")
            .filter(id=parse_uuid(reallocation_id))
            .first()
        )
        if realloc is None:
            raise NotFoundError("Réaffectation introuvable.")
        member = PartnerMember.objects.filter(user_id=auth.user_id, revoked_at__isnull=True, partner_id=realloc.convention.partner_id).first()
        by_partner = member is not None and access.has(auth, "finance:transparency-read")
        if by_partner:
            if not access.mfa_ok(auth):
                raise access.mfa_required_error()
        else:
            if "PARTNER" in auth.roles:
                raise NotFoundError("Réaffectation introuvable.")
            _require(auth, "finance:reallocate")
            if not document_id:
                raise ValidationError("Joignez l'accord écrit du partenaire (PDF ou image).")
        if realloc.status != ReallocationStatus.PENDING_PARTNER:
            raise Refused("INVALID_STATE", "Cette réaffectation n'attend pas d'accord.", action="reallocation.agreement", obj=realloc)
        doc = _piece(auth, document_id) if document_id else None
        realloc.partner_agreement_by_id = auth.user_id
        realloc.partner_agreement_document = doc
        realloc.partner_agreement_note = note
        realloc.partner_agreement_at = timezone.now()
        realloc.save(update_fields=["partner_agreement_by", "partner_agreement_document", "partner_agreement_note", "partner_agreement_at"])
        log(
            auth,
            "reallocation.partner_agreement_recorded",
            realloc,
            {"byPartner": by_partner, "documentSha256": doc.checksum_sha256 if doc else None, "note": note},
        )
        _apply_reallocation(auth, realloc)
    return realloc


def reject_reallocation(auth: AuthContext, reallocation_id, *, reason: str) -> Reallocation:
    with transaction.atomic():
        realloc = Reallocation.objects.select_for_update().select_related("convention").filter(id=parse_uuid(reallocation_id)).first()
        if realloc is None:
            raise NotFoundError("Réaffectation introuvable.")
        is_partner = PartnerMember.objects.filter(
            user_id=auth.user_id, revoked_at__isnull=True, partner_id=realloc.convention.partner_id
        ).exists()
        if is_partner:
            access.assert_access(auth, "finance:transparency-read")
        else:
            if "PARTNER" in auth.roles:
                raise NotFoundError("Réaffectation introuvable.")
            _require(auth, "finance:reallocate")
        if realloc.status != ReallocationStatus.PENDING_PARTNER:
            raise ConflictError("Cette réaffectation n'est plus en attente.")
        realloc.status = ReallocationStatus.REJECTED
        realloc.decided_at = timezone.now()
        realloc.partner_agreement_note = reason
        realloc.save(update_fields=["status", "decided_at", "partner_agreement_note"])
        log(auth, "reallocation.rejected", realloc, {"reason": reason, "byPartner": is_partner})
    return realloc


# --- Recettes (E3) ----------------------------------------------------------------------------------------


def _push_later(object_type: str, object_id) -> None:
    from finance import tasks

    transaction.on_commit(lambda: tasks.push_operation.delay(object_type, str(object_id)))


def record_receipt(
    auth: AuthContext,
    *,
    convention_id,
    account_id,
    received_on: datetime.date,
    amount,
    currency: str,
    label: str,
    payer_reference: str = "",
    proof_document_id=None,
    statement_line: StatementLine | None = None,
    is_example: bool = False,
) -> Receipt:
    """Versement recu, avec preuve jointe (saisie manuelle) ou issu d'un releve importe."""
    _require(auth, "finance:entry")
    convention = _get(Convention, convention_id, "Convention introuvable.")
    account = _get(TreasuryAccount, account_id, "Compte introuvable.")
    amount = _positive(amount)
    proof = None
    if statement_line is None:
        if not proof_document_id:
            raise ValidationError("Joignez la preuve du versement (avis de crédit, bordereau : PDF ou image).")
        proof = _piece(auth, proof_document_id)
    with transaction.atomic():
        receipt = Receipt.objects.create(
            reference=next_reference("REC"),
            convention=convention,
            account=account,
            received_on=received_on,
            label=label,
            payer_reference=payer_reference,
            proof=proof,
            origin=ReceiptOrigin.STATEMENT if statement_line else ReceiptOrigin.MANUAL,
            statement_line=statement_line,
            recorded_by_id=auth.user_id,
            is_example=is_example,
            **rate_fields(amount, _currency(currency), convention.currency, received_on),
        )
        log(
            auth,
            "receipt.recorded",
            receipt,
            {
                "reference": receipt.reference,
                "amount": str(receipt.amount),
                "currency": receipt.currency,
                "rate": str(receipt.rate_value),
                "amountConvention": str(receipt.amount_convention),
                "proofSha256": proof.checksum_sha256 if proof else None,
            },
        )
        _push_later("RECEIPT", receipt.id)
    return receipt


@_guarded
def reverse_receipt(auth: AuthContext, receipt_id, *, reason: str) -> Receipt:
    _require(auth, "finance:entry")
    if not reason.strip():
        raise ValidationError("Le motif de la contre-passation est obligatoire.")
    with transaction.atomic():
        original = Receipt.objects.select_for_update().select_related("convention").filter(id=parse_uuid(receipt_id)).first()
        if original is None:
            raise NotFoundError("Recette introuvable.")
        if original.amount < 0 or Receipt.objects.filter(reverses=original).exists():
            raise Refused(
                "ALREADY_REVERSED",
                "Cette recette est déjà contre-passée (ou est elle-même une contre-passation).",
                action="receipt.reversal",
                obj=original,
            )
        reversal = Receipt.objects.create(
            reference=next_reference("REC"),
            convention=original.convention,
            account=original.account,
            received_on=timezone.localdate(),
            label=f"Contre-passation de {original.reference} : {original.label}"[:240],
            payer_reference=original.payer_reference,
            origin=original.origin,
            reverses=original,
            reason=reason,
            recorded_by_id=auth.user_id,
            amount=-original.amount,
            currency=original.currency,
            rate_id=original.rate_id,
            rate_value=original.rate_value,
            rate_date=original.rate_date,
            amount_usd=-original.amount_usd,
            amount_cdf=-original.amount_cdf,
            amount_convention=-original.amount_convention,
            is_example=original.is_example,
        )
        log(auth, "receipt.reversed", reversal, {"reverses": original.reference, "reason": reason, "amount": str(reversal.amount)})
        _push_later("RECEIPT", reversal.id)
    return reversal


@_guarded
def refuse_modification(auth: AuthContext, obj, attempted: dict):
    """Toute tentative de modification d'une operation validee est refusee ET tracee."""
    raise Refused(
        "IMMUTABLE_ENTRY",
        "Une opération validée ne se modifie pas : corrigez-la par une contre-passation (écriture inverse).",
        action=f"{type(obj).__name__.lower()}.modification",
        obj=obj,
        details={"attemptedFields": sorted(attempted)},
    )


# --- Releves bancaires et Mobile Money -------------------------------------------------------------------


def _check_import_file(data: bytes, filename: str) -> None:
    if len(data) > MAX_IMPORT_BYTES:
        raise ValidationError("Fichier trop volumineux (5 Mo au plus).")
    if not filename.lower().endswith((".csv", ".xlsx")):
        raise ValidationError("Format accepté : CSV ou Excel (.xlsx).")
    if filename.lower().endswith(".xlsx") and not data.startswith(b"PK"):
        raise ValidationError("Le fichier Excel est illisible.")


def import_statement(auth: AuthContext, *, account_id, data: bytes, filename: str) -> StatementImport:
    """Import d'un releve (CSV ou Excel) : chaque credit pourra etre affecte a une convention."""
    from finance.statements import parse_statement

    _require(auth, "finance:entry")
    account = _get(TreasuryAccount, account_id, "Compte introuvable.")
    _check_import_file(data, filename)
    digest = hashlib.sha256(data).hexdigest()
    if StatementImport.objects.filter(account=account, file_sha256=digest).exists():
        raise ConflictError("Ce relevé a déjà été importé pour ce compte.")
    rows, errors = parse_statement(data, filename, account.currency)
    if errors:
        raise ValidationError("Relevé illisible : " + " ".join(errors[:5]))
    stored = put_encrypted_object(data, f"finance/{auth.user_id}", filename)
    with transaction.atomic():
        statement = StatementImport.objects.create(
            account=account,
            original_name=filename[:255],
            storage_key=stored["storage_key"],
            file_sha256=digest,
            row_count=len(rows),
            imported_by_id=auth.user_id,
        )
        StatementLine.objects.bulk_create(
            [
                StatementLine(
                    statement=statement,
                    account=account,
                    row_number=i,
                    line_date=r["date"],
                    label=r["label"],
                    amount=r["amount"],
                    currency=r["currency"],
                    reference=r["reference"],
                )
                for i, r in enumerate(rows, start=1)
            ]
        )
        log(auth, "statement.imported", statement, {"account": account.code, "rows": len(rows), "sha256": digest, "file": filename})
    return statement


def assign_statement_line(auth: AuthContext, line_id, *, convention_id, label: str = "") -> Receipt:
    _require(auth, "finance:entry")
    line = _get(StatementLine, line_id, "Ligne de relevé introuvable.")
    if line.amount <= 0:
        raise ValidationError("Seul un crédit (encaissement) devient une recette.")
    if Receipt.objects.filter(statement_line=line).exists():
        raise ConflictError("Cette ligne de relevé est déjà affectée.")
    if line.currency != line.account.currency and line.currency not in Currency.values:
        raise ValidationError("Devise non prise en charge.")
    return record_receipt(
        auth,
        convention_id=convention_id,
        account_id=line.account_id,
        received_on=line.line_date,
        amount=line.amount,
        currency=line.currency,
        label=label or line.label,
        payer_reference=line.reference,
        statement_line=line,
    )


# --- Circuit de la depense (E4) ---------------------------------------------------------------------------


def _check_commit_scope(auth: AuthContext, line: BudgetLine) -> None:
    if access.has(auth, "finance:commit"):
        _require(auth, "finance:commit")
        return
    _require(auth, "finance:commit-own-project")
    if line.project_id is None or line.project_id not in access.assigned_project_ids(auth.user_id):
        raise NotFoundError("Ligne budgétaire introuvable.")


def _cash_refusal(convention: Convention, means: str, amount_usd: Decimal, obj, action: str) -> None:
    if means == PaymentMeans.ESPECES and amount_usd > convention.cash_ceiling_usd:
        raise Refused(
            "CASH_CEILING_EXCEEDED",
            f"Paiement en espèces refusé : {amount_usd} USD dépasse le plafond de {convention.cash_ceiling_usd} USD par opération. Payez "
            f"par virement ou Mobile Money tracé.",
            action=action,
            obj=obj,
        )


@_guarded
def commit_expense(
    auth: AuthContext,
    *,
    budget_line_id,
    label: str,
    amount,
    currency: str,
    payment_means: str = PaymentMeans.VIREMENT,
    nature_code: str | None = None,
    beneficiary_label: str = "",
    competition_offers: int | None = None,
    origin: str = "",
    origin_id=None,
    project_ref: str = "",
    beneficiary_user_id=None,
    from_module: bool = False,
    operation_date: datetime.date | None = None,
    is_example: bool = False,
) -> Expense:
    """
    Engagement. `from_module` : demande de paiement creee par un autre module (contrat
    `create_payment_request`) ; le demandeur (`auth`) est alors l'engageur au sens de la separation
    des taches, sans droit d'engagement general.
    """
    line = BudgetLine.objects.select_related("convention", "project", "nature", "dispositif").filter(id=parse_uuid(budget_line_id)).first()
    if line is None:
        raise NotFoundError("Ligne budgétaire introuvable.")
    if not from_module:
        _check_commit_scope(auth, line)
    committer_id = auth.user_id
    convention = line.convention
    if convention.status != ConventionStatus.ACTIVE:
        raise ValidationError("La convention est clôturée : aucun nouvel engagement.")
    if payment_means not in PaymentMeans.values:
        raise ValidationError("Moyen de paiement inconnu.")
    nature = ExpenseNature.objects.filter(code=nature_code).first() if nature_code else line.nature
    if nature is None:
        raise ValidationError("Précisez la nature de la dépense.")
    amount = _positive(amount)
    fields = rate_fields(amount, _currency(currency), convention.currency, operation_date or timezone.localdate())
    with transaction.atomic():
        BudgetLine.objects.select_for_update().filter(id=line.id).first()
        if active_version(convention) is None:
            raise ValidationError("Aucun budget n'est en vigueur pour cette convention.")
        _cash_refusal(convention, payment_means, fields["amount_usd"], line, "expense.commitment")
        available = available_amount(line)
        if fields["amount_convention"] > available:
            raise Refused(
                "BUDGET_INSUFFICIENT",
                f"Disponible insuffisant sur la ligne {line.code} : {available} {convention.currency} disponibles, "
                f"{fields['amount_convention']} demandés.",
                action="expense.commitment",
                obj=line,
                details={"available": str(available), "requested": str(fields["amount_convention"])},
            )
        expense = Expense.objects.create(
            reference=next_reference("DEP"),
            convention=convention,
            budget_line=line,
            project=line.project,
            nature=nature,
            label=label,
            beneficiary_label=beneficiary_label,
            beneficiary_user_id=beneficiary_user_id,
            payment_means=payment_means,
            competition_offers=competition_offers,
            origin=origin,
            origin_id=origin_id,
            project_ref=project_ref,
            committed_by_id=parse_uuid(committer_id),
            is_example=is_example,
            **fields,
        )
        log(
            auth,
            "expense.committed",
            expense,
            {
                "reference": expense.reference,
                "line": line.code,
                "amount": str(expense.amount),
                "currency": expense.currency,
                "rate": str(expense.rate_value),
                "amountUsd": str(expense.amount_usd),
                "origin": origin or None,
                "committedBy": str(committer_id),
            },
        )
    return expense


EDITABLE_EXPENSE_FIELDS = ("label", "amount", "currency", "payment_means", "beneficiary_label", "competition_offers")


@_guarded
def update_expense(auth: AuthContext, expense_id, data: dict) -> Expense:
    """Seule une depense encore « engagee » se corrige, par son engageur ; sinon refus trace."""
    with transaction.atomic():
        expense = Expense.objects.select_for_update().select_related("convention", "budget_line").filter(id=parse_uuid(expense_id)).first()
        if expense is None:
            raise NotFoundError("Dépense introuvable.")
        if expense.status != ExpenseStatus.ENGAGEE:
            raise Refused(
                "IMMUTABLE_ENTRY",
                "Une dépense validée ne se modifie pas : corrigez-la par une contre-passation.",
                action="expense.modification",
                obj=expense,
                details={"attemptedFields": sorted(data)},
            )
        if str(expense.committed_by_id) != str(auth.user_id):
            raise ForbiddenError("Seul l'auteur de l'engagement peut le corriger avant validation.")
        _check_commit_scope(auth, expense.budget_line)
        for key in EDITABLE_EXPENSE_FIELDS:
            if key in data:
                setattr(expense, key, data[key])
        amount = _positive(expense.amount)
        fields = rate_fields(amount, _currency(expense.currency), expense.convention.currency, expense.committed_at.date())
        for key, value in fields.items():
            setattr(expense, key, value)
        _cash_refusal(expense.convention, expense.payment_means, expense.amount_usd, expense, "expense.modification")
        if expense.amount_convention > available_amount(expense.budget_line, exclude_expense_id=expense.id):
            raise Refused("BUDGET_INSUFFICIENT", "Disponible insuffisant sur la ligne.", action="expense.modification", obj=expense)
        expense.save()
        log(auth, "expense.updated", expense, {"fields": sorted(data), "amount": str(expense.amount)})
    return expense


def attach_document(auth: AuthContext, expense_id, *, document_id, kind: str) -> ExpenseDocument:
    """Piece rattachee par l'engageur, la gestion financiere ou le chef du projet concerne."""
    if kind not in ExpenseDocumentKind.values:
        raise ValidationError("Type de pièce inconnu.")
    expense = _get(Expense, expense_id, "Dépense introuvable.", select=("budget_line",))
    if auth.is_admin():
        raise ForbiddenError("L'administrateur technique n'a aucun droit de saisie financière.")
    allowed = (
        str(expense.committed_by_id) == str(auth.user_id)
        or access.has(auth, "finance:entry")
        or (access.has(auth, "finance:commit-own-project") and expense.budget_line.project_id in access.assigned_project_ids(auth.user_id))
    )
    if not allowed:
        raise NotFoundError("Dépense introuvable.")
    if not access.mfa_ok(auth):
        raise access.mfa_required_error()
    if expense.status in (ExpenseStatus.REJETEE, ExpenseStatus.CONTREPASSEE):
        raise ConflictError("Cette dépense est close.")
    doc = _piece(auth, document_id)
    with transaction.atomic():
        piece = ExpenseDocument.objects.create(
            expense=expense,
            document=doc,
            kind=kind,
            sha256=doc.checksum_sha256,
            mime_type=doc.mime_type,
            original_name=doc.original_name,
            attached_by_id=auth.user_id,
        )
        log(
            auth,
            "expense.document_attached",
            piece,
            {"expense": expense.reference, "kind": kind, "sha256": doc.checksum_sha256},
            convention_id=expense.convention_id,
        )
    return piece


def _signers(expense: Expense) -> list[ExpenseSignature]:
    return list(expense.signatures.filter(decision=SignatureDecision.APPROVE).order_by("created_at"))


@_guarded
def validate_expense(
    auth: AuthContext, expense_id, *, decision: str, no_conflict_declared: bool | None, conflict_statement: str = "", comment: str = ""
) -> Expense:
    _require(auth, "finance:validate")
    with transaction.atomic():
        expense = Expense.objects.select_for_update().select_related("convention", "budget_line").filter(id=parse_uuid(expense_id)).first()
        if expense is None:
            raise NotFoundError("Dépense introuvable.")
        if expense.status not in (ExpenseStatus.ENGAGEE, ExpenseStatus.A_CONTRESIGNER):
            raise Refused("INVALID_STATE", "Cette dépense n'attend pas de validation.", action="expense.validation", obj=expense)
        if str(expense.committed_by_id) == str(auth.user_id):
            raise Refused(
                "SEPARATION_OF_DUTIES",
                "Séparation des tâches : vous avez engagé cette dépense, vous ne pouvez pas la valider.",
                action="expense.validation",
                obj=expense,
                status=403,
            )
        signers = _signers(expense)
        if any(str(s.user_id) == str(auth.user_id) for s in signers):
            raise Refused(
                "SEPARATION_OF_DUTIES",
                "Séparation des tâches : la seconde signature doit venir d'une autre personne.",
                action="expense.validation",
                obj=expense,
                status=403,
            )
        if no_conflict_declared is None:
            raise Refused(
                "CONFLICT_DECLARATION_REQUIRED",
                "Déclarez l'absence de conflit d'intérêts avant toute validation.",
                action="expense.validation",
                obj=expense,
                status=400,
            )
        if no_conflict_declared is False:
            raise Refused(
                "CONFLICT_OF_INTEREST",
                "Vous avez déclaré un intérêt dans cette dépense : vous ne participez pas à sa décision. Un autre validateur doit l'examiner.",
                action="expense.validation",
                obj=expense,
                status=403,
                details={"statement": conflict_statement},
            )
        step = SignatureStep.SECOND_SIGNATURE if expense.status == ExpenseStatus.A_CONTRESIGNER else SignatureStep.VALIDATION
        if decision == SignatureDecision.REJECT:
            if not comment.strip():
                raise ValidationError("Motivez le rejet.")
            ExpenseSignature.objects.create(
                expense=expense,
                step=step,
                decision=decision,
                user_id=auth.user_id,
                roles=_actor_roles(auth),
                no_conflict_declared=True,
                conflict_statement=conflict_statement,
                comment=comment,
            )
            expense.status = ExpenseStatus.REJETEE
            expense.rejection_reason = comment
            expense.save(update_fields=["status", "rejection_reason", "updated_at"])
            log(auth, "expense.rejected", expense, {"reference": expense.reference, "step": step, "reason": comment})
            return expense
        if decision != SignatureDecision.APPROVE:
            raise ValidationError("Décision inconnue.")
        convention = expense.convention
        if step == SignatureStep.VALIDATION:
            if expense.amount_usd > convention.competition_threshold_usd:
                has_proof = expense.documents.filter(kind=ExpenseDocumentKind.MISE_EN_CONCURRENCE).exists()
                if not has_proof or (expense.competition_offers or 0) < MIN_COMPETING_OFFERS:
                    raise Refused(
                        "COMPETITION_PROOF_REQUIRED",
                        f"Au-delà de {convention.competition_threshold_usd} USD, joignez la preuve de mise en concurrence (au moins "
                        f"{MIN_COMPETING_OFFERS} offres).",
                        action="expense.validation",
                        obj=expense,
                    )
            if expense.amount_convention > available_amount(expense.budget_line, exclude_expense_id=expense.id):
                raise Refused(
                    "BUDGET_INSUFFICIENT", "Le disponible de la ligne ne couvre plus cette dépense.", action="expense.validation", obj=expense
                )
            needs_second = expense.amount_usd > convention.double_signature_threshold_usd
            new_status = ExpenseStatus.A_CONTRESIGNER if needs_second else ExpenseStatus.VALIDEE
        else:
            first_is_direction = any("COORDINATOR" in (s.roles or []) for s in signers)
            if not first_is_direction and not access.has(auth, "finance:validate-final"):
                raise Refused(
                    "DIRECTION_SIGNATURE_REQUIRED",
                    "Au-delà du seuil de double signature, l'une des deux signatures doit être celle de la Coordination Générale.",
                    action="expense.validation",
                    obj=expense,
                    status=403,
                )
            new_status = ExpenseStatus.VALIDEE
        ExpenseSignature.objects.create(
            expense=expense,
            step=step,
            decision=decision,
            user_id=auth.user_id,
            roles=_actor_roles(auth),
            no_conflict_declared=True,
            conflict_statement=conflict_statement,
            comment=comment,
        )
        expense.status = new_status
        expense.save(update_fields=["status", "updated_at"])
        log(
            auth,
            "expense.second_signature" if step == SignatureStep.SECOND_SIGNATURE else "expense.validated",
            expense,
            {"reference": expense.reference, "status": new_status, "amountUsd": str(expense.amount_usd), "noConflictDeclared": True},
        )
        if new_status == ExpenseStatus.VALIDEE:
            _push_later("EXPENSE_COMMITMENT", expense.id)
    return expense


def _signal_payment(expense: Expense, payment: ExpensePayment, signal) -> None:
    payload = {
        "origin": expense.origin or None,
        "origin_id": expense.origin_id,
        "amount": payment.amount,
        "currency": payment.currency,
        "paid_at": payment.created_at,
        "reference": payment.reference or expense.reference,
        "payment_request_id": expense.id,
    }
    if payment.kind == PaymentKind.CONTREPASSATION:
        payload["reason"] = payment.reason
    transaction.on_commit(lambda: signal.send(sender=Expense, **payload))


@_guarded
def pay_expense(auth: AuthContext, expense_id, *, paid_on: datetime.date, means: str, account_id, reference: str = "") -> ExpensePayment:
    from finance.signals import payment_executed

    _require(auth, "finance:pay")
    account = _get(TreasuryAccount, account_id, "Compte introuvable.")
    if means not in PaymentMeans.values:
        raise ValidationError("Moyen de paiement inconnu.")
    with transaction.atomic():
        expense = Expense.objects.select_for_update().select_related("convention").filter(id=parse_uuid(expense_id)).first()
        if expense is None:
            raise NotFoundError("Dépense introuvable.")
        if expense.status == ExpenseStatus.A_CONTRESIGNER:
            raise Refused(
                "DOUBLE_SIGNATURE_REQUIRED",
                "Paiement refusé : au-delà du seuil de la convention, la seconde signature (direction) est obligatoire.",
                action="expense.payment",
                obj=expense,
            )
        if expense.status != ExpenseStatus.VALIDEE:
            raise Refused("NOT_VALIDATED", "Paiement refusé : la dépense n'est pas validée.", action="expense.payment", obj=expense)
        involved = {str(expense.committed_by_id)} | {str(s.user_id) for s in expense.signatures.all()}
        if str(auth.user_id) in involved:
            raise Refused(
                "SEPARATION_OF_DUTIES",
                "Séparation des tâches : vous avez déjà engagé ou validé cette dépense, vous ne pouvez pas la payer.",
                action="expense.payment",
                obj=expense,
                status=403,
            )
        if not expense.documents.filter(kind__in=SUPPORTING_KINDS).exists():
            raise Refused(
                "SUPPORTING_DOCUMENT_REQUIRED",
                "Paiement refusé : aucune pièce justificative (facture, contrat ou état de paiement signé) n'est rattachée.",
                action="expense.payment",
                obj=expense,
            )
        _cash_refusal(expense.convention, means, expense.amount_usd, expense, "expense.payment")
        payment = ExpensePayment.objects.create(
            expense=expense,
            amount=expense.amount,
            currency=expense.currency,
            amount_usd=expense.amount_usd,
            amount_cdf=expense.amount_cdf,
            amount_convention=expense.amount_convention,
            paid_on=paid_on,
            means=means,
            account=account,
            reference=reference,
            paid_by_id=auth.user_id,
        )
        expense.status = ExpenseStatus.PAYEE
        expense.save(update_fields=["status", "updated_at"])
        log(
            auth,
            "expense.paid",
            expense,
            {
                "reference": expense.reference,
                "paymentId": str(payment.id),
                "amount": str(payment.amount),
                "means": means,
                "account": account.code,
                "paymentReference": reference,
            },
        )
        _push_later("EXPENSE_PAYMENT", payment.id)
        _signal_payment(expense, payment, payment_executed)
    return payment


@_guarded
def reverse_payment(auth: AuthContext, expense_id, *, reason: str) -> ExpensePayment:
    from finance.signals import payment_reversed

    _require(auth, "finance:pay")
    if not reason.strip():
        raise ValidationError("Le motif de la contre-passation est obligatoire.")
    with transaction.atomic():
        expense = Expense.objects.select_for_update().filter(id=parse_uuid(expense_id)).first()
        if expense is None:
            raise NotFoundError("Dépense introuvable.")
        original = expense.payments.filter(kind=PaymentKind.VERSEMENT, reversal__isnull=True).first()
        if expense.status != ExpenseStatus.PAYEE or original is None:
            raise Refused("INVALID_STATE", "Seul un paiement exécuté peut être contre-passé.", action="expense.reversal", obj=expense)
        reversal = ExpensePayment.objects.create(
            expense=expense,
            kind=PaymentKind.CONTREPASSATION,
            amount=-original.amount,
            currency=original.currency,
            amount_usd=-original.amount_usd,
            amount_cdf=-original.amount_cdf,
            amount_convention=-original.amount_convention,
            paid_on=timezone.localdate(),
            means=original.means,
            account=original.account,
            reference=f"CP-{original.reference or expense.reference}"[:120],
            reverses=original,
            reason=reason,
            paid_by_id=auth.user_id,
        )
        expense.status = ExpenseStatus.CONTREPASSEE
        expense.save(update_fields=["status", "updated_at"])
        log(auth, "expense.payment_reversed", expense, {"reference": expense.reference, "reason": reason, "amount": str(reversal.amount)})
        _push_later("EXPENSE_PAYMENT", reversal.id)
        _signal_payment(expense, reversal, payment_reversed)
    return reversal


# --- Contrat avec le suivi des boursiers -----------------------------------------------------------------


class PaymentRouteMissing(CodedError):
    def __init__(self, origin: str, project_ref: str):
        super().__init__(
            409,
            "PAYMENT_ROUTE_MISSING",
            f"Aucune ligne budgétaire n'est paramétrée pour les demandes de paiement « {origin} » du projet « {project_ref or '-'} » : "
            "la coordination doit compléter le routage (Coordination > Conventions > Routage des demandes de paiement).",
            {"origin": origin, "projectRef": project_ref},
        )


def resolve_route(origin: str, project_ref: str) -> PaymentRoute:
    """Regle propre au projet, sinon regle par defaut de l'origine (ex. `FOLLOWUP_TRANCHE`, projet = id du dossier)."""
    candidates = [origin]
    for sep in (".", "_"):
        if sep in origin and origin.split(sep, 1)[0] not in candidates:
            candidates.append(origin.split(sep, 1)[0])
    routes = PaymentRoute.objects.filter(active=True, origin__in=candidates).select_related(
        "budget_line__convention", "budget_line__dispositif", "nature"
    )
    for candidate in candidates:
        for ref in (project_ref, ""):
            route = next((r for r in routes if r.origin == candidate and r.project_ref == ref), None)
            if route is not None:
                return route
    raise PaymentRouteMissing(origin, project_ref)


def _user_id(value):
    if value is None:
        return None
    if isinstance(value, User):
        return value.id
    if isinstance(value, AuthContext):
        return parse_uuid(value.user_id)
    return parse_uuid(getattr(value, "id", value))


def create_payment_request(
    *,
    origin: str,
    origin_id: uuid.UUID,
    amount: Decimal,
    currency: str,
    beneficiary_user_id: uuid.UUID,
    project_ref: str,
    label: str,
    requested_by,
) -> Expense:
    """
    Demande de paiement venant d'un autre module (ex. tranche de bourse validee sur livrable) : elle
    entre dans le circuit a l'etape « engagee » sur la ligne de la table de routage, puis suit la
    validation et le paiement par les fonctions financieres. Idempotente sur (origin, origin_id) :
    un second appel renvoie la meme demande (409 si le montant ou la devise different).

    `requested_by` : User, AuthContext ou identifiant. Le demandeur ne peut ensuite ni valider ni
    payer cette demande (separation des taches). Erreurs : 409 PAYMENT_ROUTE_MISSING (aucune ligne
    parametree), 409 BUDGET_INSUFFICIENT, 400 VALIDATION_ERROR (montant, devise, taux BCC absent).
    """
    origin = (origin or "").strip()
    if not origin or origin_id is None:
        raise ValidationError("Origine de la demande de paiement manquante.")
    origin_uuid = parse_uuid(origin_id)
    existing = Expense.objects.filter(origin=origin, origin_id=origin_uuid).first()
    if existing is not None:
        if cents(existing.amount) != cents(amount) or existing.currency != currency:
            raise ConflictError("Une demande de paiement existe déjà pour cet objet avec un autre montant.")
        return existing
    requester_id = _user_id(requested_by)
    if requester_id is None or not User.objects.filter(id=requester_id).exists():
        raise ValidationError("Demandeur inconnu.")
    route = resolve_route(origin, project_ref)
    if origin.upper().startswith("FOLLOWUP") and route.budget_line.dispositif.code != "MEMOIRE_PROJET":
        raise ValidationError("La ligne paramétrée pour les bourses doit relever du dispositif « Mémoire-projet d'entreprise ».")
    requester = AuthContext(
        user_id=str(requester_id),
        roles=list(UserRoleAssignment.objects.filter(user_id=requester_id).values_list("role", flat=True)),
        mfa_verified=True,
    )
    return commit_expense(
        requester,
        budget_line_id=route.budget_line_id,
        label=(label or "Demande de paiement")[:240],
        amount=amount,
        currency=currency,
        nature_code=route.nature.code,
        beneficiary_label="Bénéficiaire individuel (donnée personnelle protégée)",
        origin=origin,
        origin_id=origin_uuid,
        project_ref=project_ref,
        beneficiary_user_id=_user_id(beneficiary_user_id),
        from_module=True,
    )
