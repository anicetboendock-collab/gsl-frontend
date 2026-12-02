"""Circuit de la depense (E4) : chaque regle est refusee par le systeme, et le refus est trace (E11)."""

import datetime
from decimal import Decimal

import pytest
from django.db import DatabaseError, transaction

from core.errors import CodedError, ForbiddenError, NotFoundError, ValidationError
from finance import services
from finance.models import Expense, ExpensePayment, JournalEntry, Receipt
from finance.tests.conftest import API, err, ok

pytestmark = pytest.mark.django_db


def refused(code):
    return JournalEntry.objects.filter(action__startswith="refused.", payload__code=code)


def test_full_circuit_commit_validate_pay_and_amounts_with_rate(flow, world):
    e = flow.commit(amount="1234.565")
    assert e.status == "ENGAGEE" and e.amount == Decimal("1234.57")  # arrondi au centime a la saisie
    assert e.rate_value == Decimal("2800") and e.amount_cdf == Decimal("3456796.00") and e.amount_convention == e.amount
    flow.attach(e)
    flow.approve(e)
    e.refresh_from_db()
    assert e.status == "VALIDEE"
    payment = flow.pay(e)
    e.refresh_from_db()
    assert e.status == "PAYEE" and payment.amount == e.amount and payment.amount_usd == e.amount_usd
    actions = list(JournalEntry.objects.filter(object_id=str(e.id)).values_list("action", flat=True))
    assert actions == ["expense.committed", "expense.validated", "expense.paid"]


def test_same_user_can_never_commit_validate_and_pay_the_same_expense(flow, world, mfa_user):
    from core.permissions import AuthContext

    # Un utilisateur cumulant tous les roles financiers reste bloque par la separation des taches.
    super_user = mfa_user("FINANCE_MANAGER")
    auth = AuthContext(user_id=str(super_user.id), roles=["FINANCE_MANAGER", "FINANCE_VALIDATOR", "COORDINATOR"], mfa_verified=True)
    e = services.commit_expense(auth, budget_line_id=world.line(1, "L02").id, label="Test", amount="100", currency="USD")
    with pytest.raises(CodedError) as exc:
        services.validate_expense(auth, e.id, decision="APPROVE", no_conflict_declared=True)
    assert exc.value.code == "SEPARATION_OF_DUTIES" and exc.value.status == 403
    flow.attach(e)
    flow.approve(e)
    with pytest.raises(CodedError) as exc:
        services.pay_expense(auth, e.id, paid_on=datetime.date(2026, 3, 1), means="VIREMENT", account_id=world.accounts["usd"].id)
    assert exc.value.code == "SEPARATION_OF_DUTIES"
    # Le validateur ne paie pas non plus ce qu'il a valide.
    validator_payer = AuthContext(user_id=str(world.users["validator"].id), roles=["FINANCE_VALIDATOR", "FINANCE_MANAGER"], mfa_verified=True)
    with pytest.raises(CodedError):
        services.pay_expense(validator_payer, e.id, paid_on=datetime.date(2026, 3, 1), means="VIREMENT", account_id=world.accounts["usd"].id)
    assert refused("SEPARATION_OF_DUTIES").count() == 3  # refus traces, malgre l'annulation de l'operation


def test_api_refuses_two_steps_by_the_same_user(flow, world):
    e = flow.commit(key="pm1", conv=1, code="L02")
    c = world.client("pm1")
    assert (
        c.post(
            f"{API}/finances/depenses/{e.id}/validation", {"decision": "APPROVE", "conflictOfInterest": {"noConflict": True}}, format="json"
        ).status_code
        == 403
    )
    manager = world.client("manager")
    flow.attach(e)
    body = err(
        world.client("validator").post(f"{API}/finances/depenses/{e.id}/validation", {"decision": "APPROVE"}, format="json"),
        400,
        "CONFLICT_DECLARATION_REQUIRED",
    )
    assert "conflit" in body["message"]
    ok(
        world.client("validator").post(
            f"{API}/finances/depenses/{e.id}/validation", {"decision": "APPROVE", "conflictOfInterest": {"noConflict": True}}, format="json"
        )
    )
    err(
        world.client("validator").post(
            f"{API}/finances/depenses/{e.id}/paiement",
            {"paidOn": "2026-03-01", "means": "VIREMENT", "accountId": str(world.accounts["usd"].id)},
            format="json",
        ),
        403,
    )
    data = ok(
        manager.post(
            f"{API}/finances/depenses/{e.id}/paiement",
            {"paidOn": "2026-03-01", "means": "VIREMENT", "accountId": str(world.accounts["usd"].id)},
            format="json",
        )
    )
    assert data["status"] == "PAYEE"


def test_payment_without_supporting_document_is_refused(flow):
    e = flow.commit()
    flow.attach(e, kind="PREUVE_PAIEMENT")  # une preuve de paiement n'est pas une piece justificative
    flow.approve(e)
    with pytest.raises(CodedError) as exc:
        flow.pay(e)
    assert exc.value.code == "SUPPORTING_DOCUMENT_REQUIRED"
    assert Expense.objects.get(id=e.id).status == "VALIDEE" and not ExpensePayment.objects.exists()
    assert refused("SUPPORTING_DOCUMENT_REQUIRED").count() == 1


def test_supporting_document_must_be_pdf_or_image_owned_by_the_caller(flow, world, capture):
    from documents.services import upload_document
    from finance.tests.conftest import make_pdf

    e = flow.commit()
    with capture():
        foreign = upload_document(make_pdf("autre"), "x.pdf", str(world.users["validator"].id), "CONFIDENTIAL")
    with pytest.raises(ForbiddenError):
        services.attach_document(world.auth["manager"], e.id, document_id=foreign.id, kind="FACTURE")
    with pytest.raises(ValidationError):
        services.attach_document(world.auth["manager"], e.id, document_id="00000000-0000-0000-0000-000000000000", kind="FACTURE")
    with pytest.raises(ValidationError):
        services.attach_document(world.auth["manager"], e.id, document_id=foreign.id, kind="INCONNU")
    piece = flow.attach(e)
    assert len(piece.sha256) == 64 and piece.mime_type == "application/pdf"
    with pytest.raises(NotFoundError):  # le chef du projet 2 n'a rien a voir avec cette ligne du projet 1
        services.attach_document(world.auth["pm2"], e.id, document_id=foreign.id, kind="FACTURE")


def test_double_signature_above_threshold_needs_direction(flow, world):
    e = flow.commit(amount="6000")  # seuil provisoire : 5 000 USD
    flow.attach(e)
    flow.attach(e, kind="MISE_EN_CONCURRENCE")
    services.update_expense(world.auth["manager"], e.id, {"competition_offers": 3})
    flow.approve(e)
    e.refresh_from_db()
    assert e.status == "A_CONTRESIGNER"
    with pytest.raises(CodedError) as exc:
        flow.pay(e)
    assert exc.value.code == "DOUBLE_SIGNATURE_REQUIRED"
    with pytest.raises(CodedError) as exc:
        flow.approve(e)  # meme validateur : refuse
    assert exc.value.code == "SEPARATION_OF_DUTIES"
    with pytest.raises(CodedError) as exc:
        flow.approve(e, key="validator2")  # second validateur sans signature de la direction : refuse
    assert exc.value.code == "DIRECTION_SIGNATURE_REQUIRED"
    flow.approve(e, key="coordinator")
    e.refresh_from_db()
    assert e.status == "VALIDEE" and e.signatures.count() == 2
    flow.pay(e)


def test_competition_proof_required_above_purchase_threshold(flow, world):
    e = flow.commit(amount="3000")  # seuil provisoire : 2 500 USD
    flow.attach(e)
    with pytest.raises(CodedError) as exc:
        flow.approve(e)
    assert exc.value.code == "COMPETITION_PROOF_REQUIRED"
    flow.attach(e, kind="MISE_EN_CONCURRENCE")
    with pytest.raises(CodedError):  # preuve sans les trois offres
        flow.approve(e)
    services.update_expense(world.auth["manager"], e.id, {"competition_offers": 3})
    flow.approve(e)
    assert Expense.objects.get(id=e.id).status == "VALIDEE"


def test_cash_payment_blocked_above_ceiling(flow, world):
    with pytest.raises(CodedError) as exc:
        flow.commit(amount="800", payment_means="ESPECES")  # plafond provisoire : 500 USD
    assert exc.value.code == "CASH_CEILING_EXCEEDED"
    e = flow.commit(amount="800")
    flow.attach(e)
    flow.approve(e)
    with pytest.raises(CodedError) as exc:
        flow.pay(e, means="ESPECES")
    assert exc.value.code == "CASH_CEILING_EXCEEDED"
    small = flow.commit(amount="200", payment_means="ESPECES")
    flow.attach(small)
    flow.approve(small)
    flow.pay(small, means="ESPECES")


def test_budget_availability_is_checked_on_the_line(flow, world):
    flow.commit(code="L01", amount="15000")
    with pytest.raises(CodedError) as exc:
        flow.commit(code="L01", amount="5000.01")
    assert exc.value.code == "BUDGET_INSUFFICIENT" and exc.value.details["available"] == "5000.00"
    flow.commit(code="L01", amount="5000")
    assert services.available_amount(world.line(1, "L01")) == 0


def test_rejection_frees_the_budget_and_requires_a_reason(flow, world):
    e = flow.commit(code="L01", amount="20000")
    with pytest.raises(ValidationError):
        services.validate_expense(world.auth["validator"], e.id, decision="REJECT", no_conflict_declared=True)
    services.validate_expense(world.auth["validator"], e.id, decision="REJECT", no_conflict_declared=True, comment="Hors plan")
    assert services.available_amount(world.line(1, "L01")) == Decimal("20000")
    with pytest.raises(CodedError) as exc:
        flow.approve(e)
    assert exc.value.code == "INVALID_STATE"


def test_conflict_of_interest_declared_excludes_the_validator(flow, world):
    e = flow.commit()
    with pytest.raises(CodedError) as exc:
        services.validate_expense(
            world.auth["validator"], e.id, decision="APPROVE", no_conflict_declared=False, conflict_statement="Le fournisseur est mon frère."
        )
    assert exc.value.code == "CONFLICT_OF_INTEREST"
    entry = refused("CONFLICT_OF_INTEREST").get()
    assert entry.payload["statement"] == "Le fournisseur est mon frère."
    assert Expense.objects.get(id=e.id).status == "ENGAGEE"
    flow.approve(e, key="validator2")
    assert e.signatures.get().no_conflict_declared is True


def test_admin_has_no_financial_entry_rights(world, flow):
    admin = world.auth["admin"]
    with pytest.raises(ForbiddenError):
        services.commit_expense(admin, budget_line_id=world.line(1, "L02").id, label="x", amount="10", currency="USD")
    e = flow.commit()
    with pytest.raises(ForbiddenError):
        services.validate_expense(admin, e.id, decision="APPROVE", no_conflict_declared=True)
    with pytest.raises(ForbiddenError):
        services.pay_expense(admin, e.id, paid_on=datetime.date(2026, 3, 1), means="VIREMENT", account_id=world.accounts["usd"].id)
    with pytest.raises(ForbiddenError):
        services.record_receipt(
            admin,
            convention_id=world.conventions[0].id,
            account_id=world.accounts["usd"].id,
            received_on=datetime.date(2026, 1, 2),
            amount="1",
            currency="USD",
            label="x",
        )
    # Meme en cumulant un role financier, l'administrateur technique ne saisit rien.
    from core.permissions import AuthContext

    both = AuthContext(user_id=str(world.users["admin"].id), roles=["ADMIN", "FINANCE_MANAGER"], mfa_verified=True)
    with pytest.raises(ForbiddenError):
        services.commit_expense(both, budget_line_id=world.line(1, "L02").id, label="x", amount="10", currency="USD")
    with pytest.raises(ForbiddenError):
        services.attach_document(both, e.id, document_id=e.id, kind="FACTURE")
    c = world.client("admin")
    assert (
        c.post(
            f"{API}/finances/depenses",
            {"budgetLineId": str(world.line(1, "L02").id), "label": "x", "amount": "1", "currency": "USD"},
            format="json",
        ).status_code
        == 403
    )


def test_validated_expense_is_immutable_refused_and_traced(flow, world):
    e = flow.commit()
    services.update_expense(world.auth["manager"], e.id, {"label": "Corrigé avant validation", "amount": "900"})
    e.refresh_from_db()
    assert e.amount == Decimal("900.00") and e.label == "Corrigé avant validation"
    with pytest.raises(ForbiddenError):
        services.update_expense(world.auth["pm1"], e.id, {"label": "pas l'auteur"})
    flow.approve(e)
    body = err(world.client("manager").patch(f"{API}/finances/depenses/{e.id}", {"amount": "1"}, format="json"), 409, "IMMUTABLE_ENTRY")
    assert "contre-passation" in body["message"]
    entry = JournalEntry.objects.get(action="refused.expense.modification")
    assert entry.payload["attemptedFields"] == ["amount"] and entry.object_id == str(e.id)
    # La base elle-meme refuse, meme a l'application.
    with pytest.raises(DatabaseError), transaction.atomic():
        Expense.objects.filter(id=e.id).update(amount=Decimal("1"))
    with pytest.raises(DatabaseError), transaction.atomic():
        Expense.objects.filter(id=e.id).delete()
    assert Expense.objects.get(id=e.id).amount == Decimal("900.00")


def test_payments_receipts_and_signatures_are_append_only_in_database(flow, world):
    e = flow.paid()
    r = flow.receipt()
    for qs in (ExpensePayment.objects.filter(expense=e), Receipt.objects.filter(id=r.id), e.signatures.all(), e.documents.all()):
        with pytest.raises(DatabaseError), transaction.atomic():
            qs.update(created_at=None) if hasattr(qs.model, "created_at") else qs.update(sha256="x")
        with pytest.raises(DatabaseError), transaction.atomic():
            qs.delete()


def test_correction_by_reversal_only(flow, world, capture):
    from finance.signals import payment_reversed

    received = []
    payment_reversed.connect(lambda sender, **kw: received.append(kw), weak=False, dispatch_uid="test-reversal")
    e = flow.paid(amount="400")
    with pytest.raises(ValidationError):
        services.reverse_payment(world.auth["payer"], e.id, reason=" ")
    with capture():
        reversal = services.reverse_payment(world.auth["payer"], e.id, reason="Erreur de bénéficiaire")
    payment_reversed.disconnect(dispatch_uid="test-reversal")
    e.refresh_from_db()
    assert e.status == "CONTREPASSEE" and reversal.amount == Decimal("-400.00") and reversal.reverses.expense_id == e.id
    assert sum(p.amount for p in e.payments.all()) == 0
    assert received and received[0]["reason"] == "Erreur de bénéficiaire"
    with pytest.raises(CodedError):
        services.reverse_payment(world.auth["payer"], e.id, reason="encore")
    assert services.available_amount(world.line(1, "L02")) == Decimal("30000")
    # Une depense close ne change plus d'etat, meme directement en base.
    with pytest.raises(DatabaseError), transaction.atomic():
        Expense.objects.filter(id=e.id).update(status="PAYEE")


def test_receipt_requires_proof_is_immutable_and_reversible(flow, world):
    with pytest.raises(ValidationError):
        services.record_receipt(
            world.auth["manager"],
            convention_id=world.conventions[0].id,
            account_id=world.accounts["usd"].id,
            received_on=datetime.date(2026, 1, 2),
            amount="10",
            currency="USD",
            label="x",
        )
    r = flow.receipt(conv=0, amount="1000")
    assert r.reference.startswith("REC-") and r.amount_convention == Decimal("1000.00")
    err(world.client("manager").patch(f"{API}/finances/recettes/{r.id}", {"amount": "5"}, format="json"), 409, "IMMUTABLE_ENTRY")
    assert JournalEntry.objects.filter(action="refused.receipt.modification", object_id=str(r.id)).exists()
    data = ok(world.client("manager").post(f"{API}/finances/recettes/{r.id}/contrepassation", {"reason": "Doublon"}, format="json"), 201)
    assert data["amount"] == "-1000.00"
    err(
        world.client("manager").post(f"{API}/finances/recettes/{r.id}/contrepassation", {"reason": "Doublon"}, format="json"),
        409,
        "ALREADY_REVERSED",
    )
    rows = ok(world.client("manager").get(f"{API}/finances/recettes?convention={world.conventions[0].id}"))
    assert {row["isReversed"] for row in rows} == {True, False}


def test_cdf_amounts_keep_original_currency_and_countervalue(flow, world):
    e = flow.commit(conv=2, code="L02", amount="2800000")  # convention en CDF
    assert e.currency == "CDF" and e.amount_usd == Decimal("1000.00") and e.amount_convention == Decimal("2800000.00")
    usd_on_cdf = flow.commit(conv=2, code="L02", amount="100", currency="USD")
    assert usd_on_cdf.amount_convention == Decimal("280000.00") and usd_on_cdf.amount_cdf == Decimal("280000.00")


def test_no_exchange_rate_means_no_entry(world, db):
    from tco.models import ExchangeRate

    ExchangeRate.objects.all().delete()
    with pytest.raises(ValidationError) as exc:
        services.commit_expense(world.auth["manager"], budget_line_id=world.line(1, "L02").id, label="x", amount="10", currency="USD")
    assert "taux" in exc.value.message
