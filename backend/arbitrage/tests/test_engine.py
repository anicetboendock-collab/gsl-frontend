"""
Tests du moteur, sans base de donnees.

Les valeurs attendues ne sont pas recalculees ici : elles viennent des sources
opposables (valeurs calculees par les classeurs officiels, tableaux 9 et 10 du
Memorandum), pour qu'une erreur d'implementation ne puisse pas se valider elle-meme.
"""
import json
from decimal import Decimal
from pathlib import Path

import pytest

from arbitrage.engine import (
    GATE_CLEARED,
    GATE_CONDITIONAL,
    GATE_REJECTED,
    CriterionDef,
    ScoreError,
    Thresholds,
    decide_lso,
    integrity_gate,
    score_grid,
)

T = Thresholds()
FIXTURE = json.loads((Path(__file__).resolve().parents[1] / "fixtures" / "grids_v1.json").read_text(encoding="utf-8"))
GRIDS = {g["code"]: g for g in FIXTURE["grids"]}


def criteria(code):
    return [
        CriterionDef(c["ref"], p["code"], Decimal(str(c["max_points"])), c["sheet_row"], c["is_lock"])
        for p in GRIDS[code]["pillars"]
        for c in p["criteria"]
    ]


def sample_scores(code):
    return {c["ref"]: Decimal(str(c["sample_score"])) for p in GRIDS[code]["pillars"] for c in p["criteria"]}


def minimums(code):
    return {k: Decimal(str(v)) for k, v in GRIDS[code]["pillar_minimums"].items()}


# Valeurs calculees par Google Sheets dans les classeurs du 19/09/2026 (export .xlsx, valeurs en cache).
@pytest.mark.parametrize(
    "code,total,checksum",
    [("PCL", "94", "2009"), ("IIAC", "100", "2215"), ("IAC", "84", "1816"), ("IVP", "94", "1991")],
)
def test_grid_totals_and_checksums_match_the_official_workbooks(code, total, checksum):
    result = score_grid(criteria(code), sample_scores(code), T, pillar_minimums=minimums(code))
    assert result.total == Decimal(total)
    assert result.sumproduct_checksum == Decimal(checksum)
    assert not result.disqualified


def test_each_grid_totals_one_hundred_and_sic_thirty():
    for code, expected in [("PCL", 100), ("IIAC", 100), ("IAC", 100), ("IVP", 100), ("SIC", 30)]:
        assert sum(c.max_points for c in criteria(code)) == expected


def test_checksum_detects_a_moved_point_that_keeps_the_total():
    base = sample_scores("PCL")
    # Un point transfere de PCL1.1 vers PCL2.1 : total identique, empreinte differente.
    tampered = dict(base, **{"PCL1.1": base["PCL1.1"] - 1, "PCL2.1": base["PCL2.1"] + 1})
    a = score_grid(criteria("PCL"), base, T)
    b = score_grid(criteria("PCL"), tampered, T)
    assert a.total == b.total and a.sumproduct_checksum != b.sumproduct_checksum


@pytest.mark.parametrize("ref", ["PCL3.2", "PCL5.1"])
def test_pcl_lock_criteria_disqualify_whatever_the_total(ref):
    scores = dict(sample_scores("PCL"), **{ref: Decimal("0")})
    result = score_grid(criteria("PCL"), scores, T)
    assert result.disqualified and result.classification == "DISQUALIFIE"


@pytest.mark.parametrize("ref", ["AC1.1", "AC3.2"])
def test_iiac_lock_criteria_disqualify(ref):
    scores = dict(sample_scores("IIAC"), **{ref: Decimal("0")})
    assert score_grid(criteria("IIAC"), scores, T).disqualified


def test_ivp_social_veto_when_pillar_two_below_twelve():
    scores = dict(sample_scores("IVP"), **{"P2.2": Decimal("0"), "P2.3": Decimal("0"), "P2.4": Decimal("0"), "P2.5": Decimal("0")})
    result = score_grid(criteria("IVP"), scores, T, pillar_minimums=minimums("IVP"))
    assert result.disqualified and any("P2" in r for r in result.lock_reasons)


def test_scores_are_validated_against_the_scale():
    with pytest.raises(ScoreError):
        score_grid(criteria("PCL"), dict(sample_scores("PCL"), **{"PCL1.1": Decimal("9")}), T)
    with pytest.raises(ScoreError):
        score_grid(criteria("PCL"), {"PCL1.1": Decimal("8")}, T)


@pytest.mark.parametrize(
    "score,expected",
    [("34.99", GATE_REJECTED), ("35", GATE_CONDITIONAL), ("59.99", GATE_CONDITIONAL), ("60", GATE_CLEARED)],
)
def test_integrity_gate_thresholds_have_no_undefined_zone(score, expected):
    assert integrity_gate(Decimal(score), False, T) == expected


def _grid(total, disqualified=False):
    from arbitrage.engine import GridResult

    return GridResult(Decimal(total), {}, "", disqualified)


def _pcl_scores_totalling(target: Decimal):
    """Notes PCL valides dont le total vaut `target` (remplissage critere par critere)."""
    crits = criteria("PCL")
    # Les criteres verrou gardent au moins 1 point, sinon la grille serait disqualifiee.
    out = {c.ref: (Decimal("1") if c.is_lock else Decimal("0")) for c in crits}
    remaining = target - sum(out.values())
    for c in crits:
        give = min(c.max_points - out[c.ref], remaining)
        out[c.ref] += give
        remaining -= give
    assert remaining == 0
    return out


def decide(iiac="100", pcl_target="92.5", iac="83.5", rse_overdue=False, pcl_scores=None):
    return decide_lso(
        iiac=_grid(iiac),
        pcl_criteria=criteria("PCL"),
        pcl_scores=pcl_scores or _pcl_scores_totalling(Decimal(pcl_target)),
        pcl_pillar_minimums=None,
        iac=_grid(iac),
        rse_overdue=rse_overdue,
        t=T,
    )


def test_memorandum_table_10_illustration_case():
    # IIAC 100, PCL 92,5, IAC 83,5 → ecart 9, LSO 88,0, classe A, licence sans reserve.
    d = decide()
    assert d.integrity_gate == GATE_CLEARED
    assert d.pcl_score_effective == Decimal("92.50")
    assert d.lso_score == Decimal("88.00")
    assert d.classification == "A" and d.outcome == "LICENSED" and d.locks == []


def test_iiac_below_35_rejects_before_anything_else():
    d = decide(iiac="34")
    assert d.outcome == "INTEGRITY_REJECTED" and d.classification == "D" and d.lso_score is None
    assert [lock.code for lock in d.locks] == ["DISJONCTEUR_IIAC"]


def test_iiac_between_35_and_59_requires_forensic_audit():
    d = decide(iiac="50")
    assert d.outcome == "LICENSED" and d.forensic_audit_required


def test_community_veto_below_35_even_with_excellent_pcl():
    d = decide(pcl_target="99", iac="34")
    assert d.outcome == "COMMUNITY_VETO" and d.classification == "D"
    # Le veto et la discordance (99 - 34 >= 30) sont tous deux consignes.
    assert {lock.code for lock in d.locks} == {"VETO_COMMUNAUTAIRE", "DISCORDANCE"}


def test_discordance_when_declared_exceeds_perceived_by_30():
    d = decide(pcl_target="95", iac="65")
    assert d.outcome == "DISCORDANCE" and d.lso_score == Decimal("80.00")


def test_no_discordance_when_community_rates_higher_than_plan():
    # Regle du MoU : PCL − IAC >= 30 (et non la valeur absolue).
    assert decide(pcl_target="50", iac="85").outcome == "LICENSED"


@pytest.mark.parametrize("lso_parts,expected", [(("85", "85"), "A"), (("60", "60"), "B"), (("40", "40"), "C")])
def test_lso_classes(lso_parts, expected):
    assert decide(pcl_target=lso_parts[0], iac=lso_parts[1]).classification == expected


def test_rse_overdue_zeroes_the_configured_pcl_pillar():
    base = sample_scores("PCL")
    d = decide(pcl_scores=base, rse_overdue=True, iac="84")
    pillar4 = sum(v for k, v in base.items() if k.startswith("PCL4."))
    assert d.pcl_score_effective == Decimal("94") - pillar4
    assert "VERROU_RSE" in {lock.code for lock in d.locks}


def test_pcl_lock_gives_class_d():
    scores = dict(sample_scores("PCL"), **{"PCL5.1": Decimal("0")})
    d = decide(pcl_scores=scores)
    assert d.outcome == "PCL_DISQUALIFIED" and d.classification == "D"


def test_axes_follow_the_cahier_example_statuses():
    from arbitrage.engine import compare_axes

    maxima = {"P1": Decimal("50"), "P2": Decimal("50")}
    rows = compare_axes(
        [{"label": "Emploi", "pcl": ["P1"], "iac": ["P1"]}, {"label": "RSE", "pcl": ["P2"], "iac": ["P2"]}],
        {"P1": Decimal("44"), "P2": Decimal("46")},  # 88 % et 92 % declares
        maxima,
        {"P1": Decimal("35"), "P2": Decimal("41")},  # 70 % et 82 % constates
        maxima,
        T,
    )
    assert [(r["label"], r["pclPercent"], r["iacPercent"], r["status"]) for r in rows] == [
        ("Emploi", "88.00", "70.00", "SOUS_SURVEILLANCE"),
        ("RSE", "92.00", "82.00", "CONFORME"),
        ("Ensemble", "90.00", "76.00", "CONFORME"),
    ]
    low = compare_axes([], {"P1": Decimal("50")}, {"P1": Decimal("50")}, {"P1": Decimal("10")}, {"P1": Decimal("50")}, T)
    assert low[0]["status"] == "CRITIQUE" and low[0]["discordant"]


def test_decision_document_text_stays_inside_the_page():
    """Motivation et verrous longs sont coupes a la largeur reelle de la page, sans troncature."""
    from datetime import UTC, datetime

    from pypdf import PdfReader

    from arbitrage.models import Decision, EvaluatedEntity, ThresholdSet
    from arbitrage.tasks import TEXT_WIDTH, build_decision_pdf

    long_lock = {"code": "VERROU_RSE", "message": "Dotation RSE en retard : " + "pilier ramene a zero " * 8, "authority": "Ministere des Mines"}
    decision = Decision(
        entity=EvaluatedEntity(name="Entite de test"), period="2026", threshold_set=ThresholdSet(version=1),
        iiac_score=Decimal("70"), pcl_score=Decimal("80"), pcl_score_effective=Decimal("70"), iac_score=Decimal("40"),
        lso_score=Decimal("55"), classification="C", outcome="DISCORDANCE", integrity_gate="CLEARED",
        forensic_audit_required=False, locks=[long_lock] * 3, axes=[],
        rationale="\n".join(["Ligne de motivation tres longue " * 6] * 20), content_hash="b" * 64,
        decided_at=datetime(2026, 10, 1, tzinfo=UTC),
    )
    reader = PdfReader(__import__("io").BytesIO(build_decision_pdf(decision)))
    text = "".join(page.extract_text() for page in reader.pages)
    assert len(reader.pages) >= 2  # la motivation deborde : nouvelle page plutot que texte coupe
    assert text.count("VERROU_RSE") == 3  # chaque verrou ecrit en entier, sur plusieurs lignes si besoin
    assert TEXT_WIDTH < 180 * 2.84  # largeur utile inferieure a la page A4 moins les marges
