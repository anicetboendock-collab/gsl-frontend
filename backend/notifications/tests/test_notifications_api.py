import pytest
from rest_framework.test import APIClient

from notifications.models import Notification
from problems.tests.helpers import client_for, make_account

pytestmark = pytest.mark.django_db


def _notify(user, title="Info", read=False):
    return Notification.objects.create(user=user, type="NEW_PROBLEM", channel="IN_APP", title=title, body="Corps", is_read=read)


def test_list_returns_only_own_notifications_with_pagination():
    me = make_account("STUDENT")
    other = make_account("STUDENT")
    for i in range(3):
        _notify(me, title=f"N{i}", read=(i == 0))
    _notify(other)

    body = client_for(me).get("/api/v1/notifications?pageSize=2").json()
    assert set(body) == {"data", "unreadCount", "page", "pageSize", "total"}
    assert body["unreadCount"] == 2 and body["total"] == 3 and body["page"] == 1 and body["pageSize"] == 2
    assert [n["title"] for n in body["data"]] == ["N2", "N1"]
    assert all(n["userId"] == str(me.id) for n in body["data"])
    assert set(body["data"][0]) == {
        "id", "userId", "type", "channel", "title", "body", "isRead", "readAt", "sentAt", "metadata", "createdAt",
    }  # fmt: skip

    page2 = client_for(me).get("/api/v1/notifications?page=2&pageSize=2").json()
    assert [n["title"] for n in page2["data"]] == ["N0"]
    clamped = client_for(me).get("/api/v1/notifications?page=0&pageSize=500").json()
    assert clamped["page"] == 1 and clamped["pageSize"] == 50
    assert APIClient().get("/api/v1/notifications").status_code == 401


def test_mark_read_own_only():
    me = make_account("STUDENT")
    other = make_account("STUDENT")
    mine = _notify(me)
    theirs = _notify(other)

    r = client_for(me).post(f"/api/v1/notifications/{mine.id}/read")
    assert r.status_code == 200
    assert r.json()["data"]["isRead"] is True and r.json()["data"]["readAt"]

    denied = client_for(me).post(f"/api/v1/notifications/{theirs.id}/read")
    assert denied.status_code == 404
    assert denied.json()["error"] == {"code": "NOT_FOUND", "message": "Notification introuvable."}
    theirs.refresh_from_db()
    assert theirs.is_read is False
    assert client_for(me).post("/api/v1/notifications/abc/read").status_code == 404


def test_in_app_notification_survives_a_mail_outage(make_user, monkeypatch):
    """Une panne de messagerie ne prive pas la cloche ; les reprises ne creent pas de doublon."""
    from celery.exceptions import Retry
    from django.core.mail import EmailMultiAlternatives

    from notifications.models import Notification
    from notifications.tasks import send_notification

    user = make_user("STUDENT")

    def broken_send(self, *args, **kwargs):
        raise ConnectionRefusedError("SMTP indisponible")

    monkeypatch.setattr(EmailMultiAlternatives, "send", broken_send)
    payload = {"user_id": str(user.id), "type": "STATUS_CHANGED", "channel": "EMAIL", "title": "Candidature validée", "body": "Bravo."}
    with pytest.raises(Retry):  # en mode synchrone, la reprise de l'envoi remonte l'erreur
        send_notification.apply(args=[payload])
    rows = Notification.objects.filter(user=user)
    assert rows.count() == 1 and rows.get().sent_at is None and rows.get().title == "Candidature validée"
