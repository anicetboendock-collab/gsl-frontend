"""
Fixtures du Registre GCL de la propriete reelle (donnees fictives « EXEMPLE »).

`world` : un declarant (SME), deux agents, deux Responsables, un membre du Comite de recours, un donneur
d'ordres (MFA activee pour les roles qui l'exigent) et un administrateur ; clients authentifies par contexte.
`annex4` construit, par l'API du declarant, la structure de l'Annexe 4 du reglement (secteur « forêt, pêche et
élevage ») : Mme A 40 % (congolaise), Societe Y SARL 35 % (immatriculee en RDC, detenue a 60 % par M. B,
congolais, et a 40 % par M. C, etranger), M. D 25 % (etranger) ; aucun salarie actionnaire.
"""

import uuid
from dataclasses import dataclass

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from core.permissions import AuthContext
from documents.tests.conftest import make_pdf, object_storage  # noqa: F401 (fixture partagee)

API = "/api/v1"


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


def err(response, status, code=None):
    assert response.status_code == status, response.content
    body = response.json()["error"]
    if code:
        assert body["code"] == code, body
    return body


def client_for(user, *roles) -> APIClient:
    client = APIClient()
    roles = list(roles) or list(user.roles.values_list("role", flat=True))
    client.force_authenticate(user=AuthContext(user_id=str(user.id), roles=roles, mfa_verified=True))
    return client


def auth_of(user) -> AuthContext:
    return AuthContext(user_id=str(user.id), roles=list(user.roles.values_list("role", flat=True)), mfa_verified=True)


@pytest.fixture(autouse=True)
def _registry_on(settings):
    settings.OWNERSHIP_REGISTRY_ENABLED = True
    settings.OWNERSHIP_REGISTRY_ATTESTATION_GATE = True
    settings.SMS_DEMO_ECHO = True


@dataclass
class World:
    users: dict

    def client(self, key) -> APIClient:
        return client_for(self.users[key])

    def auth(self, key) -> AuthContext:
        return auth_of(self.users[key])


@pytest.fixture
def world(db, make_user):
    def user(role, key, mfa=False, **extra):
        u = make_user(
            role, email=f"{key}-{uuid.uuid4().hex[:6]}@exemple.test", full_name=f"{key.title()} (EXEMPLE)", phone="+243810000000", **extra
        )
        if mfa:
            u.mfa_enabled = True
            u.save(update_fields=["mfa_enabled"])
        return u

    users = {
        "owner": user("SME", "declarant"),
        "agent": user("REGISTRY_AGENT", "agent", mfa=True),
        "agent2": user("REGISTRY_AGENT", "agentdeux", mfa=True),
        "manager": user("REGISTRY_MANAGER", "responsable", mfa=True),
        "manager2": user("REGISTRY_MANAGER", "responsabledeux", mfa=True),
        "committee": user("APPEALS_COMMITTEE", "comite", mfa=True),
        "principal": user("PRINCIPAL", "donneur", mfa=True),
        "admin": user("ADMIN", "admin", mfa=True),
    }
    return World(users)


def pdf_upload(name="piece.pdf", text="Piece EXEMPLE"):
    return SimpleUploadedFile(name, make_pdf(text), content_type="application/pdf")


IDS = {k: str(uuid.uuid4()) for k in ("Y", "A", "B", "C", "D")}

COMPANY = {
    "name": "Pêcheries du Lac EXEMPLE SARL",
    "legal_form": "SARL",
    "rccm": "CD/KNG/RCCM/23-B-01234",
    "id_nat": "01-123-N45678X",
    "tax_number": "A1234567B",
    "head_office": "Kinshasa, Gombe (EXEMPLE)",
    "main_activity": "Pêche et transformation de poisson",
    "employees_total": 12,
    "employees_congolese": 11,
    "share_capital": "10000",
    "capital_currency": "USD",
    "legal_rep_name": "Déclarant EXEMPLE",
    "legal_rep_function": "Gérant",
    "legal_rep_phone": "+243810000000",
    "legal_rep_email": "declarant@exemple.test",
}


def person(key, last, nationalities, **extra):
    return {
        "id": IDS[key],
        "last_name": last,
        "first_name": "Exemple",
        "birth_date": "1980-01-01",
        "birth_place": "Kinshasa",
        "nationalities": nationalities,
        "address": "Kinshasa (EXEMPLE)",
        "id_document_type": "Passeport",
        "id_document_number": f"OP{key}123456",
        "id_document_expiry": "2030-01-01",
        "function": "Associé",
        "interests": ["CAPITAL", "VOTES"],
        "beneficial_owner_since": "2020-01-01",
        "is_pep": False,
        "email": f"{key.lower()}@exemple.test",
        **extra,
    }


def annex4_structure(subject_id: str) -> dict:
    return {
        "entities": [{"id": IDS["Y"], "name": "Société Y SARL", "country": "CD", "registration_number": "CD/KNG/RCCM/20-B-00001"}],
        "persons": [
            person("A", "Mme A", ["CD"]),
            person("B", "M. B", ["CD"]),
            person("C", "M. C", ["FR"]),
            person("D", "M. D", ["BE"]),
        ],
        "holdings": [
            {"holder_id": IDS["A"], "held_id": subject_id, "capital_pct": "40", "votes_pct": "40"},
            {"holder_id": IDS["Y"], "held_id": subject_id, "capital_pct": "35", "votes_pct": "35"},
            {"holder_id": IDS["D"], "held_id": subject_id, "capital_pct": "25", "votes_pct": "25"},
            {"holder_id": IDS["B"], "held_id": IDS["Y"], "capital_pct": "60", "votes_pct": "60"},
            {"holder_id": IDS["C"], "held_id": IDS["Y"], "capital_pct": "40", "votes_pct": "40"},
        ],
    }


def subject_id(detail: dict) -> str:
    return next(e["id"] for e in detail["content"]["entities"] if e["isSubject"])


class Flow:
    """Parcours complet par l'API : brouillon, sections, pieces, signatures, depot, instruction, decision."""

    def __init__(self, world):
        self.w = world
        self.owner = world.client("owner")

    def create(self, nature="INITIALE"):
        d = ok(self.owner.post(f"{API}/propriete-reelle/declarations", {"nature": nature}, format="json"), 201)
        self.id = d["id"]
        return d

    def fill(self, structure=None, sector="FORET_PECHE_ELEVAGE", answers=None, dividends=None, **sections):
        d = ok(self.owner.get(f"{API}/propriete-reelle/declarations/{self.id}"))
        body = {
            "company": COMPANY,
            "sector_code": sector,
            "structure": structure or annex4_structure(subject_id(d)),
            "answers": answers or {"hasOtherControl": False, "gclGroupParticipation": False, "olderThanOneYear": False},
            "dividends": dividends
            if dividends is not None
            else [{"fiscal_year": 2025, "distributed": False, "no_distribution_reason": "REINVESTISSEMENT"}],
            **sections,
        }
        return ok(self.owner.patch(f"{API}/propriete-reelle/declarations/{self.id}", body, format="json"))

    def controls(self):
        return ok(self.owner.get(f"{API}/propriete-reelle/declarations/{self.id}/controles"))

    def upload(self, kind, **extra):
        data = {"file": pdf_upload(f"{kind.lower()}.pdf"), "kind": kind, **{k: v for k, v in extra.items() if v is not None}}
        return ok(self.owner.post(f"{API}/propriete-reelle/declarations/{self.id}/pieces", data, format="multipart"), 201)

    def upload_required(self):
        for p in self.controls()["requiredPieces"]:
            if not p["provided"]:
                self.upload(p["kind"], person_id=p["personId"], entity_id=p["entityId"], fiscal_year=p["fiscalYear"])

    def sign_declarant(self):
        code = ok(self.owner.post(f"{API}/propriete-reelle/declarations/{self.id}/signature/code", {"channel": "EMAIL"}, format="json"))[
            "demoCode"
        ]
        text = ok(self.owner.get(f"{API}/propriete-reelle/referentiels"))["texts"]["declaration"]["id"]
        return ok(
            self.owner.post(
                f"{API}/propriete-reelle/declarations/{self.id}/signature", {"code": code, "text_id": text, "accepted": True}, format="json"
            ),
            201,
        )

    def consents(self, skip=()):
        links = ok(self.owner.post(f"{API}/propriete-reelle/declarations/{self.id}/consentements", {}, format="json"))["links"]
        anon = APIClient()
        for link in links:
            if link["name"] in skip or not link.get("sent"):
                continue
            token = link["demoLink"].rsplit("/", 1)[-1]
            view = ok(anon.get(f"{API}/propriete-reelle/consentement/{token}"))
            code = ok(anon.post(f"{API}/propriete-reelle/consentement/{token}/code", {"channel": "EMAIL"}, format="json"))["demoCode"]
            ok(
                anon.post(
                    f"{API}/propriete-reelle/consentement/{token}",
                    {"code": code, "text_id": view["text"]["id"], "accepted": True},
                    format="json",
                ),
                201,
            )
        return links

    def deposit(self):
        return ok(self.owner.post(f"{API}/propriete-reelle/declarations/{self.id}/depot", {}, format="json"))

    def ready(self, **fill):
        self.create()
        self.fill(**fill)
        self.upload_required()
        self.consents()
        self.sign_declarant()
        return self.deposit()

    # --- Cellule ---
    def internal(self, key):
        return self.w.client(key)

    def assign(self, agent="agent", manager="manager"):
        return self.internal(manager).post(
            f"{API}/registre/dossiers/{self.id}/affectation", {"agent_id": str(self.w.users[agent].id)}, format="json"
        )

    def confirm(self, key):
        return self.internal(key).post(f"{API}/registre/dossiers/{self.id}/absence-de-lien", {}, format="json")

    def instruct(self, agent="agent"):
        ok(self.assign(agent))
        ok(self.confirm(agent))
        ok(self.internal(agent).post(f"{API}/registre/dossiers/{self.id}/recevabilite", {"decision": "RECEVABLE"}, format="json"))
        return ok(self.internal(agent).get(f"{API}/registre/dossiers/{self.id}"))

    def control_pieces(self, agent="agent", status="CONFORME"):
        d = ok(self.internal(agent).get(f"{API}/registre/dossiers/{self.id}"))
        for p in d["pieces"]:
            ok(self.internal(agent).post(f"{API}/registre/pieces/{p['id']}/controle", {"status": status}, format="json"))

    def appreciate_all(self, agent="agent"):
        d = ok(self.internal(agent).get(f"{API}/registre/dossiers/{self.id}"))
        checks = [
            {"code": s["code"], "checked": s["checked"], "appreciation": "Explication documentée et vérifiée (EXEMPLE)." if s["checked"] else ""}
            for s in d["signals"]
        ]
        return ok(self.internal(agent).put(f"{API}/registre/dossiers/{self.id}/signaux", {"checks": checks}, format="json"))

    def decide(self, outcome="VERIFIEE_RESERVES", agent="agent", manager="manager"):
        self.control_pieces(agent)
        self.appreciate_all(agent)
        body = {"outcome": outcome, "motivation": "Déclaration cohérente avec les pièces (EXEMPLE)."}
        if outcome == "VERIFIEE_RESERVES":
            body.update({"reserve_text": "Ouvrir 5 % du capital aux salariés congolais.", "reserve_deadline": "2027-06-30"})
        ok(self.internal(agent).post(f"{API}/registre/dossiers/{self.id}/proposition", body, format="json"))
        ok(self.confirm(manager))
        return ok(
            self.internal(manager).post(
                f"{API}/registre/dossiers/{self.id}/validation", {"approve": True, "motivation": "Proposition validée."}, format="json"
            )
        )


@pytest.fixture
def flow(world, object_storage):  # noqa: F811
    return Flow(world)


@pytest.fixture
def capture(django_capture_on_commit_callbacks):
    def _run():
        return django_capture_on_commit_callbacks(execute=True)

    return _run
