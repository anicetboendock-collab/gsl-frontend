"""
Fixtures de l'organisation des jurys : une session du Jury Special prete a l'emploi.

`jury()` cree un dossier de suivi pret pour le Jury Special (livrable final valide), un responsable
des jurys (MFA activee), un administrateur et cinq membres (un par college : referent scientifique,
entreprise partenaire, investisseur, regulateur sans voix deliberative, representant du Programme),
avec des clients authentifies (contexte d'authentification direct). `advance(j, step)` fait avancer
la session par l'API jusqu'a l'etape voulue.
"""

import datetime
from dataclasses import dataclass, field

import pytest
from django.utils import timezone

from followup.models import Deliverable, FollowUp
from followup.models import EvaluationGrid as FollowUpGrid
from followup.tests.conftest import API, capture, client_for, object_storage, ok, upload  # noqa: F401 (fixtures partagees)
from guichets.models import Guichet

COLLEGES = ("REFERENT_SCIENTIFIQUE", "ENTREPRISE_PARTENAIRE", "INVESTISSEUR", "REGULATEUR", "PROGRAMME")
ROLES = {
    "REFERENT_SCIENTIFIQUE": "PROFESSOR",
    "ENTREPRISE_PARTENAIRE": "COMPANY",
    "INVESTISSEUR": "INVESTOR",
    "REGULATEUR": "REGULATOR",
    "PROGRAMME": "JURY",
}


@dataclass
class Jury:
    officer: object
    officer_user: object
    admin: object
    admin_user: object
    scholar_user: object
    follow_up: FollowUp
    guichet: Guichet
    users: dict = field(default_factory=dict)
    clients: dict = field(default_factory=dict)
    session_id: str = ""
    dossier_id: str = ""
    members: dict = field(default_factory=dict)

    def url(self, suffix: str = "") -> str:
        return f"{API}/suivi-jurys/sessions/{self.session_id}{suffix}"

    def detail(self) -> dict:
        return ok(self.officer.get(self.url()))

    def member_url(self, college: str, suffix: str = "") -> str:
        return f"{API}/jurys/sessions/{self.session_id}{suffix}"


def make_follow_up(make_user, guichet, *, title="Projet de liant local", scholar=None) -> FollowUp:
    scholar = scholar or make_user("STUDENT", full_name="Awa Mbuyi")
    follow_up = FollowUp.objects.create(
        scholar=scholar, guichet=guichet, project_title=title, grid=FollowUpGrid.objects.filter(is_active=True).first(), status="EN_COURS"
    )
    Deliverable.objects.create(
        follow_up=follow_up, order=1, type="MEMOIRE", title="Mémoire", due_date=datetime.date(2026, 9, 1), status="VALIDE"
    )
    return follow_up


@pytest.fixture
def jury(make_user, db):
    def _build(*, with_members: bool = True) -> Jury:
        guichet = Guichet.objects.create(
            code="GCL-JURY", name="Guichet jury", slug="gcl-jury", description="Test", sector="Mines", status="ACTIVE"
        )
        officer_user = make_user("JURY_OFFICER", full_name="Responsable des jurys", mfa_enabled=True)
        admin_user = make_user("ADMIN", full_name="Admin Programme")
        follow_up = make_follow_up(make_user, guichet)
        j = Jury(
            officer=client_for(officer_user),
            officer_user=officer_user,
            admin=client_for(admin_user),
            admin_user=admin_user,
            scholar_user=follow_up.scholar,
            follow_up=follow_up,
            guichet=guichet,
        )
        for college in COLLEGES:
            user = make_user(ROLES[college], full_name=f"Membre {college.title()}")
            j.users[college] = user
            j.clients[college] = client_for(user)
        when = (timezone.now() + datetime.timedelta(days=10)).isoformat()
        detail = ok(
            j.officer.post(
                f"{API}/suivi-jurys/sessions",
                {
                    "kind": "JURY_SPECIAL",
                    "title": "Jury Spécial d'octobre",
                    "scheduledAt": when,
                    "mode": "PRESENTIEL",
                    "place": "Kinshasa, salle A",
                },
                format="json",
            ),
            201,
        )
        j.session_id = detail["id"]
        if with_members:
            for college in COLLEGES:
                detail = ok(j.officer.post(j.url("/membres"), {"userId": str(j.users[college].id), "college": college}, format="json"), 201)
            j.members = {m["college"]: m["id"] for m in detail["members"]}
        detail = ok(j.officer.post(j.url("/dossiers"), {"followUpId": str(follow_up.id)}, format="json"), 201)
        j.dossier_id = detail["dossiers"][0]["id"]
        return j

    return _build


VOTERS = ("REFERENT_SCIENTIFIQUE", "ENTREPRISE_PARTENAIRE", "INVESTISSEUR", "PROGRAMME")
SCORES = [
    {"criterion": "qualite_scientifique", "value": 16},
    {"criterion": "reponse_verrou", "value": 15},
    {"criterion": "viabilite", "value": 14},
    {"criterion": "contenu_local", "value": 17},
    {"criterion": "soutenance", "value": 18},
]


def prepare_member(j: Jury, college: str, conflicts=()) -> None:
    c = j.clients[college]
    ok(c.post(j.member_url(college, "/accuse-reception")))
    ok(c.post(j.member_url(college, "/confidentialite"), {}, format="json"))
    ok(c.post(j.member_url(college, "/conflits"), {"conflicts": list(conflicts), "attestation": True}, format="json"))


def advance(j: Jury, step: str) -> None:
    """Etapes : convoked, evaluating, scored, decided, minutes, signed, published."""
    order = ["convoked", "evaluating", "scored", "decided", "minutes", "signed", "published"]
    target = order.index(step)
    ok(j.officer.post(j.url("/convocations")))
    if target >= 1:
        for college in COLLEGES:
            prepare_member(j, college)
        ok(j.officer.post(j.url("/statut"), {"action": "OUVRIR_EVALUATION"}, format="json"))
    if target >= 2:
        for college in VOTERS:
            ok(
                j.clients[college].post(f"{API}/jurys/dossiers/{j.dossier_id}/notes", {"scores": SCORES, "comment": "Solide."}, format="json"),
                201,
            )
    if target >= 3:
        ok(
            j.officer.post(
                f"{API}/suivi-jurys/dossiers/{j.dossier_id}/deliberation",
                {"outcome": "CREATION_ENTREPRISE", "motivation": "Projet viable et porté par l'entreprise.", "votesFor": 4, "votesAgainst": 0},
                format="json",
            ),
            201,
        )
    if target >= 4:
        ok(j.officer.post(j.url("/pv")), 201)
    if target >= 5:
        hash_ = j.detail()["minutes"]["contentHash"]
        for college in COLLEGES:
            ok(j.clients[college].post(j.member_url(college, "/pv/signature"), {"contentHash": hash_}, format="json"))
    if target >= 6:
        ok(j.officer.post(j.url("/publication")))
