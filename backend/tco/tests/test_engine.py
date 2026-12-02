"""Moteur : conversions des saisies, mise en forme francaise, contrat des schemas, robustesse et parametres de reference."""

import copy
import itertools
import json
import math
import random

import pytest

from tco import engine
from tco.engine import finance, jsnum
from tco.engine import schema as sc
from tco.engine.fingerprint import canon, sha256_hex
from tco.engine.params import DEFAULT_PARAMS, resolve

ALL_TABS = [(tool, tab) for tool, tabs in engine.TOOLS.items() for tab in tabs]
BLOCK_TYPES = {"heading", "verdict", "paragraph", "formula", "kpis", "table", "list", "stacked-bars", "line-chart", "gauge", "note"}
COLORS = {"navy", "navy-2", "copper", "copper-2", "copper-3", "malachite", "alert", "violet", "slate", "blue"}


# --- Conversions et mise en forme ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("12,5", 12.5),
        ("  7", 7.0),
        ("3abc", 3.0),
        ("abc", 0.0),
        (None, 0.0),
        (True, 0.0),
        ("", 0.0),
        (".5", 0.5),
        ("-2", -2.0),
        ("1e3", 1000.0),
        ("Infinity", 0.0),
        (float("nan"), 0.0),
        (4, 4.0),
        ([5], 5.0),
        ("1,5,6", 1.5),
    ],
)
def test_n_converts_like_the_prototype(raw, expected):
    assert jsnum.n(raw) == expected


def test_french_number_format_matches_intl():
    """Valeurs relevees dans Chromium avec Intl.NumberFormat("fr-FR")."""
    assert jsnum.nf(-1234.5) == "-1 235"
    assert jsnum.nf(1234567) == "1 234 567"
    assert jsnum.nf(-0.3) == "-0" and jsnum.nf(-0.0) == "-0" and jsnum.nf(2.5) == "3"
    assert jsnum.nf1(12345.675) == "12 345,7"
    assert jsnum.nf2(1.005) == "1,01" and jsnum.nf2(0.125) == "0,13" and jsnum.nf2(1234) == "1 234,00"
    assert jsnum.fmt(1.255, 2) == "1,26" and jsnum.fmt(2.5, 2) == "2,5"
    assert jsnum.nf(math.inf) == "∞" and jsnum.nf(-math.inf) == "-∞" and jsnum.nf(math.nan) == "NaN"
    assert jsnum.usd(1041360.70) == "1 041 361 USD"
    assert jsnum.kusd_short(301_492) == "301 k USD" and jsnum.kusd_short(1_342_852) == "1,34 M USD"
    assert jsnum.kusd_short(1_200_000) == "1,2 M USD" and jsnum.kusd_fixed(1_200_000) == "1,20 M USD"
    assert jsnum.kusd(9_999) == "9 999 USD" and jsnum.kusd(12_345) == "12 k USD" and jsnum.kusd(2_500_000) == "2,50 M USD"


def test_javascript_arithmetic_never_raises():
    assert jsnum.div(1, 0) == math.inf and jsnum.div(-1, 0) == -math.inf and math.isnan(jsnum.div(0, 0))
    assert jsnum.pw(0, -1) == math.inf and math.isnan(jsnum.pw(-8, 1 / 3)) and jsnum.pw(10, 400) == math.inf
    assert jsnum.pw(-10, 401) == -math.inf
    assert jsnum.log2(0) == -math.inf and math.isnan(jsnum.log2(-1)) and jsnum.log2(8) == 3
    assert math.isnan(jsnum.jmax(1, math.nan)) and math.isnan(jsnum.jmin(math.nan, 1))
    assert jsnum.jmax() == -math.inf and jsnum.jmin() == math.inf
    assert jsnum.jround(-2.5) == -2 and jsnum.jround(2.5) == 3 and math.copysign(1, jsnum.jround(-0.4)) < 0
    assert jsnum.jround(0.49999999999999994) == 0 and jsnum.jceil(-0.5) == 0 and math.isinf(jsnum.jceil(math.inf))
    assert jsnum.finite_or_none(math.nan) is None and jsnum.finite_or_none(2.0) == 2.0
    assert jsnum.js_str(2.5) == "2.5" and jsnum.js_str(3.0) == "3" and jsnum.js_str(1e-7) == "1e-7" and jsnum.js_str(1e21) == "1e+21"
    assert jsnum.js_str(math.nan) == "NaN" and jsnum.js_str(-math.inf) == "-Infinity" and jsnum.js_str(True) == "true"
    assert jsnum.js_str("x") == "x" and jsnum.num_out(3.0) == 3 and jsnum.num_out(2.5) == 2.5


def test_canonical_fingerprint_matches_the_prototype():
    """Empreinte calculee dans Chromium avec `canon()` + `sha256()` du moteur commun des prototypes."""
    payload = {
        "outil": "do",
        "b": [1, 2.5, -0.1, 1e21, 1e-7, None, True],
        "é": 'Réactif « test » "q"\n',
        "z": {"y": 12, "a": 0.30000000000000004},
    }
    assert sha256_hex(payload) == "bac8adde3bde059240a7a94b5cd5f144c9d25b092eae3e95a5b2ef8d78549a59"
    assert canon({"x": math.nan, "y": (1, 2)}) == '{"x":null,"y":[1,2]}'


# --- Calculs financiers communs -----------------------------------------------------------------------------


def test_present_value_helpers():
    fin = {"r": 12, "g": 4, "pay": "USD", "dep": 15}
    assert finance.pv(100, 1, fin) == pytest.approx(100 / 1.12)
    assert finance.pv(100, 1.5, fin) == pytest.approx(100 / 1.12 + 50 * 1.04 / 1.12**2)
    assert finance.pv0(100, 2, fin) == pytest.approx(100 + 104 / 1.12)
    assert finance.pv(100, 0, fin) == 0 and finance.pv(100, 1e9, fin) > 0  # duree bornee a 100 ans
    assert finance.cdf_loss(1000, 3, fin) == 0
    cdf = dict(fin, pay="CDF_fixe")
    assert finance.cdf_loss(1000, 1, cdf) == pytest.approx(1000 * (1 - 1 / 1.15) / 1.12)
    assert finance.cdf_loss(1000, 1, dict(cdf, dep=0)) == 0
    assert "dépréciation attendue du CDF 15 %" in finance.fin_note(cdf)
    assert finance.cdf_advice(0, 100, cdf) == []
    advice = finance.cdf_advice(1234.4, 10_000, cdf)[0]
    assert advice["tone"] == "ko" and "1 234 USD" in advice["text"] and "(12 % du chiffre" in advice["text"]
    assert finance.normalize_finances({"r": "8,5", "pay": "EUR"}) == {"r": 8.5, "g": 4, "gl": 4, "pay": "USD", "dep": 15}
    assert finance.normalize_finances(None)["pay"] == "USD"


def test_two_inflation_rates():
    """v2026.10 : inflation des couts importes g (g_i) et des couts locaux gl (g_l) ; sans gl, on reprend g."""
    assert finance.normalize_finances({"g": 6})["gl"] == 6  # versions anterieures au pack v3.1
    assert finance.normalize_finances({"g": 6, "gl": "2,5"})["gl"] == 2.5
    fin = {"r": 12, "g": 4, "gl": 10, "pay": "USD", "dep": 15}
    f = finance.rates(fin)
    assert f["gi"] == f["g"] == 0.04 and f["gl"] == 0.1
    assert finance.pv(100, 2, fin) == pytest.approx(100 / 1.12 + 104 / 1.12**2)
    assert finance.pv(100, 2, fin, f["gl"]) == pytest.approx(100 / 1.12 + 110 / 1.12**2)
    assert finance.pv0(100, 2, fin, f["gl"]) == pytest.approx(100 + 110 / 1.12)
    assert "inflation des coûts importés 4 % et des coûts locaux 10 % par an" in finance.fin_note(fin)
    assert finance.rates({"r": 12, "g": 4, "pay": "USD", "dep": 15})["gl"] == 0.04


# --- Contrat des schemas et des rapports ---------------------------------------------------------------------


@pytest.mark.parametrize(("tool", "tab"), ALL_TABS)
def test_form_schema_contract(tool, tab):
    schema = engine.form_schema(tool, tab)
    assert schema["tool"] == tool and schema["tab"] == tab and schema["title"] and schema["intro"]
    blank = engine.blank(tool, tab)
    keys = set()
    for section in schema["sections"]:
        assert section["kind"] in ("fields", "matrix") and section["title"] and section["path"] in blank
        fields = section["fields"] if section["kind"] == "fields" else [f for g in section["groups"] for f in g["fields"]]
        for f in fields:
            assert f["type"] in ("number", "text", "select") and isinstance(f["monetary"], bool) and f["label"]
            if f["type"] == "select":
                assert f["options"] and all({"value", "label"} <= set(o) for o in f["options"])
            if f.get("range"):
                assert {"lo", "hi", "source"} <= set(f["range"])
            keys.add((section["path"], f["key"]))
        target = blank[section["path"]]
        rows = [target] if section["kind"] == "fields" else target
        assert section["kind"] == "fields" or len(rows) == len(section["columns"])
        for row in rows:
            assert {f["key"] for f in fields} <= set(row)
    assert not any("<" in json.dumps(schema, ensure_ascii=False).replace("<=", "") for _ in [0])
    assert [f["key"] for f in schema["financeFields"]] == ["r", "g", "gl", "pay", "dep"]


@pytest.mark.parametrize(("tool", "tab"), ALL_TABS)
def test_reports_use_only_documented_blocks(tool, tab):
    variants = engine.VARIANTS.get((tool, tab), [None])
    for variant, pay in itertools.product(variants, ("USD", "CDF_fixe")):
        out = engine.compute(tool, tab, engine.example(tool, tab, None, variant), {"r": 12, "g": 4, "pay": pay, "dep": 15})
        json.dumps(out, allow_nan=False)
        for block in out["report"]:
            assert block["type"] in BLOCK_TYPES
            text = json.dumps(block, ensure_ascii=False)
            assert "<sub>" not in text and "<strong>" not in text and "<p" not in text
            if block["type"] == "kpis":
                assert all(isinstance(i["value"], int | float) for i in block["items"])
            for key in ("categories", "lines", "segments"):
                assert all(item["color"] in COLORS for item in block.get(key, []))


def test_blank_inputs_give_an_invitation_not_an_error():
    for tool, tab in ALL_TABS:
        out = engine.compute(tool, tab, {}, {})
        assert out["rows"] == [] and out["report"][0]["type"] == "note"


def test_normalize_ignores_unknown_keys_and_keeps_blank_defaults():
    hyp = engine.normalize("DO", "intrant", {"settings": {"fob": "2400,5", "nom": 42, "hack": 1, "f1": None}, "other": {}})
    assert hyp["settings"]["fob"] == 2400.5 and hyp["settings"]["nom"] == "42" and "hack" not in hyp["settings"]
    assert hyp["settings"]["u"] == 25 and hyp["settings"]["r"] == 90 and hyp["settings"]["f1"] == 0 and "other" not in hyp
    service = engine.normalize("DO", "service", {"offers": [{"origine": "Inconnue", "brut": "Non", "jh": "3"}, "x"]})
    assert service["offers"][0]["origine"] == "Prestataire local (RDC)" and service["offers"][0]["brut"] == "Non"
    assert service["offers"][0]["jh"] == 3 and service["offers"][1]["origine"] == "Prestataire étranger non-résident"
    assert engine.normalize("ETU", "etu", {"settings": {"nat": "serv", "ent": True, "verrou": "x" * 999}})["settings"]["ent"] == "true"
    assert len(engine.normalize("ETU", "etu", {"settings": {"verrou": "x" * 999}})["settings"]["verrou"]) == sc.TEXT_MAX
    assert engine.normalize("ETU", "etu", "pas un objet") == engine.blank("ETU", "etu")


def test_cdf_amounts_are_converted_before_compute():
    usd = engine.example("PME", "imp")
    cdf = copy.deepcopy(usd)
    keys = engine.monetary_keys("PME", "imp")
    assert keys["settings"] == ["fob", "fobp", "prix"] and keys["costs"] == ["u1", "u3"] and keys["stages"] == ["sal"]
    for k in keys["settings"]:
        cdf["settings"][k] *= 2000
    for row in cdf["costs"]:
        for k in keys["costs"]:
            row[k] *= 2000
    for row in cdf["stages"]:
        row["sal"] *= 2000
    converted = engine.to_usd("PME", "imp", cdf, 2000)
    fin = {"r": 12, "g": 4}
    assert engine.compute("PME", "imp", converted, fin)["rows"] == engine.compute("PME", "imp", usd, fin)["rows"]


def test_unknown_tab_is_refused():
    with pytest.raises(engine.UnknownToolError):
        engine.compute("DO", "imp", {}, {})
    assert not engine.is_valid("XX", "equip")


@pytest.mark.parametrize(("tool", "tab"), ALL_TABS)
def test_hostile_inputs_never_crash(tool, tab):
    """Saisies aberrantes (negatives, nulles, enormes) : jamais d'exception, JSON strict en sortie."""
    rng = random.Random(f"{tool}{tab}")
    base = engine.example(tool, tab, None, "serv" if tab == "etu" else None)
    for _ in range(40):
        hyp = copy.deepcopy(base)
        for rows in hyp.values():
            for row in rows if isinstance(rows, list) else [rows]:
                for key, value in row.items():
                    if isinstance(value, int | float) and rng.random() < 0.5:
                        row[key] = rng.choice([0, -1, -100, 1e15, 1e-9, 0.5, 100, 99.99, -1e9])
        fin = {
            "r": rng.choice([0, 12, 80]),
            "g": rng.choice([0, 4, 80]),
            "pay": rng.choice(["USD", "CDF_fixe"]),
            "dep": rng.choice([0, 15, 200]),
        }
        out = engine.compute(tool, tab, hyp, fin)
        json.dumps(out, allow_nan=False)


# --- Parametres de reference ------------------------------------------------------------------------------------


def test_resolve_merges_partial_parameter_sets():
    params = resolve({"ivp_threshold": 0.7, "factors": [{"key": "f1", "lo": 11, "label": "Fret"}, "x"], "etu_risk_discount": {"lo": 2, "z": 9}})
    assert params["ivp_threshold"] == 0.7 and params["factors"][0]["lo"] == 11 and params["factors"][0]["label"] == "Fret"
    assert params["factors"][1] == DEFAULT_PARAMS["factors"][1] and params["etu_risk_discount"] == {"lo": 2, "hi": 8}
    assert resolve(None) == DEFAULT_PARAMS and resolve({"ivp_threshold": True})["ivp_threshold"] == 0.65


def test_parameters_drive_defaults_and_verdicts():
    params = resolve(
        {
            "ivp_threshold": 0.7,
            "ivp_bonus_coefficient": 25,
            "non_resident_withholding": 16,
            "default_uncertainty": 10,
            "default_learning_rate": 90,
            "factors": [{"key": "f1", "lo": 20, "hi": 30}],
        }
    )
    assert engine.blank("DO", "equip", params)["settings"]["coef"] == 25
    assert engine.example("DO", "service", params)["offers"][1]["ret"] == 16
    assert engine.example("DO", "intrant", params)["settings"]["u"] == 10
    # Taux d'apprentissage : le defaut des parametres vaut pour la saisie vierge, l'exemple garde les 85 % du calculateur.
    assert engine.blank("DO", "intrant", params)["settings"]["r"] == 90 and engine.blank("ETU", "etu", params)["settings"]["r"] == 90
    assert engine.blank("DO", "intrant", resolve({"default_learning_rate": 80}))["settings"]["r"] == 80
    assert engine.example("DO", "intrant", params)["settings"]["r"] == 85
    mid = engine.form_schema("DO", "intrant", params)["presets"][0]["values"]
    assert mid["f1"] == 25 and mid["r1"] == 2.5
    hint = next(f for f in engine.form_schema("DO", "intrant", params)["sections"][1]["fields"] if f["key"] == "f1")
    assert hint["range"] == {"lo": 20, "hi": 30, "source": "repère Livre Blanc"}
    # Seuil IVP de 0,70 : l'exemple etudiant (IVP 0,67) n'est plus recevable.
    fin = {"r": 12, "g": 4}
    default = engine.compute("ETU", "etu", engine.example("ETU", "etu"), fin)["results"]
    stricter = engine.compute("ETU", "etu", engine.example("ETU", "etu"), fin, params)["results"]
    assert default["ivpPassed"] is True and stricter["ivpPassed"] is False and stricter["ivpThreshold"] == 0.7
