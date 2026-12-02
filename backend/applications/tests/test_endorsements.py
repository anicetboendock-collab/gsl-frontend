"""Encadrement des memoires : accords de l'encadreur et du centre de recherche avant la soumission (Parcours 1)."""
from datetime import timedelta

import pytest
from django.core import mail
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import MentorProfile, User
from applications.models import ApplicationEndorsement
from applications.tests.conftest import FORM
from core.models import AuditLog
from notifications.models import Notification
from problems.models import Problem
from research.models import PlatformInvitation, ResearchCenter, ResearchCenterMember
from research.services import reissue_invitation_token

pytestmark = pytest.mark.django_db

NEW_PASSWORD = "Ch4ng3-M0i-Svp!"


@pytest.fixture
def professor(make_user):
    def _make(full_name="Prof. Albert Mbaya", organization="Universite de Kinshasa", email=None):
        user = make_user("PROFESSOR", email=email, full_name=full_name)
        MentorProfile.objects.create(user=user, type="PROFESSOR", organization=organization, title="Professeur associe")
        return user

    return _make


@pytest.fixture
def center(make_user):
    def _make(name="Centre de Recherche en Geologie et Mines", acronym="CRGM", status="ACTIVE"):
        member = make_user("RESEARCH_CENTER", full_name=f"Responsable {acronym}")
        created = ResearchCenter.objects.create(name=name, acronym=acronym, status=status)
        ResearchCenterMember.objects.create(center=created, user=member)
        return created, member

    return _make


@pytest.fixture
def commit(django_capture_on_commit_callbacks):
    """Execute les callbacks on_commit (notifications, e-mails) de l'appel."""

    def _run(fn, *args, **kwargs):
        with django_capture_on_commit_callbacks(execute=True):
            return fn(*args, **kwargs)

    return _run


def _draft(client, guichet, **body):
    response = client.post("/api/v1/candidatures", {"guichetId": str(guichet.id), "formData": FORM, **body}, format="json")
    assert response.status_code == 201, response.content
    return response.json()["data"]


def _patch(client, app_id, body):
    return client.patch(f"/api/v1/candidatures/{app_id}", body, format="json")


def _detail(client, app_id):
    return client.get(f"/api/v1/candidatures/{app_id}").json()["data"]


def _submit(client, app_id, cv_id):
    return client.post(f"/api/v1/candidatures/{app_id}/submit", {"documentIds": [cv_id]}, format="json")


def _decide(client, endorsement_id, decision, comment=""):
    return client.post(f"/api/v1/encadrements/{endorsement_id}/decision", {"decision": decision, "comment": comment}, format="json")


def _endorsement(app_id, kind):
    return ApplicationEndorsement.objects.exclude(status="CANCELLED").filter(application_id=app_id, kind=kind).latest("created_at")


def _token_from_mail(index=-1) -> str:
    body = mail.outbox[index].body
    return body.split("/inscription?invitation=")[1].split()[0]


def _register(client, token, email, full_name="Nouvel Invite", **extra):
    return client.post(
        "/api/v1/auth/register",
        {"email": email, "password": NEW_PASSWORD, "fullName": full_name, "invitationToken": token, "acceptTerms": True, **extra},
        format="json",
    )


def test_student_needs_both_acceptances_before_submitting(
    as_role, make_guichet, professor, center, login, make_document, commit
):
    student_client, student = as_role("STUDENT")
    prof = professor()
    crgm, member = center()
    cv = make_document(student)
    draft = commit(_draft, student_client, make_guichet(), formData={**FORM, "cv": str(cv.id)}, supervisorId=str(prof.id))

    # Sans centre : soumission refusee, message explicite.
    refused = _submit(student_client, draft["id"], str(cv.id))
    assert refused.status_code == 409
    error = refused.json()["error"]
    assert error["code"] == "ENDORSEMENT_REQUIRED"
    assert "L'encadreur n'a pas encore accepté votre demande." in error["details"]["missing"]
    assert "Choisissez le centre de recherche qui accueille votre mémoire." in error["details"]["missing"]

    assert commit(_patch, student_client, draft["id"], {"researchCenterId": str(crgm.id)}).status_code == 200
    detail = _detail(student_client, draft["id"])
    kinds = {e["kind"]: e for e in detail["endorsements"]}
    assert kinds["SUPERVISOR"]["status"] == "PENDING" and kinds["SUPERVISOR"]["supervisor"]["fullName"] == prof.full_name
    assert kinds["RESEARCH_CENTER"]["researchCenter"]["acronym"] == "CRGM"
    assert detail["endorsementRequirements"]["ready"] is False

    # Le professeur et le membre du centre sont notifies (cloche et e-mail).
    for user, title in ((prof, "Demande d'encadrement d'un mémoire"), (member, "Demande d'accueil d'un mémoire par votre centre")):
        notification = Notification.objects.get(user=user, type="SUPERVISION_REQUESTED")
        assert notification.title == title and notification.channel == "EMAIL" and student.full_name in notification.body
    assert {m.to[0] for m in mail.outbox} >= {prof.email, member.email}

    prof_client = login(prof, APIClient())
    requests = prof_client.get("/api/v1/encadrements").json()["data"]
    assert len(requests) == 1
    request = requests[0]
    assert request["kind"] == "SUPERVISOR" and request["application"]["candidate"]["fullName"] == student.full_name
    assert {"label": "Université", "value": FORM["university"]} in request["application"]["candidate"]["fields"]
    assert request["application"]["documents"] == [{"label": "CV (PDF)", "name": cv.original_name}]
    assert request["otherEndorsements"][0]["kind"] == "RESEARCH_CENTER"
    assert student.email not in str(requests)  # jamais les coordonnees du candidat

    accepted = commit(_decide, prof_client, request["id"], "ACCEPTED", "Volontiers.")
    assert accepted.status_code == 200 and accepted.json()["data"]["status"] == "ACCEPTED"
    notification = Notification.objects.get(user=student, type="SUPERVISION_ACCEPTED")
    assert "Volontiers." in notification.body
    assert AuditLog.objects.filter(action="application.endorsement_decide").exists()
    assert _submit(student_client, draft["id"], str(cv.id)).status_code == 409

    center_client = login(member, APIClient())
    center_request = center_client.get("/api/v1/encadrements?status=PENDING").json()["data"][0]
    assert center_request["researchCenter"]["name"] == crgm.name
    assert commit(_decide, center_client, center_request["id"], "ACCEPTED").status_code == 200

    submitted = _submit(student_client, draft["id"], str(cv.id))
    assert submitted.status_code == 200, submitted.content
    # Une demande ne change plus d'etat une fois la candidature soumise.
    again = _decide(center_client, center_request["id"], "DECLINED")
    assert again.status_code == 409


def test_requests_are_only_visible_to_their_recipient(as_role, make_guichet, professor, center, login):
    student_client, _ = as_role("STUDENT")
    prof = professor()
    crgm, _member = center()
    draft = _draft(student_client, make_guichet(), supervisorId=str(prof.id), researchCenterId=str(crgm.id))
    supervision = _endorsement(draft["id"], "SUPERVISOR")
    hosting = _endorsement(draft["id"], "RESEARCH_CENTER")

    intruders = [login(professor("Prof. Autre", email="autre@test.cd"), APIClient()), login(center("Autre centre", "AC")[1], APIClient())]
    for intruder in intruders:
        assert intruder.get("/api/v1/encadrements").json()["data"] == []
        for endorsement in (supervision, hosting):
            assert intruder.get(f"/api/v1/encadrements/{endorsement.id}").status_code == 404
            assert _decide(intruder, endorsement.id, "ACCEPTED").status_code == 404
    # Le candidat n'a pas la permission de repondre ; un identifiant mal forme repond 404.
    assert student_client.get("/api/v1/encadrements").status_code == 403
    assert login(prof, APIClient()).get("/api/v1/encadrements/pas-un-uuid").status_code == 404
    assert ApplicationEndorsement.objects.filter(status="PENDING").count() == 2


def test_declined_supervisor_must_be_replaced(as_role, make_guichet, professor, login, commit):
    student_client, student = as_role("STUDENT")
    first, second = professor(), professor("Prof. Beatrice Nsimba", "Universite de Lubumbashi", email="nsimba@test.cd")
    draft = _draft(student_client, make_guichet(), supervisorId=str(first.id))
    first_client = login(first, APIClient())
    endorsement = _endorsement(draft["id"], "SUPERVISOR")
    declined = commit(_decide, first_client, endorsement.id, "DECLINED", "Sujet hors de mon domaine.")
    assert declined.status_code == 200
    assert "Sujet hors de mon domaine." in Notification.objects.get(user=student, type="SUPERVISION_DECLINED").body
    assert _decide(first_client, endorsement.id, "ACCEPTED").status_code == 409  # deja repondu

    detail = _detail(student_client, draft["id"])
    assert detail["endorsements"][0]["status"] == "DECLINED"
    assert "L'encadreur a décliné votre demande : choisissez-en un autre." in detail["endorsementRequirements"]["missing"]
    # Redemander au meme professeur est refuse ; un autre est sollicite.
    assert _patch(student_client, draft["id"], {"supervisorId": str(first.id)}).status_code == 409
    assert _patch(student_client, draft["id"], {"supervisorId": str(second.id)}).status_code == 200
    assert _endorsement(draft["id"], "SUPERVISOR").user_id == second.id
    assert ApplicationEndorsement.objects.get(id=endorsement.id).status == "DECLINED"  # historique conserve
    # Meme choix renvoye : aucune nouvelle demande.
    assert _patch(student_client, draft["id"], {"supervisorId": str(second.id)}).status_code == 200
    assert ApplicationEndorsement.objects.filter(application_id=draft["id"], user=second).count() == 1
    # Retrait explicite.
    assert _patch(student_client, draft["id"], {"supervisorId": None}).status_code == 200
    assert _detail(student_client, draft["id"])["endorsements"] == []


def test_choice_validation(as_role, make_guichet, professor, center, make_user):
    student_client, student = as_role("STUDENT")
    guichet = make_guichet()
    draft = _draft(student_client, guichet)
    pending_center, _ = center("Centre non verifie", "CNV", status="PENDING")
    not_a_professor = make_user("COMPANY")
    for body, status in (
        ({"supervisorId": str(not_a_professor.id)}, 404),
        ({"supervisorId": "00000000-0000-0000-0000-000000000000"}, 404),
        ({"researchCenterId": str(pending_center.id)}, 404),
        ({"supervisorId": str(professor().id), "supervisorInvite": {"email": "x@test.cd", "fullName": "X Y"}}, 400),
        ({"supervisorInvite": {"email": student.email, "fullName": "Moi Meme"}}, 400),
        ({"researchCenterInvite": {"name": "Mon centre", "email": student.email}}, 400),
        ({"supervisorInvite": {"email": "pas-un-email", "fullName": "X Y"}}, 400),
    ):
        assert _patch(student_client, draft["id"], body).status_code == status, body
    # Une creation au choix invalide n'est pas enregistree.
    refused = student_client.post(
        "/api/v1/candidatures", {"guichetId": str(guichet.id), "supervisorId": str(not_a_professor.id)}, format="json"
    )
    assert refused.status_code == 404
    assert not ApplicationEndorsement.objects.exists()


def test_researcher_needs_the_center_and_the_supervisor_only_if_chosen(
    as_role, make_guichet, professor, center, login, make_document, commit
):
    client, researcher = as_role("RESEARCHER")
    crgm, member = center()
    cv = make_document(researcher)
    researcher_form = {
        "institution": "Centre de Recherche en Geologie et Mines",
        "grade": "Chef de travaux",
        "highest_degree": "Doctorat",
        "research_domains": "Hydrogeologie miniere",
        "cv": str(cv.id),
    }
    draft = _draft(client, make_guichet(), formData=researcher_form, researchCenterId=str(crgm.id))
    assert draft["applicantProfile"] == "RESEARCHER"
    detail = _detail(client, draft["id"])
    names = {f["name"] for f in detail["formSchema"]}
    assert {"institution", "grade", "highest_degree"} <= names and not {"university", "faculty", "level"} & names
    assert detail["endorsementRequirements"]["supervisorRequired"] is False
    assert detail["endorsementRequirements"]["missing"] == ["Le centre de recherche n'a pas encore accepté votre demande."]

    center_client = login(member, APIClient())
    request = center_client.get("/api/v1/encadrements").json()["data"][0]
    assert request["application"]["candidate"]["profileType"] == "RESEARCHER"
    assert {"label": "Grade ou fonction", "value": "Chef de travaux"} in request["application"]["candidate"]["fields"]
    assert commit(_decide, center_client, request["id"], "ACCEPTED").status_code == 200

    # Encadreur facultatif, mais une fois designe il doit avoir accepte.
    prof = professor()
    assert _patch(client, draft["id"], {"supervisorId": str(prof.id)}).status_code == 200
    blocked = _submit(client, draft["id"], str(cv.id))
    assert blocked.status_code == 409 and blocked.json()["error"]["details"]["missing"] == [
        "L'encadreur n'a pas encore accepté votre demande."
    ]
    assert _patch(client, draft["id"], {"supervisorId": None}).status_code == 200
    submitted = _submit(client, draft["id"], str(cv.id))
    assert submitted.status_code == 200, submitted.content
    assert submitted.json()["data"]["formData"] == {k: v for k, v in researcher_form.items()}


def test_supervisor_invited_by_email_registers_and_answers(as_role, make_guichet, client, login, commit):
    student_client, student = as_role("STUDENT")
    draft = commit(
        _draft, student_client, make_guichet(), supervisorInvite={"email": "Prof.Nouveau@UNIKIN.ac.cd", "fullName": "Prof. Nouveau"}
    )
    assert len(mail.outbox) == 1 and mail.outbox[0].to == ["prof.nouveau@unikin.ac.cd"]
    assert "Invitation à encadrer un mémoire" in mail.outbox[0].subject and student.full_name in mail.outbox[0].body
    token = _token_from_mail()
    invitation = PlatformInvitation.objects.get()
    assert invitation.token_hash != token and len(invitation.token_hash) == 64  # seule l'empreinte est stockee
    supervision = _detail(student_client, draft["id"])["endorsements"][0]
    assert supervision["awaitingRegistration"] is True and supervision["invitation"]["email"] == "prof.nouveau@unikin.ac.cd"
    assert "L'encadreur invité(e) n'a pas encore rejoint la plateforme." in _detail(student_client, draft["id"])[
        "endorsementRequirements"
    ]["missing"]

    public = client.get(f"/api/v1/invitations/{token}").json()["data"]
    assert public["kind"] == "SUPERVISOR" and public["role"] == "PROFESSOR"
    assert public["emailHint"] == "p***@unikin.ac.cd" and public["inviterName"] == student.full_name
    assert public["invitedName"] == "Prof. Nouveau"

    # Adresse differente de celle invitee : refuse.
    assert _register(client, token, "autre@unikin.ac.cd").status_code == 400
    registered = commit(_register, client, token, "prof.nouveau@unikin.ac.cd", "Prof. Nouveau Venu")
    assert registered.status_code == 201, registered.content
    user = User.objects.get(email="prof.nouveau@unikin.ac.cd")
    assert user.status == "ACTIVE" and user.email_verified_at  # le lien recu vaut verification
    assert set(user.roles.values_list("role", flat=True)) == {"PROFESSOR"} and user.mentor_profile.type == "PROFESSOR"
    assert _endorsement(draft["id"], "SUPERVISOR").user_id == user.id
    assert Notification.objects.filter(user=user, type="SUPERVISION_REQUESTED").exists()

    # Jeton a usage unique.
    assert _register(client, token, "prof.nouveau@unikin.ac.cd").status_code == 400
    assert client.get(f"/api/v1/invitations/{token}").status_code == 404

    prof_client = APIClient()
    prof_client.post("/api/v1/auth/login", {"email": user.email, "password": NEW_PASSWORD}, format="json")
    request = prof_client.get("/api/v1/encadrements").json()["data"][0]
    assert request["application"]["id"] == draft["id"]
    assert _decide(prof_client, request["id"], "ACCEPTED").status_code == 200


def test_research_center_invited_by_email_registers_and_answers(as_role, make_guichet, client, commit):
    student_client, _ = as_role("STUDENT")
    draft = commit(
        _draft,
        student_client,
        make_guichet(),
        researchCenterInvite={"name": "Laboratoire d'Hydrologie Appliquee", "acronym": "LHA", "email": "lha@unilu.ac.cd"},
    )
    token = _token_from_mail()
    public = client.get(f"/api/v1/invitations/{token}").json()["data"]
    assert public["role"] == "RESEARCH_CENTER" and public["centerName"] == "Laboratoire d'Hydrologie Appliquee"
    assert public["centerAcronym"] == "LHA"

    response = commit(_register, client, token, "lha@unilu.ac.cd", "Dr. Responsable LHA", role="STUDENT")
    assert response.status_code == 201  # le role demande est ignore : celui de l'invitation s'impose
    user = User.objects.get(email="lha@unilu.ac.cd")
    assert list(user.roles.values_list("role", flat=True)) == ["RESEARCH_CENTER"]
    created = ResearchCenter.objects.get(members__user=user)
    assert created.status == "PENDING" and created.acronym == "LHA" and created.contact_email == "lha@unilu.ac.cd"
    hosting = _endorsement(draft["id"], "RESEARCH_CENTER")
    assert hosting.research_center_id == created.id and hosting.status == "PENDING"

    center_client = APIClient()
    center_client.post("/api/v1/auth/login", {"email": user.email, "password": NEW_PASSWORD}, format="json")
    assert center_client.get("/api/v1/centres-recherche/mes-centres").json()["data"][0]["name"] == created.name
    request = center_client.get("/api/v1/encadrements").json()["data"][0]
    assert _decide(center_client, request["id"], "ACCEPTED").status_code == 200  # centre non verifie : peut deja repondre


def test_existing_account_invited_by_email_is_linked_directly(as_role, make_guichet, make_user, commit):
    student_client, _ = as_role("STUDENT")
    expert = make_user("EXPERT", email="expert@consult.cd", full_name="Jean Expert")
    responsible = make_user("PROFESSOR", email="dir@crgm.cd", full_name="Directeur CRGM")
    draft = commit(
        _draft,
        student_client,
        make_guichet(),
        supervisorInvite={"email": "expert@consult.cd", "fullName": "J. Expert"},
        researchCenterInvite={"name": "CRGM", "email": "dir@crgm.cd"},
    )
    # Aucune invitation d'inscription : les comptes sont rattaches et notifies.
    assert not any("/inscription?invitation=" in m.body for m in mail.outbox)
    assert {"PROFESSOR", "EXPERT"} == set(expert.roles.values_list("role", flat=True))
    assert {"PROFESSOR", "RESEARCH_CENTER"} == set(responsible.roles.values_list("role", flat=True))
    assert _endorsement(draft["id"], "SUPERVISOR").user_id == expert.id
    assert _endorsement(draft["id"], "RESEARCH_CENTER").research_center.members.filter(user=responsible).exists()
    assert Notification.objects.filter(user=expert, type="SUPERVISION_REQUESTED").count() == 1
    assert PlatformInvitation.objects.filter(accepted_at__isnull=False).count() == 2
    assert AuditLog.objects.filter(action="user.role_granted_by_invitation").count() == 2
    # Renvoyer la meme invitation ne cree pas de nouvelle demande.
    assert _patch(student_client, draft["id"], {"supervisorInvite": {"email": "expert@consult.cd", "fullName": "J. Expert"}}).status_code == 200
    assert ApplicationEndorsement.objects.filter(application_id=draft["id"], kind="SUPERVISOR").count() == 1


def test_replaced_or_expired_invitations_no_longer_work(as_role, make_guichet, client, professor, commit):
    student_client, _ = as_role("STUDENT")
    draft = commit(_draft, student_client, make_guichet(), supervisorInvite={"email": "un@test.cd", "fullName": "Prof Un"})
    token = _token_from_mail()
    # Le candidat choisit finalement un professeur inscrit : l'invitation est revoquee.
    assert _patch(student_client, draft["id"], {"supervisorId": str(professor().id)}).status_code == 200
    assert client.get(f"/api/v1/invitations/{token}").status_code == 404
    assert _register(client, token, "un@test.cd").status_code == 400
    assert not User.objects.filter(email="un@test.cd").exists()

    commit(_patch, student_client, draft["id"], {"supervisorInvite": {"email": "deux@test.cd", "fullName": "Prof Deux"}})
    second = _token_from_mail()
    PlatformInvitation.objects.filter(email="deux@test.cd").update(expires_at=timezone.now() - timedelta(minutes=1))
    assert client.get(f"/api/v1/invitations/{second}").status_code == 404
    assert _register(client, second, "deux@test.cd").status_code == 400
    # Lien renouvele (nouveau jeton) : l'ancien reste invalide, le nouveau fonctionne.
    fresh = reissue_invitation_token(PlatformInvitation.objects.get(email="deux@test.cd"))
    assert client.get(f"/api/v1/invitations/{second}").status_code == 404
    assert client.get(f"/api/v1/invitations/{fresh}").status_code == 200
    assert client.get("/api/v1/invitations/court").status_code == 404


def test_changing_the_problem_asks_again_for_the_agreements(as_role, make_guichet, professor, center, login, make_user, commit):
    from accounts.models import CompanyProfile

    company = make_user("COMPANY")
    profile = CompanyProfile.objects.create(user=company, name="Kivu Mining")
    guichet = make_guichet()
    problems = [
        Problem.objects.create(
            company=profile, guichet=guichet, title=title, description="d", challenge="c", status="PUBLISHED", confidentiality="PUBLIC"
        )
        for title in ("Maintenance predictive", "Traitement des eaux")
    ]
    student_client, _ = as_role("STUDENT")
    prof = professor()
    crgm, _ = center()
    draft = _draft(student_client, guichet, problemId=str(problems[0].id), supervisorId=str(prof.id), researchCenterId=str(crgm.id))
    prof_client = login(prof, APIClient())
    assert _decide(prof_client, _endorsement(draft["id"], "SUPERVISOR").id, "ACCEPTED").status_code == 200

    response = commit(_patch, student_client, draft["id"], {"problemId": str(problems[1].id)})
    assert response.status_code == 200
    renewed = _endorsement(draft["id"], "SUPERVISOR")
    assert renewed.status == "PENDING" and renewed.user_id == prof.id
    body = Notification.objects.filter(user=prof, type="SUPERVISION_REQUESTED").latest("created_at").body
    assert "a changé" in body and "Traitement des eaux" in body
    assert ApplicationEndorsement.objects.filter(application_id=draft["id"], status="CANCELLED").count() == 2
