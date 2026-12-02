"""
Dossiers TCO : partage avec un donneur d'ordre, duplication et comparaison de versions
(dossier des contenus v1.8, Partie C, « Regles d'integration »).

- Partage : « une entreprise donneuse d'ordre ne voit les resultats d'une MPME que si celle-ci
  les lui partage ». Le porteur d'un argumentaire MPME choisit un compte donneur d'ordre ou
  entreprise (recherche par raison sociale) ; le destinataire lit le dossier et le commente,
  sans pouvoir le modifier. Le partage est revocable ; partage et revocation sont journalises.
- Duplication : un nouveau dossier repart d'une version (ses hypotheses deviennent la version 1).
- Comparaison : hypotheses et resultats de deux versions, cote a cote.
"""

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from accounts.models import User
from core.audit import write_audit_log
from core.enums import UserStatus
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext
from notifications.services import enqueue_notification
from tco import engine, services
from tco.engine import schema as sc
from tco.models import TcoDossier, TcoShare, TcoTool

RECIPIENT_ROLES = ("PRINCIPAL", "COMPANY")
SHAREABLE_TOOLS = (TcoTool.PME,)


# --- Partage -------------------------------------------------------------------------------------------------


def _recipient_name(user: User) -> str:
    from documents.official import company_name_of

    return company_name_of(user) or user.full_name


def search_recipients(auth: AuthContext, query: str) -> list[dict]:
    """Comptes donneurs d'ordre ou entreprises actifs dont la raison sociale contient `query` (10 au plus)."""
    query = (query or "").strip()
    if len(query) < 2:
        return []
    users = (
        User.objects.filter(roles__role__in=RECIPIENT_ROLES, status=UserStatus.ACTIVE)
        .filter(Q(company_profile__name__icontains=query) | Q(evaluated_entities__name__icontains=query, evaluated_entities__kind="PRINCIPAL"))
        .exclude(id=auth.user_id)
        .distinct()[:10]
    )
    return [{"user_id": str(u.id), "name": _recipient_name(u)} for u in users]


def share_json(share: TcoShare) -> dict:
    return {
        "id": str(share.id),
        "recipient_id": str(share.recipient_id),
        "recipient_name": share.recipient_name,
        "created_at": share.created_at.isoformat(),
        "revoked_at": share.revoked_at.isoformat() if share.revoked_at else None,
    }


def _owned(auth: AuthContext, dossier_id) -> TcoDossier:
    dossier = services.get_dossier(auth, dossier_id)
    if str(dossier.owner_id) != auth.user_id:
        raise ForbiddenError("Seul le porteur du dossier peut le partager.")
    return dossier


def list_shares(auth: AuthContext, dossier_id) -> list[TcoShare]:
    dossier = _owned(auth, dossier_id)
    return list(dossier.shares.order_by("-created_at"))


def share(auth: AuthContext, dossier_id, recipient_id) -> TcoShare:
    dossier = _owned(auth, dossier_id)
    if dossier.tool not in SHAREABLE_TOOLS:
        raise ValidationError("Seul un argumentaire TCO de MPME se partage avec un donneur d'ordre.")
    recipient = User.objects.filter(id=recipient_id, status=UserStatus.ACTIVE, roles__role__in=RECIPIENT_ROLES).distinct().first()
    if recipient is None or str(recipient.id) == auth.user_id:
        raise NotFoundError("Donneur d'ordre introuvable.")
    try:
        with transaction.atomic():
            created = TcoShare.objects.create(
                dossier=dossier, recipient=recipient, recipient_name=_recipient_name(recipient)[:200], shared_by_id=auth.user_id
            )
            write_audit_log(
                user_id=auth.user_id,
                action="tco.shared",
                resource_type="TcoDossier",
                resource_id=dossier.id,
                after={"shareId": str(created.id), "recipientId": str(recipient.id)},
            )
            enqueue_notification(
                user_id=recipient.id,
                type="STATUS_CHANGED",
                channel="IN_APP",
                title="Argumentaire TCO partagé avec vous",
                body=f"{services.default_organisation(dossier.owner) or dossier.owner.full_name} vous partage « {dossier.title} ».",
                metadata={"kind": "TCO_SHARED", "dossierId": str(dossier.id)},
            )
    except IntegrityError as exc:
        raise ConflictError("Ce dossier est déjà partagé avec ce donneur d'ordre.") from exc
    return created


def revoke_share(auth: AuthContext, dossier_id, share_id) -> TcoShare:
    dossier = _owned(auth, dossier_id)
    with transaction.atomic():
        target = TcoShare.objects.select_for_update().filter(id=share_id, dossier=dossier).first()
        if target is None:
            raise NotFoundError("Partage introuvable.")
        if target.revoked_at is not None:
            raise ConflictError("Ce partage est déjà révoqué.")
        target.revoked_at = timezone.now()
        target.revoked_by_id = auth.user_id
        target.save(update_fields=["revoked_at", "revoked_by"])
        write_audit_log(
            user_id=auth.user_id,
            action="tco.share_revoked",
            resource_type="TcoDossier",
            resource_id=dossier.id,
            after={"shareId": str(target.id), "recipientId": str(target.recipient_id)},
        )
    return target


# --- Duplication ------------------------------------------------------------------------------------------------


def duplicate(auth: AuthContext, dossier_id, number: int, title: str) -> TcoDossier:
    source = services.get_dossier(auth, dossier_id)
    if str(source.owner_id) != auth.user_id:
        raise ForbiddenError("Seul le porteur du dossier peut le dupliquer.")
    services.assert_tool(auth, source.tool)
    version = services.get_version(source, number)
    with transaction.atomic():
        copy = TcoDossier.objects.create(
            owner_id=auth.user_id, tool=source.tool, tab=source.tab, title=title.strip(), application=source.application
        )
        write_audit_log(
            user_id=auth.user_id,
            action="tco.dossier_duplicated",
            resource_type="TcoDossier",
            resource_id=copy.id,
            after={"sourceDossierId": str(source.id), "sourceVersion": version.number},
        )
        services.save_version(
            auth,
            copy.id,
            {
                "base_version": 0,
                "hypotheses": version.hypotheses,
                "finances": version.finances,
                "currency": version.currency,
                "exchange_rate_id": version.exchange_rate_id,
                "note": f"Copie de « {source.title[:120]} », version {version.number}",
                "organisation": version.author_organisation,
            },
        )
    return copy


# --- Comparaison --------------------------------------------------------------------------------------------------


def compare(dossier: TcoDossier, a: int, b: int) -> dict:
    va, vb = services.get_version(dossier, a), services.get_version(dossier, b)
    params = services.params_of(services.active_parameter_set())
    schema = engine.form_schema(dossier.tool, dossier.tab, params)
    hyp_a = dict(
        (path, (label, value)) for path, label, value in sc.flatten(schema, engine.normalize(dossier.tool, dossier.tab, va.hypotheses, params))
    )
    hyp_b = dict(
        (path, (label, value)) for path, label, value in sc.flatten(schema, engine.normalize(dossier.tool, dossier.tab, vb.hypotheses, params))
    )
    hypotheses = []
    for path in list(dict.fromkeys([*hyp_a, *hyp_b])):
        label = (hyp_a.get(path) or hyp_b.get(path))[0]
        left, right = hyp_a.get(path, (label, None))[1], hyp_b.get(path, (label, None))[1]
        if left != right:
            hypotheses.append({"path": f"hypotheses.{path}", "label": label, "a": left, "b": right})
    fin_a, fin_b = engine.normalize_finances(va.finances), engine.normalize_finances(vb.finances)
    for key, label in services.FINANCE_LABELS.items():
        if fin_a.get(key) != fin_b.get(key):
            hypotheses.append({"path": f"finances.{key}", "label": label, "a": fin_a.get(key), "b": fin_b.get(key)})
    if va.currency != vb.currency:
        hypotheses.append({"path": "currency", "label": "Devise de saisie", "a": va.currency, "b": vb.currency})
    rows_a = {r[0]: r for r in va.results.get("rows", [])}
    rows_b = {r[0]: r for r in vb.results.get("rows", [])}
    results = []
    for label in list(dict.fromkeys([*rows_a, *rows_b])):
        ra, rb = rows_a.get(label), rows_b.get(label)
        left, right = (ra[1] if ra else None), (rb[1] if rb else None)
        results.append(
            {
                "label": label,
                "unit": (ra or rb)[2] if len(ra or rb) > 2 else "",
                "a": left,
                "b": right,
                "changed": left != right,
            }
        )

    def summary(v):
        return {
            "number": v.number,
            "created_at": v.created_at.isoformat(),
            "author_name": v.author_name,
            "note": v.note,
            "params_version": v.params_version,
            "fingerprint": v.fingerprint,
        }

    return {
        "a": summary(va),
        "b": summary(vb),
        "hypotheses": hypotheses,
        "unchanged_count": len(set(hyp_a) | set(hyp_b)) - sum(1 for h in hypotheses if h["path"].startswith("hypotheses.")),
        "results": results,
    }
