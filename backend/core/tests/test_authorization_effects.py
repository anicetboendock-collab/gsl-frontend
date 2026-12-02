"""
Audit de securite du 9 novembre 2026, F1 : effets reels des refus inter-roles sur les fonctions critiques.

Pour chaque cas : requete valide d'un role non habilite, refus attendu, puis relecture en base montrant que
l'objet n'a PAS change d'etat (le « triplet probant » du rapport, inverse). La matrice role x route
(`test_authorization_matrix.py`) couvre toutes les routes ; ici, le corps de requete est valide pour que
seul le controle d'acces puisse arreter l'action.
"""
import pytest

from accounts.models import CompanyProfile, User
from guichets.tests.factories import make_guichet, make_problem
from problems.models import Problem

pytestmark = pytest.mark.django_db

VALID_PROBLEM = {
    "title": "Verrou de transformation locale",
    "description": "Description suffisamment longue du verrou industriel.",
    "challenge": "Defi technique suffisamment long pour etre accepte.",
}


@pytest.mark.parametrize("role", ["PARTNER", "STUDENT", "INVESTOR", "PROFESSOR", "FINANCE_MANAGER"])
def test_publishing_a_problem_from_another_role_has_no_effect(as_role, role):
    """« Publier une problematique » (espace entreprise) depuis un autre role."""
    guichet = make_guichet("GCL-EFF")
    client, user = as_role(role)
    CompanyProfile.objects.get_or_create(user=user, defaults={"name": "Profil detourne"})
    response = client.post("/api/v1/problematiques", {**VALID_PROBLEM, "guichetId": str(guichet.id)}, format="json")
    assert response.status_code == 403
    assert Problem.objects.count() == 0


def test_company_can_still_publish_its_problem(as_role):
    guichet = make_guichet("GCL-OK")
    client, user = as_role("COMPANY")
    CompanyProfile.objects.get_or_create(user=user, defaults={"name": "Entreprise"})
    response = client.post("/api/v1/problematiques", {**VALID_PROBLEM, "guichetId": str(guichet.id)}, format="json")
    assert response.status_code == 201, response.content
    assert Problem.objects.count() == 1


@pytest.mark.parametrize("role", ["PARTNER", "COMPANY", "STUDENT", "INSTITUTION"])
def test_reviewing_a_problem_from_a_non_reviewer_has_no_effect(as_role, make_user, role):
    problem = make_problem(make_user("COMPANY"), make_guichet("GCL-REV"), "SUBMITTED")
    client, _ = as_role(role)
    response = client.post(f"/api/v1/problematiques/{problem.id}/review", {"decision": "PUBLISHED"}, format="json")
    assert response.status_code == 403
    problem.refresh_from_db()
    assert problem.status == "SUBMITTED"


@pytest.mark.parametrize("role", ["PARTNER", "STUDENT"])
def test_changing_anonymity_of_someone_elses_problem_has_no_effect(as_role, make_user, role):
    problem = make_problem(make_user("COMPANY"), make_guichet("GCL-ANO"), "PUBLISHED")
    client, _ = as_role(role)
    response = client.patch(f"/api/v1/problematiques/{problem.id}", {"isAnonymous": True}, format="json")
    assert response.status_code == 403
    problem.refresh_from_db()
    assert problem.is_anonymous is False


def test_another_company_cannot_change_anonymity(as_role, make_user):
    problem = make_problem(make_user("COMPANY"), make_guichet("GCL-ANO2"), "PUBLISHED")
    client, _ = as_role("COMPANY")
    assert client.patch(f"/api/v1/problematiques/{problem.id}", {"isAnonymous": True}, format="json").status_code == 403
    problem.refresh_from_db()
    assert problem.is_anonymous is False


@pytest.mark.parametrize("role", ["PARTNER", "STUDENT", "COORDINATOR", "FOLLOWUP_OFFICER"])
def test_admin_user_management_from_another_role_has_no_effect(as_role, make_user, role):
    target = make_user("COMPANY")
    client, _ = as_role(role)
    response = client.post(f"/api/v1/admin/users/{target.id}/status", {"status": "DISABLED"}, format="json")
    assert response.status_code == 403
    target.refresh_from_db()
    assert target.status == "ACTIVE"
    response = client.post(f"/api/v1/admin/users/{target.id}/roles", {"role": "ADMIN"}, format="json")
    assert response.status_code == 403
    assert not User.objects.get(id=target.id).roles.filter(role="ADMIN").exists()
