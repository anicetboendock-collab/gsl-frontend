"""
Code de signature : destination (telephone du representant legal declare en section A, Art. 3 et Annexe 1) et
echec d'envoi (ni delai de renvoi ni quota consommes, erreur OTP_SEND_FAILED propre).
"""

import smtplib
from unittest import mock

import pytest

from core.errors import CodedError
from core.ratelimit import get_redis
from ownership_registry import otp
from ownership_registry.models import Declaration
from ownership_registry.tests.conftest import API, COMPANY, err, ok

LEGAL_REP_PHONE = "+243990000101"
FAILING_SMTP = mock.patch(
    "django.core.mail.backends.locmem.EmailBackend.send_messages", side_effect=smtplib.SMTPException("relais indisponible")
)


def ready_to_sign(flow, **company):
    flow.create()
    flow.fill(company={**COMPANY, "legal_rep_phone": LEGAL_REP_PHONE, **company})
    flow.upload_required()
    flow.consents()
    assert flow.controls()["readyToSign"]


def code_request(flow, channel="SMS"):
    return flow.owner.post(f"{API}/propriete-reelle/declarations/{flow.id}/signature/code", {"channel": channel}, format="json")


# --- Destination du code SMS ---------------------------------------------------------------------------------------


def test_declarant_sms_code_goes_to_legal_rep_phone_not_account_phone(flow):
    ready_to_sign(flow)
    assert flow.w.users["owner"].phone != LEGAL_REP_PHONE
    with mock.patch("ussd.sms.send_sms") as sms:
        sent = ok(code_request(flow))
    sms.assert_called_once()
    assert sms.call_args.args[0] == LEGAL_REP_PHONE
    assert sent["channel"] == "SMS" and sent["destination"] == "•••101"


def test_declarant_sms_code_normalizes_local_number(flow):
    ready_to_sign(flow, legal_rep_phone="099 000 0102")
    with mock.patch("ussd.sms.send_sms") as sms:
        ok(code_request(flow))
    assert sms.call_args.args[0] == "+243990000102"


def test_declarant_sms_code_refused_without_usable_legal_rep_phone(flow):
    """Pas de repli sur le telephone du compte : le reglement designe le representant legal de la section A."""
    ready_to_sign(flow, legal_rep_phone="12")
    with mock.patch("ussd.sms.send_sms") as sms:
        body = err(code_request(flow), 409, "SIGNATORY_PHONE_MISSING")
    sms.assert_not_called()
    assert "courriel" in body["message"] and "section A" in body["message"]
    # Le courriel reste possible (adresse du compte).
    assert ok(code_request(flow, "EMAIL"))["channel"] == "EMAIL"


def test_annual_confirmation_code_goes_to_legal_rep_phone(flow):
    flow.create()
    flow.fill(company={**COMPANY, "legal_rep_phone": LEGAL_REP_PHONE})
    flow.upload_required()
    flow.consents()
    flow.sign_declarant()
    flow.deposit()
    flow.instruct()
    flow.decide("VERIFIEE_RESERVES")
    url = f"{API}/propriete-reelle/confirmation-annuelle/code"
    with mock.patch("ussd.sms.send_sms") as sms:
        ok(flow.owner.post(url, {"channel": "SMS"}, format="json"))
    assert sms.call_args.args[0] == LEGAL_REP_PHONE
    # Declaration verifiee sans telephone exploitable : erreur codee, pas d'envoi au telephone du compte.
    declaration = Declaration.objects.get(id=flow.id)
    declaration.company_data = {**declaration.company_data, "legal_rep_phone": ""}
    declaration.save(update_fields=["company_data"])
    get_redis().delete(f"rpr:otp:cooldown:confirm:{declaration.company_id}:{flow.w.users['owner'].id}")
    with mock.patch("ussd.sms.send_sms") as sms:
        err(flow.owner.post(url, {"channel": "SMS"}, format="json"), 409, "SIGNATORY_PHONE_MISSING")
    sms.assert_not_called()


# --- Echec d'envoi ---------------------------------------------------------------------------------------------------


def _counters(purpose):
    client = get_redis()
    return client.get(f"rpr:otp:sends:{purpose}"), client.ttl(f"rpr:otp:cooldown:{purpose}"), client.exists(f"rpr:otp:{purpose}")


@pytest.mark.django_db
def test_email_failure_raises_clean_error_without_consuming_cooldown_or_quota():
    with FAILING_SMTP, pytest.raises(CodedError) as exc:
        otp.send("test:mail", "EMAIL", "declarant@exemple.test")
    assert exc.value.status == 503 and exc.value.code == "OTP_SEND_FAILED"
    assert "courriel" in str(exc.value)
    assert _counters("test:mail") == (None, -2, 0)
    # Nouvel essai immediat possible une fois le relais revenu.
    assert otp.send("test:mail", "EMAIL", "declarant@exemple.test")["channel"] == "EMAIL"
    assert _counters("test:mail")[0] == "1"


@pytest.mark.django_db
def test_sms_failure_raises_clean_error_without_consuming_cooldown_or_quota():
    with mock.patch("ussd.sms.send_sms", side_effect=ConnectionError("agregateur indisponible")), pytest.raises(CodedError) as exc:
        otp.send("test:sms", "SMS", LEGAL_REP_PHONE)
    assert exc.value.status == 503 and exc.value.code == "OTP_SEND_FAILED"
    assert _counters("test:sms") == (None, -2, 0)


@pytest.mark.django_db
def test_failed_send_keeps_previous_code_valid():
    first = otp.send("test:keep", "EMAIL", "declarant@exemple.test")["demo_code"]
    get_redis().delete("rpr:otp:cooldown:test:keep")
    with FAILING_SMTP, pytest.raises(CodedError):
        otp.send("test:keep", "EMAIL", "declarant@exemple.test")
    assert get_redis().get("rpr:otp:sends:test:keep") == "1"
    assert otp.verify("test:keep", first) == "EMAIL"


@pytest.mark.django_db
def test_hourly_quota_still_enforced():
    client = get_redis()
    for _ in range(otp.MAX_PER_HOUR):
        otp.send("test:quota", "EMAIL", "declarant@exemple.test")
        client.delete("rpr:otp:cooldown:test:quota")
    with pytest.raises(CodedError) as exc:
        otp.send("test:quota", "EMAIL", "declarant@exemple.test")
    assert exc.value.code == "OTP_RESEND_TOO_SOON"


def test_api_answers_503_when_mail_relay_fails(flow):
    ready_to_sign(flow)
    with FAILING_SMTP:
        body = err(code_request(flow, "EMAIL"), 503, "OTP_SEND_FAILED")
    assert "SMS" in body["message"]
    assert ok(code_request(flow, "EMAIL"))["channel"] == "EMAIL"
