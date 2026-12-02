"""Etape 1 du parcours (KYU-INS-01 a 06, SEC-02 a 04) et acces du compte avant validation (INS-11)."""

import re

import pyotp
import pytest
from django.core import mail
from rest_framework.test import APIClient

from accounts.models import User
from core.crypto import decrypt_text
from core.models import AuditLog
from core.ratelimit import get_redis
from kyu.models import KyuDossier

pytestmark = pytest.mark.django_db

PASSWORD = "Inscript!0n-KYU-2026"
DEVICE = {"HTTP_X_DEVICE_ID": "device-abcdef0123456789"}


def register(client, email="nouvel.etudiant@test.cd", phone="0812345678", **extra):
    body = {"email": email, "phone": phone, "password": PASSWORD, "acceptDataPolicy": True, "acceptTerms": True, **extra}
    return client.post("/api/v1/kyu/inscription", body, format="json", **DEVICE)


def verify_email_from_outbox(client):
    token = re.search(r"/verifier-email/([0-9a-f]+)", mail.outbox[-1].body).group(1)
    assert client.post("/api/v1/auth/verify-email", {"token": token}, format="json").status_code == 200


def login(client, email="nouvel.etudiant@test.cd", **extra):
    return client.post("/api/v1/auth/login", {"email": email, "password": PASSWORD, **extra}, format="json")


def test_registration_creates_pending_account_and_draft_dossier(client, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        response = register(client)
    assert response.status_code == 201
    user = User.objects.get(email="nouvel.etudiant@test.cd")
    assert user.status == "PENDING_VERIFICATION" and user.roles.filter(role="STUDENT").exists()
    d = KyuDossier.objects.get(user=user)
    assert d.status == "DRAFT" and d.phone == "+243812345678" and d.data_policy_accepted_at and d.device_id_hash
    assert "valable 24 h" in mail.outbox[0].body
    assert AuditLog.objects.filter(action="kyu.dossier_created", resource_id=str(d.id)).exists()


def test_disposable_email_is_refused_at_entry(client):
    response = register(client, email="quelquun@mailinator.com")
    assert response.status_code == 400 and response.json()["error"]["code"] == "DISPOSABLE_EMAIL"
    check = client.get("/api/v1/kyu/verification-email", {"email": "x@sub.mailinator.com"}).json()["data"]
    assert check == {"valid": True, "disposable": True}
    assert client.get("/api/v1/kyu/verification-email", {"email": "x@unikin.ac.cd"}).json()["data"]["disposable"] is False
    # /auth/register applique la meme regle au role STUDENT
    legacy = client.post(
        "/api/v1/auth/register",
        {"email": "y@yopmail.com", "password": PASSWORD, "fullName": "Y Y", "role": "STUDENT", "acceptTerms": True},
        format="json",
    )
    assert legacy.json()["error"]["code"] == "DISPOSABLE_EMAIL"


def test_compromised_password_is_refused_for_every_registration(client):
    body = {"email": "a@test.cd", "password": "Helga_557634", "fullName": "A B", "role": "COMPANY", "acceptTerms": True}
    assert client.post("/api/v1/auth/register", body, format="json").status_code == 400
    assert register(client, password="Helga_557634").status_code == 400


def test_registration_rate_limited_per_ip_and_device(client):
    for i in range(3):
        get_redis().delete("ratelimit:anon:127.0.0.1:/api/v1/kyu/inscription")
        assert register(client, email=f"e{i}@test.cd", phone=f"081234567{i}").status_code == 201
    blocked = register(client, email="e9@test.cd", phone="0812345679")
    assert blocked.status_code == 429


def test_login_refused_before_email_confirmation_and_does_not_activate(client, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        register(client)
    response = login(client)
    assert response.status_code == 403 and response.json()["error"]["code"] == "EMAIL_NOT_VERIFIED"
    assert User.objects.get(email="nouvel.etudiant@test.cd").status == "PENDING_VERIFICATION"
    # mauvais mot de passe : la reponse ne revele pas l'etat du compte
    bad = client.post("/api/v1/auth/login", {"email": "nouvel.etudiant@test.cd", "password": "x"}, format="json")
    assert bad.json()["error"]["code"] == "UNAUTHORIZED"


def test_resend_link_is_anti_enumeration(client, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        register(client)
        a = client.post("/api/v1/kyu/inscription/renvoi-lien", {"email": "nouvel.etudiant@test.cd"}, format="json")
        b = client.post("/api/v1/kyu/inscription/renvoi-lien", {"email": "inconnu@test.cd"}, format="json")
    assert a.json() == b.json() and len(mail.outbox) == 2


def test_step_one_order_email_then_phone_then_totp_then_step_two(client, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        register(client)
    verify_email_from_outbox(client)
    assert login(client).status_code == 200

    # Avant le telephone : ni TOTP ni etape 2
    assert client.post("/api/v1/auth/mfa/setup").json()["error"]["code"] == "KYU_STEP_LOCKED"
    locked = client.patch("/api/v1/kyu/demandeur/identite", {"lastName": "Kalala"}, format="json")
    assert locked.status_code == 409 and locked.json()["error"]["code"] == "KYU_STEP_LOCKED"

    sent = client.post("/api/v1/kyu/demandeur/telephone/code", {}, format="json").json()["data"]
    assert sent["phone"] == "+243812345678" and len(sent["demoCode"]) == 6
    again = client.post("/api/v1/kyu/demandeur/telephone/code", {}, format="json")
    assert again.status_code == 429 and again.json()["error"]["code"] == "OTP_RESEND_TOO_SOON"
    wrong = client.post(
        "/api/v1/kyu/demandeur/telephone/verification", {"code": "000000" if sent["demoCode"] != "000000" else "111111"}, format="json"
    )
    assert wrong.json()["error"]["code"] == "OTP_INVALID"
    assert client.post("/api/v1/kyu/demandeur/telephone/verification", {"code": sent["demoCode"]}, format="json").status_code == 200

    # Sans TOTP, l'etape 2 reste fermee (critere d'acceptation)
    assert client.patch("/api/v1/kyu/demandeur/identite", {"lastName": "Kalala"}, format="json").status_code == 409
    url = client.post("/api/v1/auth/mfa/setup").json()["otpauthUrl"]
    secret = re.search(r"secret=([A-Z2-7]+)", url).group(1)
    assert client.post("/api/v1/auth/mfa/verify", {"code": pyotp.TOTP(secret).now()}, format="json").status_code == 200
    ok = client.patch("/api/v1/kyu/demandeur/identite", {"lastName": "Kalala", "firstNames": "Grâce"}, format="json")
    assert ok.status_code == 200
    data = ok.json()["data"]
    assert data["steps"][0]["complete"] and not data["steps"][1]["locked"]
    d = KyuDossier.objects.get(user__email="nouvel.etudiant@test.cd")
    assert d.first_names_norm == "GRACE" and d.last_name_norm == "KALALA"
    assert decrypt_text(User.objects.get(id=d.user_id).mfa_secret_encrypted) == secret
    assert AuditLog.objects.filter(action="kyu.phone_verified", resource_id=str(d.id)).exists()


def test_otp_attempts_are_limited(client, applicant, student_client):
    user, d, secret = applicant()
    c = student_client(user, secret)
    code = c.post("/api/v1/kyu/demandeur/telephone/code", {"phone": "+243899999999"}, format="json").json()["data"]["demoCode"]
    other = "123456" if code != "123456" else "654321"
    for _ in range(5):
        c.post("/api/v1/kyu/demandeur/telephone/verification", {"code": other}, format="json")
    last = c.post("/api/v1/kyu/demandeur/telephone/verification", {"code": code}, format="json")
    assert last.status_code == 429 and last.json()["error"]["code"] == "OTP_TOO_MANY_ATTEMPTS"


def test_pending_account_only_reaches_kyu_routes(applicant, student_client):
    """Critere : avant validation, aucune page hors parcours d'inscription et statut du dossier."""
    user, d, secret = applicant()
    c = student_client(user, secret)
    blocked = c.get("/api/v1/candidatures")
    assert blocked.status_code == 403 and blocked.json()["error"]["code"] == "KYU_PENDING"
    me = c.get("/api/v1/auth/me").json()["data"]
    assert me["kyu"]["required"] is True and me["kyu"]["status"] == "BROUILLON"
    assert c.get("/api/v1/notifications").status_code == 200
    assert c.get("/api/v1/kyu/demandeur/statut").json()["data"]["status"] == "BROUILLON"
    assert c.get("/api/v1/guichets").status_code == 200  # route publique : accessible sans session de toute facon


def test_grandfathered_student_without_dossier_keeps_access(as_role):
    c, _ = as_role("STUDENT")
    assert c.get("/api/v1/candidatures").status_code == 200
    assert c.get("/api/v1/auth/me").json()["data"]["kyu"] == {"required": False, "status": None, "dossierId": None, "approvedAgentRoles": []}


def test_identity_validation_rejects_bad_names_and_hierarchy(applicant, student_client):
    from kyu.models import AdminDivision

    user, d, secret = applicant()
    c = student_client(user, secret)
    d.status = "DRAFT"
    assert c.patch("/api/v1/kyu/demandeur/identite", {"lastName": "K4lala"}, format="json").status_code == 400
    other_province = AdminDivision.objects.create(level="PROVINCE", name="Kasaï")
    bad = c.patch("/api/v1/kyu/demandeur/identite", {"provinceId": str(other_province.id)}, format="json")
    assert bad.status_code == 400
    assert c.patch("/api/v1/kyu/demandeur/identite", {"nationality": "ZZ"}, format="json").status_code == 400


def test_public_referentials(client, db):
    from django.core.management import call_command

    call_command("kyu_load_referentials", stdout=open("/dev/null", "w"))  # noqa: SIM115
    provinces = client.get("/api/v1/kyu/referentiels/divisions").json()["data"]
    assert len(provinces) == 26
    kinshasa = next(p for p in provinces if p["name"] == "Kinshasa")
    city = client.get("/api/v1/kyu/referentiels/divisions", {"parentId": kinshasa["id"]}).json()["data"][0]
    assert len(client.get("/api/v1/kyu/referentiels/divisions", {"parentId": city["id"]}).json()["data"]) == 24
    from kyu.models import AdminDivision

    assert AdminDivision.objects.filter(level="TERRITOIRE").count() == 145
    nats = client.get("/api/v1/kyu/referentiels/nationalites").json()["data"]
    assert {"code": "CD", "alpha3": "COD", "numeric": "180", "nom": "République démocratique du Congo"} in nats
    conf = client.get("/api/v1/kyu/referentiels/configuration").json()["data"]
    assert conf["maxFileSizeBytes"] == 3 * 1024 * 1024 and conf["videoDurationSeconds"] == 5
    assert "AUTRE" not in [lv["code"] for lv in conf["terminalLevels"]]  # non configure : non selectionnable
    assert conf["pieceKinds"]["ID_FRONT"]["cameraOnly"] is True


def test_legacy_register_for_student_creates_dossier_with_policy_to_accept(client, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        response = client.post(
            "/api/v1/auth/register",
            {"email": "z@test.cd", "password": PASSWORD, "fullName": "Z Z", "role": "STUDENT", "acceptTerms": True},
            format="json",
        )
    assert response.status_code == 201
    d = KyuDossier.objects.get(user__email="z@test.cd")
    assert d.data_policy_accepted_at is None
    verify_email_from_outbox(client)
    c = APIClient()
    assert login(c, email="z@test.cd").status_code == 200
    assert c.post("/api/v1/kyu/demandeur/politique-donnees").status_code == 200
    d.refresh_from_db()
    assert d.data_policy_accepted_at is not None
