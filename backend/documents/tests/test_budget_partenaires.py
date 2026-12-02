"""
Note GCL-SITE-2026-11-TRA (12 novembre 2026) : budget du Programme et documents qui en contiennent les montants
(Protocole de transparence financiere, Note technique, Synthese du Plan strategique) retires du public et reserves aux
donateurs, partenaires et autorites valides par la Coordination Generale.
"""

from pathlib import Path

import pytest
from django.conf import settings
from rest_framework.test import APIClient

from core.enums import RoleName
from core.permissions import AuthContext
from dashboards.documents import consult_items
from dashboards.spaces import SPACES
from documents import library_files

REPO = Path(settings.BASE_DIR).parent
BUDGET_CODES = ("protocole-transparence", "note-technique-modele-economique", "synthese-plan-strategique")
FILE_URL = "/api/v1/bibliotheque/code/{code}/fichier"
BUDGET_URL = "/api/v1/documents-du-programme/budget"


def client_for(user, *roles) -> APIClient:
    c = APIClient()
    c.force_authenticate(user=AuthContext(user_id=str(user.id), roles=list(roles)))
    return c


def validated_partner(make_user, role="PARTNER"):
    """Partenaire rattache par l'Incubateur a un partenaire financier (adhesion active)."""
    from finance.models import Partner, PartnerMember

    user = make_user(role)
    partner = Partner.objects.create(name=f"EXEMPLE Fondation {user.id}", is_example=True)
    PartnerMember.objects.create(partner=partner, user=user)
    return user


def test_budget_documents_are_never_under_public_and_identical_to_sources():
    public = {p.name for p in (REPO / "public").rglob("*")}
    for code in BUDGET_CODES:
        spec = library_files.BY_CODE[code]
        # Note technique : publique depuis le 23 novembre 2026 (copie identique sous public/telechargements).
        if code != "note-technique-modele-economique":
            assert spec.filename not in public, spec.filename
        assert spec.validated and spec.roles == ("PARTNER", "INVESTOR", "INSTITUTION", "ADMIN")
        assert spec.path.read_bytes() == spec.source_path().read_bytes()
    # Formulaire de demande de prefinancement Cash-Flow Direct : retire tant que le service n'est pas ouvert.
    assert "Formulaire_Demande_Prefinancement_CashFlowDirect_PME_CFD-PME-2026.pdf" not in public


@pytest.fixture
def budget_docs(make_user, monkeypatch, django_capture_on_commit_callbacks):
    admin = make_user("ADMIN")
    specs = tuple(f for f in library_files.LIBRARY_FILES if f.code in BUDGET_CODES)
    monkeypatch.setattr(library_files, "LIBRARY_FILES", specs)
    with django_capture_on_commit_callbacks(execute=True):
        assert set(library_files.load(admin.id).values()) == {"created"}
    return admin


@pytest.mark.django_db
def test_budget_documents_only_for_validated_accounts(budget_docs, make_user):
    partner = validated_partner(make_user)
    institution = make_user("INSTITUTION")
    for code in BUDGET_CODES:
        url = FILE_URL.format(code=code)
        assert client_for(partner, "PARTNER").get(url).status_code == 200, code
        assert client_for(institution, "INSTITUTION").get(url).status_code == 200, code
        assert client_for(budget_docs, "ADMIN").get(url).status_code == 200, code
        # Comptes PARTNER ou INVESTOR crees par inscription libre, sans rattachement : refuses.
        for role in ("PARTNER", "INVESTOR"):
            assert client_for(make_user(role), role).get(url).status_code == 403, (code, role)
        for role in ("STUDENT", "SME", "PARTICULIER", "PARRAIN", "COORDINATOR", "CHIEF_ECONOMIST"):
            assert client_for(make_user(role), role).get(url).status_code == 403, (code, role)
        assert APIClient().get(url).status_code == 401


@pytest.mark.django_db
def test_programme_rubrique_lists_budget_documents_for_validated_partners_only(budget_docs, make_user):
    partner = validated_partner(make_user)
    codes = [r["code"] for r in client_for(partner, "PARTNER").get("/api/v1/documents-du-programme").json()["data"]]
    assert set(BUDGET_CODES) <= set(codes)
    open_partner = make_user("PARTNER")
    codes = [r["code"] for r in client_for(open_partner, "PARTNER").get("/api/v1/documents-du-programme").json()["data"]]
    assert not set(BUDGET_CODES) & set(codes)


@pytest.mark.django_db
def test_budget_endpoint(make_user):
    partner = validated_partner(make_user)
    data = client_for(partner, "PARTNER").get(BUDGET_URL).json()["data"]
    assert data["totalUsd"] == 22_600_000 and data["totalLabel"] == "22,6 millions USD"
    assert sum(line["amountUsd"] for line in data["lines"]) == data["totalUsd"]
    assert data["beneficiariesShare"].startswith("Plus de 70 %")
    assert client_for(make_user("INSTITUTION"), "INSTITUTION").get(BUDGET_URL).status_code == 200
    assert client_for(make_user("ADMIN"), "ADMIN").get(BUDGET_URL).status_code == 200
    for role in ("PARTNER", "INVESTOR"):
        res = client_for(make_user(role), role).get(BUDGET_URL)
        assert res.status_code == 403 and "validé par la Coordination Générale" in res.json()["error"]["message"]
    for role in RoleName.values:
        if role in ("PARTNER", "INVESTOR", "INSTITUTION", "ADMIN"):
            continue
        assert client_for(make_user(role), role).get(BUDGET_URL).status_code == 403, role
    assert APIClient().get(BUDGET_URL).status_code == 401


@pytest.mark.django_db
def test_budget_documents_listed_for_authorities_only_in_consult():
    for space in SPACES.values():
        codes = {item["code"] for item in consult_items(space)}
        if space.profile == "institution":
            assert set(BUDGET_CODES) <= codes
        else:
            assert not set(BUDGET_CODES) & codes, space.code
