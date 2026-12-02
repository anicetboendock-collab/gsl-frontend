"""
Dispositif d'ecoute et de soutien (dossier v7.5, p. 212-214) : rubrique des demandeurs, tableau de bord de
l'equipe, et regles de confidentialite non negociables (cloisonnement total, chiffrement, journal d'acces).
"""

import datetime
import pathlib

import pytest
from django.utils import timezone

from core.models import AuditLog
from ecoute.models import FollowNote, OrientationResource, SupportRequest, Workshop, WorkshopRegistration
from ecoute.tests.conftest import API, client_for, ok

pytestmark = pytest.mark.django_db

SECRET_MESSAGE = "Je n'arrive plus à dormir depuis le refus de mon prototype"
SECRET_NOTE = "Entretien : épuisement, idées noires écartées, plan de sommeil"
REQUEST = {"contact": "+243 810 000 001", "preferredTime": "EVENING", "channel": "CALLBACK", "message": SECRET_MESSAGE}


def _request(p, client_key="student", body=None):
    with_capture = p[client_key].post(f"{API}/demandes", body or REQUEST, format="json")
    return ok(with_capture, 201)


def test_student_space_shows_line_danger_and_coming_soon_resources(people):
    p = people()
    space = ok(p["student"].get(f"{API}/espace"))
    # Note GCL-SITE-2026-11-SM : numero dedie de la cellule d'ecoute, distinct du numero general du Programme.
    assert space["line"]["phone"] == "+243 999 900 057"
    assert space["line"]["phoneHref"] == "tel:+243999900057"
    assert space["line"]["availability"] == "24 h/24 sur WhatsApp"
    assert space["line"]["email"] == "ecoute@generationcontenulocal.cd"
    assert space["line"]["danger"] == "En cas de danger immédiat, contactez un service d'urgences."
    statuses = {r["code"]: r["status"] for r in space["resources"]}
    assert statuses["GUIDE-CHAP7"] == "COMING_SOON" and statuses["GUIDE-ANNEXE-E"] == "COMING_SOON"
    assert space["canAskAdvice"] is False
    assert ok(p["professor"].get(f"{API}/espace"))["canAskAdvice"] is True
    assert ok(p["lab"].get(f"{API}/espace"))["space"] == "LABORATOIRE"


def test_request_is_encrypted_at_rest_and_not_written_to_the_general_audit_log(people):
    p = people()
    before = AuditLog.objects.count()
    created = _request(p)
    assert created["reference"].startswith("ECO-") and created["status"] == "NEW"
    row = SupportRequest.objects.get(id=created["id"])
    raw = " ".join(str(v) for v in SupportRequest.objects.filter(id=row.id).values().first().values())
    for plain in (SECRET_MESSAGE, "+243 810 000 001", "Étudiante Kabongo", str(p["student_user"].id), p["student_user"].email):
        assert plain not in raw
    # Aucune trace du depot dans le journal general (lisible par l'administration).
    assert AuditLog.objects.count() == before
    # Le demandeur voit le statut de sa demande, jamais son contenu.
    mine = ok(p["student"].get(f"{API}/espace"))["requests"]
    assert [m["reference"] for m in mine] == [created["reference"]]
    assert "message" not in mine[0] and "contact" not in mine[0]
    # Un autre demandeur ne la voit pas.
    assert ok(p["professor"].get(f"{API}/espace"))["requests"] == []


def test_team_handles_request_with_callbacks_notes_referrals_and_audit_without_content(people):
    p = people()
    created = _request(p)
    listing = ok(p["team"].get(f"{API}/equipe/demandes"))
    assert listing[0]["requesterName"] == "Étudiante Kabongo" and listing[0]["contact"] == "+243 810 000 001"
    detail = ok(p["team"].get(f"{API}/equipe/demandes/{created['id']}"))
    assert detail["message"] == SECRET_MESSAGE
    ok(p["team"].patch(f"{API}/equipe/demandes/{created['id']}", {"assignedToId": str(p["team_user"].id), "theme": "STRESS"}, format="json"))
    detail = ok(
        p["team"].post(f"{API}/equipe/demandes/{created['id']}/rappels", {"outcome": "REACHED", "note": "Rappel le soir"}, format="json"), 201
    )
    assert detail["status"] == "IN_PROGRESS" and detail["takenInChargeAt"]
    detail = ok(
        p["team"].post(f"{API}/equipe/demandes/{created['id']}/notes", {"kind": "INTERVIEW", "content": SECRET_NOTE}, format="json"), 201
    )
    assert detail["notes"][0]["content"] == SECRET_NOTE
    assert SECRET_NOTE not in FollowNote.objects.get().content_encrypted
    resource = ok(
        p["team"].post(
            f"{API}/equipe/annuaire", {"province": "Kinshasa", "name": "CNPP Kinshasa", "kind": "HEALTH", "phone": "+243 1"}, format="json"
        ),
        201,
    )
    detail = ok(p["team"].post(f"{API}/equipe/demandes/{created['id']}/orientations", {"resourceId": resource["id"]}, format="json"), 201)
    assert detail["status"] == "REFERRED" and detail["referrals"][0]["resource"]["name"] == "CNPP Kinshasa"
    ok(p["team"].patch(f"{API}/equipe/demandes/{created['id']}", {"status": "CLOSED"}, format="json"))
    # Journal : qui et quand, jamais le contenu ni l'identite du demandeur.
    logs = AuditLog.objects.filter(resource_type="EcouteSupportRequest")
    assert logs.filter(action="ecoute.dossier_read", user_id=p["team_user"].id).exists()
    assert not logs.filter(user_id=p["student_user"].id).exists()
    dump = " ".join(f"{log.before_json} {log.after_json}" for log in AuditLog.objects.all())
    for plain in (SECRET_MESSAGE, SECRET_NOTE, "Étudiante Kabongo", str(p["student_user"].id)):
        assert plain not in dump


def test_only_team_members_can_be_assigned(people):
    p = people()
    created = _request(p)
    response = p["team"].patch(f"{API}/equipe/demandes/{created['id']}", {"assignedToId": str(p["admin_user"].id)}, format="json")
    assert response.status_code == 400
    ok(p["team"].patch(f"{API}/equipe/demandes/{created['id']}", {"assignedToId": str(p["team2_user"].id)}, format="json"))


def test_team_requires_mfa(people):
    p = people()
    response = p["nomfa"].get(f"{API}/equipe/demandes")
    assert response.status_code == 403 and response.json()["error"]["code"] == "MFA_REQUIRED"


def _all_endpoints(request_id, workshop_id, resource_id):
    return [
        ("get", f"{API}/espace"),
        ("post", f"{API}/demandes"),
        ("post", f"{API}/ateliers/{workshop_id}/inscription"),
        ("delete", f"{API}/ateliers/{workshop_id}/inscription"),
        ("get", f"{API}/equipe/demandes"),
        ("get", f"{API}/equipe/demandes/{request_id}"),
        ("patch", f"{API}/equipe/demandes/{request_id}"),
        ("post", f"{API}/equipe/demandes/{request_id}/rappels"),
        ("post", f"{API}/equipe/demandes/{request_id}/notes"),
        ("post", f"{API}/equipe/demandes/{request_id}/orientations"),
        ("get", f"{API}/equipe/membres"),
        ("get", f"{API}/equipe/annuaire"),
        ("post", f"{API}/equipe/annuaire"),
        ("patch", f"{API}/equipe/annuaire/{resource_id}"),
        ("get", f"{API}/equipe/ateliers"),
        ("post", f"{API}/equipe/ateliers"),
        ("get", f"{API}/equipe/ateliers/{workshop_id}"),
        ("patch", f"{API}/equipe/ateliers/{workshop_id}"),
        ("post", f"{API}/equipe/ateliers/{workshop_id}/presences"),
        ("get", f"{API}/statistiques"),
    ]


def _fixtures(p):
    created = _request(p)
    workshop = Workshop.objects.create(
        kind="TALK_GROUP", title="Groupe de parole", starts_at=timezone.now() + datetime.timedelta(days=3), location="Kinshasa"
    )
    resource = OrientationResource.objects.create(province="Kinshasa", name="Urgences", kind="EMERGENCY")
    return created["id"], workshop.id, resource.id


@pytest.mark.parametrize(
    "role", ["ADMIN", "FOLLOWUP_OFFICER", "PME_OFFICER", "JURY_OFFICER", "COMPANY", "PARTNER", "JURY", "INSTITUTION", "PARRAIN"]
)
def test_no_other_role_reaches_any_ecoute_endpoint(people, make_user, role):
    """Cloisonnement total : l'administration comprise, toute route d'ecoute repond 403 (ou 404), jamais 2xx."""
    p = people()
    request_id, workshop_id, resource_id = _fixtures(p)
    outsider = make_user(role, mfa_enabled=True)
    client = client_for(outsider)
    for method, url in _all_endpoints(request_id, workshop_id, resource_id):
        response = getattr(client, method)(url, {}, format="json")
        assert response.status_code in (403, 404), (role, method, url, response.status_code)
        assert SECRET_MESSAGE not in response.content.decode()


def test_requesters_and_coordinator_never_reach_team_endpoints(people):
    p = people()
    request_id, workshop_id, resource_id = _fixtures(p)
    team_only = [e for e in _all_endpoints(request_id, workshop_id, resource_id) if "/equipe/" in e[1]]
    for key in ("student", "professor", "lab", "coordinator"):
        for method, url in team_only:
            assert getattr(p[key], method)(url, {}, format="json").status_code == 403, (key, method, url)


def test_coordinator_gets_only_anonymous_masked_statistics(people):
    p = people()
    for _ in range(2):
        _request(p)
    stats = ok(p["coordinator"].get(f"{API}/statistiques"))
    assert stats["maskedBelow"] == 5 and stats["total"] is None  # 2 demandes : case masquee
    body = p["coordinator"].get(f"{API}/statistiques").content.decode()
    assert "Kabongo" not in body and SECRET_MESSAGE not in body
    team_stats = ok(p["team"].get(f"{API}/statistiques"))
    assert team_stats["total"] == 2 and team_stats["maskedBelow"] is None


def test_workshop_programming_registration_and_attendance(people):
    p = people()
    workshop = ok(
        p["team"].post(
            f"{API}/equipe/ateliers",
            {"kind": "WORKSHOP", "title": "Gérer le stress", "startsAt": (timezone.now() + datetime.timedelta(days=5)).isoformat(),
             "location": "Visioconférence", "capacity": 1},
            format="json",
        ),
        201,
    )  # fmt: skip
    space = ok(p["student"].get(f"{API}/espace"))
    assert [w["title"] for w in space["workshops"]] == ["Gérer le stress"]
    assert ok(p["student"].post(f"{API}/ateliers/{workshop['id']}/inscription"))["registered"] is True
    assert p["professor"].post(f"{API}/ateliers/{workshop['id']}/inscription").status_code == 409  # complet
    reg = WorkshopRegistration.objects.get()
    assert "Kabongo" not in reg.participant_encrypted
    detail = ok(p["team"].get(f"{API}/equipe/ateliers/{workshop['id']}"))
    assert detail["participants"][0]["fullName"] == "Étudiante Kabongo"
    detail = ok(
        p["team"].post(
            f"{API}/equipe/ateliers/{workshop['id']}/presences", {"items": [{"registrationId": str(reg.id), "attended": True}]}, format="json"
        )
    )
    assert detail["participants"][0]["attended"] is True
    assert ok(p["student"].delete(f"{API}/ateliers/{workshop['id']}/inscription"))["registered"] is False


def test_ecoute_data_never_appears_in_other_apis(people, make_user):
    p = people()
    created = _request(p)
    admin = p["admin"]
    student_id = p["student_user"].id
    for url in (f"/api/v1/admin/users/{student_id}", "/api/v1/admin/users", "/api/v1/admin/audit?pageSize=100"):
        body = admin.get(url).content.decode()
        assert created["reference"] not in body and SECRET_MESSAGE not in body and created["id"] not in body, url
    me = p["student"].get("/api/v1/auth/me").content.decode()
    assert created["reference"] not in me and SECRET_MESSAGE not in me


def test_no_other_module_imports_ecoute_data():
    """Aucun lien entre l'ecoute et l'evaluation, les livrables ou la bourse : aucun module n'importe ses donnees."""
    root = pathlib.Path(__file__).resolve().parents[2]
    offenders = []
    for path in root.rglob("*.py"):
        rel = path.relative_to(root).as_posix()
        # La configuration ne nomme que les enumerations OpenAPI ; le seed de demonstration cree des donnees fictives.
        if rel.startswith(("ecoute/", ".venv/")) or rel == "config/settings.py" or "/migrations/" in rel or "/demo/" in rel:
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        if "ecoute.models" in text or "ecoute.services" in text or "from ecoute import services" in text:
            offenders.append(rel)
    assert offenders == []


def test_listening_team_role_is_never_combined_with_admin(as_role, make_user):
    admin_client, _ = as_role("ADMIN")
    admin2 = make_user("ADMIN")
    response = admin_client.post(f"/api/v1/admin/users/{admin2.id}/roles", {"role": "LISTENING_TEAM"}, format="json")
    assert response.status_code == 409
    member = make_user("LISTENING_TEAM", mfa_enabled=True)
    assert admin_client.post(f"/api/v1/admin/users/{member.id}/roles", {"role": "ADMIN"}, format="json").status_code == 409
    assert admin_client.post(f"/api/v1/admin/users/{member.id}/roles", {"role": "COORDINATOR"}, format="json").status_code == 409
    cell = make_user("ETHICS_CELL", mfa_enabled=True)
    ok(admin_client.post(f"/api/v1/admin/users/{cell.id}/roles", {"role": "ANTICORRUPTION_CELL"}, format="json"), 201)


def test_assigning_a_compartment_role_alerts_the_members_already_in_place(as_role, make_user, django_capture_on_commit_callbacks):
    # Un administrateur ne peut pas se donner le role, mais il pourrait l'attribuer a un autre compte :
    # les membres deja en place sont alertes (in-app et e-mail), sans aucun contenu d'ecoute.
    from notifications.models import Notification

    admin_client, _ = as_role("ADMIN")
    member = make_user("LISTENING_TEAM", full_name="Psychologue en place", mfa_enabled=True)
    newcomer = make_user("STUDENT", full_name="Nouveau Venu")
    from accounts.models import UserRoleAssignment

    UserRoleAssignment.objects.filter(user=newcomer).delete()
    with django_capture_on_commit_callbacks(execute=True):
        ok(admin_client.post(f"/api/v1/admin/users/{newcomer.id}/roles", {"role": "LISTENING_TEAM"}, format="json"), 201)
    alerts = Notification.objects.filter(user=member, title__startswith="Nouveau membre")
    assert alerts.exists()
    assert "Nouveau Venu" in alerts.first().body
    assert not Notification.objects.filter(user=newcomer, title__startswith="Nouveau membre").exists()
