"""Formulaire « Signaler une fiche obsolète ou erronée » : routage, protections, liste reservee au personnel."""

import pytest
from django.core import mail

from fiches.models import FicheReport

pytestmark = pytest.mark.django_db
URL = "/api/v1/fiches/signalements"
ADMIN_URL = "/api/v1/admin/fiches/signalements"


def _payload(**extra):
    return {"page": "/guichets/gcl-mvcs", "reason": "OBSOLETE", "description": "La période de l'appel n'est plus à jour.", **extra}


@pytest.fixture
def officer(guichets, make_user):
    from sujets.models import ResponsableGuichet

    user = make_user("FOLLOWUP_OFFICER", email="responsable.mvcs@test.cd")
    ResponsableGuichet.objects.create(guichet=guichets["GCL-MVCS"], user=user)
    return user


def test_report_is_routed_to_the_responsable_of_the_guichet(client, officer, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        response = client.post(URL, _payload(contactEmail="visiteur@test.cd", consent=True), format="json")
    assert response.status_code == 201, response.content
    data = response.json()["data"]
    assert data["destinataire"] == "Responsable de suivi et validation du guichet GCL-MVCS"
    report = FicheReport.objects.get(reference=data["reference"])
    assert report.routed_to_user == officer and report.page_kind == "GUICHET" and report.guichet.code == "GCL-MVCS"
    recipients = sorted(m.to[0] for m in mail.outbox)
    assert recipients == ["responsable.mvcs@test.cd", "visiteur@test.cd"]
    ack = next(m for m in mail.outbox if m.to == ["visiteur@test.cd"])
    assert "La période de l'appel" not in ack.body  # l'accuse ne relaie jamais le texte saisi


def test_report_without_responsable_goes_to_the_incubator(client, guichets, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        response = client.post(URL, _payload(page="/guichets/gcl-blas"), format="json")
    assert response.status_code == 201
    report = FicheReport.objects.get()
    assert report.routed_to_user is None and report.routed_to_label == "Incubateur Génération Contenu Local"
    assert [m.to for m in mail.outbox] == [["contact@generationcontenulocal.cd"]]


def test_sujet_and_problem_pages_are_routed_through_their_guichet(client, officer, guichets, make_sujet, make_published_problem):
    make_sujet(guichets["GCL-MVCS"], code="MPE-MIN-01")
    assert client.post(URL, _payload(page="/sujets/MPE-MIN-01"), format="json").status_code == 201
    problem = make_published_problem(guichets["GCL-MVCS"])
    assert client.post(URL, _payload(page="/verrous", problemId=str(problem.id)), format="json").status_code == 201
    kinds = {r.page_kind: r for r in FicheReport.objects.all()}
    assert kinds["SUJET"].routed_to_user == officer and kinds["SUJET"].object_ref == "MPE-MIN-01"
    assert kinds["PROBLEME"].routed_to_user == officer and kinds["PROBLEME"].object_ref == str(problem.id)


@pytest.mark.parametrize(
    "payload",
    [
        _payload(page="https://exemple.org/guichets"),
        _payload(page="//exemple.org"),
        _payload(description="court"),
        _payload(description="<b>balise</b> interdite dans le texte"),
        _payload(contactEmail="visiteur@test.cd"),  # courriel sans consentement
        _payload(inconnu="x"),
    ],
)
def test_invalid_reports_are_refused(client, guichets, payload):
    assert client.post(URL, payload, format="json").status_code == 400
    assert not FicheReport.objects.exists()


def test_honeypot_simulates_success_without_storing(client, guichets):
    response = client.post(URL, _payload(website="http://spam"), format="json")
    assert response.status_code == 201 and response.json()["data"]["reference"].startswith("FCH-")
    assert not FicheReport.objects.exists()


def test_report_route_is_rate_limited(client, guichets):
    codes = [client.post(URL, _payload(), format="json").status_code for _ in range(6)]
    assert codes == [201] * 5 + [429]


def test_admin_list_is_staff_only_and_scoped(client, as_role, officer, guichets, make_user, login):
    client.post(URL, _payload(), format="json")
    client.post(URL, _payload(page="/guichets/gcl-blas"), format="json")
    assert client.get(ADMIN_URL).status_code == 401
    student, _ = as_role("STUDENT")
    assert student.get(ADMIN_URL).status_code == 403
    company, _ = as_role("COMPANY")
    assert company.get(ADMIN_URL).status_code == 403
    admin, _ = as_role("ADMIN")
    rows = admin.get(ADMIN_URL).json()["data"]
    assert {r["guichetCode"] for r in rows} == {"GCL-MVCS", "GCL-BLAS"}
    from rest_framework.test import APIClient

    officer_client = login(officer, APIClient())
    own = officer_client.get(ADMIN_URL).json()["data"]
    assert [r["guichetCode"] for r in own] == ["GCL-MVCS"]
    other = next(r for r in rows if r["guichetCode"] == "GCL-BLAS")
    assert officer_client.patch(f"{ADMIN_URL}/{other['id']}", {"status": "CORRECTED"}, format="json").status_code == 404
    done = officer_client.patch(f"{ADMIN_URL}/{own[0]['id']}", {"status": "CORRECTED", "adminNotes": "Période corrigée."}, format="json")
    assert done.status_code == 200 and done.json()["data"]["closedAt"]
    assert student.patch(f"{ADMIN_URL}/{own[0]['id']}", {"status": "NEW"}, format="json").status_code == 403
