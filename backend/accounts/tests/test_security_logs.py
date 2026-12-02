"""Audit F7 : conservation bornee des journaux de securite et contenu des alertes de connexion."""
import uuid
from datetime import timedelta

import pytest
from django.core import mail
from django.utils import timezone

from accounts.models import RefreshToken, User
from accounts.tasks import purge_expired_security_logs, purge_security_logs
from conftest import TEST_PASSWORD
from core.audit import verify_chain, write_audit_log
from core.models import AuditLog
from notifications.models import Notification

pytestmark = pytest.mark.django_db


def _notification(user, type_, age_days):
    n = Notification.objects.create(user=user, type=type_, channel="EMAIL", title="t", body="IP : 41.243.1.2")
    Notification.objects.filter(id=n.id).update(created_at=timezone.now() - timedelta(days=age_days))
    return n


def _token(user, *, age_days, expires_in_days, revoked_days_ago=None):
    now = timezone.now()
    t = RefreshToken.objects.create(
        id=uuid.uuid4(),
        user=user,
        token_hash=uuid.uuid4().hex,
        family=uuid.uuid4(),
        expires_at=now + timedelta(days=expires_in_days),
        revoked_at=(now - timedelta(days=revoked_days_ago)) if revoked_days_ago is not None else None,
        ip_address="41.243.1.2",
        user_agent="Mozilla/5.0",
    )
    RefreshToken.objects.filter(id=t.id).update(created_at=now - timedelta(days=age_days))
    return t


def test_retention_purges_old_security_data_and_keeps_recent(make_user, settings):
    settings.SECURITY_LOG_RETENTION_DAYS = 90
    user = make_user("STUDENT")
    old_device = _notification(user, "SECURITY_NEW_DEVICE", 120)
    old_lock = _notification(user, "SECURITY_ACCOUNT_LOCKED", 91)
    recent_device = _notification(user, "SECURITY_NEW_DEVICE", 10)
    old_other = _notification(user, "STATUS_CHANGED", 400)  # hors perimetre : jamais touchee

    long_expired = _token(user, age_days=120, expires_in_days=-113)
    old_revoked = _token(user, age_days=100, expires_in_days=-93, revoked_days_ago=99)
    recent_revoked = _token(user, age_days=5, expires_in_days=2, revoked_days_ago=4)
    active = _token(user, age_days=1, expires_in_days=6)
    # Duree de vie des jetons superieure a la conservation : le jeton reste, sans IP ni agent.
    long_lived = _token(user, age_days=100, expires_in_days=30)

    stale_user = make_user("STUDENT")
    User.objects.filter(id=stale_user.id).update(last_login_at=timezone.now() - timedelta(days=95), last_login_ip="41.243.1.3")
    User.objects.filter(id=user.id).update(last_login_at=timezone.now() - timedelta(days=1), last_login_ip="41.243.1.4")

    write_audit_log(action="user.login", resource_type="User", user_id=user.id, resource_id=user.id)
    audit_count = AuditLog.objects.count()

    result = purge_expired_security_logs()
    assert result == {"notifications": 2, "refresh_tokens_deleted": 2, "refresh_tokens_anonymized": 1, "last_login_ips": 1}

    remaining = set(Notification.objects.values_list("id", flat=True))
    assert old_device.id not in remaining and old_lock.id not in remaining
    assert {recent_device.id, old_other.id} <= remaining

    tokens = {t.id: t for t in RefreshToken.objects.all()}
    assert long_expired.id not in tokens and old_revoked.id not in tokens
    assert tokens[recent_revoked.id].ip_address == "41.243.1.2"
    assert tokens[active.id].user_agent == "Mozilla/5.0"
    assert tokens[long_lived.id].ip_address is None and tokens[long_lived.id].user_agent is None

    assert User.objects.get(id=stale_user.id).last_login_ip is None
    assert User.objects.get(id=user.id).last_login_ip == "41.243.1.4"

    # Le journal d'audit chaine n'est jamais modifie par la purge.
    assert AuditLog.objects.count() == audit_count

    # Idempotente : un second passage ne trouve plus rien.
    assert purge_security_logs() == {"notifications": 0, "refresh_tokens_deleted": 0, "refresh_tokens_anonymized": 0, "last_login_ips": 0}


def test_retention_is_configurable(make_user, settings):
    user = make_user("STUDENT")
    n = _notification(user, "SECURITY_NEW_DEVICE", 20)
    settings.SECURITY_LOG_RETENTION_DAYS = 30
    assert purge_expired_security_logs()["notifications"] == 0
    settings.SECURITY_LOG_RETENTION_DAYS = 15
    assert purge_expired_security_logs()["notifications"] == 1
    assert not Notification.objects.filter(id=n.id).exists()


def test_purge_keeps_audit_chain_verifiable(make_user):
    user = make_user("STUDENT")
    write_audit_log(action="user.login", resource_type="User", user_id=user.id, resource_id=user.id)
    purge_expired_security_logs(now=timezone.now() + timedelta(days=1000))
    assert verify_chain() == (True, None)


def test_new_device_alert_is_normalized_and_escaped(client, make_user, django_capture_on_commit_callbacks):
    user = make_user("STUDENT")
    hostile_ua = "<script>alert(1)</script>\r\nX-Injected: oui\x00 Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36"
    with django_capture_on_commit_callbacks(execute=True):
        response = client.post(
            "/api/v1/auth/login",
            {"email": user.email, "password": TEST_PASSWORD},
            format="json",
            HTTP_USER_AGENT=hostile_ua,
            HTTP_X_FORWARDED_FOR="41.243.1.2",
        )
    assert response.status_code == 200, response.content

    notification = Notification.objects.get(user=user, type="SECURITY_NEW_DEVICE")
    # Resume « systeme / navigateur » sans version : ni agent brut, ni balisage, ni saut de ligne injecte.
    assert "appareil : Windows / Chrome" in notification.body
    assert "IP : 41.243.1.2" in notification.body
    for forbidden in ("<", ">", "\r", "\n", "\x00", "130.0", "X-Injected"):
        assert forbidden not in notification.body

    token = RefreshToken.objects.get(user=user)
    assert "<" not in token.user_agent and "\r" not in token.user_agent and "\x00" not in token.user_agent
    audit = AuditLog.objects.filter(action="user.login", user_id=user.id).get()
    assert "<" not in audit.user_agent and "\n" not in audit.user_agent

    html_body = mail.outbox[-1].alternatives[0][0]
    assert "<script>" not in html_body


def test_email_layout_escapes_markup():
    from notifications.tasks import email_layout

    html_body = email_layout("<b>titre</b>", 'IP : <script>alert("x")</script>')
    assert "<script>" not in html_body and "<b>titre</b>" not in html_body
    assert "&lt;script&gt;" in html_body and "&lt;b&gt;titre&lt;/b&gt;" in html_body
