"""Fixtures du dispositif d'ecoute : clients authentifies directement (contexte d'authentification)."""

import pytest
from rest_framework.test import APIClient

from core.permissions import AuthContext

API = "/api/v1/ecoute"


def client_for(user, *roles) -> APIClient:
    client = APIClient()
    roles = list(roles) or list(user.roles.values_list("role", flat=True))
    client.force_authenticate(user=AuthContext(user_id=str(user.id), roles=roles))
    return client


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


@pytest.fixture
def people(make_user):
    def build():
        team = make_user("LISTENING_TEAM", full_name="Psychologue Écoute", mfa_enabled=True)
        team2 = make_user("LISTENING_TEAM", full_name="Assistante sociale", mfa_enabled=True)
        nomfa = make_user("LISTENING_TEAM", full_name="Écoute sans MFA")
        student = make_user("STUDENT", full_name="Étudiante Kabongo", phone="+243810000001")
        professor = make_user("PROFESSOR", full_name="Professeur Mbuyi")
        lab = make_user("RESEARCH_CENTER", full_name="Responsable Labo")
        admin = make_user("ADMIN", full_name="Administrateur technique")
        coordinator = make_user("COORDINATOR", full_name="Coordonnateur")
        return {
            "team": client_for(team),
            "team_user": team,
            "team2_user": team2,
            "nomfa": client_for(nomfa),
            "student": client_for(student),
            "student_user": student,
            "professor": client_for(professor),
            "lab": client_for(lab),
            "admin": client_for(admin),
            "admin_user": admin,
            "coordinator": client_for(coordinator),
        }

    return build
