"""
Lien avec le circuit de la depense (dossier v3.1, Partie E, module `finance`).

Contrat :
- a la validation d'une tranche par le responsable du suivi, `finance.services.create_payment_request`
  est appele avec `origin="FOLLOWUP_TRANCHE"`, `origin_id=<id du livrable>`, le montant prevu, la
  devise, le boursier beneficiaire, le dossier et le demandeur ; il renvoie un objet portant `.id` et
  `.status`. L'appel a lieu dans la transaction de la validation : si le circuit refuse, rien n'est valide ;
- quand le paiement est execute (validation financiere puis logiciel comptable), `finance` emet le
  signal `finance.signals.payment_executed` (origin, origin_id, amount, currency, paid_at, reference,
  payment_request_id) ; `on_payment_executed` enregistre alors le versement (ajout seul) et previent
  le boursier. Seule l'origine FOLLOWUP_TRANCHE est traitee ici.

Le suivi ne paie jamais lui-meme et le responsable du suivi ne fixe pas le montant : c'est la tranche
prevue au plan (convention tripartite) qui est transmise.
"""

import datetime
import logging
from decimal import Decimal, InvalidOperation

from django.db import IntegrityError, transaction
from django.utils import timezone

from core.errors import ConflictError

logger = logging.getLogger("followup")

ORIGIN = "FOLLOWUP_TRANCHE"
UNAVAILABLE = "Le circuit de la dépense (module financier) n'est pas disponible : la tranche ne peut pas être validée pour le moment."


def _create_payment_request():
    """Fonction du module financier, ou None s'il n'est pas installe."""
    try:
        from finance.services import create_payment_request
    except ImportError:
        return None
    return create_payment_request


def _installed() -> bool:
    from django.apps import apps

    return apps.is_installed("finance")


def finance_available() -> bool:
    """Module financier present ET installe (ses tables existent) : sinon aucune tranche n'est validee."""
    return _create_payment_request() is not None and _installed()


def request_payment(*, deliverable, follow_up, requested_by) -> tuple[str, str]:
    """Cree la demande de paiement de la tranche ; renvoie (identifiant, statut)."""
    create = _create_payment_request() if finance_available() else None
    if create is None:
        raise ConflictError(UNAVAILABLE)
    scholar = follow_up.scholar
    request = create(
        origin=ORIGIN,
        origin_id=deliverable.id,
        amount=Decimal(deliverable.tranche_amount),
        currency=follow_up.currency,
        beneficiary_user_id=follow_up.scholar_id,
        project_ref=str(follow_up.id),
        label=f"Bourse : {deliverable.title} · {scholar.full_name}"[:255],
        requested_by=requested_by,
    )
    return str(request.id), str(getattr(request, "status", "") or "")


def _paid_on(paid_at) -> datetime.date:
    if isinstance(paid_at, datetime.datetime):
        return timezone.localdate(paid_at) if timezone.is_aware(paid_at) else paid_at.date()
    if isinstance(paid_at, datetime.date):
        return paid_at
    if isinstance(paid_at, str) and paid_at:
        try:
            parsed = datetime.datetime.fromisoformat(paid_at)
        except ValueError:
            return datetime.date.fromisoformat(paid_at[:10])
        return timezone.localdate(parsed) if timezone.is_aware(parsed) else parsed.date()
    return timezone.localdate()


def on_payment_executed(
    sender=None, *, origin=None, origin_id=None, amount=None, currency=None, paid_at=None, reference="", payment_request_id=None, **kwargs
):
    """Recepteur du signal `finance.signals.payment_executed` : versement de la tranche (idempotent)."""
    if origin != ORIGIN:
        return None
    from followup import services
    from followup.models import Deliverable, Payment, PaymentKind, PaymentMeans, PaymentSource

    request_id = str(payment_request_id or "")
    try:
        value = Decimal(str(amount)).quantize(services.CENT)
    except (InvalidOperation, TypeError, ValueError):
        logger.error("Paiement execute ignore : montant invalide", extra={"originId": str(origin_id)})
        return None
    deliverable = Deliverable.objects.select_related("follow_up__scholar").filter(id=services.parse_uuid(str(origin_id))).first()
    if deliverable is None:
        logger.error("Paiement execute ignore : livrable inconnu", extra={"originId": str(origin_id)})
        return None
    follow_up = deliverable.follow_up
    if request_id and Payment.objects.filter(payment_request_id=request_id, kind=PaymentKind.VERSEMENT).exists():
        return None  # signal recu deux fois
    paid_on = _paid_on(paid_at)
    try:
        with transaction.atomic():
            payment = Payment.objects.create(
                follow_up=follow_up,
                deliverable=deliverable,
                kind=PaymentKind.VERSEMENT,
                amount=value,
                currency=currency or follow_up.currency,
                paid_on=paid_on,
                means=PaymentMeans.CIRCUIT_DEPENSE,
                reference=str(reference or "")[:120],
                source=PaymentSource.FINANCE,
                payment_request_id=request_id,
                recorded_by=None,
            )
            deliverable.payment_request_status = "EXECUTED"
            deliverable.save(update_fields=["payment_request_status", "updated_at"])
            anomalies = []
            if payment.currency != follow_up.currency:
                anomalies.append("devise différente de celle de la convention")
            if services.paid_amount(deliverable) > deliverable.tranche_amount:
                anomalies.append("montant versé supérieur à la tranche prévue")
            services._event(
                follow_up,
                "PAYMENT_EXECUTED",
                None,
                payload={
                    "deliverableId": str(deliverable.id),
                    "paymentRequestId": request_id,
                    "amount": str(value),
                    "currency": payment.currency,
                    "anomalies": anomalies,
                },
            )
            services._audit(
                None,
                "followup.payment_executed",
                "Payment",
                payment.id,
                after={"deliverableId": str(deliverable.id), "amount": str(value), "paymentRequestId": request_id, "anomalies": anomalies},
            )
            services._notify(
                [follow_up.scholar_id],
                services.NotificationType.TRANCHE_PAID,
                "Versement de votre bourse effectué",
                f"La tranche de {services._money(value, payment.currency)} liée à « {deliverable.title} » a été payée le "
                f"{services._date_fr(paid_on)}.",
                services._meta(follow_up, deliverable),
            )
            if anomalies:
                from followup.outcomes import officer_ids

                services._notify(
                    [*officer_ids(follow_up), *services.manager_ids(follow_up)],
                    services.NotificationType.TRANCHE_PAID,
                    "Écart sur un paiement de bourse",
                    f"Paiement de « {deliverable.title} » ({follow_up.scholar.full_name}) : {', '.join(anomalies)}.",
                    services._meta(follow_up, deliverable),
                )
    except IntegrityError:  # reception concurrente du meme signal
        return None
    return payment


def on_payment_reversed(sender=None, *, origin=None, payment_request_id=None, reason="", **kwargs):
    """
    Recepteur de `finance.signals.payment_reversed` : contre-passation (ecriture negative, ajout seul)
    du versement enregistre pour cette demande de paiement ; la tranche redevient « validee ».
    """
    if origin != ORIGIN or not payment_request_id:
        return None
    from followup import services
    from followup.models import Payment, PaymentKind, PaymentSource

    request_id = str(payment_request_id)
    original = (
        Payment.objects.select_related("deliverable", "follow_up")
        .filter(payment_request_id=request_id, kind=PaymentKind.VERSEMENT, reversal__isnull=True)
        .first()
    )
    if original is None:
        return None  # rien a contre-passer (ou deja fait)
    text = (str(reason or "").strip() or "Paiement contre-passé dans le circuit de la dépense.")[:3000]
    try:
        with transaction.atomic():
            reversal = Payment.objects.create(
                follow_up_id=original.follow_up_id,
                deliverable_id=original.deliverable_id,
                kind=PaymentKind.CONTREPASSATION,
                amount=-original.amount,
                currency=original.currency,
                paid_on=services.today(),
                means=original.means,
                reference=original.reference,
                reason=text,
                reverses=original,
                source=PaymentSource.FINANCE,
                payment_request_id=request_id,
                recorded_by=None,
            )
            deliverable = original.deliverable
            deliverable.payment_request_status = "REVERSED"
            deliverable.save(update_fields=["payment_request_status", "updated_at"])
            services._event(
                original.follow_up,
                "PAYMENT_REVERSED",
                None,
                reason=text,
                payload={"deliverableId": str(deliverable.id), "paymentRequestId": request_id, "amount": str(reversal.amount)},
            )
            services._audit(
                None,
                "followup.payment_reversed",
                "Payment",
                reversal.id,
                before={"paymentId": str(original.id), "amount": str(original.amount)},
                after={"amount": str(reversal.amount), "reason": text, "paymentRequestId": request_id},
            )
            from followup.outcomes import officer_ids

            services._notify(
                [original.follow_up.scholar_id, *officer_ids(original.follow_up)],
                services.NotificationType.TRANCHE_PAID,
                "Paiement de bourse contre-passé",
                f"Le paiement de la tranche liée à « {deliverable.title} » a été contre-passé : {text}",
                services._meta(original.follow_up, deliverable),
            )
    except IntegrityError:  # reception concurrente
        return None
    return reversal


def connect(signal, reversed_signal=None) -> None:
    signal.connect(on_payment_executed, dispatch_uid="followup.payment_executed")
    if reversed_signal is not None:
        reversed_signal.connect(on_payment_reversed, dispatch_uid="followup.payment_reversed")


def connect_finance_signal() -> bool:
    """Branche les recepteurs sur les signaux du module financier s'il est present."""
    import importlib

    try:
        signals = importlib.import_module("finance.signals")
    except ImportError:
        return False
    connect(signals.payment_executed, getattr(signals, "payment_reversed", None))
    return True
