"""
Parité des calculettes : la version TypeScript (retour instantané à l'écran) rend exactement les mêmes chiffres et
les mêmes phrases que la version Python (serveur, source de vérité), sur l'exemple de la section 6 et sur des cas
variés. Le test exécute `scripts/plan-affaires-calculs.ts` avec tsx (dépendance de développement du front).
"""

import copy
import json
import math
import random
import shutil
import subprocess
from pathlib import Path

import pytest

from dcl_assistant import formulas, questionnaire
from dcl_assistant.tests.conftest import FIXTURE

ROOT = Path(__file__).resolve().parents[3]
TSX = ROOT / "node_modules" / ".bin" / "tsx"
SCRIPT = ROOT / "scripts" / "plan-affaires-calculs.ts"
PARAMS = {"montant_min_usd": 10000, "montant_max_usd": 25000, "taux_cdf_usd": None, "ecart_prix_pct": 30, "arrondi_fonds_roulement": 100}

pytestmark = pytest.mark.skipif(not TSX.exists() or shutil.which("node") is None, reason="tsx/node indisponibles")


def _cases():
    base = copy.deepcopy(FIXTURE["answers"])
    cases = [(questionnaire.formula_inputs(base), PARAMS)]
    rng = random.Random(20261029)
    for i in range(40):
        a = copy.deepcopy(base)
        a["produits"] = [
            {
                "nom": rng.choice(["Pain", "Contrat mensuel", "Tête de bétail", "Uniforme", "SIG"]),
                "unite": rng.choice(["", "Pièce", "plateau d’œufs", "Kilogramme de poisson"]),
                "couts": [{"libelle": "x", "montant": round(rng.uniform(0, 50), rng.choice([0, 1, 2]))} for _ in range(rng.randint(0, 3))],
                "prix_vente": rng.choice([None, round(rng.uniform(0.5, 80), 2), "12,5"]),
                "ventes_debut": rng.choice([None, rng.randint(0, 900)]),
                "ventes_6_mois": rng.choice([None, rng.randint(0, 1200)]),
                "prix_concurrents": rng.choice([None, rng.randint(1, 90)]),
            }
            for _ in range(rng.randint(0, 5))
        ]
        a["charges"] = [{"libelle": "c", "montant": rng.choice([None, rng.randint(0, 3000), "1 200"])} for _ in range(rng.randint(0, 5))]
        a["remuneration_porteur"] = rng.choice([None, 0, 150, 333.33])
        a["fonds_roulement"] = rng.choice([None, 0, 1000, 4567.89])
        a["apport_montant"] = rng.choice([None, 0, 500, 30000])
        a["devise"] = rng.choice(["USD", "CDF"])
        a["saison_varie"] = rng.choice([False, True])
        a["saison_coefficients"] = {str(m): rng.choice([50, 100, 150, 0]) for m in range(1, 13) if rng.random() < 0.4}
        a["date_demarrage"] = rng.choice([None, "2027-01-15", "2027-09-01", "2028-12-31"])
        params = {
            **PARAMS,
            "taux_cdf_usd": rng.choice([None, 2850.5]),
            "arrondi_fonds_roulement": rng.choice([0, 100, 100000]),
            "ecart_prix_pct": i % 7 * 10 + 5,
        }
        cases.append((questionnaire.formula_inputs(a), params))
    return cases


def _same(a, b, path="$"):
    if isinstance(a, dict):
        assert isinstance(b, dict) and set(a) == set(b), (path, a, b)
        for k in a:
            _same(a[k], b[k], f"{path}.{k}")
    elif isinstance(a, list):
        assert isinstance(b, list) and len(a) == len(b), (path, a, b)
        for i, (x, y) in enumerate(zip(a, b, strict=True)):
            _same(x, y, f"{path}[{i}]")
    elif isinstance(a, bool) or a is None or isinstance(a, str):
        assert a == b, (path, a, b)
    else:
        assert isinstance(b, int | float) and not isinstance(b, bool) and math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-6), (path, a, b)


def test_typescript_and_python_agree():
    templates = questionnaire.calc_templates()
    cases = _cases()
    payload = json.dumps([{"inputs": i, "params": p, "templates": templates} for i, p in cases], ensure_ascii=False)
    out = subprocess.run([str(TSX), str(SCRIPT)], input=payload, capture_output=True, text=True, cwd=ROOT, timeout=120, check=True)  # noqa: S603
    ts_results = json.loads(out.stdout)
    assert len(ts_results) == len(cases)
    for (inputs, params), ts in zip(cases, ts_results, strict=True):
        _same(formulas.compute(inputs, params, templates), ts)
    # Exemple de la section 6 : mêmes chiffres que le document.
    couture = ts_results[0]
    assert couture["besoin"]["total"] == 13400 and couture["besoin"]["montant_demande"] == 12000
    assert couture["seuil_unites"] == 250 and couture["resultat_mensuel_debut"] == 300 and couture["resultat_mensuel_6_mois"] == 1200
    assert couture["phrase_seuil"].replace(" ", " ") == FIXTURE["attendu"]["phrase_seuil"]
