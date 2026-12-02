"""
Parite entre la plateforme et les classeurs de reference du pack v3.1.

Les attendus de `excel_parity/cases_pack_v31.json` ne sont pas calcules par la
plateforme : `excel_parity/generate.py` evalue les formules du classeur telles
qu'elles y sont ecrites (E34 total, F34 classe, C47 somme de controle), apres
avoir verifie que son evaluateur restitue les valeurs en cache du classeur. Le
classeur PCL n'a pas de formule de classe : la classe attendue y est le bareme
commun du dossier v3.1 applique au total E34.

Chaque cas passe par l'API d'evaluation (creation, saisie, soumission), le
meme chemin que l'interface.
"""
import json
from decimal import Decimal
from pathlib import Path

import pytest

from arbitrage.management.commands.load_arbitrage_referentials import REVISIONS
from arbitrage.models import GridTemplate

pytestmark = pytest.mark.django_db
API = "/api/v1/arbitrage"
CASES = json.loads((Path(__file__).resolve().parent / "excel_parity" / "cases_pack_v31.json").read_text(encoding="utf-8"))
NOT_CLASSIFIED = "NON CLASSEE (VETO SOCIAL)"


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


def expected_classification(case) -> str:
    if case["platformDivergence"]:
        # Verrou de critere applique par la plateforme, absent des formules du classeur (voir le cas).
        return "DISQUALIFIE"
    excel = case["excel"]["classification"]
    return "DISQUALIFIE" if excel == NOT_CLASSIFIED else excel


def submit(client, entity_id, code, period, scores):
    ev = ok(client.post(f"{API}/evaluations", {"entityId": entity_id, "gridCode": code, "period": period}, format="json"), 201)
    ok(client.patch(f"{API}/evaluations/{ev['id']}", {"scores": {r: {"score": v} for r, v in scores.items()}}, format="json"))
    return ok(client.post(f"{API}/evaluations/{ev['id']}/soumettre"))


ROLES = {"IVP": "SME", "PCL": "PRINCIPAL"}


@pytest.mark.parametrize(
    ("code", "case"), [(code, case) for code in ROLES for case in CASES[code]], ids=lambda v: v["name"] if isinstance(v, dict) else v
)
def test_platform_scoring_matches_the_reference_workbook(actor, code, case):
    # Un compte par cas : la limite de debit de l'API (50 requetes/min par utilisateur) reste loin.
    c, _ = actor(ROLES[code])
    entity = ok(c.post(f"{API}/entites", {"name": f"Parite {code}"}, format="json"), 201)
    grid = GridTemplate.objects.get(code=code, status="PUBLISHED")
    assert grid.source_url == CASES["sources"][code]["file"]

    result = submit(c, entity["id"], code, "2026", case["scores"])
    assert result["gridVersion"] == grid.version
    assert Decimal(result["totalScore"]) == Decimal(case["excel"]["total"])
    assert result["classification"] == expected_classification(case)
    if "checksum" in case["excel"]:  # C47 du classeur IVP ; le classeur PCL n'a pas de somme de controle
        assert Decimal(result["sumproductChecksum"]) == Decimal(case["excel"]["checksum"])


def test_cases_cover_the_class_boundaries_and_eliminatory_rules():
    for code in ("IVP", "PCL"):
        totals = {Decimal(c["excel"]["total"]) for c in CASES[code]}
        assert {Decimal(t) for t in ("85", "84", "60", "59", "35", "34")} <= totals
        assert any(t % 1 for t in totals), "au moins un total decimal entre deux paliers"
        assert any(c["platformDivergence"] for c in CASES[code])
    assert any(c["excel"]["classification"] == NOT_CLASSIFIED for c in CASES["IVP"])


def test_revision_grid_matches_the_workbook_extraction():
    """Le fichier charge en base est celui que le generateur a extrait des classeurs (memes empreintes)."""
    revision = {g["code"]: g for g in json.loads(REVISIONS[0].read_text(encoding="utf-8"))["grids"]}
    for code in ("IVP", "PCL"):
        assert revision[code]["source_sha256"] == CASES["sources"][code]["sha256"]
        grid = GridTemplate.objects.get(code=code, status="PUBLISHED")
        assert grid.version == 2 and GridTemplate.objects.get(code=code, version=1).status == "RETIRED"
        db = {c.ref: (c.max_points, c.sheet_row, c.is_lock, c.label, c.scale) for c in grid.criteria.all()}
        src = {
            c["ref"]: (Decimal(str(c["max_points"])), c["sheet_row"], c["is_lock"], c["label"], c["scale"])
            for p in revision[code]["pillars"]
            for c in p["criteria"]
        }
        assert db == src
    assert GridTemplate.objects.get(code="IVP", status="PUBLISHED").pillar_minimums == {"P2": 15}


def test_loading_the_referentials_again_changes_nothing():
    from arbitrage.management.commands.load_arbitrage_referentials import load_referentials

    before = list(GridTemplate.objects.order_by("code", "version").values_list("code", "version", "status"))
    load_referentials()
    assert list(GridTemplate.objects.order_by("code", "version").values_list("code", "version", "status")) == before


def test_a_later_admin_revision_is_not_overridden_by_the_loader(actor):
    from arbitrage.management.commands.load_arbitrage_referentials import load_referentials

    admin_c, _ = actor("ADMIN")
    ok(
        admin_c.post(
            f"{API}/grilles/IVP/versions",
            {"changes": {"P1.1": {"label": "Libelle revise"}}, "note": "Revision validee par ecrit par la direction."},
            format="json",
        ),
        201,
    )
    load_referentials()
    assert GridTemplate.objects.get(code="IVP", status="PUBLISHED").version == 3
    assert GridTemplate.objects.filter(code="IVP").count() == 3


def test_ivp_v2_title_is_accented_and_its_fix_creates_no_version():
    """
    Intitule de la grille IVP v2 corrige (« Partagée ») dans le fichier, a la base fraiche comme par la
    migration 0006 sur une base deja chargee ; le chargeur ne voit pas de nouvelle revision.
    """
    import importlib

    from django.apps import apps

    from arbitrage.management.commands.load_arbitrage_referentials import load_referentials

    title = "Indice de Valeur Partagée (PME soumissionnaire)"
    assert {g["code"]: g for g in json.loads(REVISIONS[0].read_text(encoding="utf-8"))["grids"]}["IVP"]["title"] == title
    assert GridTemplate.objects.get(code="IVP", version=2).title == title

    # Base chargee avant la correction : l'ancien intitule est remplace, sans toucher a la v1 ni ajouter de version.
    GridTemplate.objects.filter(code="IVP", version=2).update(title="Indice de Valeur Partagee (PME soumissionnaire)")
    v1_title = GridTemplate.objects.get(code="IVP", version=1).title
    migration = importlib.import_module("arbitrage.migrations.0006_ivp_v2_title_accent")
    migration.forwards(apps, None)
    assert GridTemplate.objects.get(code="IVP", version=2).title == title
    assert GridTemplate.objects.get(code="IVP", version=1).title == v1_title

    before = list(GridTemplate.objects.order_by("code", "version").values_list("code", "version", "status", "title"))
    load_referentials()
    assert list(GridTemplate.objects.order_by("code", "version").values_list("code", "version", "status", "title")) == before
    assert GridTemplate.objects.filter(code="IVP").count() == 2
