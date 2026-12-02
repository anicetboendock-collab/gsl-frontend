"""Jurys de selection des candidatures et du Bootcamp industriel NMVF ; grilles versionnees ; rappels."""

import datetime

import pytest
from django.utils import timezone

from applications.models import Application
from juries import tasks
from juries.models import EvaluationGrid, ReminderLog
from juries.tests.conftest import API, advance, client_for, ok

pytestmark = pytest.mark.django_db
WHEN = (timezone.now() + datetime.timedelta(days=5)).isoformat()


def _session(officer, kind):
    return ok(
        officer.post(
            f"{API}/suivi-jurys/sessions", {"kind": kind, "title": f"Session {kind}", "scheduledAt": WHEN, "place": "Goma"}, format="json"
        ),
        201,
    )


def _compose(officer, session_id, make_user):
    for college, role in (("REFERENT_SCIENTIFIQUE", "PROFESSOR"), ("ENTREPRISE_PARTENAIRE", "COMPANY"), ("PROGRAMME", "JURY")):
        user = make_user(role)
        detail = ok(
            officer.post(f"{API}/suivi-jurys/sessions/{session_id}/membres", {"userId": str(user.id), "college": college}, format="json"), 201
        )
    return detail


def _run(officer, detail, users, outcome):
    sid = detail["id"]
    ok(officer.post(f"{API}/suivi-jurys/sessions/{sid}/convocations"))
    for c in users:
        ok(c.post(f"{API}/jurys/sessions/{sid}/accuse-reception"))
        ok(c.post(f"{API}/jurys/sessions/{sid}/confidentialite", {}, format="json"))
        ok(c.post(f"{API}/jurys/sessions/{sid}/conflits", {"conflicts": [], "attestation": True}, format="json"))
    ok(officer.post(f"{API}/suivi-jurys/sessions/{sid}/statut", {"action": "OUVRIR_EVALUATION"}, format="json"))
    detail = ok(officer.get(f"{API}/suivi-jurys/sessions/{sid}"))
    criteria = detail["grid"]["criteria"]
    dossier_id = detail["dossiers"][0]["id"]
    for c in users:
        scores = [{"criterion": cr["code"], "value": 12} for cr in criteria]
        ok(c.post(f"{API}/jurys/dossiers/{dossier_id}/notes", {"scores": scores}, format="json"), 201)
    ok(
        officer.post(
            f"{API}/suivi-jurys/dossiers/{dossier_id}/deliberation", {"outcome": outcome, "motivation": "Décision motivée."}, format="json"
        ),
        201,
    )
    detail = ok(officer.post(f"{API}/suivi-jurys/sessions/{sid}/pv"), 201)
    for c in users:
        ok(c.post(f"{API}/jurys/sessions/{sid}/pv/signature", {"contentHash": detail["minutes"]["contentHash"]}, format="json"))
    return ok(officer.post(f"{API}/suivi-jurys/sessions/{sid}/publication"))


def _member_clients(detail):
    from accounts.models import User

    return [client_for(User.objects.get(id=m["user"]["id"])) for m in detail["members"]]


def test_selection_jury_on_applications(jury, make_user):
    j = jury()
    student = make_user("STUDENT", full_name="Candidat Sélection")
    application = Application.objects.create(user=student, guichet=j.guichet, status="SUBMITTED", submitted_at=timezone.now(), form_data={})
    session = _session(j.officer, "SELECTION_CANDIDATURES")
    assert session["reference"].startswith("SC-")
    available = ok(j.officer.get(f"{API}/suivi-jurys/sessions/{session['id']}/dossiers-disponibles"))
    assert [a["id"] for a in available] == [str(application.id)]
    assert j.officer.post(f"{API}/suivi-jurys/sessions/{session['id']}/dossiers", {}, format="json").status_code == 409
    ok(j.officer.post(f"{API}/suivi-jurys/sessions/{session['id']}/dossiers", {"applicationId": str(application.id)}, format="json"), 201)
    assert ok(j.officer.get(f"{API}/suivi-jurys/sessions/{session['id']}/dossiers-disponibles")) == []
    detail = _compose(j.officer, session["id"], make_user)
    assert detail["composition"]["complete"] is True
    users = _member_clients(detail)
    detail = _run(j.officer, detail, users, "RETENU")
    assert detail["status"] == "PUBLIEE" and detail["dossiers"][0]["decision"]["outcomeLabel"] == "Retenu"
    dossier = ok(users[0].get(f"{API}/jurys/dossiers/{detail['dossiers'][0]['id']}"))
    assert dossier["details"]["guichet"] == "Guichet jury"


def test_bootcamp_jury_and_indicators(jury, make_user, monkeypatch):
    monkeypatch.setitem(__import__("sys").modules, "pme_followup.indicators", None)
    j = jury()
    session = _session(j.officer, "BOOTCAMP_NMVF")
    sid = session["id"]
    assert ok(j.officer.get(f"{API}/suivi-jurys/sessions/{sid}/dossiers-disponibles")) == []
    assert j.officer.post(f"{API}/suivi-jurys/sessions/{sid}/dossiers", {"title": ""}, format="json").status_code == 400
    assert (
        j.officer.post(
            f"{API}/suivi-jurys/sessions/{sid}/dossiers", {"participantId": "00000000-0000-0000-0000-000000000000"}, format="json"
        ).status_code
        == 404
    )
    participant = make_user("STUDENT", full_name="Participant Bootcamp")
    detail = ok(j.officer.post(f"{API}/suivi-jurys/sessions/{sid}/dossiers", {"participantId": str(participant.id)}, format="json"), 201)
    assert detail["dossiers"][0]["candidateName"] == "Participant Bootcamp"
    detail = _compose(j.officer, sid, make_user)
    detail = _run(j.officer, detail, _member_clients(detail), "ADMIS")
    data = ok(j.officer.get(f"{API}/suivi-jurys/suivi-evaluation"))
    values = {i["code"]: i["value"] for i in data["indicators"]}
    assert values["BC_SESSIONS"] == 1 and values["BC_PARTICIPANTS"] == 1 and values["BC_ADMIS"] == 1


def test_grid_versions(jury):
    j = jury()
    grids = ok(j.officer.get(f"{API}/suivi-jurys/grilles"))
    assert {g["kind"] for g in grids if g["isActive"]} == {"JURY_SPECIAL", "SELECTION_CANDIDATURES", "BOOTCAMP_NMVF"}
    body = {"kind": "BOOTCAMP_NMVF", "criteria": [{"code": "a", "label": "A", "max": 10}, {"code": "b", "label": "B", "max": 20}], "note": "v2"}
    grid = ok(j.officer.post(f"{API}/suivi-jurys/grilles", body, format="json"), 201)
    assert grid["version"] == 2 and grid["isActive"]
    assert EvaluationGrid.objects.filter(kind="BOOTCAMP_NMVF", is_active=True).count() == 1
    bad = dict(body, criteria=[{"code": "a", "label": "A", "max": 7}])
    assert j.officer.post(f"{API}/suivi-jurys/grilles", bad, format="json").status_code == 400
    dup = dict(body, criteria=[{"code": "a", "label": "A", "max": 5}, {"code": "a", "label": "B", "max": 5}])
    assert j.officer.post(f"{API}/suivi-jurys/grilles", dup, format="json").status_code == 400
    assert j.officer.post(f"{API}/suivi-jurys/grilles", dict(body, criteria=[]), format="json").status_code == 400
    filtered = ok(j.officer.get(f"{API}/suivi-jurys/sessions?kind=JURY_SPECIAL&status=PLANIFIEE"))
    assert [s["id"] for s in filtered] == [j.session_id]


def test_reminders_are_idempotent(jury):
    j = jury()
    advance(j, "convoked")
    later = timezone.now() + datetime.timedelta(days=9, hours=12)
    sent = tasks.run_reminders(now=later)
    assert sent["acknowledgements"] == 5 and sent["conflicts"] == 5
    assert tasks.run_reminders(now=later) == {"acknowledgements": 0, "conflicts": 0, "certifications": 0}
    assert ReminderLog.objects.count() == 10


def test_certification_overdue_reminder(jury):
    from juries.models import Certification

    j = jury()
    advance(j, "signed")
    Certification.objects.filter(session_id=j.session_id).update(due_date=datetime.date(2020, 1, 1))
    assert tasks.send_reminders()["certifications"] == 1
    assert tasks.send_reminders()["certifications"] == 0
