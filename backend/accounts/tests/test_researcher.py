"""Profil chercheur : distinct de l'etudiant (pas de KYU, pas d'inscription universitaire)."""
import pytest
from rest_framework.test import APIClient

from accounts.models import ResearcherProfile, StudentProfile, User
from research.models import ResearchCenter

pytestmark = pytest.mark.django_db

PASSWORD = "Ch4ng3-M0i-Svp!"


def _register(client, **extra):
    body = {"email": "chercheur@crgm.cd", "password": PASSWORD, "fullName": "Dr. Chercheur", "role": "RESEARCHER", "acceptTerms": True, **extra}
    return client.post("/api/v1/auth/register", body, format="json")


def test_researcher_registers_without_kyu_and_gets_a_researcher_profile(client):
    response = _register(client)
    assert response.status_code == 201, response.content
    user = User.objects.get(email="chercheur@crgm.cd")
    assert ResearcherProfile.objects.filter(user=user).exists()
    assert not StudentProfile.objects.filter(user=user).exists()
    assert not user.kyu_dossiers.exists()

    login = client.post("/api/v1/auth/login", {"email": user.email, "password": PASSWORD}, format="json")
    assert login.status_code == 200 and login.json()["data"]["user"]["roles"] == ["RESEARCHER"]
    me = client.get("/api/v1/auth/me").json()["data"]
    assert me["kyu"]["required"] is False
    assert me["researcherProfile"]["userId"] == str(user.id) and me["studentProfile"] is None
    # Aucune route n'est fermee par le KYU pour un chercheur.
    assert client.get("/api/v1/candidatures").status_code == 200


def test_registration_requires_a_role_without_invitation(client):
    response = client.post(
        "/api/v1/auth/register", {"email": "x@test.cd", "password": PASSWORD, "fullName": "Sans Role", "acceptTerms": True}, format="json"
    )
    assert response.status_code == 400
    # Laboratoire auto-inscrit : le nom du laboratoire ou du centre est obligatoire.
    assert _register(client, role="RESEARCH_CENTER").status_code == 400


def test_researcher_updates_profile(as_role):
    client, researcher = as_role("RESEARCHER")
    center = ResearchCenter.objects.create(name="Centre de Recherche en Geologie et Mines", acronym="CRGM", status="ACTIVE")
    pending = ResearchCenter.objects.create(name="Centre en attente", status="PENDING")

    initial = client.get("/api/v1/auth/profil-chercheur")
    assert initial.status_code == 200 and initial.json()["data"]["institution"] is None

    body = {
        "institution": " Universite de Lubumbashi ",
        "researchCenterId": str(center.id),
        "grade": "CHEF_DE_TRAVAUX",
        "highestDegree": "DOCTORAT",
        "researchDomains": ["Hydrogeologie", "Mines"],
        "orcid": "0000-0002-1825-009X",
        "yearsOfExperience": 8,
        "bio": "Travaux sur l'exhaure miniere.",
    }
    response = client.patch("/api/v1/auth/profil-chercheur", body, format="json")
    assert response.status_code == 200, response.content
    data = response.json()["data"]
    assert data["institution"] == "Universite de Lubumbashi" and data["researchCenter"]["acronym"] == "CRGM"
    assert data["researchDomains"] == ["Hydrogeologie", "Mines"] and data["yearsOfExperience"] == 8
    assert client.get("/api/v1/auth/me").json()["data"]["researcherProfile"]["grade"] == "CHEF_DE_TRAVAUX"

    assert client.patch("/api/v1/auth/profil-chercheur", {"orcid": "1234"}, format="json").status_code == 400
    assert client.patch("/api/v1/auth/profil-chercheur", {"grade": "DOYEN"}, format="json").status_code == 400
    assert client.patch("/api/v1/auth/profil-chercheur", {"researchCenterId": str(pending.id)}, format="json").status_code == 404
    cleared = client.patch("/api/v1/auth/profil-chercheur", {"researchCenterId": None, "bio": ""}, format="json").json()["data"]
    assert cleared["researchCenter"] is None and cleared["bio"] is None


def test_researcher_profile_is_reserved_to_researchers(as_role):
    for role in ("STUDENT", "PROFESSOR"):
        client, _ = as_role(role)
        assert client.get("/api/v1/auth/profil-chercheur").status_code == 403
        assert client.patch("/api/v1/auth/profil-chercheur", {"bio": "x"}, format="json").status_code == 403
    assert APIClient().get("/api/v1/auth/profil-chercheur").status_code == 401
