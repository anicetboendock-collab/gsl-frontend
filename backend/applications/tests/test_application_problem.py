"""Candidature rattachee a une problematique d'entreprise (« Memoire-Projet d'Entreprise »)."""
import pytest
from django.core import mail

from accounts.models import CompanyProfile, StudentProfile
from applications.models import Application
from applications.testing import grant_endorsements
from applications.tests.conftest import FORM
from guichets.models import University
from notifications.models import Notification
from problems.models import Problem

pytestmark = pytest.mark.django_db

CANDIDATE_KEYS = {"studentName", "university", "faculty", "program", "level", "motivation", "validatedAt"}


@pytest.fixture
def company(make_user):
    user = make_user("COMPANY", full_name="Direction Kivu Mining")
    CompanyProfile.objects.create(user=user, name="Kivu Mining Services SARL")
    return user


@pytest.fixture
def make_problem(company):
    def _make(guichet, *, status="PUBLISHED", confidentiality="PUBLIC", owner=None, title="Maintenance predictive"):
        return Problem.objects.create(
            company=(owner or company).company_profile,
            guichet=guichet,
            title=title,
            description="d" * 30,
            challenge="c" * 30,
            status=status,
            confidentiality=confidentiality,
        )

    return _make


def _create(client, **body):
    return client.post("/api/v1/candidatures", body, format="json")


def _error(response):
    return response.json()["error"]


def test_create_with_problem_sets_guichet_and_exposes_problem(as_role, make_guichet, make_problem):
    client, _ = as_role("STUDENT")
    guichet = make_guichet()
    problem = make_problem(guichet)

    # Le guichet est deduit de la problematique.
    created = _create(client, problemId=str(problem.id), motivation="Mon memoire repond a ce besoin.")
    assert created.status_code == 201, created.content
    data = created.json()["data"]
    assert data["problemId"] == str(problem.id) and data["guichetId"] == str(guichet.id)

    expected = {"id": str(problem.id), "title": problem.title, "isAnonymous": False, "company": {"name": "Kivu Mining Services SARL"}}
    assert client.get("/api/v1/candidatures").json()["data"][0]["problem"] == expected
    assert client.get(f"/api/v1/candidatures/{data['id']}").json()["data"]["problem"] == expected


def test_create_without_problem_remains_possible(as_role, make_guichet):
    client, _ = as_role("STUDENT")
    created = _create(client, guichetId=str(make_guichet().id))
    assert created.status_code == 201
    assert created.json()["data"]["problemId"] is None
    assert client.get("/api/v1/candidatures").json()["data"][0]["problem"] is None
    # Ni guichet ni problematique : requete invalide.
    assert _create(client, motivation="x").status_code == 400


@pytest.mark.parametrize(
    ("status", "confidentiality"),
    [("SUBMITTED", "PUBLIC"), ("UNDER_REVIEW", "PUBLIC"), ("CLOSED", "PUBLIC"), ("PUBLISHED", "RESTRICTED"), ("PUBLISHED", "CONFIDENTIAL")],
)
def test_invisible_problem_is_refused_with_404(as_role, make_guichet, make_problem, status, confidentiality):
    client, _ = as_role("STUDENT")
    guichet = make_guichet()
    problem = make_problem(guichet, status=status, confidentiality=confidentiality)
    response = _create(client, guichetId=str(guichet.id), problemId=str(problem.id))
    assert response.status_code == 404
    assert _error(response)["message"] == "Problématique introuvable ou non publiée."
    assert not Application.objects.exists()


def test_problem_of_a_sensitive_guichet_is_never_visible(as_role, make_guichet, make_problem):
    client, _ = as_role("STUDENT")
    problem = make_problem(make_guichet("GCL-DSEC", is_sensitive=True))
    assert _create(client, problemId=str(problem.id)).status_code == 404


def test_problem_of_another_guichet_is_refused(as_role, make_guichet, make_problem):
    client, _ = as_role("STUDENT")
    problem = make_problem(make_guichet("GCL-MVCS"))
    other = make_guichet("GCL-WASH")
    response = _create(client, guichetId=str(other.id), problemId=str(problem.id))
    assert response.status_code == 400
    assert _error(response)["message"] == "Cette problématique ne relève pas du guichet de la candidature."

    draft = _create(client, guichetId=str(other.id)).json()["data"]
    patched = client.patch(f"/api/v1/candidatures/{draft['id']}", {"problemId": str(problem.id)}, format="json")
    assert patched.status_code == 400
    assert Application.objects.get(id=draft["id"]).problem_id is None


def test_draft_update_links_and_unlinks_problem(as_role, make_guichet, make_problem):
    client, _ = as_role("STUDENT")
    guichet = make_guichet()
    problem = make_problem(guichet)
    draft = _create(client, guichetId=str(guichet.id)).json()["data"]

    linked = client.patch(f"/api/v1/candidatures/{draft['id']}", {"problemId": str(problem.id)}, format="json")
    assert linked.status_code == 200 and linked.json()["data"]["problemId"] == str(problem.id)
    # Une mise a jour sans `problemId` ne touche pas au rattachement.
    kept = client.patch(f"/api/v1/candidatures/{draft['id']}", {"motivation": "Texte"}, format="json")
    assert kept.json()["data"]["problemId"] == str(problem.id)
    unlinked = client.patch(f"/api/v1/candidatures/{draft['id']}", {"problemId": None}, format="json")
    assert unlinked.status_code == 200 and unlinked.json()["data"]["problemId"] is None


def test_duplicate_application_for_same_problem_is_refused_unless_rejected(as_role, make_guichet, make_problem):
    client, student = as_role("STUDENT")
    guichet = make_guichet()
    problem = make_problem(guichet)
    first = _create(client, problemId=str(problem.id)).json()["data"]

    duplicate = _create(client, guichetId=str(guichet.id), problemId=str(problem.id))
    assert duplicate.status_code == 409
    assert _error(duplicate)["message"] == "Vous avez déjà une candidature en cours pour cette problématique."
    # Rattacher un autre brouillon a la meme problematique : meme refus.
    other = _create(client, guichetId=str(guichet.id)).json()["data"]
    assert client.patch(f"/api/v1/candidatures/{other['id']}", {"problemId": str(problem.id)}, format="json").status_code == 409

    # Une candidature rejetee libere la problematique.
    Application.objects.filter(id=first["id"]).update(status="REJECTED")
    assert _create(client, problemId=str(problem.id)).status_code == 201
    # Un autre etudiant n'est jamais concerne.
    other_client, _ = as_role("STUDENT")
    assert _create(other_client, problemId=str(problem.id)).status_code == 201


def test_reopening_a_rejected_application_cannot_create_an_active_duplicate(as_role, make_guichet, make_problem):
    client, student = as_role("STUDENT")
    admin, _ = as_role("ADMIN")
    guichet = make_guichet()
    problem = make_problem(guichet)
    rejected = Application.objects.create(user=student, guichet=guichet, problem=problem, status="REJECTED")
    _create(client, problemId=str(problem.id))
    response = admin.post(f"/api/v1/candidatures/{rejected.id}/review", {"decision": "VALIDATED"}, format="json")
    assert response.status_code == 409


def _validated_application(as_role, make_guichet, make_problem, django_capture_on_commit_callbacks, make_document):
    student_client, student = as_role("STUDENT")
    student.full_name = "Patrick Mukendi"
    student.save()
    university = University.objects.create(name="Universite de Lubumbashi", city="Lubumbashi", province="Haut-Katanga")
    StudentProfile.objects.create(user=student, university=university, faculty="Polytechnique", program="Genie minier", level="MASTER")
    admin, _ = as_role("ADMIN")
    guichet = make_guichet()
    problem = make_problem(guichet)

    cv = make_document(student)
    draft = _create(
        student_client, problemId=str(problem.id), motivation="Mon memoire porte sur ce sujet.", formData={**FORM, "cv": str(cv.id)}
    ).json()["data"]
    grant_endorsements(draft["id"])
    assert student_client.post(f"/api/v1/candidatures/{draft['id']}/submit", {"documentIds": [str(cv.id)]}, format="json").status_code == 200
    with django_capture_on_commit_callbacks(execute=True):
        response = admin.post(
            f"/api/v1/candidatures/{draft['id']}/review",
            {"decision": "VALIDATED", "score": 87, "decisionComment": "Commentaire interne"},
            format="json",
        )
    assert response.status_code == 200
    return problem, student, admin


def test_company_sees_only_validated_candidates_with_limited_fields(
    as_role, make_guichet, make_problem, company, login, django_capture_on_commit_callbacks, make_document
):
    problem, student, _ = _validated_application(as_role, make_guichet, make_problem, django_capture_on_commit_callbacks, make_document)
    # Une candidature encore soumise (non validee) n'apparait pas.
    pending_client, _ = as_role("STUDENT")
    _create(pending_client, problemId=str(problem.id))

    from rest_framework.test import APIClient

    owner = login(company, APIClient())
    detail = owner.get(f"/api/v1/problematiques/{problem.id}").json()["data"]
    assert len(detail["candidatures"]) == 1
    candidate = detail["candidatures"][0]
    assert set(candidate) == CANDIDATE_KEYS
    assert candidate["studentName"] == "Patrick Mukendi"
    assert candidate["university"] == "Universite de Lubumbashi"
    assert candidate["faculty"] == "Polytechnique" and candidate["program"] == "Genie minier" and candidate["level"] == "MASTER"
    assert candidate["motivation"] == "Mon memoire porte sur ce sujet." and candidate["validatedAt"]
    body = str(detail["candidatures"])
    assert student.email not in body and "Commentaire interne" not in body
    # Note privee (87) : comparee aux valeurs, pas au texte (un horodatage peut contenir « 87 »).
    assert all(value not in (87, "87") for value in candidate.values())


def test_other_company_student_and_anonymous_never_see_candidates(
    as_role, make_guichet, make_problem, client, django_capture_on_commit_callbacks, make_document
):
    problem, _, admin = _validated_application(as_role, make_guichet, make_problem, django_capture_on_commit_callbacks, make_document)
    other_company, other_user = as_role("COMPANY")
    CompanyProfile.objects.create(user=other_user, name="Autre SARL")
    for viewer in (other_company, as_role("STUDENT")[0], client, admin):
        response = viewer.get(f"/api/v1/problematiques/{problem.id}")
        assert response.status_code == 200
        assert "candidatures" not in response.json()["data"]


def test_company_is_notified_when_linked_application_is_validated(
    as_role, make_guichet, make_problem, company, django_capture_on_commit_callbacks, make_document
):
    problem, student, _ = _validated_application(as_role, make_guichet, make_problem, django_capture_on_commit_callbacks, make_document)
    notification = Notification.objects.get(user=company, type="PROBLEM_CANDIDATE_RETAINED")
    assert notification.title == "Un candidat retenu pour votre problématique"
    assert problem.title in notification.body and "Patrick Mukendi" in notification.body
    assert student.email not in notification.body
    assert notification.channel == "EMAIL"  # enregistree dans la cloche ET envoyee par email
    assert any(m.subject == "Un candidat retenu pour votre problématique" and m.to == [company.email] for m in mail.outbox)


def test_validation_of_free_application_does_not_notify_any_company(
    as_role, make_guichet, company, django_capture_on_commit_callbacks, make_document
):
    student_client, student = as_role("STUDENT")
    admin, _ = as_role("ADMIN")
    guichet = make_guichet()
    cv = make_document(student)
    draft = _create(student_client, guichetId=str(guichet.id), formData={**FORM, "cv": str(cv.id)}).json()["data"]
    grant_endorsements(draft["id"])
    student_client.post(f"/api/v1/candidatures/{draft['id']}/submit", {"documentIds": [str(cv.id)]}, format="json")
    with django_capture_on_commit_callbacks(execute=True):
        admin.post(f"/api/v1/candidatures/{draft['id']}/review", {"decision": "VALIDATED"}, format="json")
    assert not Notification.objects.filter(type="PROBLEM_CANDIDATE_RETAINED").exists()


def test_review_list_and_admin_detail_expose_problem(as_role, make_guichet, make_problem, make_document):
    student_client, student = as_role("STUDENT")
    admin, _ = as_role("ADMIN")
    problem = make_problem(make_guichet())
    cv = make_document(student)
    draft = _create(student_client, problemId=str(problem.id), formData={**FORM, "cv": str(cv.id)}).json()["data"]
    grant_endorsements(draft["id"])
    student_client.post(f"/api/v1/candidatures/{draft['id']}/submit", {"documentIds": [str(cv.id)]}, format="json")

    row = admin.get("/api/v1/candidatures?scope=review").json()["data"][0]
    assert row["problem"]["id"] == str(problem.id) and row["problem"]["title"] == problem.title
    assert admin.get(f"/api/v1/candidatures/{draft['id']}").json()["data"]["problem"]["company"] == {
        "name": "Kivu Mining Services SARL"
    }
