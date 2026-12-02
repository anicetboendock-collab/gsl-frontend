"""Droits par fonction et par appartenance a la session, double authentification, anti-BOLA."""

import uuid

import pytest

from juries.tests.conftest import API, COLLEGES, advance, client_for, ok, prepare_member

pytestmark = pytest.mark.django_db


def test_internal_officer_without_mfa_is_refused(make_user):
    officer = make_user("JURY_OFFICER", mfa_enabled=False)
    response = client_for(officer).get(f"{API}/suivi-jurys/apercu")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "MFA_REQUIRED"
    response = client_for(officer).get(f"{API}/jurys/sessions")
    assert response.json()["error"]["code"] == "MFA_REQUIRED"


def test_officer_with_mfa_and_admin_reach_the_dashboard(jury):
    j = jury()
    assert ok(j.officer.get(f"{API}/suivi-jurys/apercu"))["sessions"][0]["id"] == j.session_id
    assert ok(j.admin.get(f"{API}/suivi-jurys/sessions"))[0]["reference"].startswith("JS-")


def test_other_roles_are_refused_officer_routes(jury, make_user):
    j = jury()
    student = client_for(make_user("COMPANY"))
    assert student.get(f"{API}/suivi-jurys/apercu").status_code == 403
    assert student.post(f"{API}/suivi-jurys/sessions", {}, format="json").status_code == 403
    assert j.clients["REFERENT_SCIENTIFIQUE"].get(j.url()).status_code == 403


def test_member_sees_session_only_after_convocation(jury):
    j = jury()
    member = j.clients["INVESTISSEUR"]
    assert ok(member.get(f"{API}/jurys/sessions")) == []
    assert member.get(j.member_url("INVESTISSEUR")).status_code == 404
    advance(j, "convoked")
    assert [s["id"] for s in ok(member.get(f"{API}/jurys/sessions"))] == [j.session_id]
    detail = ok(member.get(j.member_url("INVESTISSEUR")))
    assert detail["dossiers"] == [] and detail["dossiersCount"] == 1
    assert detail["videoLink"] == ""
    assert all("email" not in m for m in detail["composition"])


def test_non_member_gets_404_everywhere(jury, make_user):
    j = jury()
    advance(j, "evaluating")
    outsider = client_for(make_user("PROFESSOR"))
    assert outsider.get(j.member_url("X")).status_code == 404
    assert outsider.get(f"{API}/jurys/dossiers/{j.dossier_id}").status_code == 404
    assert outsider.post(f"{API}/jurys/dossiers/{j.dossier_id}/notes", {"scores": []}, format="json").status_code == 404
    assert outsider.post(j.member_url("X", "/accuse-reception")).status_code == 404
    assert outsider.get(j.member_url("X", "/pv/fichier")).status_code == 404
    # L'officier n'est pas membre : 404 sur l'espace jury.
    assert j.officer.get(j.member_url("X")).status_code == 404
    assert client_for(make_user("PROFESSOR")).get(f"{API}/jurys/sessions/{uuid.uuid4()}").status_code == 404
    assert j.officer.get(f"{API}/suivi-jurys/sessions/pas-un-uuid").status_code == 404


def test_withdrawn_member_loses_access(jury):
    j = jury()
    advance(j, "convoked")
    member_id = j.members["INVESTISSEUR"]
    response = j.officer.post(f"{API}/suivi-jurys/membres/{member_id}/retrait", {"reason": ""}, format="json")
    assert response.status_code == 400
    ok(j.officer.post(f"{API}/suivi-jurys/membres/{member_id}/retrait", {"reason": "Indisponible"}, format="json"))
    assert j.clients["INVESTISSEUR"].get(j.member_url("INVESTISSEUR")).status_code == 404


def test_dossier_access_requires_ack_confidentiality_and_coi(jury):
    j = jury()
    advance(j, "convoked")
    c = j.clients["REFERENT_SCIENTIFIQUE"]
    url = f"{API}/jurys/dossiers/{j.dossier_id}"
    assert c.get(url).json()["error"]["code"] == "ACKNOWLEDGEMENT_REQUIRED"
    assert c.post(j.member_url("R", "/confidentialite"), {}, format="json").status_code == 409
    ok(c.post(j.member_url("R", "/accuse-reception")))
    ok(c.post(j.member_url("R", "/accuse-reception")))  # idempotent
    assert c.get(url).json()["error"]["code"] == "CONFIDENTIALITY_REQUIRED"
    assert c.post(j.member_url("R", "/confidentialite"), {"textHash": "x" * 64}, format="json").status_code == 409
    detail = ok(c.post(j.member_url("R", "/confidentialite"), {}, format="json"))
    assert detail["me"]["confidentialityAt"] and detail["dossiers"][0]["access"] == "COI_DECLARATION_REQUIRED"
    assert c.get(url).json()["error"]["code"] == "COI_DECLARATION_REQUIRED"
    assert c.get(f"{url}/fichier").json()["error"]["code"] == "COI_DECLARATION_REQUIRED"
    assert c.post(j.member_url("R", "/conflits"), {"conflicts": [], "attestation": False}, format="json").status_code == 400
    detail = ok(c.post(j.member_url("R", "/conflits"), {"conflicts": [], "attestation": True}, format="json"))
    assert detail["me"]["coi"]["complete"] is True
    dossier = ok(c.get(url))
    assert dossier["title"] == "Projet de liant local" and dossier["details"]["projectTitle"] == "Projet de liant local"
    assert c.get(f"{url}/fichier").status_code == 404  # aucune piece


def test_dossier_added_after_declaration_requires_new_declaration(jury, make_user):
    from juries.tests.conftest import make_follow_up

    j = jury()
    advance(j, "convoked")
    prepare_member(j, "INVESTISSEUR")
    other = make_follow_up(make_user, j.guichet, title="Second projet")
    detail = ok(j.officer.post(j.url("/dossiers"), {"followUpId": str(other.id)}, format="json"), 201)
    new_id = next(d["id"] for d in detail["dossiers"] if d["title"] == "Second projet")
    c = j.clients["INVESTISSEUR"]
    assert c.get(f"{API}/jurys/dossiers/{new_id}").json()["error"]["code"] == "COI_DECLARATION_REQUIRED"
    assert c.get(f"{API}/jurys/dossiers/{j.dossier_id}").status_code == 200
    ok(c.post(j.member_url("I", "/conflits"), {"conflicts": [], "attestation": True}, format="json"))
    assert c.get(f"{API}/jurys/dossiers/{new_id}").status_code == 200


def test_member_candidates_search(jury):
    j = jury()
    assert ok(j.officer.get(f"{API}/suivi-jurys/candidats-membres?search=a")) == []
    rows = ok(j.officer.get(f"{API}/suivi-jurys/candidats-membres?search=Membre Investisseur"))
    assert rows[0]["suggestedCollege"] == "INVESTISSEUR"


def test_all_colleges_are_present(jury):
    j = jury()
    detail = j.detail()
    assert {m["college"] for m in detail["members"]} == set(COLLEGES)
