"""
Moteur de calcul (Partie F §4) — criteres de recette 1, 3 et 4 (§15), sur des structures pures.

Le cas de test obligatoire est celui de l'Annexe 4 du reglement GCL-RPR-2026-01 (structure reproduite telle quelle) :
indicateur 1 = 75,00 %, PCR = 61,00 %, travailleurs = 0,00 % ; apres marquage de Mme A comme prete-nom :
indicateur 1 = 35,00 %, PCR = 21,00 %.
"""

from decimal import Decimal

import pytest

from ownership_registry import engine
from ownership_registry.engine import EntityNode, HoldingEdge, PersonNode, Structure

D = Decimal


def annex4(nominee_a: bool = False) -> Structure:
    return Structure(
        entities=[EntityNode("X", "PME (forêt, pêche et élevage)", "CD", is_subject=True), EntityNode("Y", "Société Y SARL", "CD")],
        persons=[
            PersonNode("A", "Mme A", ["CD"], nominee=nominee_a),
            PersonNode("B", "M. B", ["CD"]),
            PersonNode("C", "M. C", ["FR"]),
            PersonNode("D", "M. D", ["BE"]),
        ],
        holdings=[
            HoldingEdge("A", "X", D("40"), D("40")),
            HoldingEdge("Y", "X", D("35"), D("35")),
            HoldingEdge("D", "X", D("25"), D("25")),
            HoldingEdge("B", "Y", D("60"), D("60")),
            HoldingEdge("C", "Y", D("40"), D("40")),
        ],
    )


def test_annex4_indicators_exact_values():
    s = annex4()
    assert engine.structure_issues(s) == []
    i = engine.indicators(s)
    assert engine.fmt(i.indicator1) == "75,00 %"
    assert engine.fmt(i.pcr) == "61,00 %"
    assert engine.fmt(i.workers) == "0,00 %"
    parts = engine.participations(s)
    assert engine.q2(parts["B"]["capital"]) == D("21.00") and engine.q2(parts["C"]["capital"]) == D("14.00")
    # Proposition : indicateurs 1 et 2 atteints (seuil 51 %), travailleurs non atteints -> « Verifiee avec reserves ».
    assert engine.suggested_outcome(i, indicator1_threshold=D("51"), pcr_threshold=D("51"), worker_threshold=D("5")) == "VERIFIEE_RESERVES"
    # Les quatre personnes sont declarees comme beneficiaires effectifs (Annexe 4).
    assert {m["person_id"] for m in engine.mandatory_persons(s)} == {"A", "B", "C", "D"}


def test_annex4_after_marking_mme_a_as_nominee():
    i = engine.indicators(annex4(nominee_a=True))
    assert engine.fmt(i.indicator1) == "35,00 %"
    assert engine.fmt(i.pcr) == "21,00 %"
    assert i.excluded_nominees == ["Mme A"]


def test_indicators_are_never_added_and_workers_are_separate():
    s = annex4()
    s.employees = [engine.Employee("Salarié EXEMPLE", ["CD"], D("2"), "B"), engine.Employee("Salarié étranger", ["FR"], D("3"))]
    i = engine.indicators(s)
    assert i.workers == D("2") and i.pcr == D("61") and i.indicator1 == D("75")


def test_loop_is_refused_with_explicit_message():
    s = Structure(
        entities=[EntityNode("S", "PME EXEMPLE", is_subject=True), EntityNode("A", "Société A"), EntityNode("B", "Société B")],
        persons=[PersonNode("P", "Personne P", ["CD"])],
        holdings=[
            HoldingEdge("A", "S", D("100"), D("100")),
            HoldingEdge("B", "A", D("100"), D("100")),
            HoldingEdge("A", "B", D("100"), D("100")),
        ],
    )
    issues = engine.structure_issues(s)
    assert [i["code"] for i in issues] == ["CYCLE"]
    assert "Structure en boucle refusée" in issues[0]["message"] and "Société A" in issues[0]["message"] and "Société B" in issues[0]["message"]
    with pytest.raises(engine.StructureError) as exc:
        engine.indicators(s)
    assert exc.value.code == "CYCLE"


def test_foreign_4_99_not_required_congolese_1_required():
    s = Structure(
        entities=[EntityNode("S", "PME EXEMPLE", is_subject=True)],
        persons=[PersonNode("F", "Étranger", ["FR"]), PersonNode("C", "Congolais", ["CD"]), PersonNode("M", "Majoritaire", ["FR"])],
        holdings=[
            HoldingEdge("F", "S", D("4.99"), D("4.99")),
            HoldingEdge("C", "S", D("1"), D("1")),
            HoldingEdge("M", "S", D("94.01"), D("94.01")),
        ],
    )
    required = {m["person_id"]: m["reasons"] for m in engine.mandatory_persons(s, D("5"))}
    assert "F" not in required
    assert required["C"] == ["CONGOLAIS"]
    assert required["M"] == ["SEUIL"]


def test_threshold_applies_to_the_higher_of_capital_and_votes():
    s = Structure(
        entities=[EntityNode("S", "PME", is_subject=True)],
        persons=[PersonNode("V", "Votes", ["FR"]), PersonNode("M", "Autre", ["FR"])],
        holdings=[HoldingEdge("V", "S", D("2"), D("30")), HoldingEdge("M", "S", D("98"), D("70"))],
    )
    assert "V" in {m["person_id"] for m in engine.mandatory_persons(s)}


def test_effective_participation_sums_all_paths():
    # P detient 50 % de S directement et 50 % de H, qui detient 50 % de S : 50 + 25 = 75 %.
    s = Structure(
        entities=[EntityNode("S", "PME", is_subject=True), EntityNode("H", "Holding")],
        persons=[PersonNode("P", "P", ["CD"]), PersonNode("Q", "Q", ["FR"])],
        holdings=[
            HoldingEdge("P", "S", D("50"), D("50")),
            HoldingEdge("H", "S", D("50"), D("50")),
            HoldingEdge("P", "H", D("50"), D("50")),
            HoldingEdge("Q", "H", D("50"), D("50")),
        ],
    )
    parts = engine.participations(s)
    assert parts["P"]["capital"] == D("75") and parts["P"]["direct_capital"] == D("50") and len(parts["P"]["paths"]) == 2


def test_dual_nationality_counted_and_flagged():
    s = Structure(
        entities=[EntityNode("S", "PME", is_subject=True)],
        persons=[PersonNode("P", "Double nationalité", ["CD", "BE"]), PersonNode("Q", "Q", ["BE"])],
        holdings=[HoldingEdge("P", "S", D("30"), D("30")), HoldingEdge("Q", "S", D("70"), D("70"))],
    )
    i = engine.indicators(s)
    assert i.pcr == D("30") and i.dual_nationals == ["Double nationalité"]


def test_congolese_company_below_51_is_not_counted_in_indicator1():
    s = Structure(
        entities=[EntityNode("S", "PME", is_subject=True), EntityNode("Y", "Y SARL", "CD")],
        persons=[PersonNode("B", "B", ["CD"]), PersonNode("C", "C", ["FR"]), PersonNode("D", "D", ["FR"])],
        holdings=[
            HoldingEdge("Y", "S", D("60"), D("60")),
            HoldingEdge("D", "S", D("40"), D("40")),
            HoldingEdge("B", "Y", D("50"), D("50")),
            HoldingEdge("C", "Y", D("50"), D("50")),
        ],
    )
    i = engine.indicators(s)
    assert i.indicator1 == D("0") and i.pcr == D("30")


def test_totals_and_open_branch_controls():
    s = Structure(
        entities=[EntityNode("S", "PME", is_subject=True), EntityNode("E", "Offshore Ltd", "VG")],
        persons=[PersonNode("P", "P", ["CD"])],
        holdings=[HoldingEdge("P", "S", D("60"), D("59.98")), HoldingEdge("E", "S", D("40"), D("40"))],
    )
    codes = [i["code"] for i in engine.structure_issues(s)]
    assert "OPEN_BRANCH" in codes  # chaine arretee a une societe etrangere (Art. 8)
    assert "TOTAL" in codes  # votes 99,98 % : hors tolerance de 0,01
    s = Structure(s.entities, s.persons, [HoldingEdge("P", "S", D("60"), D("59.995")), s.holdings[1]])
    assert "TOTAL" not in [i["code"] for i in engine.structure_issues(s) if i["step"] == 3]


def test_default_managers_when_nobody_qualifies():
    s = Structure(
        entities=[EntityNode("S", "PME", is_subject=True)],
        persons=[PersonNode("F", "Étranger 1", ["FR"]), PersonNode("G", "Gérant", ["FR"], effective_manager=True)]
        + [PersonNode(f"x{i}", f"Petit {i}", ["FR"]) for i in range(24)],
        holdings=[HoldingEdge(f"x{i}", "S", D("4"), D("4")) for i in range(24)] + [HoldingEdge("F", "S", D("4"), D("4"))],
    )
    assert engine.mandatory_persons(s) == [{"person_id": "G", "name": "Gérant", "reasons": ["DEFAUT"], "capital": D("0"), "votes": D("0")}]
