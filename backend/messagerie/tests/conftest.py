"""Fixtures de la messagerie : paire etudiant / professeur referent avec encadrement accepte."""

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from applications.models import Application, ApplicationEndorsement, EndorsementKind, EndorsementStatus
from core.enums import ApplicationStatus, GuichetStatus
from core.permissions import AuthContext
from documents.tests.conftest import make_pdf, object_storage, upload  # noqa: F401 (fixtures partagees)
from guichets.models import Guichet

API = "/api/v1/messagerie"


def client_for(user, *roles) -> APIClient:
    client = APIClient()
    roles = list(roles) or list(user.roles.values_list("role", flat=True))
    client.force_authenticate(user=AuthContext(user_id=str(user.id), roles=roles))
    return client


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


@pytest.fixture
def commit(django_capture_on_commit_callbacks):
    """Execute les callbacks on_commit (synchronisation des conversations, notifications) de l'appel."""

    def _run(fn, *args, **kwargs):
        with django_capture_on_commit_callbacks(execute=True):
            return fn(*args, **kwargs)

    return _run


@pytest.fixture
def guichet(db):
    return Guichet.objects.create(
        code="GCL-GIC",
        name="Innovation verte",
        slug="gcl-gic",
        description="Guichet de test",
        sector="Innovation verte",
        status=GuichetStatus.ACTIVE,
    )


@pytest.fixture
def pair(make_user, guichet, commit):
    """Etudiante et professeur referent : candidature en brouillon, encadrement accepte (conversation ouverte)."""

    def build(*, accepted=True):
        student = make_user("STUDENT", full_name="Étudiante Kalala")
        professor = make_user("PROFESSOR", full_name="Prof. Mbaya")
        application = Application.objects.create(user=student, guichet=guichet, status=ApplicationStatus.DRAFT)
        endorsement = commit(
            ApplicationEndorsement.objects.create,
            application=application,
            kind=EndorsementKind.SUPERVISOR,
            user=professor,
            status=EndorsementStatus.ACCEPTED if accepted else EndorsementStatus.PENDING,
            decided_at=timezone.now() if accepted else None,
        )
        return {
            "student_user": student,
            "professor_user": professor,
            "student": client_for(student),
            "professor": client_for(professor),
            "application": application,
            "endorsement": endorsement,
        }

    return build
