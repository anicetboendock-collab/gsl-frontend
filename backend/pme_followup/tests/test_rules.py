"""Regles communes : MFA, permissions par fonction, acces objet, separation des taches, pieces, ajout seul."""

import pytest
from django.db import connection, transaction
from django.db.utils import DatabaseError

from core.models import AuditLog
from pme_followup.models import JourneyEvent, StepClosure, StepPiece
from pme_followup.tests.conftest import API, client_for, ok

pytestmark = pytest.mark.django_db


def test_internal_role_without_mfa_gets_403_mfa_required(world):
    w = world()
    for path in ("/pme", "/indicateurs", "/alertes", "/attestations", f"/pme/{w.journey_id}"):
        response = w.nomfa.get(f"{API}{path}")
        assert response.status_code == 403 and response.json()["error"]["code"] == "MFA_REQUIRED", path
    response = w.nomfa.post(f"{API}/pme/{w.journey_id}/pieces", {"step": "DIAGNOSTIC", "documentId": w.journey_id}, format="json")
    assert response.json()["error"]["code"] == "MFA_REQUIRED"
    # MFA activee : acces immediat (etat lu en base a chaque appel).
    w.nomfa_user.mfa_enabled = True
    w.nomfa_user.save(update_fields=["mfa_enabled"])
    assert w.nomfa.get(f"{API}/pme").status_code == 200


def test_rights_by_function(world, make_user):
    w = world()
    for role in ("SME", "PRINCIPAL", "JURY_OFFICER", "FOLLOWUP_OFFICER", "STUDENT"):
        user = make_user(role, mfa_enabled=True)
        response = client_for(user).get(f"{API}/pme")
        assert response.status_code == 403 and response.json()["error"]["code"] == "FORBIDDEN", role
    # La PME elle-meme n'accede pas au tableau de bord interne.
    assert w.owner.get(f"{API}/pme/{w.journey_id}").status_code == 403
    assert w.admin.get(f"{API}/pme").status_code == 200


def test_object_access_unknown_principal_and_malformed_ids(world):
    w = world()
    assert ok(w.officer.get(f"{API}/pme"))[0]["id"] == w.journey_id
    assert len(ok(w.officer.get(f"{API}/pme"))) == 1  # le donneur d'ordre n'a pas de parcours
    for bad in ("pas-un-uuid", str(w.principal.id), "00000000-0000-0000-0000-000000000000"):
        assert w.officer.get(f"{API}/pme/{bad}").status_code == 404
    for path in ("/actions/x", "/formations/x", "/referencements/x"):
        assert w.officer.patch(f"{API}{path}", {}, format="json").status_code == 404
    assert w.officer.post(f"{API}/attestations/x/soumission").status_code == 404
    assert w.officer.get(f"{API}/documents/x/fichier").status_code == 404


def test_personal_data_of_the_manager_only_for_functions_that_need_it(world, monkeypatch):
    w = world()
    detail = ok(w.officer.get(f"{API}/pme/{w.journey_id}"))
    assert detail["manager"] == {"fullName": "Dirigeant PME", "email": w.owner_user.email, "phone": "+243810000000"}
    from core import permissions

    original = permissions.role_has_permission

    def read_only(role, permission):
        return permission != "pme-followup:manage" and original(role, permission)

    monkeypatch.setattr(permissions, "role_has_permission", read_only)
    detail = ok(w.officer.get(f"{API}/pme/{w.journey_id}"))
    assert "manager" not in detail and w.owner_user.email not in str(detail)
    assert "manager" not in str(ok(w.officer.get(f"{API}/pme")))


def test_piece_must_be_usable_and_belong_to_caller_or_pme(world, doc, make_document, make_user):
    w = world()
    url = f"{API}/pme/{w.journey_id}/pieces"
    stranger = make_user("SME")
    assert w.officer.post(url, {"step": "DIAGNOSTIC", "documentId": doc(stranger)}, format="json").status_code == 404
    infected = str(make_document(w.owner_user, scan_status="INFECTED").id)
    assert w.officer.post(url, {"step": "DIAGNOSTIC", "documentId": infected}, format="json").status_code == 409
    piece = doc(w.owner_user)
    ok(w.officer.post(url, {"step": "DIAGNOSTIC", "documentId": piece, "note": "Rapport"}, format="json"), 201)
    assert w.officer.post(url, {"step": "DIAGNOSTIC", "documentId": piece}, format="json").status_code == 409
    assert w.officer.post(url, {"step": "AUTRE", "documentId": piece}, format="json").status_code == 400


def test_step_closure_requires_pieces_and_prerequisites(world, ivp, doc):
    w = world()
    url = f"{API}/pme/{w.journey_id}/clotures"
    response = w.officer.post(url, {"step": "DIAGNOSTIC", "outcome": "VALIDEE"}, format="json")
    assert response.status_code == 409 and "pièces" in response.json()["error"]["message"]
    ok(w.officer.post(f"{API}/pme/{w.journey_id}/pieces", {"step": "DIAGNOSTIC", "documentId": doc(w.owner_user)}, format="json"), 201)
    response = w.officer.post(url, {"step": "DIAGNOSTIC", "outcome": "VALIDEE"}, format="json")
    assert response.status_code == 409 and "diagnostic IVP-MPME" in response.json()["error"]["message"]
    # Mise a niveau et formation : prealables verifies.
    ok(w.officer.post(f"{API}/pme/{w.journey_id}/pieces", {"step": "MISE_A_NIVEAU", "documentId": doc(w.owner_user)}, format="json"), 201)
    assert w.officer.post(url, {"step": "MISE_A_NIVEAU", "outcome": "VALIDEE"}, format="json").status_code == 409
    ok(w.officer.post(f"{API}/pme/{w.journey_id}/pieces", {"step": "FORMATION", "documentId": doc(w.owner_user)}, format="json"), 201)
    assert w.officer.post(url, {"step": "FORMATION", "outcome": "VALIDEE"}, format="json").status_code == 409
    # Refus motive (le motif est obligatoire), puis validation sur le diagnostic.
    assert w.officer.post(url, {"step": "DIAGNOSTIC", "outcome": "REJETEE"}, format="json").status_code == 400
    detail = ok(w.officer.post(url, {"step": "DIAGNOSTIC", "outcome": "REJETEE", "motivation": "Rapport illisible"}, format="json"), 201)
    assert detail["steps"][1]["lastClosure"]["outcome"] == "REJETEE" and detail["steps"][1]["completedAt"] is None
    ivp(w, "72", "B")
    detail = ok(w.officer.post(url, {"step": "DIAGNOSTIC", "outcome": "VALIDEE"}, format="json"), 201)
    assert detail["step"]["code"] == "DIAGNOSTIC" and detail["steps"][1]["completedAt"]
    assert w.officer.post(url, {"step": "DIAGNOSTIC", "outcome": "VALIDEE"}, format="json").status_code == 409
    # Piece d'une autre etape ou inconnue.
    bad = {"step": "FORMATION", "outcome": "VALIDEE", "pieceIds": ["00000000-0000-0000-0000-000000000000"]}
    assert w.officer.post(url, bad, format="json").status_code == 404
    assert (
        w.officer.post(f"{API}/pme/{w.journey_id}/pieces", {"step": "DIAGNOSTIC", "documentId": doc(w.owner_user)}, format="json").status_code
        == 409
    )


def test_depositor_cannot_validate_the_step_closure(world, ivp, doc):
    w = world()
    ivp(w, "72", "B")
    url = f"{API}/pme/{w.journey_id}"
    ok(w.officer.post(f"{url}/pieces", {"step": "DIAGNOSTIC", "documentId": doc(w.officer_user)}, format="json"), 201)
    detail = ok(w.officer.get(url))
    assert detail["pieces"][0]["mine"] is True and detail["steps"][1]["canValidate"] is False
    response = w.officer.post(f"{url}/clotures", {"step": "DIAGNOSTIC", "outcome": "VALIDEE"}, format="json")
    assert response.status_code == 403 and response.json()["error"]["code"] == "SEPARATION_DES_TACHES"
    response = w.officer.post(f"{url}/clotures", {"step": "DIAGNOSTIC", "outcome": "REJETEE", "motivation": "Je refuse"}, format="json")
    assert response.status_code == 403
    assert ok(w.officer2.get(url))["steps"][1]["canValidate"] is True
    ok(w.officer2.post(f"{url}/clotures", {"step": "DIAGNOSTIC", "outcome": "VALIDEE"}, format="json"), 201)
    closure = StepClosure.objects.get()
    assert str(closure.validated_by_id) == str(w.officer2_user.id) and closure.snapshot["classification"] == "B"


def test_actions_are_timestamped_and_audited(world, ivp, doc):
    w = world()
    ivp(w, "72", "B")
    before = AuditLog.objects.count()
    ok(w.officer.post(f"{API}/pme/{w.journey_id}/pieces", {"step": "DIAGNOSTIC", "documentId": doc(w.owner_user)}, format="json"), 201)
    ok(w.officer.post(f"{API}/pme/{w.journey_id}/clotures", {"step": "DIAGNOSTIC", "outcome": "VALIDEE"}, format="json"), 201)
    actions = list(AuditLog.objects.order_by("sequence").values_list("action", flat=True))[before:]
    assert actions == ["pme_followup.piece_added", "pme_followup.step_closed"]
    events = list(JourneyEvent.objects.order_by("created_at").values_list("kind", flat=True))
    assert events == ["PIECE_ADDED", "STEP_CLOSED"]
    assert ok(w.officer.get(f"{API}/pme/{w.journey_id}"))["events"][0]["actor"] == "Responsable PME"


@pytest.mark.parametrize("table", ["pme_step_pieces", "pme_step_closures", "pme_closure_pieces", "pme_journey_events"])
def test_append_only_tables_refuse_update_and_delete(world, ivp, doc, table):
    w = world()
    ivp(w, "72", "B")
    ok(w.officer.post(f"{API}/pme/{w.journey_id}/pieces", {"step": "DIAGNOSTIC", "documentId": doc(w.owner_user)}, format="json"), 201)
    ok(w.officer.post(f"{API}/pme/{w.journey_id}/clotures", {"step": "DIAGNOSTIC", "outcome": "VALIDEE"}, format="json"), 201)
    assert StepPiece.objects.exists()
    for sql in (f"DELETE FROM {table}", f"UPDATE {table} SET id = id"):
        with pytest.raises(DatabaseError, match="ajout seul"), transaction.atomic(), connection.cursor() as cursor:
            cursor.execute(sql)
