"""
Fixtures du suivi des boursiers : un parcours complet pret a l'emploi.

`world()` cree une candidature retenue (VALIDATED) d'un etudiant sur le verrou d'une entreprise,
avec l'accord de son encadreur (PROFESSOR) et de son centre de recherche (membre RESEARCH_CENTER),
et des clients authentifies pour chaque acteur (contexte d'authentification direct).
"""

import io
import itertools
from dataclasses import dataclass, field

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import CompanyProfile
from applications.models import Application, ApplicationEndorsement
from core.permissions import AuthContext
from documents.tests.conftest import make_pdf, object_storage  # noqa: F401 (fixtures partagees)
from followup import finance_bridge
from guichets.models import Guichet
from problems.models import Problem
from research.models import ResearchCenter, ResearchCenterMember

API = "/api/v1"


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


def client_for(user, *roles) -> APIClient:
    client = APIClient()
    roles = list(roles) or list(user.roles.values_list("role", flat=True))
    client.force_authenticate(user=AuthContext(user_id=str(user.id), roles=roles))
    return client


@dataclass
class World:
    admin: object
    admin_user: object
    student: object
    student_user: object
    professor: object
    professor_user: object
    center: object
    center_user: object
    company: object
    company_user: object
    other_company: object
    application: Application
    problem: Problem
    research_center: ResearchCenter
    guichet: Guichet
    officer: object = None
    officer_user: object = None


@pytest.fixture
def capture(django_capture_on_commit_callbacks):
    """Execute les effets differes au commit (notifications, documents officiels)."""

    def _run():
        return django_capture_on_commit_callbacks(execute=True)

    return _run


@pytest.fixture
def upload(capture):
    def _upload(client, name: str = "livrable.pdf", text: str = "Livrable de test") -> str:
        file = io.BytesIO(make_pdf(text))
        file.name = name
        with capture():
            response = client.post(f"{API}/documents", {"file": file, "confidentiality": "CONFIDENTIAL"}, format="multipart")
        return ok(response, 201)["id"]

    return _upload


@pytest.fixture
def world(make_user, db):
    def _build(*, anonymous: bool = False, with_problem: bool = True) -> World:
        guichet = Guichet.objects.create(
            code="GCL-SUIVI", name="Guichet suivi", slug="gcl-suivi", description="Guichet de test", sector="Mines", status="ACTIVE"
        )
        admin_user = make_user("ADMIN", full_name="Admin Programme")
        student_user = make_user("STUDENT", full_name="Awa Mbuyi")
        professor_user = make_user("PROFESSOR", full_name="Prof. Albert Kasa")
        center_user = make_user("RESEARCH_CENTER", full_name="Dr. Centre")
        company_user = make_user("COMPANY", full_name="Jean Kabila")
        other_user = make_user("COMPANY", full_name="Autre Entreprise")
        company = CompanyProfile.objects.create(user=company_user, name="Nzuri Cuivre")
        CompanyProfile.objects.create(user=other_user, name="Autre SARL")
        research_center = ResearchCenter.objects.create(name="Laboratoire de test", acronym="LT", status="ACTIVE")
        ResearchCenterMember.objects.create(center=research_center, user=center_user)
        problem = None
        if with_problem:
            problem = Problem.objects.create(
                company=company,
                guichet=guichet,
                title="Liant à base de matières premières locales",
                description="Description",
                challenge="Défi",
                status="PUBLISHED",
                is_anonymous=anonymous,
            )
        application = Application.objects.create(
            user=student_user,
            guichet=guichet,
            problem=problem,
            status="VALIDATED",
            submitted_at=timezone.now(),
            decided_at=timezone.now(),
            form_data={},
        )
        now = timezone.now()
        ApplicationEndorsement.objects.create(
            application=application, kind="SUPERVISOR", user=professor_user, status="ACCEPTED", decided_by=professor_user, decided_at=now
        )
        ApplicationEndorsement.objects.create(
            application=application,
            kind="RESEARCH_CENTER",
            research_center=research_center,
            status="ACCEPTED",
            decided_by=center_user,
            decided_at=now,
        )
        officer_user = make_user("FOLLOWUP_OFFICER", full_name="Responsable Suivi", mfa_enabled=True)
        return World(
            officer=client_for(officer_user),
            officer_user=officer_user,
            admin=client_for(admin_user),
            admin_user=admin_user,
            student=client_for(student_user),
            student_user=student_user,
            professor=client_for(professor_user),
            professor_user=professor_user,
            center=client_for(center_user),
            center_user=center_user,
            company=client_for(company_user),
            company_user=company_user,
            other_company=client_for(other_user),
            application=application,
            problem=problem,
            research_center=research_center,
            guichet=guichet,
        )

    return _build


@pytest.fixture
def signed(world, upload, capture):
    """Dossier ouvert, bourse de 4 000 USD repartie en 4 tranches de 1 000, convention signee."""

    def _signed(**kwargs):
        w = world(**kwargs)
        detail = ok(w.admin.post(f"{API}/admin/suivis", {"applicationId": str(w.application.id), "totalAmount": "4000"}, format="json"), 201)
        convention = upload(w.admin, "convention.pdf", "Convention tripartite")
        ok(
            w.admin.patch(
                f"{API}/admin/suivis/{detail['id']}",
                {"conventionReference": "CONV-2026-001", "conventionDocumentId": convention, "conventionSignedAt": "2026-10-01"},
                format="json",
            )
        )
        with capture():
            detail = ok(w.admin.post(f"{API}/admin/suivis/{detail['id']}/statut", {"status": "CONVENTION_SIGNEE"}, format="json"))
        return w, detail

    return _signed


# --- Circuit de la depense (module finance) ---------------------------------------------------------------------


@dataclass
class FakePaymentRequest:
    id: str
    status: str = "EN_ATTENTE_VALIDATION"


@dataclass
class FakeFinance:
    """Double du contrat `finance.services.create_payment_request` (le vrai module est integre a part)."""

    calls: list = field(default_factory=list)
    counter: itertools.count = field(default_factory=lambda: itertools.count(1))
    fail: Exception | None = None

    def create_payment_request(self, **kwargs):
        if self.fail:
            raise self.fail
        self.calls.append(kwargs)
        return FakePaymentRequest(id=f"PR-TEST-{next(self.counter)}")


@pytest.fixture(autouse=True)
def fake_finance(monkeypatch):
    fake = FakeFinance()
    monkeypatch.setattr(finance_bridge, "_create_payment_request", lambda: fake.create_payment_request)
    monkeypatch.setattr(finance_bridge, "_installed", lambda: True)
    return fake


@pytest.fixture
def execute_payment(capture):
    """Simule le signal `finance.signals.payment_executed` emis par le circuit de la depense."""

    def _execute(deliverable_id, amount, request_id, *, paid_at="2026-10-15T10:00:00+01:00", currency="USD", reference="VIR-TEST"):
        with capture():
            return finance_bridge.on_payment_executed(
                sender=None,
                origin="FOLLOWUP_TRANCHE",
                origin_id=deliverable_id,
                amount=amount,
                currency=currency,
                paid_at=paid_at,
                reference=reference,
                payment_request_id=request_id,
            )

    return _execute


SCORES = {"conformite_plan": 4, "qualite_scientifique": 5, "utilite_entreprise": 4, "respect_delais": 3}


@pytest.fixture
def supervise(capture):
    """Validation du directeur de memoire puis du tuteur industriel (l'entreprise qui finance) sur la derniere version."""

    def _supervise(w, deliverable_id, *, director="VALIDER", tutor="VALIDER"):
        with capture():
            if director:
                ok(
                    w.professor.post(
                        f"{API}/suivis/livrables/{deliverable_id}/avis",
                        {"scores": SCORES, "comment": "Validation du directeur.", "recommendation": director},
                        format="json",
                    ),
                    201,
                )
            if tutor:
                ok(
                    w.company.post(
                        f"{API}/suivis/livrables/{deliverable_id}/avis",
                        {"scores": SCORES, "comment": "Validation du tuteur.", "recommendation": tutor},
                        format="json",
                    ),
                    201,
                )

    return _supervise
