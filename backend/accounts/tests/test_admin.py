from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User, UserRoleAssignment
from core.audit import write_audit_log
from core.models import AuditLog
from problems.tests.helpers import client_for, make_account, make_guichet

pytestmark = pytest.mark.django_db


@pytest.fixture
def admin():
    user = make_account("ADMIN", email="admin@gcl.test", full_name="Administrateur GCL")
    return client_for(user), user


def test_non_admin_gets_403_on_every_admin_route():
    c = client_for(make_account("COMPANY"))
    target = make_account("STUDENT")
    r = c.get("/api/v1/admin/users")
    assert r.status_code == 403 and r.json()["error"] == {"code": "FORBIDDEN", "message": "Permission manquante : user:manage"}
    assert c.get(f"/api/v1/admin/users/{target.id}").status_code == 403
    assert c.post(f"/api/v1/admin/users/{target.id}/status", {"status": "LOCKED"}, format="json").status_code == 403
    assert c.post(f"/api/v1/admin/users/{target.id}/roles", {"role": "ADMIN"}, format="json").status_code == 403
    assert c.delete(f"/api/v1/admin/roles/{target.roles.first().id}").status_code == 403
    r = c.get("/api/v1/admin/audit")
    assert r.status_code == 403 and r.json()["error"]["message"] == "Permission manquante : audit:read"
    assert c.get("/api/v1/admin/audit/verify").status_code == 403
    assert APIClient().get("/api/v1/admin/users").status_code == 401


def test_list_users_with_filters(admin):
    c, _ = admin
    company = make_account("COMPANY", email="contact@virunga-energie.cd", full_name="Virunga Energie")
    make_account("STUDENT", email="etudiant@test.cd", status="LOCKED")

    body = c.get("/api/v1/admin/users").json()
    assert len(body["data"]) == 3 and set(body) == {"data"}
    assert set(body["data"][0]) == {"id", "email", "fullName", "status", "createdAt", "lastLoginAt", "roles"}

    by_role = c.get("/api/v1/admin/users?role=COMPANY&search=VIRUNGA").json()["data"]
    assert by_role == [
        {
            "id": str(company.id),
            "email": "contact@virunga-energie.cd",
            "fullName": "Virunga Energie",
            "status": "ACTIVE",
            "createdAt": by_role[0]["createdAt"],
            "lastLoginAt": None,
            "roles": [{"role": "COMPANY", "guichetId": None}],
        }
    ]
    assert [u["email"] for u in c.get("/api/v1/admin/users?status=LOCKED").json()["data"]] == ["etudiant@test.cd"]
    assert [u["email"] for u in c.get("/api/v1/admin/users?search=Energie").json()["data"]] == ["contact@virunga-energie.cd"]
    assert c.get("/api/v1/admin/users?role=INCONNU").json()["data"] == []
    # Tri du plus recent au plus ancien.
    emails = [u["email"] for u in c.get("/api/v1/admin/users").json()["data"]]
    assert emails == ["etudiant@test.cd", "contact@virunga-energie.cd", "admin@gcl.test"]


def test_user_detail_never_exposes_secrets(admin):
    c, _ = admin
    company = make_account("COMPANY")
    data = c.get(f"/api/v1/admin/users/{company.id}").json()["data"]
    assert "passwordHash" not in data and "mfaSecretEncrypted" not in data
    assert data["companyProfile"]["userId"] == str(company.id)
    assert data["studentProfile"] is None and data["mentorProfile"] is None
    assert set(data["roles"][0]) == {"id", "userId", "role", "guichetId", "createdAt"}
    r = c.get("/api/v1/admin/users/xyz")
    assert r.status_code == 404 and r.json()["error"]["message"] == "Utilisateur introuvable."


def test_status_changes_lock_unlock_disable_with_audit(admin):
    c, admin_user = admin
    target = make_account("STUDENT")
    User.objects.filter(id=target.id).update(failed_login_attempts=5, locked_until=timezone.now() + timedelta(minutes=30))

    locked = c.post(f"/api/v1/admin/users/{target.id}/status", {"status": "LOCKED"}, format="json")
    assert locked.status_code == 200 and locked.json()["data"]["status"] == "LOCKED"
    assert "passwordHash" not in locked.json()["data"]
    target.refresh_from_db()
    assert target.locked_until is not None and target.failed_login_attempts == 5

    active = c.post(f"/api/v1/admin/users/{target.id}/status", {"status": "ACTIVE"}, format="json").json()["data"]
    assert active["status"] == "ACTIVE" and active["lockedUntil"] is None and active["failedLoginAttempts"] == 0

    disabled = c.post(f"/api/v1/admin/users/{target.id}/status", {"status": "DISABLED"}, format="json").json()["data"]
    assert disabled["status"] == "DISABLED" and disabled["disabledAt"]

    logs = list(AuditLog.objects.filter(action="admin.user_status_change").order_by("sequence"))
    assert [(log.before_json, log.after_json) for log in logs] == [
        ({"status": "ACTIVE"}, {"status": "LOCKED"}),
        ({"status": "LOCKED"}, {"status": "ACTIVE"}),
        ({"status": "ACTIVE"}, {"status": "DISABLED"}),
    ]
    assert all(str(log.user_id) == str(admin_user.id) and log.resource_id == str(target.id) for log in logs)

    assert c.post(f"/api/v1/admin/users/{target.id}/status", {"status": "PENDING_VERIFICATION"}, format="json").status_code == 400
    r = c.post("/api/v1/admin/users/00000000-0000-0000-0000-000000000000/status", {"status": "ACTIVE"}, format="json")
    assert r.status_code == 404 and r.json()["error"]["message"] == "Utilisateur introuvable."


def test_assign_and_remove_roles_global_and_scoped(admin):
    c, _ = admin
    target = make_account("STUDENT")
    guichet = make_guichet()

    glob = c.post(f"/api/v1/admin/users/{target.id}/roles", {"role": "EXPERT"}, format="json")
    assert glob.status_code == 201
    assert set(glob.json()["data"]) == {"id", "userId", "role", "guichetId", "createdAt"}
    assert glob.json()["data"]["guichetId"] is None
    log = AuditLog.objects.get(action="admin.role_assigned", resource_id=glob.json()["data"]["id"])
    assert log.after_json == {"userId": str(target.id), "role": "EXPERT"}

    scoped = c.post(f"/api/v1/admin/users/{target.id}/roles", {"role": "PARTNER", "guichetId": str(guichet.id)}, format="json")
    assert scoped.status_code == 201 and scoped.json()["data"]["guichetId"] == str(guichet.id)
    log = AuditLog.objects.get(action="admin.role_assigned", resource_id=scoped.json()["data"]["id"])
    assert log.after_json == {"userId": str(target.id), "role": "PARTNER", "guichetId": str(guichet.id)}

    duplicate = c.post(f"/api/v1/admin/users/{target.id}/roles", {"role": "PARTNER", "guichetId": str(guichet.id)}, format="json")
    assert duplicate.status_code == 409
    assert c.post(f"/api/v1/admin/users/{target.id}/roles", {"role": "ROI"}, format="json").status_code == 400

    roles = c.get(f"/api/v1/admin/users?search={target.email}").json()["data"][0]["roles"]
    assert roles == [
        {"role": "STUDENT", "guichetId": None},
        {"role": "EXPERT", "guichetId": None},
        {"role": "PARTNER", "guichetId": str(guichet.id)},
    ]

    assignment_id = scoped.json()["data"]["id"]
    removed = c.delete(f"/api/v1/admin/roles/{assignment_id}")
    assert removed.status_code == 200 and removed.json() == {"message": "Attribution de role supprimee."}
    assert not UserRoleAssignment.objects.filter(id=assignment_id).exists()
    log = AuditLog.objects.get(action="admin.role_removed")
    assert log.before_json["role"] == "PARTNER" and log.before_json["guichetId"] == str(guichet.id)

    r = c.delete(f"/api/v1/admin/roles/{assignment_id}")
    assert r.status_code == 404 and r.json()["error"]["message"] == "Attribution de role introuvable."
    assert c.delete("/api/v1/admin/roles/abc").status_code == 404


def test_audit_list_paginated_and_filtered(admin):
    c, admin_user = admin
    for _ in range(3):
        write_audit_log(user_id=admin_user.id, action="user.login", resource_type="User", resource_id=admin_user.id)
    write_audit_log(action="system.tick", resource_type="System", after={"someKey": 2})

    body = c.get("/api/v1/admin/audit?pageSize=2").json()
    assert set(body) == {"data", "page", "pageSize", "total"}
    assert body["total"] == 4 and body["page"] == 1 and body["pageSize"] == 2
    first = body["data"][0]
    assert set(first) == {
        "id", "sequence", "userId", "action", "resourceType", "resourceId", "beforeJson", "afterJson",
        "ipAddress", "userAgent", "correlationId", "entryHash", "createdAt", "user",
    }  # fmt: skip
    assert first["action"] == "system.tick" and first["user"] is None and first["sequence"] == 4
    assert first["afterJson"] == {"someKey": 2}  # cles internes jamais reecrites
    assert body["data"][1]["user"] == {"fullName": "Administrateur GCL", "email": "admin@gcl.test"}

    users_only = c.get("/api/v1/admin/audit?resourceType=User&page=2&pageSize=2").json()
    assert users_only["total"] == 3 and len(users_only["data"]) == 1
    clamped = c.get("/api/v1/admin/audit?pageSize=1000&page=-3").json()
    assert clamped["pageSize"] == 100 and clamped["page"] == 1


def test_audit_verify_detects_tampering(admin):
    c, admin_user = admin
    for _ in range(3):
        write_audit_log(user_id=admin_user.id, action="user.login", resource_type="User", resource_id=admin_user.id)

    ok = c.get("/api/v1/admin/audit/verify")
    assert ok.status_code == 200
    assert ok.json() == {"data": {"intact": True, "brokenAtSequence": None, "entries": 3}}

    # Alteration directe en base (hors API) de la deuxieme entree.
    # Simule un administrateur de base qui contourne le declencheur d'ajout seul.
    from django.db import connection

    with connection.cursor() as cursor:
        cursor.execute("ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_no_update_delete")
        AuditLog.objects.filter(sequence=2).update(action="user.logout")
        cursor.execute("ALTER TABLE audit_logs ENABLE TRIGGER audit_logs_no_update_delete")
    assert c.get("/api/v1/admin/audit/verify").json() == {"data": {"intact": False, "brokenAtSequence": 2, "entries": 3}}
