"""
Fixtures du suivi du Parcours PME.

`world()` cree une PME (entite SME et son dirigeant), un donneur d'ordre, deux responsables du suivi
(MFA activee), un responsable sans MFA, deux administrateurs (decision de l'Incubateur) et des
clients authentifies (contexte d'authentification direct). `ivp()` ajoute un diagnostic IVP-PME
valide ; `make_document` (documents) cree une piece en base.
"""

import datetime
from dataclasses import dataclass
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from arbitrage.models import EvaluatedEntity, Evaluation, GridTemplate
from core.permissions import AuthContext
from documents.tests.conftest import make_document, object_storage, upload  # noqa: F401 (fixtures partagees)
from pme_followup.models import PmeJourney

API = "/api/v1/suivi-pme"


@pytest.fixture(autouse=True)
def _ownership_registry_gate_off(settings):
    """Le blocage de l'Attestation GCL par le Registre de la propriete reelle est teste dans ownership_registry."""
    settings.OWNERSHIP_REGISTRY_ATTESTATION_GATE = False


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
    officer: APIClient
    officer_user: object
    officer2: APIClient
    officer2_user: object
    nomfa: APIClient
    nomfa_user: object
    admin: APIClient
    admin_user: object
    admin2: APIClient
    admin2_user: object
    owner: APIClient
    owner_user: object
    entity: EvaluatedEntity
    principal: EvaluatedEntity
    grid: GridTemplate
    journey_id: str


@pytest.fixture
def capture(django_capture_on_commit_callbacks):
    def _run():
        return django_capture_on_commit_callbacks(execute=True)

    return _run


@pytest.fixture
def world(make_user, db):
    def _build() -> World:
        officer = make_user("PME_OFFICER", full_name="Responsable PME", mfa_enabled=True)
        officer2 = make_user("PME_OFFICER", full_name="Second responsable PME", mfa_enabled=True)
        nomfa = make_user("PME_OFFICER", full_name="Responsable sans MFA")
        admin = make_user("ADMIN", full_name="Incubateur Admin")
        admin2 = make_user("ADMIN", full_name="Incubateur Second")
        owner = make_user("SME", full_name="Dirigeant PME", phone="+243810000000")
        principal_user = make_user("PRINCIPAL", full_name="DG Donneur")
        entity = EvaluatedEntity.objects.create(
            kind="SME", name="Atelier Test SARL", sector="Maintenance", territory="Kolwezi", owner=owner, rccm="CD/KLZ/RCCM/1"
        )
        principal = EvaluatedEntity.objects.create(kind="PRINCIPAL", name="Mine Test SA", sector="Mines", owner=principal_user)
        grid = GridTemplate.objects.filter(code="IVP").first() or GridTemplate.objects.create(
            code="IVP", version=900, title="Grille IVP de test", status="PUBLISHED", max_total=100
        )
        from pme_followup import services

        services.sync_journeys()
        journey = PmeJourney.objects.get(entity=entity)
        return World(
            officer=client_for(officer),
            officer_user=officer,
            officer2=client_for(officer2),
            officer2_user=officer2,
            nomfa=client_for(nomfa),
            nomfa_user=nomfa,
            admin=client_for(admin),
            admin_user=admin,
            admin2=client_for(admin2),
            admin2_user=admin2,
            owner=client_for(owner),
            owner_user=owner,
            entity=entity,
            principal=principal,
            grid=grid,
            journey_id=str(journey.id),
        )

    return _build


@pytest.fixture
def ivp(db):
    def _ivp(w: World, score: str, classification: str, period: str = "2026", days_ago: int = 0) -> Evaluation:
        when = timezone.now() - datetime.timedelta(days=days_ago)
        evaluation = Evaluation.objects.create(
            entity=w.entity,
            grid=w.grid,
            period=period,
            status="VALIDATED",
            total_score=Decimal(score),
            classification=classification,
            created_by=w.owner_user,
            validated_by=w.admin_user,
            validated_at=when,
        )
        Evaluation.objects.filter(id=evaluation.id).update(updated_at=when)
        return evaluation

    return _ivp


@pytest.fixture
def doc(make_document):  # noqa: F811
    def _doc(owner, name="piece.pdf"):
        return str(make_document(owner, original_name=name).id)

    return _doc


@pytest.fixture
def ready(world, ivp, doc, capture):
    """Parcours dont le diagnostic, la mise a niveau et les formations sont clotures (classe B)."""

    def _ready():
        w = world()
        ivp(w, "52", "C", "2025", days_ago=300)
        ivp(w, "72", "B", "2026", days_ago=10)
        j = w.journey_id
        with capture():
            ok(w.officer.post(f"{API}/pme/{j}/pieces", {"step": "DIAGNOSTIC", "documentId": doc(w.owner_user)}, format="json"), 201)
            ok(w.officer.post(f"{API}/pme/{j}/clotures", {"step": "DIAGNOSTIC", "outcome": "VALIDEE"}, format="json"), 201)
            ok(w.officer.put(f"{API}/pme/{j}/plan", {"summary": "Plan (test)", "targetClass": "A"}, format="json"))
            detail = ok(
                w.officer.post(f"{API}/pme/{j}/plan/actions", {"title": "Attestation fiscale", "dueDate": "2027-01-31"}, format="json"), 201
            )
            action = detail["plan"]["actions"][0]["id"]
            ok(w.officer.patch(f"{API}/actions/{action}", {"status": "REALISEE"}, format="json"))
            ok(w.officer.post(f"{API}/pme/{j}/pieces", {"step": "MISE_A_NIVEAU", "documentId": doc(w.owner_user)}, format="json"), 201)
            ok(w.officer.post(f"{API}/pme/{j}/clotures", {"step": "MISE_A_NIVEAU", "outcome": "VALIDEE"}, format="json"), 201)
            ok(
                w.officer.post(
                    f"{API}/pme/{j}/formations", {"title": "Gestion (test)", "startDate": "2026-09-01", "status": "SUIVIE"}, format="json"
                ),
                201,
            )
            ok(w.officer.post(f"{API}/pme/{j}/pieces", {"step": "FORMATION", "documentId": doc(w.owner_user)}, format="json"), 201)
            ok(w.officer.post(f"{API}/pme/{j}/clotures", {"step": "FORMATION", "outcome": "VALIDEE"}, format="json"), 201)
        return w

    return _ready


@pytest.fixture
def submitted(ready, doc, capture):
    """Dossier d'Attestation GCL prepare et soumis par le responsable du suivi."""

    def _submitted():
        w = ready()
        dossier = ok(w.officer.post(f"{API}/pme/{w.journey_id}/attestations", {"summary": "Synthèse (test)"}, format="json"), 201)
        ok(w.officer.post(f"{API}/attestations/{dossier['id']}/pieces", {"documentId": doc(w.officer_user)}, format="json"), 201)
        with capture():
            dossier = ok(w.officer.post(f"{API}/attestations/{dossier['id']}/soumission"))
        return w, dossier

    return _submitted
