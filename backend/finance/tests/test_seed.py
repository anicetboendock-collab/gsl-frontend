"""Seed de demonstration du module financier : donnees EXEMPLE a chaque etape, idempotent, chaine intacte."""

import io

import pyotp
import pytest
from django.apps import apps

from core.crypto import decrypt_text
from core.demo import finance_seed
from finance import journal
from finance.models import ConcordanceReport, Convention, Expense, PaymentRoute

pytestmark = pytest.mark.django_db


def counts():
    return {m._meta.db_table: m.objects.count() for m in apps.get_app_config("finance").get_models()}


def test_finance_seed(make_user, capture, rate):
    from accounts.models import User

    admin = make_user("ADMIN")
    lines = []
    with capture():
        finance_seed.seed_finance(admin, lines.append)
    assert sorted(Convention.objects.values_list("access_level", flat=True)) == [1, 2, 3]
    assert all(c.is_example and c.thresholds_provisional and "EXEMPLE" in c.partner.name for c in Convention.objects.all())
    statuses = set(Expense.objects.values_list("status", flat=True))
    assert statuses == {"ENGAGEE", "A_CONTRESIGNER", "VALIDEE", "PAYEE", "REJETEE", "CONTREPASSEE"}
    assert PaymentRoute.objects.get(origin=finance_seed.FOLLOWUP_ORIGIN).budget_line.dispositif.code == "MEMOIRE_PROJET"
    assert ConcordanceReport.objects.get().status == "CONCORDANT"
    assert journal.verify()[0] is True
    for email in finance_seed.all_emails():
        user = User.objects.get(email=email)
        assert user.mfa_enabled and decrypt_text(user.mfa_secret_encrypted) == finance_seed.DEMO_TOTP_SECRETS[email]
        assert pyotp.TOTP(finance_seed.DEMO_TOTP_SECRETS[email]).now()
    before = counts()
    with capture():
        finance_seed.seed_finance(admin, lines.append)
    assert counts() == before  # idempotent
    assert any("EXEMPLE" in line for line in lines)
    out = io.StringIO()
    from django.core.management import call_command

    call_command("verify_finance_journal", stdout=out)
    assert "intact" in out.getvalue()
