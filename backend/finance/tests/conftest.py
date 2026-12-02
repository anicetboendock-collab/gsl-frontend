"""
Fixtures du module financier : un « monde » fictif complet (marque EXEMPLE) pret a l'emploi.

- trois partenaires (niveaux d'acces 1, 2 et 3), une convention chacun (USD, USD, CDF), budgets en vigueur ;
- deux projets (Memoire-projet et Parcours PME), chacun avec son chef de projet ;
- un utilisateur par fonction financiere (MFA activee), dont deux gestionnaires (engagement / paiement) ;
- un taux BCC enregistre ; clients authentifies par contexte direct (`client_for`).
"""

import datetime
import io
from dataclasses import dataclass
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from core.permissions import AuthContext
from documents.tests.conftest import make_pdf, object_storage  # noqa: F401 (fixture partagee)
from finance import services

API = "/api/v1"
RATE = Decimal("2800")


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


def err(response, status, code=None):
    assert response.status_code == status, response.content
    body = response.json()["error"]
    if code:
        assert body["code"] == code, body
    return body


def auth_of(user, *roles) -> AuthContext:
    return AuthContext(user_id=str(user.id), roles=list(roles) or list(user.roles.values_list("role", flat=True)), mfa_verified=True)


def client_for(user, *roles) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=auth_of(user, *roles))
    return client


@dataclass
class World:
    users: dict
    auth: dict
    partners: list
    conventions: list
    projects: list
    accounts: dict
    lines: dict

    def line(self, convention_index: int, code: str):
        return self.lines[(convention_index, code)]

    def client(self, key):
        return client_for(self.users[key], *self.auth[key].roles)


@pytest.fixture
def capture(django_capture_on_commit_callbacks):
    def _run():
        return django_capture_on_commit_callbacks(execute=True)

    return _run


@pytest.fixture
def rate(db, make_user):
    from tco.models import ExchangeRate

    return ExchangeRate.objects.create(date=datetime.date(2026, 1, 1), rate=RATE, source="BCC_MANUAL", note="Taux de test")


@pytest.fixture
def mfa_user(make_user):
    def _make(role, **extra):
        user = make_user(role, **extra)
        user.mfa_enabled = True
        user.save(update_fields=["mfa_enabled"])
        return user

    return _make


@pytest.fixture
def upload(capture):
    """Televerse une piece PDF par la vraie route /documents (type reel, empreinte, antivirus) ; renvoie son id."""

    def _upload(client, name: str = "facture.pdf", text: str = "Facture EXEMPLE"):
        file = io.BytesIO(make_pdf(text))
        file.name = name
        with capture():
            response = client.post(f"{API}/documents", {"file": file, "confidentiality": "CONFIDENTIAL"}, format="multipart")
        return ok(response, 201)["id"]

    return _upload


@pytest.fixture
def doc_for(capture):
    """Piece televersee directement par le service (plus rapide que la route)."""
    from documents.services import upload_document

    def _doc(user, text="Piece EXEMPLE"):
        with capture():
            return upload_document(make_pdf(text), "piece.pdf", str(user.id), "CONFIDENTIAL")

    return _doc


@pytest.fixture
def world(db, rate, mfa_user, make_user):
    roles = {
        "manager": "FINANCE_MANAGER",
        "payer": "FINANCE_MANAGER",
        "pm1": "PROJECT_MANAGER",
        "pm2": "PROJECT_MANAGER",
        "validator": "FINANCE_VALIDATOR",
        "validator2": "FINANCE_VALIDATOR",
        "coordinator": "COORDINATOR",
        "auditor": "FINANCE_AUDITOR",
        "partner1": "PARTNER",
        "partner2": "PARTNER",
        "partner3": "PARTNER",
        "admin": "ADMIN",
    }
    users = {key: mfa_user(role) for key, role in roles.items()}
    auth = {key: auth_of(users[key], role) for key, role in roles.items()}
    coord, admin, manager = auth["coordinator"], auth["admin"], auth["manager"]
    accounts = {
        "usd": services.create_account(
            coord, {"code": "T-BQ-USD", "name": "Banque USD", "kind": "BANK", "currency": "USD", "syscohada_account": "5211"}
        ),
        "cdf": services.create_account(
            coord, {"code": "T-BQ-CDF", "name": "Banque CDF", "kind": "BANK", "currency": "CDF", "syscohada_account": "5212"}
        ),
        "mm": services.create_account(
            coord, {"code": "T-MM", "name": "Mobile Money", "kind": "MOBILE_MONEY", "currency": "USD", "syscohada_account": "5215"}
        ),
    }
    projects = [
        services.create_project(coord, code="T-PRJ-1", name="Projet de recherche EXEMPLE", dispositif_code="MEMOIRE_PROJET", kind="RESEARCH"),
        services.create_project(coord, code="T-PRJ-2", name="Cohorte PME EXEMPLE", dispositif_code="PARCOURS_PME", kind="COHORT"),
    ]
    services.assign_project(admin, user_id=users["pm1"].id, project_id=projects[0].id)
    services.assign_project(admin, user_id=users["pm2"].id, project_id=projects[1].id)
    now = datetime.datetime.now(datetime.UTC)
    services.grant_auditor_access(
        admin, user_id=users["auditor"].id, valid_from=now - datetime.timedelta(days=1), valid_until=now + datetime.timedelta(days=30)
    )
    partners, conventions, lines = [], [], {}
    for index, (name, level, currency, scale) in enumerate(
        [("Partenaire Alpha EXEMPLE", 1, "USD", 1), ("Partenaire Beta EXEMPLE", 2, "USD", 1), ("Partenaire Gamma EXEMPLE", 3, "CDF", 2800)]
    ):
        partner = services.create_partner(coord, name=name, kind="ENTREPRISE", is_example=True)
        convention = services.create_convention(
            coord,
            {
                "partner_id": partner.id,
                "reference": f"T-CONV-{index + 1}",
                "title": f"Convention {name}",
                "total_amount": str(100000 * scale),
                "currency": currency,
                "access_level": level,
                "dispositifs": ["MEMOIRE_PROJET", "PARCOURS_PME"],
                "instalments": [{"due_date": datetime.date(2026, 1, 15), "amount": str(50000 * scale)}],
            },
        )
        version = services.create_budget_version(
            manager,
            convention.id,
            reason="Budget initial",
            lines=[
                {
                    "code": "L01",
                    "label": "Bourses",
                    "rubrique": "Bourses",
                    "dispositif": "MEMOIRE_PROJET",
                    "project_id": projects[0].id,
                    "nature": "BOURSE",
                    "amount": str(20000 * scale),
                },
                {
                    "code": "L02",
                    "label": "Analyses",
                    "rubrique": "Recherche",
                    "dispositif": "MEMOIRE_PROJET",
                    "project_id": projects[0].id,
                    "nature": "ANALYSES",
                    "amount": str(30000 * scale),
                },
                {
                    "code": "L03",
                    "label": "Formations PME",
                    "rubrique": "PME",
                    "dispositif": "PARCOURS_PME",
                    "project_id": projects[1].id,
                    "nature": "FORMATION",
                    "amount": str(30000 * scale),
                },
                {
                    "code": "L04",
                    "label": "Frais de gestion",
                    "rubrique": "Frais de gestion",
                    "dispositif": "TRANSVERSAL",
                    "nature": "FRAIS_GESTION",
                    "amount": str(7000 * scale),
                },
            ],
        )
        services.activate_budget_version(coord, version.id)
        services.add_partner_member(admin, partner_id=partner.id, user_id=users[f"partner{index + 1}"].id)
        partners.append(partner)
        conventions.append(convention)
        for line in convention.budget_lines.all():
            lines[(index, line.code)] = line
    return World(users, auth, partners, conventions, projects, accounts, lines)


@pytest.fixture
def flow(world, doc_for):
    """Raccourcis du circuit : engager, joindre une piece, valider, payer."""

    class Flow:
        w = world

        def commit(self, key="manager", conv=1, code="L02", amount="1000", **kw):
            return services.commit_expense(
                world.auth[key],
                budget_line_id=world.line(conv, code).id,
                label="Achat EXEMPLE",
                amount=amount,
                currency=kw.pop("currency", world.conventions[conv].currency),
                **kw,
            )

        def attach(self, expense, key="manager", kind="FACTURE"):
            return services.attach_document(world.auth[key], expense.id, document_id=doc_for(world.users[key]).id, kind=kind)

        def approve(self, expense, key="validator"):
            return services.validate_expense(world.auth[key], expense.id, decision="APPROVE", no_conflict_declared=True)

        def pay(self, expense, key="payer", means="VIREMENT", account="usd"):
            return services.pay_expense(
                world.auth[key],
                expense.id,
                paid_on=datetime.date(2026, 3, 1),
                means=means,
                account_id=world.accounts[account].id,
                reference="PAY-1",
            )

        def paid(self, conv=1, code="L02", amount="1000", **kw):
            e = self.commit(conv=conv, code=code, amount=amount, **kw)
            self.attach(e)
            self.approve(e)
            self.pay(e, account="cdf" if world.conventions[conv].currency == "CDF" else "usd")
            e.refresh_from_db()
            return e

        def receipt(self, conv=1, amount="50000", day=datetime.date(2026, 2, 1)):
            c = world.conventions[conv]
            return services.record_receipt(
                world.auth["manager"],
                convention_id=c.id,
                account_id=world.accounts["cdf" if c.currency == "CDF" else "usd"].id,
                received_on=day,
                amount=amount,
                currency=c.currency,
                label="Versement EXEMPLE",
                proof_document_id=doc_for(world.users["manager"]).id,
            )

    return Flow()
