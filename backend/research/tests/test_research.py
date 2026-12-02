"""Recherche d'encadreurs et de centres, espace du centre, administration des centres, invitations."""
import pytest
from django.core import mail
from rest_framework.test import APIClient

from accounts.models import MentorProfile
from accounts.services import _send_email_verification
from applications.models import Application, ApplicationEndorsement
from core.crypto import generate_opaque_token
from guichets.models import Guichet, University
from research.models import PlatformInvitation, ResearchCenter, ResearchCenterMember
from research.services import create_invitation, mask_email

pytestmark = pytest.mark.django_db


def _professor(make_user, full_name, organization="Universite de Kinshasa", **extra):
    user = make_user("PROFESSOR", full_name=full_name, **extra)
    MentorProfile.objects.create(user=user, type="PROFESSOR", organization=organization, department="Polytechnique", title="Professeur")
    return user


def test_supervisor_search_never_exposes_email(as_role, make_user):
    client, student = as_role("STUDENT")
    mbaya = _professor(make_user, "Prof. Albert Mbaya")
    _professor(make_user, "Prof. Beatrice Nsimba", "Universite de Lubumbashi")
    _professor(make_user, "Prof. Albert Desactive", status="DISABLED")
    make_user("EXPERT", full_name="Albert Expert")  # pas professeur

    response = client.get("/api/v1/encadreurs?q=albert")
    assert response.status_code == 200
    results = response.json()["data"]
    assert results == [
        {"id": str(mbaya.id), "fullName": "Prof. Albert Mbaya", "title": "Professeur", "organization": "Universite de Kinshasa",
         "department": "Polytechnique"}
    ]  # fmt: skip
    assert mbaya.email not in response.content.decode()
    # Chaque mot doit correspondre (nom OU organisation).
    assert [r["fullName"] for r in client.get("/api/v1/encadreurs?q=Nsimba Lubumbashi").json()["data"]] == ["Prof. Beatrice Nsimba"]
    assert client.get("/api/v1/encadreurs?q=a").status_code == 400
    assert client.get("/api/v1/encadreurs").status_code == 400


def test_search_is_limited_to_twenty_results_and_requires_permission(as_role, make_user, client):
    for i in range(25):
        _professor(make_user, f"Prof. Kabongo {i:02d}")
    student_client, _ = as_role("STUDENT")
    assert len(student_client.get("/api/v1/encadreurs?q=kabongo").json()["data"]) == 20
    researcher_client, _ = as_role("RESEARCHER")
    assert researcher_client.get("/api/v1/encadreurs?q=kabongo").status_code == 200
    company_client, _ = as_role("COMPANY")
    assert company_client.get("/api/v1/encadreurs?q=kabongo").status_code == 403
    assert company_client.get("/api/v1/centres-recherche?q=geologie").status_code == 403
    assert client.get("/api/v1/encadreurs?q=kabongo").status_code == 401


def test_search_is_rate_limited(as_role):
    client, _ = as_role("STUDENT")
    statuses = [client.get("/api/v1/centres-recherche?q=centre").status_code for _ in range(41)]
    assert statuses[:40] == [200] * 40 and statuses[40] == 429


def test_center_search_only_lists_verified_centers(as_role):
    unilu = University.objects.create(name="Universite de Lubumbashi", city="Lubumbashi", province="Haut-Katanga")
    verified = ResearchCenter.objects.create(name="Centre de Recherche en Géologie et Mines", acronym="CRGM", university=unilu,
                                             city="Lubumbashi", status="ACTIVE")  # fmt: skip
    ResearchCenter.objects.create(name="Centre de Geologie non verifie", status="PENDING")
    client, _ = as_role("STUDENT")
    for query in ("geologie", "GÉOLOGIE mines", "crgm", "Lubumbashi"):
        results = client.get(f"/api/v1/centres-recherche?q={query}").json()["data"]
        assert [r["id"] for r in results] == [str(verified.id)], query
    result = client.get("/api/v1/centres-recherche?q=crgm").json()["data"][0]
    assert result == {"id": str(verified.id), "name": verified.name, "acronym": "CRGM", "universityName": unilu.name,
                      "city": "Lubumbashi", "status": "ACTIVE"}  # fmt: skip


def test_admin_creates_verifies_and_lists_centers(as_role, make_user, django_capture_on_commit_callbacks):
    admin, admin_user = as_role("ADMIN")
    existing = make_user("PROFESSOR", email="directeur@crgm.cd", full_name="Directeur CRGM")
    unikin = University.objects.create(name="Universite de Kinshasa", city="Kinshasa", province="Kinshasa")
    with django_capture_on_commit_callbacks(execute=True):
        created = admin.post(
            "/api/v1/admin/centres-recherche",
            {"name": "Centre de Recherche en Geologie et Mines", "acronym": "CRGM", "universityId": str(unikin.id),
             "responsible": {"email": "directeur@crgm.cd", "fullName": "Directeur"}},
            format="json",
        )  # fmt: skip
    assert created.status_code == 201, created.content
    data = created.json()["data"]
    assert data["status"] == "ACTIVE" and data["verifiedAt"]
    assert data["university"]["name"] == unikin.name
    assert data["members"][0]["email"] == "directeur@crgm.cd"  # vue administrateur
    assert existing.roles.filter(role="RESEARCH_CENTER").exists()

    with django_capture_on_commit_callbacks(execute=True):
        second = admin.post(
            "/api/v1/admin/centres-recherche",
            {"name": "Laboratoire d'Energies Renouvelables", "responsible": {"email": "lab@ener.cd", "fullName": "Dr. Lab"}},
            format="json",
        )
    assert second.status_code == 201
    assert mail.outbox[-1].to == ["lab@ener.cd"] and "/inscription?invitation=" in mail.outbox[-1].body

    pending = ResearchCenter.objects.create(name="Centre propose", status="PENDING")
    listing = admin.get("/api/v1/admin/centres-recherche?status=PENDING").json()["data"]
    assert [c["id"] for c in listing] == [str(pending.id)]
    every = {c["name"]: c for c in admin.get("/api/v1/admin/centres-recherche").json()["data"]}
    assert every["Laboratoire d'Energies Renouvelables"]["pendingInvitations"][0]["email"] == "lab@ener.cd"
    assert every["Centre de Recherche en Geologie et Mines"]["_count"] == {"members": 1, "endorsements": 0}

    verified = admin.patch(f"/api/v1/admin/centres-recherche/{pending.id}", {"status": "ACTIVE", "city": "Goma"}, format="json")
    assert verified.status_code == 200
    pending.refresh_from_db()
    assert pending.status == "ACTIVE" and pending.verified_by_id == admin_user.id and pending.city == "Goma"
    assert admin.patch(f"/api/v1/admin/centres-recherche/{pending.id}", {"status": "PENDING"}, format="json").status_code == 200
    pending.refresh_from_db()
    assert pending.verified_at is None
    assert admin.patch("/api/v1/admin/centres-recherche/inconnu", {"city": "x"}, format="json").status_code == 404
    assert admin.post("/api/v1/admin/centres-recherche", {"name": "X", "universityId": str(pending.id)}, format="json").status_code == 400
    bad_university = admin.post(
        "/api/v1/admin/centres-recherche", {"name": "Centre", "universityId": "00000000-0000-0000-0000-000000000000"}, format="json"
    )
    assert bad_university.status_code == 404

    for role in ("STUDENT", "RESEARCH_CENTER", "PROFESSOR"):
        other, _ = as_role(role)
        assert other.get("/api/v1/admin/centres-recherche").status_code == 403


def test_center_member_edits_own_center_only(as_role, make_user):
    client, member = as_role("RESEARCH_CENTER")
    own = ResearchCenter.objects.create(name="Centre en attente", status="PENDING")
    ResearchCenterMember.objects.create(center=own, user=member)
    other = ResearchCenter.objects.create(name="Autre centre", status="ACTIVE")

    mine = client.get("/api/v1/centres-recherche/mes-centres").json()["data"]
    assert [c["id"] for c in mine] == [str(own.id)] and mine[0]["members"][0]["fullName"] == member.full_name
    assert "email" not in mine[0]["members"][0]

    updated = client.patch(
        f"/api/v1/centres-recherche/{own.id}",
        {"name": "Centre de Recherche Agronomique", "acronym": "CRA", "city": "Kisangani", "contactEmail": "CRA@exemple.cd"},
        format="json",
    )
    assert updated.status_code == 200
    own.refresh_from_db()
    assert (own.name, own.acronym, own.contact_email) == ("Centre de Recherche Agronomique", "CRA", "cra@exemple.cd")
    assert own.normalized_name == "CENTRE DE RECHERCHE AGRONOMIQUE CRA"
    assert client.patch(f"/api/v1/centres-recherche/{other.id}", {"city": "x"}, format="json").status_code == 404

    ResearchCenter.objects.filter(id=own.id).update(status="ACTIVE")
    assert client.patch(f"/api/v1/centres-recherche/{own.id}", {"name": "Nouveau nom"}, format="json").status_code == 409
    assert client.patch(f"/api/v1/centres-recherche/{own.id}", {"description": "Presentation"}, format="json").status_code == 200

    professor_client, _ = as_role("PROFESSOR")
    assert professor_client.get("/api/v1/centres-recherche/mes-centres").json()["data"] == []
    student_client, _ = as_role("STUDENT")
    assert student_client.get("/api/v1/centres-recherche/mes-centres").status_code == 403


def _application(user):
    guichet = Guichet.objects.create(code="GCL-TEST", name="Guichet test", slug="gcl-test", sector="Mines", status="ACTIVE")
    return Application.objects.create(user=user, guichet=guichet)


def test_logged_in_account_accepts_invitation_sent_to_its_address(as_role, make_user):
    student = make_user("STUDENT", full_name="Grace Kalala")
    application = _application(student)
    invitation, raw = create_invitation(
        kind="SUPERVISOR", email="expert@consult.cd", invited_name="Jean Expert", invited_by_id=student.id, application=application
    )
    ApplicationEndorsement.objects.create(application=application, kind="SUPERVISOR", invitation=invitation)

    other_client, _ = as_role("EXPERT")
    assert other_client.post(f"/api/v1/invitations/{raw}/accepter").status_code == 403

    from conftest import TEST_PASSWORD

    expert = make_user("EXPERT", email="expert@consult.cd")
    client = APIClient()
    client.post("/api/v1/auth/login", {"email": expert.email, "password": TEST_PASSWORD}, format="json")
    accepted = client.post(f"/api/v1/invitations/{raw}/accepter")
    assert accepted.status_code == 200 and accepted.json()["data"] == {"kind": "SUPERVISOR", "role": "PROFESSOR"}
    assert expert.roles.filter(role="PROFESSOR").exists()
    assert ApplicationEndorsement.objects.get(application=application).user_id == expert.id
    assert client.post(f"/api/v1/invitations/{raw}/accepter").status_code == 404  # usage unique


def test_verified_email_links_pending_invitations(make_user, client):
    student = make_user("STUDENT")
    application = _application(student)
    invitation, _ = create_invitation(
        kind="RESEARCH_CENTER", email="labo@unigom.cd", invited_name="Labo", invited_by_id=student.id, application=application,
        center_name="Laboratoire de Volcanologie", center_acronym="LV",
    )  # fmt: skip
    ApplicationEndorsement.objects.create(application=application, kind="RESEARCH_CENTER", invitation=invitation)
    # Le responsable s'inscrit sans le lien, puis confirme son adresse : la demande lui est rattachee.
    newcomer = make_user("PARTNER", email="labo@unigom.cd", status="PENDING_VERIFICATION")
    _send_email_verification(newcomer)
    from accounts.models import EmailVerificationToken

    raw, token_hash = generate_opaque_token()
    EmailVerificationToken.objects.filter(user=newcomer).update(token_hash=token_hash)
    assert client.post("/api/v1/auth/verify-email", {"token": raw}, format="json").status_code == 200
    center = ResearchCenter.objects.get(members__user=newcomer)
    assert center.name == "Laboratoire de Volcanologie" and center.status == "PENDING"
    assert newcomer.roles.filter(role="RESEARCH_CENTER").exists()
    assert ApplicationEndorsement.objects.get(application=application).research_center_id == center.id
    assert PlatformInvitation.objects.get().accepted_by_id == newcomer.id


def test_mask_email():
    assert mask_email("jean.mukendi@unikin.ac.cd") == "j***@unikin.ac.cd"
    assert mask_email("a@b.cd") == "***@b.cd"
