"""
Un donneur d'ordre (PRINCIPAL) est avant tout une entreprise : il soumet, liste et
consulte ses problematiques ; jamais celles d'un autre (anti-BOLA).
"""
import pytest

from accounts.models import CompanyProfile
from arbitrage.models import EvaluatedEntity
from arbitrage.services import ensure_company_profile
from problems.tests.helpers import client_for, make_account, make_guichet

pytestmark = pytest.mark.django_db

BODY = {
    "title": "Recuperation du cobalt residuel",
    "description": "Nos rejets de lixiviation contiennent encore du cobalt recuperable.",
    "challenge": "Concevoir un procede de recuperation adapte au site et chiffre.",
    "requiredSkills": ["Hydrometallurgie"],
}


def _principal(**extra):
    user = make_account("PRINCIPAL", **extra)
    CompanyProfile.objects.create(user=user, name=user.full_name)  # comme a l'inscription
    return user


def _create(user, guichet, **overrides):
    return client_for(user).post("/api/v1/problematiques", {**BODY, "guichetId": str(guichet.id), **overrides}, format="json")


def test_principal_creates_lists_and_reads_own_problems():
    guichet = make_guichet()
    principal = _principal()
    response = _create(principal, guichet)
    assert response.status_code == 201, response.content
    created = response.json()["data"]
    assert created["status"] == "SUBMITTED" and created["companyId"] == str(principal.company_profile.id)

    own = client_for(principal).get("/api/v1/problematiques?scope=own").json()["data"]
    assert [p["id"] for p in own] == [created["id"]]
    detail = client_for(principal).get(f"/api/v1/problematiques/{created['id']}")
    assert detail.status_code == 200
    # Proprietaire : la liste des candidats retenus est jointe (vide ici).
    assert detail.json()["data"]["candidatures"] == []


def test_principal_cannot_read_another_principal_or_company_problem():
    guichet = make_guichet()
    owner, other = _principal(), _principal()
    company = make_account("COMPANY")
    mine = _create(owner, guichet, confidentiality="CONFIDENTIAL").json()["data"]
    theirs = client_for(company).post(
        "/api/v1/problematiques", {**BODY, "guichetId": str(guichet.id), "title": "Probleme d'une entreprise"}, format="json"
    ).json()["data"]

    assert client_for(other).get("/api/v1/problematiques?scope=own").json()["data"] == []
    assert client_for(other).get(f"/api/v1/problematiques/{mine['id']}").status_code == 403
    assert client_for(owner).get(f"/api/v1/problematiques/{theirs['id']}").status_code == 403
    # Un donneur d'ordre n'evalue pas les problematiques (meme la sienne).
    review = client_for(owner).post(f"/api/v1/problematiques/{mine['id']}/review", {"decision": "PUBLISHED"}, format="json")
    assert review.status_code == 403


def test_published_principal_problem_appears_in_public_catalogue():
    guichet = make_guichet()
    principal = _principal()
    created = _create(principal, guichet).json()["data"]
    admin = make_account("ADMIN")
    ok = client_for(admin).post(f"/api/v1/problematiques/{created['id']}/review", {"decision": "PUBLISHED"}, format="json")
    assert ok.status_code == 200
    catalogue = client_for(make_account("STUDENT")).get(f"/api/v1/problematiques?guichetId={guichet.id}").json()["data"]
    assert [p["id"] for p in catalogue] == [created["id"]]
    assert catalogue[0]["company"] == {"name": principal.company_profile.name}


def test_principal_without_profile_gets_one_from_its_entity():
    """Compte cree hors inscription : le profil entreprise est cree a la volee, au nom de l'entite evaluee."""
    guichet = make_guichet()
    principal = make_account("PRINCIPAL")
    EvaluatedEntity.objects.create(owner=principal, kind="PRINCIPAL", name="Nzuri Cuivre SA", rccm="CD/KZI/1", sector="Cuivre")
    assert _create(principal, guichet).status_code == 201
    profile = CompanyProfile.objects.get(user=principal)
    assert (profile.name, profile.rccm, profile.sector) == ("Nzuri Cuivre SA", "CD/KZI/1", "Cuivre")


def test_declaring_the_entity_aligns_the_company_profile():
    principal = _principal(full_name="Direction generale")
    r = client_for(principal).post(
        "/api/v1/arbitrage/entites", {"name": "Kitoko Mining SARL", "rccm": "CD/LKS/2", "nif": "A17"}, format="json"
    )
    assert r.status_code == 201, r.content
    profile = CompanyProfile.objects.get(user=principal)
    assert (profile.name, profile.rccm, profile.nif) == ("Kitoko Mining SARL", "CD/LKS/2", "A17")
    # Idempotent ; sans effet pour un compte qui n'est ni PME ni donneur d'ordre.
    assert ensure_company_profile(principal.id).id == profile.id
    student = make_account("STUDENT")
    assert ensure_company_profile(student.id) is None and not CompanyProfile.objects.filter(user=student).exists()
