"""Isolation objet par objet et confidentialite des montants (encadreur, centre, autre entreprise, verrou anonyme)."""

import json

import pytest

from followup.models import FollowUp
from followup.tests.conftest import API, client_for, ok

pytestmark = pytest.mark.django_db

AMOUNT_KEYS = ("totalAmount", "trancheAmount", "paidAmount", "remainingAmount", "payments", "currency", "trancheStatus")


def _deposit(w, detail, upload, capture, index=0):
    deliverable = detail["deliverables"][index]["id"]
    with capture():
        ok(w.student.post(f"{API}/suivis/livrables/{deliverable}/depots", {"documentId": upload(w.student)}, format="json"), 201)
    return deliverable


def _assert_no_amount(payload):
    text = json.dumps(payload)
    for key in AMOUNT_KEYS:
        assert f'"{key}"' not in text, key
    # Les montants du dossier (4 000 et 1 000) n'apparaissent nulle part.
    assert "4000" not in text and '"1000"' not in text


def test_supervisor_and_center_never_see_amounts(signed, upload, capture):
    w, detail = signed()
    fid = detail["id"]
    _deposit(w, detail, upload, capture)
    for client in (w.professor, w.center):
        listing = ok(client.get(f"{API}/suivis?scope=supervised"))
        assert [i["id"] for i in listing] == [fid]
        _assert_no_amount(listing)
        view = ok(client.get(f"{API}/suivis/{fid}"))
        _assert_no_amount(view)
        assert view["viewer"]["amountsVisible"] is False and view["convention"]["href"] is None
        assert client.get(f"{API}/suivis/{fid}/convention").status_code == 404
        assert "events" not in view and "allowedTransitions" not in view
    assert ok(w.center.get(f"{API}/suivis/{fid}"))["viewer"]["opinionRole"] == "CENTRE"
    # Le Programme peut decider de montrer les montants a l'encadrement.
    ok(w.admin.patch(f"{API}/admin/suivis/{fid}", {"amountsVisibleToSupervision": True, "reason": "Demande du laboratoire"}, format="json"))
    view = ok(w.professor.get(f"{API}/suivis/{fid}"))
    assert view["totalAmount"] == "4000" and view["deliverables"][0]["trancheAmount"] == "1000"
    assert w.professor.get(f"{API}/suivis/{fid}/convention").status_code == 200


def test_funder_sees_amounts_of_its_own_project_only(signed, upload, capture):
    w, detail = signed()
    fid = detail["id"]
    funded = ok(w.company.get(f"{API}/suivis?scope=funded"))
    assert [i["id"] for i in funded] == [fid] and funded[0]["totalAmount"] == "4000"
    assert ok(w.company.get(f"{API}/suivis/{fid}"))["viewer"]["role"] == "FUNDER"
    assert w.company.get(f"{API}/suivis/{fid}/convention").status_code == 200
    # Une autre entreprise ne voit rien, pas meme l'existence du dossier.
    assert ok(w.other_company.get(f"{API}/suivis?scope=funded")) == []
    assert w.other_company.get(f"{API}/suivis/{fid}").status_code == 404
    deliverable = _deposit(w, detail, upload, capture)
    response = w.other_company.post(
        f"{API}/suivis/livrables/{deliverable}/avis", {"scores": {}, "comment": "Avis pirate", "recommendation": "REJETER"}, format="json"
    )
    assert response.status_code == 404
    version = ok(w.admin.get(f"{API}/suivis/{fid}"))["deliverables"][0]["versions"][0]["href"]
    assert w.other_company.get(version).status_code == 404


def test_other_supervisors_students_and_roles_are_isolated(signed, make_user, upload, capture):
    w, detail = signed()
    fid = detail["id"]
    deliverable = _deposit(w, detail, upload, capture)
    other_prof = client_for(make_user("PROFESSOR"))
    other_student = client_for(make_user("STUDENT"))
    other_center = client_for(make_user("RESEARCH_CENTER"))
    jury = client_for(make_user("JURY"))
    for client in (other_prof, other_student, other_center):
        assert client.get(f"{API}/suivis/{fid}").status_code == 404
        assert ok(client.get(f"{API}/suivis")) == []
    # F1 (refus par defaut) : un role sans aucune permission de suivi est refuse des la declaration de la route.
    assert jury.get(f"{API}/suivis").status_code == 403
    assert (
        other_prof.post(
            f"{API}/suivis/livrables/{deliverable}/avis", {"scores": {}, "comment": "Pas le mien", "recommendation": "VALIDER"}, format="json"
        ).status_code
        == 404
    )
    # Depot reserve au boursier du dossier.
    file_id = ok(w.student.get(f"{API}/suivis/{fid}"))["deliverables"][1]["id"]
    assert (
        other_student.post(f"{API}/suivis/livrables/{file_id}/depots", {"documentId": upload(other_student)}, format="json").status_code == 404
    )
    assert w.professor.post(f"{API}/suivis/livrables/{file_id}/depots", {"documentId": upload(w.admin)}, format="json").status_code == 403
    # Le boursier ne peut deposer que ses propres fichiers.
    admin_file = upload(w.admin, "admin.pdf")
    assert w.student.post(f"{API}/suivis/livrables/{file_id}/depots", {"documentId": admin_file}, format="json").status_code == 404
    # Routes d'administration : permissions distinctes.
    for client in (w.student, w.professor, w.company):
        assert client.get(f"{API}/admin/suivis").status_code == 403
        assert (
            client.post(
                f"{API}/admin/suivis/livrables/{deliverable}/decision", {"outcome": "VALIDE", "motivation": "Moi"}, format="json"
            ).status_code
            == 403
        )
        assert client.get(f"{API}/suivi-memoire/projets").status_code == 403
    assert (
        jury.post(
            f"{API}/suivis/livrables/{deliverable}/avis", {"scores": {}, "comment": "Jury", "recommendation": "VALIDER"}, format="json"
        ).status_code
        == 403
    )
    # Identifiants mal formes : 404.
    assert w.admin.get(f"{API}/suivis/pas-un-uuid").status_code == 404
    assert w.student.get(f"{API}/suivis/versions/pas-un-uuid/fichier").status_code == 404
    assert w.student.get(f"{API}/suivis/versements/pas-un-uuid/preuve").status_code == 404


def test_follow_up_in_preparation_is_visible_to_the_programme_only(world):
    w = world()
    detail = ok(w.admin.post(f"{API}/admin/suivis", {"applicationId": str(w.application.id), "totalAmount": "1000"}, format="json"), 201)
    for client in (w.student, w.professor, w.company):
        assert client.get(f"{API}/suivis/{detail['id']}").status_code == 404
        assert ok(client.get(f"{API}/suivis")) == []


def test_anonymous_problem_hides_the_company_from_scholar_and_supervisor(signed, capture):
    w, detail = signed(anonymous=True)
    fid = detail["id"]
    for client in (w.student, w.professor, w.center):
        view = ok(client.get(f"{API}/suivis/{fid}"))
        assert view["funder"]["name"] == "Entreprise confidentielle" and view["funder"]["companyId"] is None
        assert view["problem"]["company"]["name"] == "Entreprise confidentielle"
        assert "Nzuri" not in json.dumps(view)
    assert ok(w.company.get(f"{API}/suivis/{fid}"))["funder"]["name"] == "Nzuri Cuivre"
    assert ok(w.admin.get(f"{API}/suivis/{fid}"))["funder"]["name"] == "Nzuri Cuivre"
    # Le document officiel, verifiable publiquement, ne nomme pas l'entreprise.
    from documents.models import OfficialDocument

    convention = OfficialDocument.objects.get(kind="CONVENTION_TRIPARTITE")
    assert "Nzuri" not in convention.object and "l'entreprise partenaire" in convention.object


def test_designated_tutor_gives_the_industrial_opinion_without_amounts(signed, make_user, upload, capture):
    w, detail = signed()
    fid = detail["id"]
    tutor_user = make_user("COMPANY", full_name="Ingénieur Tuteur", email="tuteur@nzuri.cd")
    ok(w.admin.patch(f"{API}/admin/suivis/{fid}", {"tutorName": "Ingénieur Tuteur", "tutorEmail": "TUTEUR@nzuri.cd"}, format="json"))
    assert FollowUp.objects.get(id=fid).tutor_id == tutor_user.id
    tutor = client_for(tutor_user)
    deliverable = _deposit(w, detail, upload, capture)
    view = ok(tutor.get(f"{API}/suivis/{fid}"))
    assert view["viewer"]["role"] == "TUTOR" and view["viewer"]["opinionRole"] == "TUTEUR"
    _assert_no_amount(view)
    scores = {c["code"]: 3 for c in view["grid"]["criteria"]}
    with capture():
        ok(
            tutor.post(
                f"{API}/suivis/livrables/{deliverable}/avis",
                {"scores": scores, "comment": "Bon travail.", "recommendation": "VALIDER"},
                format="json",
            ),
            201,
        )
    # Le tuteur a donne l'avis : l'entreprise ne peut pas en donner un second au meme titre.
    assert (
        w.company.post(
            f"{API}/suivis/livrables/{deliverable}/avis", {"scores": scores, "comment": "Doublon", "recommendation": "VALIDER"}, format="json"
        ).status_code
        == 409
    )
    # Tuteur sans compte : prevenu par e-mail a chaque depot.
    from django.core import mail

    ok(w.admin.patch(f"{API}/admin/suivis/{fid}", {"tutorEmail": "externe@exemple.cd", "tutorName": "Tuteur externe"}, format="json"))
    assert FollowUp.objects.get(id=fid).tutor_id is None
    mail.outbox.clear()
    _deposit(w, detail, upload, capture, index=1)
    assert any("externe@exemple.cd" in m.to for m in mail.outbox)
