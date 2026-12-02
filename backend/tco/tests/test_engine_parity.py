"""
Parite du moteur avec les prototypes HTML (fixtures dorees).

`fixtures/prototype_golden.json` est produit en executant les trois calculateurs de reference
(version 2026.10, pack developpeur v3.1, copies dans `docs/tco/prototypes/`) dans Chromium sans
interface : chaque cas (outil, onglet, etat natif, parametres financiers dont l'inflation des couts
locaux `gl`) est rejoue et l'on releve l'etat, les lignes de resultats (`rows()` de l'onglet, nombres
en double precision) et le texte affiche. Script : `docs/tco/generer_fixtures.js`.
"""

import json
import math
import subprocess
import sys
from pathlib import Path

import pytest

from tco import engine
from tco.exports import _number_cell
from tco.tests.golden import FIXTURES, normalize_text, sans_tiret_long, to_engine_input

IDS = [fx["id"] for fx in FIXTURES]


def _same(a, b) -> bool:
    if isinstance(b, bool) or isinstance(b, str):
        return a == b
    return a is not None and math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-6)


@pytest.mark.parametrize("fx", FIXTURES, ids=IDS)
def test_rows_match_the_prototype(fx):
    hyp, finances = to_engine_input(fx)
    out = engine.compute(fx["tool"], fx["tab"], hyp, finances)
    assert [r[0] for r in out["rows"]] == [sans_tiret_long(r[0]) for r in fx["rows"]]
    for mine, theirs in zip(out["rows"], fx["rows"], strict=True):
        assert mine[2] == theirs[2]
        assert _same(mine[1], theirs[1]), (mine, theirs)


@pytest.mark.parametrize("fx", FIXTURES, ids=IDS)
def test_narrative_text_is_the_prototype_text(fx):
    """Chaque verdict et paragraphe produit par le moteur figure mot pour mot dans le rendu du prototype."""
    hyp, finances = to_engine_input(fx)
    out = engine.compute(fx["tool"], fx["tab"], hyp, finances)
    shown = sans_tiret_long(normalize_text(fx["text"]))
    checked = 0
    for block in out["report"]:
        if block["type"] in ("verdict", "paragraph") and " · " not in block["text"]:
            assert normalize_text(block["text"]) in shown, block["text"]
            checked += 1
    assert checked or not out["rows"]


def _row(out, label):
    return next(r[1] for r in out["rows"] if r[0] == label)


def test_headline_values_of_the_examples():
    """Valeurs de non-regression du cahier des charges, avec les exemples et les parametres par defaut."""
    fin = {"r": 12, "g": 4, "pay": "USD", "dep": 15}
    equip = engine.compute("DO", "equip", engine.example("DO", "equip"), fin)
    assert round(_row(equip, "Atelier A : TCO actualisé")) == 1_041_361
    assert equip["results"]["horizon"] == 7
    intrant = engine.compute("DO", "intrant", engine.example("DO", "intrant"), fin)
    assert round(_row(intrant, "TCO de l'importé (médian)")) == 3804
    assert round(_row(intrant, "TCO de l'offre locale (médian)")) == 5538
    service = engine.compute("DO", "service", engine.example("DO", "service"), fin)
    assert round(_row(service, "Offre A : TCO")) == 37_417
    assert round(_row(service, "Offre B : TCO")) == 132_066
    imp = engine.compute("PME", "imp", engine.example("PME", "imp"), fin)
    assert round(_row(imp, "Coût réel de l'import direct pour le client")) == 5128
    assert round(_row(imp, "Votre coût de revient")) == 4900
    assert round(_row(imp, "Votre prix")) == 4988
    etu = engine.compute("ETU", "etu", engine.example("ETU", "etu", None, "bien"), fin)
    assert round(_row(etu, "TCO de référence (import ou prestataire étranger)")) == 3648


def test_examples_are_the_prototype_examples():
    """Les exemples servis par le moteur reproduisent ceux des prototypes (memes resultats que les fixtures « -example »)."""
    for fx in FIXTURES:
        if not fx["id"].endswith("-example") or fx["finances"]["pay"] != "USD":
            continue
        variant = "serv" if fx["id"] == "etu-serv-example" else ("bien" if fx["tab"] == "etu" else None)
        out = engine.compute(fx["tool"], fx["tab"], engine.example(fx["tool"], fx["tab"], None, variant), {"r": 12, "g": 4})
        for mine, theirs in zip(out["rows"], fx["rows"], strict=True):
            assert _same(mine[1], theirs[1]), (fx["id"], mine, theirs)


# --- Calculateurs de reference v2026.10 (pack developpeur v3.1) ---------------------------------------------------

FIXTURES_DIR = Path(__file__).parent / "fixtures"
# Resultats de reference livres avec les sources des calculateurs (archive Sources_calculateurs_TCO_GCL) :
# lignes « RÉSULTATS » de l'export CSV de chaque exemple, parametres financiers par defaut.
REF_RESULTS = json.loads((FIXTURES_DIR / "ref_resultats_2026.10.json").read_text(encoding="utf-8"))
REF_CASES = {
    "calc#tabEquip": ("DO", "equip", None),
    "calc#tabIntr": ("DO", "intrant", None),
    "calc#tabServ": ("DO", "service", None),
    "argu#tabEquip": ("PME", "equip", None),
    "argu#tabImp": ("PME", "imp", None),
    "viab": ("ETU", "etu", "bien"),
    "viabserv": ("ETU", "etu", "serv"),
}
DEFAULT_FIN = {"r": 12, "g": 4, "gl": 4, "pay": "USD", "dep": 15}


def _csv_line(row) -> str:
    """Ligne « libelle;valeur;unite » comme `csvCell()` du calculateur (centimes, virgule decimale)."""
    label, value, unit = row
    cell = _number_cell(value) if isinstance(value, int | float) and not isinstance(value, bool) else str(value)
    return f"{label};{cell};{unit}"


def _ref_rows(key: str) -> list[str]:
    return [line for line in REF_RESULTS[key] if line.count(";") == 2]  # sans la mention finale


def _engine_export(key: str) -> list[str]:
    tool, tab, variant = REF_CASES[key]
    out = engine.compute(tool, tab, engine.example(tool, tab, None, variant), DEFAULT_FIN)
    return [_csv_line(r) for r in out["rows"]]


@pytest.mark.parametrize("key", list(REF_CASES))
def test_reference_results_2026_10(key):
    """Le moteur reproduit, au centime pres, les resultats de reference fournis avec les calculateurs v2026.10."""
    assert set(REF_RESULTS) == set(REF_CASES)
    assert _engine_export(key) == [sans_tiret_long(line) for line in _ref_rows(key)]


def test_client_counter_calculation_accepts_the_engine(tmp_path):
    """
    Le test de contre-calcul du Programme (contre_calcul.py, formules reecrites depuis la note methodologique)
    est rejoue sur les resultats produits par le moteur : les 28 controles doivent etre conformes.
    Le script est conserve tel quel (fixtures/contre_calcul_2026_10.py.txt) et execute isole (python -I).
    """
    # Le script lit les libelles des resultats de reference (avec le tiret long) : on lui sert nos valeurs sous ces libelles,
    # apres avoir verifie que chaque libelle correspond au notre.
    export = {}
    for key in REF_CASES:
        ours, ref = _engine_export(key), _ref_rows(key)
        assert [line.split(";")[0] for line in ours] == [sans_tiret_long(line.split(";")[0]) for line in ref]
        export[key] = [r.split(";")[0] + ";" + o.split(";", 1)[1] for o, r in zip(ours, ref, strict=True)]
    path = tmp_path / "ref.json"
    path.write_text(json.dumps(export, ensure_ascii=False), encoding="utf-8")
    script = FIXTURES_DIR / "contre_calcul_2026_10.py.txt"
    done = subprocess.run([sys.executable, "-I", str(script), str(path)], capture_output=True, text=True, cwd=tmp_path, timeout=60)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "28 contrôles conformes sur 28" in done.stdout


NEW_NOTES = ("Point de contrôle à mi-parcours", "Indicateur complémentaire, hors fiscalité", "Note interne : résultat ")


def test_new_2026_10_notes_are_the_calculator_text():
    """Notes ajoutees en v2026.10 (point de controle, IVP hors fiscalite, sensibilite PME) : texte du calculateur mot pour mot."""
    checked = 0
    for fx in FIXTURES:
        hyp, finances = to_engine_input(fx)
        out = engine.compute(fx["tool"], fx["tab"], hyp, finances)
        shown = sans_tiret_long(normalize_text(fx["text"]))
        for block in out["report"]:
            if block["type"] == "note" and block["text"].startswith(NEW_NOTES):
                text = block["text"].removeprefix("Note interne : ")
                assert normalize_text(text) in shown, (fx["id"], block["text"])
                checked += 1
    assert checked > 50


def test_two_inflation_rates_change_only_local_costs():
    """g_l ne touche que l'offre locale (fournisseur local, prestataire local, offre locale de l'intrant, prix ETU)."""
    base = engine.compute("DO", "equip", engine.example("DO", "equip"), DEFAULT_FIN)["results"]["offers"]
    local = engine.compute("DO", "equip", engine.example("DO", "equip"), dict(DEFAULT_FIN, gl=8))["results"]["offers"]
    assert local[0]["tco"] > base[0]["tco"] and [o["tco"] for o in local[1:]] == [o["tco"] for o in base[1:]]
    imp = engine.example("PME", "imp")
    assert engine.compute("PME", "imp", imp, DEFAULT_FIN)["rows"] == engine.compute("PME", "imp", imp, dict(DEFAULT_FIN, gl=8))["rows"]
    # Version enregistree avant le pack v3.1 (finances sans gl) : une seule inflation, comme avant.
    legacy = {"r": 12, "g": 6, "pay": "USD", "dep": 15}
    assert engine.compute("DO", "equip", engine.example("DO", "equip"), legacy)["rows"] == (
        engine.compute("DO", "equip", engine.example("DO", "equip"), dict(legacy, gl=6))["rows"]
    )


def test_duty_band_f2_helper():
    """Boutons « droit 5/10/20 % » : f2 = (droit + 6,08) x (1 + f1) + 1,5, arrondi au dixieme (note methodologique 6.2 bis)."""
    out = engine.compute("DO", "intrant", engine.example("DO", "intrant"), DEFAULT_FIN)
    assert out["results"]["dutyBandF2"] == {"5": 14.0, "10": 19.6, "20": 30.8}
    hyp = engine.example("DO", "intrant")
    hyp["settings"].update(fu1=480)  # fret saisi en USD : f1 effectif = 480 / 2400 = 20 %
    assert engine.compute("DO", "intrant", hyp, DEFAULT_FIN)["results"]["dutyBandF2"]["5"] == 14.8
    blank = engine.compute("ETU", "etu", engine.blank("ETU", "etu"), DEFAULT_FIN)
    assert blank["results"]["dutyBandF2"]["10"] == 17.6  # f1 = 0
    presets = engine.form_schema("ETU", "etu")["resultPresets"]
    assert [p["result"] for p in presets] == [["dutyBandF2", "5"], ["dutyBandF2", "10"], ["dutyBandF2", "20"]]
    assert all(p["field"] == "f2" and p["path"] == "settings" and p["visibleWhen"] for p in presets)
