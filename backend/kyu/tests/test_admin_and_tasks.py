"""Parametres (section 12), referentiels, comptes d'agents, taches periodiques et conservation (section 11)."""

import io
from datetime import timedelta

import pytest
from django.core import mail
from django.core.management import call_command
from django.core.management.base import CommandError
from django.utils import timezone

from accounts.models import User, UserRoleAssignment
from core.audit import verify_chain
from core.models import AuditLog
from guichets.models import University
from kyu import system
from kyu.models import KyuDossier, KyuPiece, KyuRoleApproval

pytestmark = pytest.mark.django_db


def test_parameters_are_editable_without_redeploy_and_audited(as_role):
    admin, _ = as_role("ADMIN")
    params = {p["key"]: p for p in admin.get("/api/v1/kyu/admin/parametres").json()["data"]}
    assert params["SLA_DECISION"]["value"] == 72 and params["CONSERVATION_LEGALE"]["value"] is None
    assert params["DELAI_RECOURS"]["addition"] is True
    r = admin.patch("/api/v1/kyu/admin/parametres/SLA_DECISION", {"value": 60}, format="json")
    assert r.status_code == 200 and r.json()["data"]["value"] == 60
    log = AuditLog.objects.get(action="kyu.parameter_changed")
    assert log.before_json == {"key": "SLA_DECISION", "value": 72} and log.after_json == {"key": "SLA_DECISION", "value": 60}
    assert admin.patch("/api/v1/kyu/admin/parametres/SLA_DECISION", {"value": None}, format="json").status_code == 400
    assert admin.patch("/api/v1/kyu/admin/parametres/CONSERVATION_FRAUDE", {"value": 3650}, format="json").status_code == 200
    assert admin.patch("/api/v1/kyu/admin/parametres/INCONNU", {"value": 1}, format="json").status_code == 404
    levels = [{"code": "AUTRE", "label": "Licence 4", "cycle": "Autre", "transcripts": 3, "study_level": "LICENCE"}]
    assert admin.patch("/api/v1/kyu/admin/parametres/NIVEAUX_TERMINAUX", {"value": levels}, format="json").status_code == 200
    from kyu.params import terminal_level

    assert terminal_level("AUTRE")["transcripts"] == 3
    bad = [{"code": "x", "label": "?"}]
    assert admin.patch("/api/v1/kyu/admin/parametres/GESTES_VIDEO", {"value": bad}, format="json").status_code == 400


def test_parameters_forbidden_to_others(agent):
    c, _ = agent("KYU_SUPERVISOR")
    assert c.get("/api/v1/kyu/admin/parametres").status_code == 403


def test_divisions_admin(as_role):
    admin, _ = as_role("ADMIN")
    p = admin.post("/api/v1/kyu/admin/divisions", {"level": "PROVINCE", "name": "Province test"}, format="json").json()["data"]
    assert admin.post("/api/v1/kyu/admin/divisions", {"level": "COMMUNE", "name": "X", "parentId": p["id"]}, format="json").status_code == 400
    t = admin.post("/api/v1/kyu/admin/divisions", {"level": "TERRITOIRE", "name": "Terr", "parentId": p["id"]}, format="json")
    assert t.status_code == 201
    assert admin.post("/api/v1/kyu/admin/divisions", {"level": "PROVINCE", "name": "Province test"}, format="json").status_code == 409
    u = admin.patch(f"/api/v1/kyu/admin/divisions/{t.json()['data']['id']}", {"isActive": False}, format="json")
    assert u.json()["data"]["isActive"] is False
    assert AuditLog.objects.filter(action__startswith="kyu.division").count() == 3


def test_admin_creates_agent_who_needs_supervisor_approval(as_role, django_capture_on_commit_callbacks):
    admin, _ = as_role("ADMIN")
    with django_capture_on_commit_callbacks(execute=True):
        r = admin.post("/api/v1/kyu/admin/agents", {"email": "Verif@gcl.cd", "fullName": "Jean Verif", "role": "KYU_VERIFIER"}, format="json")
    assert r.status_code == 201 and r.json()["data"]["approved"] is False
    assert "/reinitialiser/" in mail.outbox[-1].body
    listed = admin.get("/api/v1/kyu/admin/agents").json()["data"]
    assert listed[0]["email"] == "verif@gcl.cd" and listed[0]["securityKeys"] == 0


def test_university_admin_update_is_traced(as_role, client):
    admin, _ = as_role("ADMIN")
    u = University.objects.create(name="Universite de Goma", city="Goma", province="Nord-Kivu")
    r = admin.patch(
        f"/api/v1/universites/{u.id}",
        {"acronym": "UNIGOM", "registrarContacts": [{"name": "Scolarite", "email": "scol@unigom.cd"}]},
        format="json",
    )
    assert r.status_code == 200 and r.json()["data"]["acronym"] == "UNIGOM"
    log = AuditLog.objects.get(action="university.update")
    assert log.before_json["acronym"] is None and log.after_json["acronym"] == "UNIGOM"
    student, _ = as_role("STUDENT")
    assert student.patch(f"/api/v1/universites/{u.id}", {"acronym": "X"}, format="json").status_code == 403
    assert set(client.get("/api/v1/universites").json()["data"][0]) == {
        "id",
        "name",
        "city",
        "province",
        "responsable",
        "contactEmail",
        "faculties",
        "createdAt",
        "updatedAt",
        "_count",
    }
    assert admin.get("/api/v1/kyu/admin/universites", {"statut": "VERIFIED"}).json()["data"][0]["registrarContacts"]


def test_similar_university_fiches_are_signaled():
    from kyu.universities import similar_fiches

    University.objects.create(name="Université de Lubumbashi", city="Lubumbashi", province="Haut-Katanga", acronym="UNILU")
    fake = University.objects.create(
        name="Universite de Lubumbashy", city="Lubumbashi", province="Haut-Katanga", acronym="UNILU", status="PENDING"
    )
    reasons = similar_fiches(fake)[0]["reasons"]
    assert "même sigle" in reasons and any(r.startswith("nom proche") for r in reasons)


def test_complement_reminders_and_timeout(submitted, agent, django_capture_on_commit_callbacks):
    _, d, _ = submitted()
    c, _ = agent()
    c.post("/api/v1/kyu/revue/prendre")
    c.post(f"/api/v1/kyu/revue/dossiers/{d.id}/decision", {"decision": "REQUEST_COMPLEMENT", "pieces": ["VIDEO"]}, format="json")
    d.refresh_from_db()
    now = d.complement_requested_at
    mail.outbox.clear()
    with django_capture_on_commit_callbacks(execute=True):
        assert system.watch_complements(now + timedelta(days=1)) == {"reminders": 0, "closed": 0}
        assert system.watch_complements(now + timedelta(days=4)) == {"reminders": 1, "closed": 0}
        assert system.watch_complements(now + timedelta(days=4, hours=1)) == {"reminders": 0, "closed": 0}
        assert system.watch_complements(now + timedelta(days=6, hours=2)) == {"reminders": 1, "closed": 0}
        assert system.watch_complements(now + timedelta(days=7, minutes=1)) == {"reminders": 0, "closed": 1}
    d.refresh_from_db()
    assert d.status == "CLOSED" and d.close_reason == "COMPLEMENT_TIMEOUT"
    assert [m.subject for m in mail.outbox] == ["Rappel : complément attendu", "Rappel : complément attendu", "Dossier clos"]


def test_draft_reminder_then_expiry_purges(applicant, django_capture_on_commit_callbacks):
    user, d, _ = applicant()
    created = d.created_at
    with django_capture_on_commit_callbacks(execute=True):
        assert system.watch_drafts(created + timedelta(days=24)) == {"reminders": 1, "closed": 0}
        assert system.watch_drafts(created + timedelta(days=31)) == {"reminders": 0, "closed": 1}
    d.refresh_from_db()
    assert d.status == "CLOSED" and d.close_reason == "DRAFT_EXPIRED" and d.data_purged_at and d.last_name == ""
    assert not KyuPiece.objects.filter(dossier=d, purged_at__isnull=True).exists()
    assert AuditLog.objects.filter(action="kyu.purge", resource_id=str(d.id), after_json__scope="DRAFT_EXPIRED").exists()


def test_retention_purges(submitted, agent, as_role):
    _, validated, _ = submitted()
    c, _ = agent()
    c.post("/api/v1/kyu/revue/prendre")
    for point in ("G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8"):
        c.put(f"/api/v1/kyu/revue/dossiers/{validated.id}/grille/{point}", {"verdict": "CONFORME"}, format="json")
    c.post(f"/api/v1/kyu/revue/dossiers/{validated.id}/decision", {"decision": "VALIDATE"}, format="json")
    _, rejected, _ = submitted()
    KyuDossier.objects.filter(id=rejected.id).update(status="REJECTED", decided_at=timezone.now(), is_fraud=False)
    later = timezone.now() + timedelta(days=200)
    stats = system.retention_purge(later)
    assert stats == {"videos": 2, "rejected": 1}
    validated.refresh_from_db()
    assert validated.video_purged_at and validated.last_name  # seule la video part ; CONSERVATION_LEGALE « a definir »
    assert KyuPiece.objects.filter(dossier=validated, kind="ID_FRONT", purged_at__isnull=True).exists()
    rejected.refresh_from_db()
    assert rejected.data_purged_at and rejected.id_number == ""
    assert system.retention_purge(later) == {"videos": 0, "rejected": 0}
    admin, _ = as_role("ADMIN")
    admin.patch("/api/v1/kyu/admin/parametres/CONSERVATION_VIDEO", {"value": None}, format="json")
    assert verify_chain() == (True, None)


def test_tasks_entrypoints(db):
    from kyu import tasks

    assert tasks.expire_locks() == 0
    assert tasks.watch_sla() == {"escalated": 0, "breached": 0}
    assert tasks.watch_complements() == {"reminders": 0, "closed": 0}
    assert tasks.watch_drafts() == {"reminders": 0, "closed": 0}
    assert tasks.retention_purge() == {"videos": 0, "rejected": 0}
    from config.celery import app

    assert {"kyu-expirer-verrous", "kyu-surveiller-sla", "kyu-purges-conservation"} <= set(app.conf.beat_schedule)


def test_bootstrap_supervisor_command():
    out = io.StringIO()
    call_command("kyu_bootstrap_supervisor", "--email", "chef@gcl.cd", "--full-name", "Chef Verif", stdout=out)
    assert "/reinitialiser/" in out.getvalue()
    approval = KyuRoleApproval.objects.get(assignment__user__email="chef@gcl.cd")
    assert approval.bootstrap and AuditLog.objects.filter(action="kyu.agent_role_bootstrap").exists()
    with pytest.raises(CommandError):
        call_command("kyu_bootstrap_supervisor", "--email", "autre@gcl.cd", "--full-name", "Autre", stdout=out)


def test_create_validated_student_command(settings, client):
    settings.KYU_TEST_TOOLS_ENABLED = True
    call_command("kyu_create_validated_student", "--email", "e2e@test.cd", "--password", "MotDePasse!2026#Test", stdout=io.StringIO())
    user = User.objects.get(email="e2e@test.cd")
    assert KyuDossier.objects.get(user=user).status == "VALIDATED" and UserRoleAssignment.objects.filter(user=user, role="STUDENT").exists()
    client.post("/api/v1/auth/login", {"email": "e2e@test.cd", "password": "MotDePasse!2026#Test"}, format="json")
    assert client.get("/api/v1/candidatures").status_code == 200
    settings.KYU_TEST_TOOLS_ENABLED = False
    with pytest.raises(CommandError):
        call_command("kyu_create_validated_student", "--email", "x@test.cd", "--password", "MotDePasse!2026#Test")
