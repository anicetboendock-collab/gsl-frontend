"""
Registre unique des plaintes et signalements (RUP) : rubrique « Signaler » de chaque tableau de bord, routage
vers l'organe competent, cloisonnement des cellules (administration comprise), accuse de reception sous 48 h,
journal d'acces sans contenu, bilan annuel anonymise.
"""

import pytest
from rest_framework.test import APIClient

from core.models import AuditLog
from core.permissions import AuthContext
from doleances.models import Report

pytestmark = pytest.mark.django_db
API = "/api/v1/signalements"
SECRET = "Mon encadreur me demande de l'argent pour signer mon rapport"


def client_for(user) -> APIClient:
    c = APIClient()
    c.force_authenticate(user=AuthContext(user_id=str(user.id), roles=list(user.roles.values_list("role", flat=True))))
    return c


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


@pytest.fixture
def org(make_user):
    student = make_user("STUDENT", full_name="Étudiant Lukusa")
    return {
        "student_user": student,
        "student": client_for(student),
        "sme": client_for(make_user("SME")),
        "ethics": client_for(make_user("ETHICS_CELL", mfa_enabled=True)),
        "anticorruption": client_for(make_user("ANTICORRUPTION_CELL", mfa_enabled=True)),
        "ethics_nomfa": client_for(make_user("ETHICS_CELL")),
        "admin": client_for(make_user("ADMIN")),
        "coordinator": client_for(make_user("COORDINATOR")),
        "parrain": client_for(make_user("PARRAIN")),
    }


def _report(client, category, mode="NOMINATIVE", **extra):
    return ok(client.post(API, {"category": category, "identityMode": mode, "description": SECRET, **extra}, format="json"), 201)


def _ids(client):
    return {r["trackingCode"] for r in ok(client.get(f"{API}/registre"))}


def test_routing_and_compartmentalisation_between_organs(org):
    harassment = _report(org["student"], "HARASSMENT")
    corruption = _report(org["student"], "CORRUPTION")
    late = _report(org["sme"], "LATE_PAYMENT")
    assert harassment["organ"] == "ETHICS" and corruption["organ"] == "ANTICORRUPTION" and late["organ"] == "INCUBATOR"
    assert "anticorruption@generationcontenulocal.cd" in corruption["organLabel"]
    assert corruption["listeningLine"]["phone"] == "+243 999 900 057"
    assert corruption["listeningLine"]["phoneHref"] == "tel:+243999900057"
    assert _ids(org["ethics"]) == {harassment["trackingCode"]}
    assert _ids(org["anticorruption"]) == {corruption["trackingCode"]}
    # L'Incubateur (ADMIN) ne voit jamais les signalements des deux cellules.
    assert _ids(org["admin"]) == {late["trackingCode"]}
    for code in (harassment, corruption):
        report = Report.objects.get(tracking_code=code["trackingCode"])
        assert org["admin"].get(f"{API}/registre/{report.id}").status_code == 404
        assert org["admin"].post(f"{API}/registre/{report.id}/traiter", {"status": "CLOSED"}, format="json").status_code == 404
    other = Report.objects.get(tracking_code=late["trackingCode"])
    assert org["ethics"].get(f"{API}/registre/{other.id}").status_code == 404
    # Aucune autre fonction n'accede au registre.
    for key in ("coordinator", "student", "parrain"):
        assert org[key].get(f"{API}/registre").status_code == 403


def test_cells_require_mfa(org):
    response = org["ethics_nomfa"].get(f"{API}/registre")
    assert response.status_code == 403 and response.json()["error"]["code"] == "MFA_REQUIRED"


def test_no_name_in_register_and_access_is_traced_without_content(org):
    before = AuditLog.objects.count()
    created = _report(org["student"], "HARASSMENT")
    assert AuditLog.objects.count() == before  # depot non journalise (anonymat)
    report = Report.objects.get(tracking_code=created["trackingCode"])
    raw = " ".join(str(v) for v in Report.objects.filter(id=report.id).values().first().values())
    for plain in (SECRET, "Étudiant Lukusa", str(org["student_user"].id), org["student_user"].email):
        assert plain not in raw
    detail = ok(org["ethics"].get(f"{API}/registre/{report.id}"))
    assert detail["reporter"]["fullName"] == "Étudiant Lukusa" and detail["description"] == SECRET
    log = AuditLog.objects.filter(action="rup.report_read", resource_id=str(report.id)).get()
    assert SECRET not in str(log.after_json) and "Lukusa" not in str(log.after_json)


def test_anonymous_and_pseudonym_reports(org):
    anonymous = _report(org["student"], "CORRUPTION", mode="ANONYMOUS")
    pseudo = _report(org["student"], "CORRUPTION", mode="PSEUDONYM", pseudonym="Kimpa")
    report = Report.objects.get(tracking_code=anonymous["trackingCode"])
    assert report.reporter_encrypted == "" and report.reporter_lookup == ""
    assert [r["trackingCode"] for r in ok(org["student"].get(f"{API}/mes-signalements"))] == [pseudo["trackingCode"]]
    assert ok(org["student"].get(f"{API}/suivi/{anonymous['trackingCode']}"))["status"] == "RECEIVED"
    detail = ok(org["anticorruption"].get(f"{API}/registre/{report.id}"))
    assert detail["reporter"] == {"fullName": None, "email": None, "pseudonym": None}
    pseudo_detail = ok(org["anticorruption"].get(f"{API}/registre/{Report.objects.get(tracking_code=pseudo['trackingCode']).id}"))
    assert pseudo_detail["reporter"]["pseudonym"] == "Kimpa" and pseudo_detail["reporter"]["fullName"] is None
    bad = org["student"].post(API, {"category": "QUALITY", "identityMode": "PSEUDONYM", "description": SECRET}, format="json")
    assert bad.status_code == 400


def test_acknowledgement_within_48h_and_motivated_closing(org):
    created = _report(org["sme"], "QUALITY")
    report = Report.objects.get(tracking_code=created["trackingCode"])
    assert (report.acknowledge_due_at - report.created_at).total_seconds() == pytest.approx(48 * 3600, abs=5)
    row = ok(org["admin"].get(f"{API}/registre"))[0]
    assert row["acknowledgementOverdue"] is False
    ok(org["admin"].post(f"{API}/registre/{report.id}/traiter", {"status": "ACKNOWLEDGED", "note": "Pris en compte"}, format="json"))
    assert org["admin"].post(f"{API}/registre/{report.id}/traiter", {"status": "CLOSED"}, format="json").status_code == 400
    done = ok(
        org["admin"].post(
            f"{API}/registre/{report.id}/traiter", {"status": "CLOSED", "response": "Lot remplacé par le fournisseur."}, format="json"
        )
    )
    assert done["status"] == "CLOSED" and done["notes"][0]["content"] == "Pris en compte"
    tracked = ok(org["sme"].get(f"{API}/suivi/{created['trackingCode']}"))
    assert tracked["response"] == "Lot remplacé par le fournisseur." and tracked["acknowledgedAt"]
    assert "notes" not in tracked and "reporter" not in tracked


def test_annual_bilan_is_anonymised_and_masks_small_cells(org):
    for _ in range(5):
        _report(org["student"], "HARASSMENT", mode="ANONYMOUS")
    _report(org["sme"], "DATA")
    bilan = ok(org["parrain"].get(f"{API}/bilan"))
    counts = {c["value"]: c["count"] for c in bilan["byCategory"]}
    assert counts["HARASSMENT"] == 5 and counts["DATA"] is None and counts["NUISANCE"] == 0
    assert bilan["total"] == 6 and bilan["maskedBelow"] == 5
    assert SECRET not in org["parrain"].get(f"{API}/bilan").content.decode()
