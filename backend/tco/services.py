"""
Regles metier des dossiers TCO : versions en ajout seul, concurrence optimiste,
soumission signee, echanges avec le Jury Special, parametres et taux de change.
"""

import datetime
import decimal

from django.core.exceptions import ObjectDoesNotExist
from django.db import IntegrityError, transaction
from django.db.models import Max
from django.utils import timezone

from accounts.models import User
from core.audit import write_audit_log
from core.enums import UserStatus
from core.errors import CodedError, ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext
from core.serialization import to_json_value
from notifications.services import enqueue_notification
from tco import access, engine
from tco.engine import schema as sc
from tco.engine.fingerprint import sha256_hex
from tco.models import (
    Currency,
    DossierStatus,
    ExchangeRate,
    RateSource,
    ReferenceParameterSet,
    ReviewDecision,
    TcoComment,
    TcoDossier,
    TcoReview,
    TcoSignature,
    TcoVersion,
)

TOOL_PERMISSIONS = {"DO": "tco:use-do", "PME": "tco:use-pme", "ETU": "tco:use-etu"}
EDITABLE = [DossierStatus.DRAFT, DossierStatus.CHANGES_REQUESTED]
DECLARATION = (
    "Je certifie que les hypothèses de cette version sont sincères et établies de bonne foi à partir des informations dont je dispose, "
    "et que je les soumets au Jury Spécial sous mon nom. Toute modification ultérieure fera l'objet d'une nouvelle version."
)
FINANCE_LABELS = {f["key"]: f["label"] for f in engine.FINANCE_FIELDS}


# --- Lectures de reference -------------------------------------------------------------------------


def active_parameter_set() -> ReferenceParameterSet:
    pset = ReferenceParameterSet.objects.filter(is_active=True).first() or ReferenceParameterSet.objects.order_by("-version").first()
    if pset is None:  # base vierge sans la migration d'amorcage : on recree la version 1
        pset = ReferenceParameterSet.objects.create(version=1, values=engine.DEFAULT_PARAMS, note="Valeurs des prototypes.", is_active=True)
    return pset


def params_of(pset: ReferenceParameterSet) -> dict:
    return engine.resolve(pset.values)


def allowed_tools(auth: AuthContext) -> list[str]:
    return [tool for tool, perm in TOOL_PERMISSIONS.items() if auth.has(perm)]


def assert_tool(auth: AuthContext, tool: str, tab: str | None = None) -> None:
    if tool not in TOOL_PERMISSIONS or (tab is not None and not engine.is_valid(tool, tab)):
        raise NotFoundError("Outil ou onglet inconnu.")
    if not auth.has(TOOL_PERMISSIONS[tool]):
        raise ForbiddenError(f"Permission manquante : {TOOL_PERMISSIONS[tool]}")


def default_organisation(user: User) -> str:
    for attr, field in (
        ("company_profile", "name"),
        ("mentor_profile", "organization"),
        ("partner_profile", "organization_name"),
        ("investor_profile", "name"),
    ):
        try:
            value = getattr(getattr(user, attr), field)
        except (ObjectDoesNotExist, AttributeError):
            continue
        if value:
            return value[:200]
    try:
        university = user.student_profile.university
        if university is not None:
            return university.name[:200]
    except (ObjectDoesNotExist, AttributeError):
        pass
    return ""


def latest_rate() -> ExchangeRate | None:
    return ExchangeRate.objects.order_by("-date", "-created_at").first()


def resolve_rate(rate_id, currency: str, pay: str) -> ExchangeRate | None:
    """Taux exige si la saisie est en CDF ou si l'offre locale est payee en CDF ; le plus recent par defaut."""
    rate = None
    if rate_id:
        rate = ExchangeRate.objects.filter(id=rate_id).first()
        if rate is None:
            raise ValidationError("Taux de change introuvable.")
    needed = currency == Currency.CDF or str(pay).startswith("CDF")
    if needed and rate is None:
        rate = latest_rate()
        if rate is None:
            raise ValidationError("Aucun taux de change BCC n'est enregistré : saisie en CDF impossible pour le moment.")
    return rate


def rate_json(rate: ExchangeRate | None) -> dict | None:
    if rate is None:
        return None
    return {
        "id": str(rate.id),
        "date": rate.date.isoformat(),
        "rate": _decimal_str(rate.rate),
        "source": rate.source,
        "sourceLabel": RateSource(rate.source).label,
        "note": rate.note,
        "createdAt": to_json_value(rate.created_at),
    }


def _decimal_str(value) -> str | None:
    if value is None:
        return None
    return format(decimal.Decimal(value).normalize(), "f")


# --- Calcul ---------------------------------------------------------------------------------------------


def evaluate(tool: str, tab: str, hypotheses, finances, currency: str, rate: ExchangeRate | None, params: dict) -> tuple[dict, dict, dict]:
    """(hypotheses normalisees telles que saisies, finances normalisees, resultat du moteur en USD)."""
    hyp = engine.normalize(tool, tab, hypotheses, params)
    fin = engine.normalize_finances(finances)
    usd_hyp = engine.to_usd(tool, tab, hyp, float(rate.rate), params) if currency == Currency.CDF else hyp
    return hyp, fin, engine.compute(tool, tab, usd_hyp, fin, params)


def preview(auth: AuthContext, data: dict) -> dict:
    tool, tab = data["tool"], data["tab"]
    assert_tool(auth, tool, tab)
    currency = data.get("currency") or Currency.USD
    fin_in = data.get("finances") or {}
    rate = resolve_rate(data.get("exchange_rate_id"), currency, fin_in.get("pay", "USD"))
    pset = active_parameter_set()
    hyp, fin, out = evaluate(tool, tab, data.get("hypotheses") or {}, fin_in, currency, rate, params_of(pset))
    return {**out, "hypotheses": hyp, "finances": fin, "currency": currency, "paramsVersion": pset.version, "exchangeRate": rate_json(rate)}


# --- Empreinte ------------------------------------------------------------------------------------------


def fingerprint_payload(
    *, dossier: TcoDossier, number: int, hypotheses, finances, currency, rate_value, rate_date, rate_source, params_version, author, organisation
) -> dict:
    return {
        "dossier": str(dossier.id),
        "outil": dossier.tool,
        "onglet": dossier.tab,
        "version": number,
        "hypotheses": hypotheses,
        "finances": finances,
        "devise": currency,
        "tauxDeChange": None
        if rate_value is None
        else {
            "valeur": _decimal_str(rate_value),
            "date": rate_date.isoformat() if rate_date else None,
            "source": rate_source,
        },
        "versionParametres": params_version,
        "auteur": author,
        "organisation": organisation,
    }


def version_fingerprint(v: TcoVersion) -> str:
    return sha256_hex(
        fingerprint_payload(
            dossier=v.dossier,
            number=v.number,
            hypotheses=v.hypotheses,
            finances=v.finances,
            currency=v.currency,
            rate_value=v.exchange_rate_value,
            rate_date=v.exchange_rate_date,
            rate_source=v.exchange_rate_source or None,
            params_version=v.params_version,
            author=v.author_name,
            organisation=v.author_organisation,
        )
    )


# --- Dossiers -------------------------------------------------------------------------------------------


def get_dossier(auth: AuthContext, dossier_id) -> TcoDossier:
    dossier = TcoDossier.objects.select_related("owner").filter(id=dossier_id).first()
    if dossier is None or not access.can_view(auth, dossier):
        # 404 plutot que 403 : on ne revele pas l'existence d'un dossier hors perimetre.
        raise NotFoundError("Dossier introuvable.")
    return dossier


def list_dossiers(auth: AuthContext, scope: str):
    qs = TcoDossier.objects.select_related("owner").annotate(latest_number=Max("versions__number"))
    if scope == "own":
        return qs.filter(owner_id=auth.user_id)
    if scope == "jury":
        if not (auth.has("tco:review") or auth.has("tco:read-all")):
            raise ForbiddenError("Permission manquante : tco:review")
        return qs.filter(status__in=access.REVIEWABLE)
    if scope == "supervised":
        if not auth.has("tco:read-supervised"):
            raise ForbiddenError("Permission manquante : tco:read-supervised")
        return qs.filter(id__in=access.supervised_dossier_ids(auth))
    if scope == "shared":
        # Argumentaires que des MPME ont partages avec l'appelant (partages non revoques).
        return qs.filter(shares__recipient_id=auth.user_id, shares__revoked_at__isnull=True).distinct()
    raise ValidationError("Perimetre inconnu.")


def latest_version(dossier: TcoDossier) -> TcoVersion | None:
    return dossier.versions.select_related("signature", "dossier").order_by("-number").first()


def flags(auth: AuthContext, dossier: TcoDossier, latest: TcoVersion | None) -> dict:
    owner = str(dossier.owner_id) == auth.user_id
    can_edit = owner and dossier.status in EDITABLE and auth.has(TOOL_PERMISSIONS[dossier.tool])
    signed = latest is not None and _has_signature(latest)
    return {
        "can_edit": can_edit,
        "can_submit": can_edit and latest is not None and not signed,
        "can_comment": owner
        or (dossier.status in access.REVIEWABLE and auth.has("tco:review"))
        or access.is_supervisor_of(auth, dossier)
        or access.is_shared_with(auth, dossier),
        "can_decide": dossier.status == DossierStatus.SUBMITTED and auth.has("tco:review"),
    }


def _has_signature(version: TcoVersion) -> bool:
    try:
        return version.signature is not None
    except ObjectDoesNotExist:
        return False


def create_dossier(auth: AuthContext, data: dict) -> TcoDossier:
    tool, tab = data["tool"], data["tab"]
    assert_tool(auth, tool, tab)
    application = None
    if data.get("application_id"):
        from applications.models import Application

        application = Application.objects.filter(id=data["application_id"]).first()
        if application is None or str(application.user_id) != auth.user_id:
            raise ForbiddenError("Seul le titulaire de la candidature peut y rattacher un dossier TCO.")
    with transaction.atomic():
        dossier = TcoDossier.objects.create(owner_id=auth.user_id, tool=tool, tab=tab, title=data["title"].strip(), application=application)
        write_audit_log(
            user_id=auth.user_id,
            action="tco.dossier_created",
            resource_type="TcoDossier",
            resource_id=dossier.id,
            after={"tool": tool, "tab": tab, "applicationId": str(application.id) if application else None},
        )
        if data.get("hypotheses") is not None:
            save_version(auth, dossier.id, {**data, "base_version": 0})
    return dossier


def save_version(auth: AuthContext, dossier_id, data: dict) -> TcoVersion:
    """Nouvelle version (jamais de mise a jour) ; 409 si `base_version` n'est pas la derniere ou si le dossier est fige."""
    with transaction.atomic():
        dossier = TcoDossier.objects.select_for_update().filter(id=dossier_id).first()
        if dossier is None or not access.can_view(auth, dossier):
            raise NotFoundError("Dossier introuvable.")
        if str(dossier.owner_id) != auth.user_id:
            raise ForbiddenError("Seul le porteur du dossier peut enregistrer une version.")
        assert_tool(auth, dossier.tool)
        if dossier.status not in EDITABLE:
            raise ConflictError("Ce dossier est soumis au Jury Spécial : ses hypothèses sont figées.")
        previous = dossier.versions.order_by("-number").first()
        latest_number = previous.number if previous else 0
        if data["base_version"] != latest_number:
            raise CodedError(
                409,
                "CONFLICT",
                "Une version plus récente a été enregistrée entre-temps : rechargez le dossier.",
                {"latestVersion": latest_number},
            )
        currency = data.get("currency") or Currency.USD
        fin_in = data.get("finances") or {}
        rate = resolve_rate(data.get("exchange_rate_id"), currency, fin_in.get("pay", "USD"))
        pset = active_parameter_set()
        params = params_of(pset)
        hyp, fin, out = evaluate(dossier.tool, dossier.tab, data.get("hypotheses") or {}, fin_in, currency, rate, params)
        user = User.objects.get(id=auth.user_id)
        organisation = (
            (data.get("organisation") or "").strip()[:200] or (previous.author_organisation if previous else "") or default_organisation(user)
        )
        number = latest_number + 1
        rate_value, rate_date, rate_source = (rate.rate, rate.date, rate.source) if rate else (None, None, "")
        fingerprint = sha256_hex(
            fingerprint_payload(
                dossier=dossier,
                number=number,
                hypotheses=hyp,
                finances=fin,
                currency=currency,
                rate_value=rate_value,
                rate_date=rate_date,
                rate_source=rate_source or None,
                params_version=pset.version,
                author=user.full_name,
                organisation=organisation,
            )
        )
        changes = diff_versions(dossier, previous, hyp, fin, currency, rate_value, params) if previous else []
        try:
            with transaction.atomic():
                version = TcoVersion.objects.create(
                    dossier=dossier,
                    number=number,
                    hypotheses=hyp,
                    finances=fin,
                    currency=currency,
                    exchange_rate=rate,
                    exchange_rate_value=rate_value,
                    exchange_rate_date=rate_date,
                    exchange_rate_source=rate_source,
                    parameter_set=pset,
                    params_version=pset.version,
                    results=out,
                    fingerprint=fingerprint,
                    changes=changes,
                    note=(data.get("note") or "").strip()[:500],
                    author_name=user.full_name,
                    author_organisation=organisation,
                    created_by_id=auth.user_id,
                )
        except IntegrityError as exc:  # pragma: no cover - le verrou de ligne l'empeche ; filet de securite
            raise CodedError(409, "CONFLICT", "Version deja enregistree.", {"latestVersion": latest_number}) from exc
        dossier.save(update_fields=["updated_at"])
        write_audit_log(
            user_id=auth.user_id,
            action="tco.version_saved",
            resource_type="TcoDossier",
            resource_id=dossier.id,
            after={"version": number, "fingerprint": fingerprint, "changes": len(changes), "paramsVersion": pset.version},
        )
    return version


def diff_versions(dossier: TcoDossier, previous: TcoVersion, hyp: dict, fin: dict, currency: str, rate_value, params: dict) -> list[dict]:
    """Champs modifies : [{path, label, old, new}] ; libelles tires du schema du formulaire."""
    schema = engine.form_schema(dossier.tool, dossier.tab, params)
    old_hyp = engine.normalize(dossier.tool, dossier.tab, previous.hypotheses, params)
    old = {path: (label, value) for path, label, value in sc.flatten(schema, old_hyp)}
    changes = []
    for path, label, value in sc.flatten(schema, hyp):
        before = old.get(path, (label, None))[1]
        if before != value:
            changes.append({"path": f"hypotheses.{path}", "label": label, "old": before, "new": value})
    old_fin = engine.normalize_finances(previous.finances)
    for key, label in FINANCE_LABELS.items():
        if old_fin.get(key) != fin.get(key):
            changes.append({"path": f"finances.{key}", "label": label, "old": old_fin.get(key), "new": fin.get(key)})
    if previous.currency != currency:
        changes.append({"path": "currency", "label": "Devise de saisie", "old": previous.currency, "new": currency})
    if _decimal_str(previous.exchange_rate_value) != _decimal_str(rate_value):
        changes.append(
            {
                "path": "exchangeRate",
                "label": "Taux de change (CDF pour 1 USD)",
                "old": _decimal_str(previous.exchange_rate_value),
                "new": _decimal_str(rate_value),
            }
        )
    return changes


def get_version(dossier: TcoDossier, number: int) -> TcoVersion:
    version = dossier.versions.select_related("dossier").filter(number=number).first()
    if version is None:
        raise NotFoundError("Version introuvable.")
    return version


def history(dossier: TcoDossier) -> list[dict]:
    out = []
    for v in dossier.versions.order_by("-number"):
        if v.number == 1:
            out.append(
                {
                    "version": 1,
                    "path": None,
                    "label": "Création de la version 1",
                    "old": None,
                    "new": None,
                    "author_name": v.author_name,
                    "created_by": str(v.created_by_id),
                    "at": v.created_at,
                }
            )
            continue
        for change in v.changes:
            out.append({"version": v.number, **change, "author_name": v.author_name, "created_by": str(v.created_by_id), "at": v.created_at})
    return out


# --- Soumission, commentaires, decision -----------------------------------------------------------------


def submit(auth: AuthContext, dossier_id, number: int) -> TcoSignature:
    with transaction.atomic():
        dossier = TcoDossier.objects.select_for_update().filter(id=dossier_id).first()
        if dossier is None or not access.can_view(auth, dossier):
            raise NotFoundError("Dossier introuvable.")
        if str(dossier.owner_id) != auth.user_id:
            raise ForbiddenError("Seul le porteur du dossier peut le soumettre.")
        assert_tool(auth, dossier.tool)
        if dossier.status not in EDITABLE:
            raise ConflictError("Ce dossier est déjà soumis au Jury Spécial.")
        latest = latest_version(dossier)
        if latest is None:
            raise ConflictError("Enregistrez au moins une version avant de soumettre.")
        if latest.number != number:
            raise CodedError(409, "CONFLICT", "Seule la dernière version enregistrée peut être soumise.", {"latestVersion": latest.number})
        if _has_signature(latest):
            raise ConflictError("Cette version est déjà signée.")
        if version_fingerprint(latest) != latest.fingerprint:
            mismatch = latest
        else:
            mismatch = None
            signature = _sign(auth, dossier, latest)
    if mismatch is not None:
        # Journalise hors de la transaction annulee : la tentative doit rester tracee.
        write_audit_log(
            user_id=auth.user_id,
            action="tco.fingerprint_mismatch",
            resource_type="TcoVersion",
            resource_id=mismatch.id,
            after={"stored": mismatch.fingerprint},
        )
        raise ConflictError("Empreinte non conforme : la version enregistrée a été altérée, la soumission est refusée.")
    return signature


def _sign(auth: AuthContext, dossier: TcoDossier, latest: TcoVersion) -> TcoSignature:
    user = User.objects.get(id=auth.user_id)
    signature = TcoSignature.objects.create(
        version=latest,
        signer_id=auth.user_id,
        signer_name=user.full_name,
        signer_organisation=latest.author_organisation,
        fingerprint=latest.fingerprint,
        declaration=DECLARATION,
    )
    dossier.status = DossierStatus.SUBMITTED
    dossier.submitted_at = timezone.now()
    dossier.save(update_fields=["status", "submitted_at", "updated_at"])
    write_audit_log(
        user_id=auth.user_id,
        action="tco.version_submitted",
        resource_type="TcoDossier",
        resource_id=dossier.id,
        after={"version": latest.number, "fingerprint": latest.fingerprint},
    )
    for jury_id in jury_member_ids():
        enqueue_notification(
            user_id=jury_id,
            type="TCO_SUBMITTED",
            channel="IN_APP",
            title="Dossier TCO soumis",
            body=(
                f"« {dossier.title} » ({engine.TOOL_LABELS[dossier.tool]}, {engine.TAB_LABELS[dossier.tab]}) attend l'examen du Jury Spécial."
            ),
            metadata={"dossierId": str(dossier.id), "version": latest.number},
        )
    return signature


def jury_member_ids() -> list[str]:
    return [str(i) for i in User.objects.filter(roles__role="JURY", status=UserStatus.ACTIVE).values_list("id", flat=True).distinct()]


def role_label(auth: AuthContext, dossier: TcoDossier) -> str:
    if str(dossier.owner_id) == auth.user_id:
        return "Porteur du dossier"
    if auth.has("tco:review"):
        return "Jury Spécial"
    if access.is_supervisor_of(auth, dossier):
        return "Encadrement"
    if access.is_shared_with(auth, dossier):
        return "Donneur d'ordre destinataire"
    return "Administration"


def add_comment(auth: AuthContext, dossier_id, data: dict) -> TcoComment:
    dossier = get_dossier(auth, dossier_id)
    latest = latest_version(dossier)
    if not flags(auth, dossier, latest)["can_comment"]:
        raise ForbiddenError("Vous ne pouvez pas commenter ce dossier.")
    version = None
    if data.get("version") is not None:
        version = get_version(dossier, data["version"])
    with transaction.atomic():
        comment = TcoComment.objects.create(
            dossier=dossier,
            version=version,
            author_id=auth.user_id,
            author_role_label=role_label(auth, dossier),
            body=data["body"].strip(),
            field_path=(data.get("field_path") or None),
        )
        write_audit_log(
            user_id=auth.user_id,
            action="tco.comment_added",
            resource_type="TcoDossier",
            resource_id=dossier.id,
            after={"commentId": str(comment.id), "version": version.number if version else None},
        )
        recipients = set()
        if str(dossier.owner_id) != auth.user_id:
            recipients.add(str(dossier.owner_id))
        else:
            recipients.update(str(a) for a in dossier.comments.exclude(author_id=auth.user_id).values_list("author_id", flat=True))
            recipients.update(str(a) for a in dossier.reviews.values_list("decided_by_id", flat=True))
        for user_id in recipients:
            enqueue_notification(
                user_id=user_id,
                type="TCO_COMMENTED",
                channel="IN_APP",
                title="Nouveau commentaire sur un dossier TCO",
                body=f"{comment.author_role_label} a commenté « {dossier.title} ».",
                metadata={"dossierId": str(dossier.id), "commentId": str(comment.id)},
            )
    return comment


def decide(auth: AuthContext, dossier_id, decision: str, comment: str) -> TcoReview:
    if not auth.has("tco:review"):
        raise ForbiddenError("Permission manquante : tco:review")
    with transaction.atomic():
        dossier = TcoDossier.objects.select_for_update().filter(id=dossier_id).first()
        if dossier is None or not access.can_view(auth, dossier):
            raise NotFoundError("Dossier introuvable.")
        if dossier.status != DossierStatus.SUBMITTED:
            raise ConflictError("Seul un dossier soumis peut faire l'objet d'une décision.")
        if decision == ReviewDecision.REQUEST_CHANGES and len(comment.strip()) < 10:
            raise ValidationError("Motivez la demande de correction (10 caractères au moins).")
        latest = latest_version(dossier)
        review = TcoReview.objects.create(
            dossier=dossier, version=latest, decided_by_id=auth.user_id, decision=decision, comment=comment.strip()
        )
        dossier.status = DossierStatus.CHANGES_REQUESTED if decision == ReviewDecision.REQUEST_CHANGES else DossierStatus.ACCEPTED
        dossier.save(update_fields=["status", "updated_at"])
        write_audit_log(
            user_id=auth.user_id,
            action="tco.decision",
            resource_type="TcoDossier",
            resource_id=dossier.id,
            after={"decision": decision, "version": latest.number, "status": dossier.status},
        )
        if decision == ReviewDecision.REQUEST_CHANGES:
            enqueue_notification(
                user_id=dossier.owner_id,
                type="TCO_CHANGES_REQUESTED",
                channel="IN_APP",
                title="Correction demandée sur votre dossier TCO",
                body=f"Le Jury Spécial demande une correction de « {dossier.title} » : {comment.strip()}",
                metadata={"dossierId": str(dossier.id), "version": latest.number},
            )
        else:
            # Rapport PDF de la version acceptee range dans « Mes documents officiels » du porteur.
            from documents.official import issue_tco_report, safely

            version_id = latest.id
            transaction.on_commit(lambda: safely(issue_tco_report, version_id))
            enqueue_notification(
                user_id=dossier.owner_id,
                type="TCO_ACCEPTED",
                channel="IN_APP",
                title="Dossier TCO accepté",
                body=f"Le Jury Spécial a accepté « {dossier.title} » (version {latest.number}).",
                metadata={"dossierId": str(dossier.id), "version": latest.number},
            )
    return review


# --- Verification publique ------------------------------------------------------------------------------


def verify(fingerprint: str) -> TcoVersion:
    version = TcoVersion.objects.select_related("dossier").filter(fingerprint=fingerprint.lower()).first()
    if version is None:
        raise NotFoundError("Aucune version ne correspond à cette empreinte.")
    return version


# --- Parametres de reference et taux de change ------------------------------------------------------------


def publish_parameters(auth: AuthContext, values: dict, note: str) -> ReferenceParameterSet:
    with transaction.atomic():
        current = ReferenceParameterSet.objects.select_for_update().filter(is_active=True).first()
        last = ReferenceParameterSet.objects.aggregate(m=Max("version"))["m"] or 0
        if current:
            current.is_active = False
            current.save(update_fields=["is_active"])
        pset = ReferenceParameterSet.objects.create(
            version=last + 1, values=values, note=note.strip(), created_by_id=auth.user_id, is_active=True
        )
        write_audit_log(
            user_id=auth.user_id,
            action="tco.parameters_published",
            resource_type="ReferenceParameterSet",
            resource_id=pset.id,
            before={"version": current.version} if current else None,
            after={"version": pset.version, "values": values},
        )
    return pset


def record_rate(*, date: datetime.date, rate, source: str, note: str = "", user_id=None) -> ExchangeRate:
    with transaction.atomic():
        if ExchangeRate.objects.filter(date=date, source=source).exists():
            raise ConflictError("Un taux est déjà enregistré pour cette date et cette source.")
        record = ExchangeRate.objects.create(date=date, rate=rate, source=source, note=note.strip()[:300], entered_by_id=user_id)
        write_audit_log(
            user_id=user_id,
            action="tco.exchange_rate_recorded",
            resource_type="ExchangeRate",
            resource_id=record.id,
            after={"date": date.isoformat(), "rate": _decimal_str(record.rate), "source": source},
        )
    return record
