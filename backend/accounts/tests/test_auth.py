import pytest
from django.core import mail

from accounts.models import RefreshToken, User
from conftest import TEST_PASSWORD
from core.audit import verify_chain
from core.models import AuditLog
from core.ratelimit import get_redis

pytestmark = pytest.mark.django_db


def test_register_creates_pending_account_with_profile_and_sends_verification(client, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        response = client.post(
            "/api/v1/auth/register",
            {"email": "Nouveau@Test.cd", "password": "Ch4ng3-M0i-Svp!", "fullName": "Nouveau Compte", "role": "STUDENT", "acceptTerms": True},
            format="json",
        )
    assert response.status_code == 201
    assert set(response.json()) == {"message", "userId"}
    user = User.objects.get(email="nouveau@test.cd")
    assert user.status == "PENDING_VERIFICATION"
    assert user.student_profile is not None
    assert len(mail.outbox) == 1 and "/verifier-email/" in mail.outbox[0].body
    # Note GCL-SITE-2026-11-SM : coordonnees de la cellule d'ecoute en bas du courriel de bienvenue.
    assert mail.outbox[0].body.rstrip().endswith(
        "Cellule d'écoute du Programme (santé mentale et bien-être), gratuite et confidentielle : "
        "WhatsApp 24 h/24 au 0999 900 057 (+243 999 900 057), ecoute@generationcontenulocal.cd."
    )


def test_register_rejects_weak_password_with_uniform_envelope(client):
    response = client.post(
        "/api/v1/auth/register",
        {"email": "a@test.cd", "password": "faible", "fullName": "A B", "role": "STUDENT", "acceptTerms": True},
        format="json",
    )
    body = response.json()
    assert response.status_code == 400
    assert body["error"] == {"code": "VALIDATION_ERROR", "message": "Donnees invalides."}
    assert body["correlationId"]


def test_register_duplicate_email_is_conflict(client, make_user):
    make_user(email="double@test.cd")
    response = client.post(
        "/api/v1/auth/register",
        {"email": "double@test.cd", "password": "Ch4ng3-M0i-Svp!", "fullName": "Dup", "role": "STUDENT", "acceptTerms": True},
        format="json",
    )
    assert response.status_code == 409


def test_login_sets_httponly_cookies_and_me_returns_profile(client, make_user):
    user = make_user("STUDENT")
    response = client.post("/api/v1/auth/login", {"email": user.email, "password": TEST_PASSWORD}, format="json")
    assert response.status_code == 200
    assert response.json()["data"]["user"]["roles"] == ["STUDENT"]
    access = response.cookies["gcl_access_token"]
    assert access["httponly"] and access["samesite"] == "Strict"
    me = client.get("/api/v1/auth/me").json()["data"]
    assert me["email"] == user.email and me["roles"] == [{"role": "STUDENT", "guichetId": None}]


def test_unknown_email_and_wrong_password_give_same_error(client, make_user):
    user = make_user()
    unknown = client.post("/api/v1/auth/login", {"email": "inconnu@test.cd", "password": "x"}, format="json").json()
    wrong = client.post("/api/v1/auth/login", {"email": user.email, "password": "mauvais"}, format="json").json()
    assert unknown["error"] == wrong["error"] == {"code": "UNAUTHORIZED", "message": "Identifiants invalides."}


def test_five_failures_lock_the_account(client, make_user, settings):
    user = make_user()
    for _ in range(5):
        client.post("/api/v1/auth/login", {"email": user.email, "password": "mauvais"}, format="json")
    user.refresh_from_db()
    assert user.status == "LOCKED" and user.locked_until is not None
    get_redis().flushdb()  # le 6e essai serait sinon bloque par la limite de 5/min/IP avant le verrou
    response = client.post("/api/v1/auth/login", {"email": user.email, "password": TEST_PASSWORD}, format="json")
    assert response.status_code == 423


def test_refresh_rotates_and_reuse_revokes_whole_family(client, make_user):
    user = make_user()
    client.post("/api/v1/auth/login", {"email": user.email, "password": TEST_PASSWORD}, format="json")
    first = client.cookies["gcl_refresh_token"].value

    assert client.post("/api/v1/auth/refresh").status_code == 200
    assert client.cookies["gcl_refresh_token"].value != first

    client.cookies["gcl_refresh_token"] = first  # rejeu d'un jeton deja consomme
    replay = client.post("/api/v1/auth/refresh")
    assert replay.status_code == 401
    assert not RefreshToken.objects.filter(user=user, revoked_at__isnull=True).exists()


def test_protected_route_requires_session(client):
    body = client.get("/api/v1/auth/me").json()
    assert body["error"]["code"] == "UNAUTHORIZED"


def test_audit_chain_is_intact_then_detects_tampering(client, make_user):
    user = make_user()
    client.post("/api/v1/auth/login", {"email": user.email, "password": TEST_PASSWORD}, format="json")
    client.post("/api/v1/auth/logout")
    assert verify_chain() == (True, None)

    entry = AuditLog.objects.order_by("sequence").first()
    # Simule un administrateur de base qui contourne le declencheur d'ajout seul.
    from django.db import connection

    with connection.cursor() as cursor:
        cursor.execute("ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_no_update_delete")
        AuditLog.objects.filter(id=entry.id).update(action="user.tampered")
        cursor.execute("ALTER TABLE audit_logs ENABLE TRIGGER audit_logs_no_update_delete")
    intact, broken_at = verify_chain()
    assert not intact and broken_at == entry.sequence
