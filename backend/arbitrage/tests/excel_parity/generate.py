"""
Genere, a partir des classeurs de reference du pack v3.1, (1) la grille v2 IVP et
PCL chargee par `load_arbitrage_referentials` et (2) les cas de parite des tests.

    cd backend && .venv/bin/python -m arbitrage.tests.excel_parity.generate

Sources (docs/contenus/pack-v3.1/Classeurs/) :
- Grille_IVP_PME_GENERATION_CONTENU_LOCAL_v3.xlsx, onglet Matrice_IVP_PME_RDC ;
- IVP_Plan_Conformite_Contenu_Local.xlsx, onglet IVP_Plan_Conformite.

Methode :
1. Auto-controle : toutes les cellules a formule sont evaluees par `xlsx_eval`
   sur les donnees d'exemple du classeur et comparees aux valeurs en cache
   (`data_only=True`). Le moindre ecart arrete la generation.
2. Grille : lignes 11 a 32 (en-tetes « PILIER n : … — MAX : n POINTS » et
   criteres), valeurs autorisees lues dans les validations de donnees, seuil du
   veto social lu en D57 (IVP), referencee par F34/D38/D41.
3. Cas de parite : vecteurs de notes (bornes 35/60/85, decimales, veto, verrous)
   injectes dans la colonne E ; les attendus sont les formules du classeur
   evaluees telles quelles : E34 (total), F34 (classe), D41 (verdict), C47
   (somme de controle). Le classeur PCL n'a ni formule de classe (F34 est un
   texte fixe) ni somme de controle : la classe attendue y est celle du bareme
   commun du dossier v3.1 (Partie C : A >= 85, B 60-84, C 35-59, D < 35),
   appliquee au total E34 calcule par le classeur.
"""
import hashlib
import json
import random
import re
import sys
from decimal import Decimal
from pathlib import Path

import openpyxl

from arbitrage.tests.excel_parity.xlsx_eval import Workbook

BACKEND = Path(__file__).resolve().parents[3]
SOURCES = BACKEND.parent / "docs" / "contenus" / "pack-v3.1" / "Classeurs"
SOURCE_PREFIX = "docs/contenus/pack-v3.1/Classeurs/"
GRIDS_OUT = BACKEND / "arbitrage" / "fixtures" / "grids_v2_pack_v31.json"
CASES_OUT = Path(__file__).resolve().parent / "cases_pack_v31.json"

WORKBOOKS = {
    "IVP": {
        "file": "Grille_IVP_PME_GENERATION_CONTENU_LOCAL_v3.xlsx",
        "title": "Indice de Valeur Partagée (PME soumissionnaire)",
        # Verrou repris de la v1 : mention « (Critere Verrou) » du libelle P2.1.
        # Aucune formule du classeur v3 ne l'applique (ecart signale).
        "locks": {"P2.1"},
        "change_note": (
            "Pack developpeur v3.1 : classeur Grille_IVP_PME version 3. Seuil du veto social (Pilier 2) porte de 12 a 15 / 25 "
            "(cellule D57). Baremes precises : paliers a 0 pt explicites, palier intermediaire a 2 pts ajoute a P2.4 et P2.5, "
            "P1.3 et P4.2 cumulables, P3.3 non cumulable. Maximums, ponderations et paliers de classe (85/60/35) inchanges."
        ),
    },
    "PCL": {
        "file": "IVP_Plan_Conformite_Contenu_Local.xlsx",
        "title": "Plan de Conformite au Contenu Local & Diaspora (donneur d'ordre)",
        # Verrous du Cahier V3.6 et de la formule de verdict du classeur PCL v1
        # (IF(OR(E23=0,E30=0)…)). Le classeur du pack v3.1 n'a plus cette formule
        # (F34 est un texte fixe) : verrous conserves, ecart signale.
        "locks": {"PCL3.2", "PCL5.1"},
        "change_note": (
            "Pack developpeur v3.1 : classeur IVP_Plan_Conformite_Contenu_Local. Intitule du Pilier 3, libelles PCL3.2 et "
            "PCL5.1, bareme PCL2.3 et preuve PCL3.2 reformules (mentions 51/49 et decret SMIG retirees). Maximums et "
            "ponderations inchanges. Verrous PCL3.2 et PCL5.1 conserves (Cahier V3.6) : le classeur n'a plus de formule de verdict."
        ),
    },
}
SOURCE_DATE = "2026-10-01"  # date de derniere modification des deux classeurs (proprietes du fichier)
PILLAR = re.compile(r"PILIER (\d+) : (.*) — MAX : (\d+) POINTS$")


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def num(v) -> Decimal:
    return Decimal(str(v))


def dec_str(d: Decimal) -> str:
    d = num(d)
    return format(d.quantize(Decimal(1)) if d == d.to_integral() else d.normalize(), "f")


def self_check(path: Path) -> None:
    formulas = openpyxl.load_workbook(path).worksheets[0]
    cached = openpyxl.load_workbook(path, data_only=True).worksheets[0]
    wb = Workbook(formulas)
    checked = 0
    for row in formulas.iter_rows():
        for cell in row:
            if isinstance(cell.value, str) and cell.value.startswith("="):
                got, want = wb.value(cell.coordinate), cached[cell.coordinate].value
                same = num(got) == num(want) if isinstance(want, int | float) else got == want
                if not same:
                    raise SystemExit(f"{path.name} {cell.coordinate} : evaluateur {got!r} != cache {want!r}")
                checked += 1
    print(f"{path.name} : {checked} formules evaluees a l'identique du cache.")


def allowed_values(ws) -> dict[str, list[Decimal]]:
    out = {}
    for dv in ws.data_validations.dataValidation:
        if dv.type == "list":
            values = sorted(num(v) for v in dv.formula1.strip('"').split(","))
            for coord in str(dv.sqref).split():
                out[coord] = values
    return out


def extract_grid(code: str, spec: dict) -> dict:
    path = SOURCES / spec["file"]
    ws = openpyxl.load_workbook(path).worksheets[0]
    allowed = allowed_values(ws)
    pillars = []
    for r in range(11, 33):
        a = ws.cell(r, 1).value
        if not a:
            continue
        m = PILLAR.match(a)
        if m:
            pillars.append({"code": f"P{m.group(1)}", "kind": "PILIER", "title": m.group(2), "max_points": int(m.group(3)), "criteria": []})
            continue
        criterion = {
            "ref": a,
            "label": ws.cell(r, 2).value,
            "scale": ws.cell(r, 3).value,
            "max_points": float(ws.cell(r, 4).value),
            "sample_score": float(ws.cell(r, 5).value),
            "proof": ws.cell(r, 6).value or "",
            "control_body": ws.cell(r, 7).value or "",
            "sheet_row": r,
            "is_lock": a in spec["locks"],
        }
        if f"E{r}" in allowed:
            criterion["allowed_scores"] = [float(v) for v in allowed[f"E{r}"]]
        pillars[-1]["criteria"].append(criterion)
    for p in pillars:
        if sum(c["max_points"] for c in p["criteria"]) != p["max_points"]:
            raise SystemExit(f"{code} {p['code']} : somme des criteres != maximum du pilier")
    minimums = {}
    if code == "IVP":
        # F34/D38/D41 : SUM($E$16:$E$20)<$D$57 — lignes 16 a 20 = criteres du Pilier 2.
        assert "SUM($E$16:$E$20)<$D$57" in ws["F34"].value
        p2_rows = [c["sheet_row"] for c in next(p for p in pillars if p["code"] == "P2")["criteria"]]
        assert p2_rows == list(range(16, 21)), p2_rows
        minimums = {"P2": int(ws["D57"].value)}
    return {
        "code": code,
        "title": spec["title"],
        "source_url": SOURCE_PREFIX + spec["file"],
        "source_date": SOURCE_DATE,
        "source_sha256": sha256(path),
        "change_note": f"{spec['change_note']} Source : {SOURCE_PREFIX}{spec['file']} (SHA-256 {sha256(path)}).",
        "max_total": float(Workbook(ws).value("D34")),
        "pillar_minimums": minimums,
        "pillars": pillars,
    }


# --- Cas de parite -------------------------------------------------------------------


def criteria_of(grid):
    return [c for p in grid["pillars"] for c in p["criteria"]]


def ivp_vector(grid, rng, total, p2_ok=True, p21_zero=False):
    """Vecteur de notes prises dans les listes de validation du classeur, de total donne (recherche en profondeur)."""
    crits = criteria_of(grid)
    p2 = {c["ref"] for c in crits if c["sheet_row"] in range(16, 21)}
    minimum = num(grid["pillar_minimums"]["P2"])
    options = []
    for c in crits:
        values = [num(v) for v in c["allowed_scores"]]
        if c["ref"] == "P2.1":
            values = [Decimal("0")] if p21_zero else [v for v in values if v > 0]
        rng.shuffle(values)
        options.append((c["ref"], values))
    max_after = [sum((max(v) for _, v in options[i:]), Decimal("0")) for i in range(len(options) + 1)]

    def search(i, acc, chosen):
        if i == len(options):
            p2_sum = sum(chosen[r] for r in p2)
            return dict(chosen) if acc == total and (p2_sum >= minimum) == p2_ok else None
        ref, values = options[i]
        for v in values:
            if acc + v > total or acc + v + max_after[i + 1] < total:
                continue
            chosen[ref] = v
            found = search(i + 1, acc + v, chosen)
            if found:
                return found
        chosen.pop(ref, None)
        return None

    found = search(0, Decimal("0"), {})
    if not found:
        raise SystemExit(f"Aucun vecteur IVP de total {total}")
    return found


def excel_ivp(ws, grid, scores):
    rows = {c["ref"]: c["sheet_row"] for c in criteria_of(grid)}
    wb = Workbook(ws, {f"E{rows[ref]}": v for ref, v in scores.items()})
    f34 = wb.value("F34")
    m = re.search(r"CLASSE ([ABCD])", f34)
    return {
        "total": dec_str(wb.value("E34")),
        "classification": m.group(1) if m else "NON CLASSEE (VETO SOCIAL)",
        "classificationText": f34,
        "verdict": wb.value("D41"),
        "checksum": dec_str(wb.value("C47")),
    }


def bareme_commun(total: Decimal) -> str:
    return "A" if total >= 85 else "B" if total >= 60 else "C" if total >= 35 else "D"


def pcl_vector(grid, total: Decimal, zero=()):
    """Notes maximales, puis deficit retire dans l'ordre de la grille, hors verrous (sauf `zero`)."""
    crits = criteria_of(grid)
    v = {c["ref"]: num(c["max_points"]) for c in crits}
    for ref in zero:
        v[ref] = Decimal("0")
    deficit = sum(v.values()) - total
    for c in crits:
        if deficit <= 0:
            break
        if c["is_lock"] or c["ref"] in zero:
            continue
        take = min(v[c["ref"]], deficit)
        v[c["ref"]] -= take
        deficit -= take
    if deficit != 0:
        # Il ne reste que les verrous a entamer, sans les annuler.
        for c in crits:
            if c["is_lock"] and c["ref"] not in zero and deficit > 0:
                take = min(v[c["ref"]] - Decimal("0.5"), deficit)
                v[c["ref"]] -= take
                deficit -= take
    assert deficit == 0 and sum(v.values()) == total, (total, zero)
    return v


def excel_pcl(ws, grid, scores):
    rows = {c["ref"]: c["sheet_row"] for c in criteria_of(grid)}
    wb = Workbook(ws, {f"E{rows[ref]}": v for ref, v in scores.items()})
    total = wb.value("E34")
    return {"total": dec_str(total), "classification": bareme_commun(total), "classificationText": wb.value("F34")}


def build_cases(grids):
    rng = random.Random(20261023)  # graine fixe : generation reproductible
    out = {}

    ivp = grids["IVP"]
    ws = openpyxl.load_workbook(SOURCES / WORKBOOKS["IVP"]["file"]).worksheets[0]
    sample = {c["ref"]: num(c["sample_score"]) for c in criteria_of(ivp)}
    cases = [("Exemple du classeur (92, classe A)", sample, None)]
    for total in ["100", "85", "84.5", "84", "60", "59.5", "59", "35", "34.5", "34", "20"]:
        cases.append((f"Total {total}", ivp_vector(ivp, rng, num(total)), None))
    veto = ivp_vector(ivp, rng, Decimal("80"), p2_ok=False)
    cases.append(("Veto social : Pilier 2 < 15, total 80", veto, None))
    edge = dict(sample, **{"P2.1": Decimal("6"), "P2.2": Decimal("7"), "P2.3": Decimal("2"), "P2.4": Decimal("0"), "P2.5": Decimal("0")})
    cases.append(("Pilier 2 exactement au seuil (15)", edge, None))
    edge14 = dict(edge, **{"P2.2": Decimal("4"), "P2.3": Decimal("4")})  # 6 + 4 + 4 + 0 + 0 = 14
    cases.append(("Pilier 2 juste sous le seuil (14)", edge14, None))
    cases.append(("Toutes notes a zero", {r: Decimal("0") for r in sample}, None))
    lock = ivp_vector(ivp, rng, Decimal("75"), p21_zero=True)
    cases.append(
        (
            "P2.1 a zero, Pilier 2 >= 15",
            lock,
            "Verrou P2.1 (« Critere Verrou ») applique par la plateforme ; aucune formule du classeur v3 ne le teste.",
        )
    )
    out["IVP"] = [
        {"name": n, "scores": {k: dec_str(v) for k, v in s.items()}, "excel": excel_ivp(ws, ivp, s), "platformDivergence": d}
        for n, s, d in cases
    ]

    pcl = grids["PCL"]
    ws = openpyxl.load_workbook(SOURCES / WORKBOOKS["PCL"]["file"]).worksheets[0]
    sample = {c["ref"]: num(c["sample_score"]) for c in criteria_of(pcl)}
    cases = [("Exemple du classeur (94)", sample, None)]
    for total in ["100", "85", "84.99", "84", "60", "59.99", "59", "35", "34.99", "34", "10"]:
        cases.append((f"Total {total}", pcl_vector(pcl, num(total)), None))
    reason = "Verrou {} (Cahier V3.6, classeur PCL v1) applique par la plateforme ; le classeur du pack v3.1 n'a plus de formule de verdict."
    for ref in ("PCL3.2", "PCL5.1"):
        cases.append((f"{ref} a zero, total 90", pcl_vector(pcl, Decimal("90"), zero=(ref,)), reason.format(ref)))
    cases.append(("Toutes notes a zero", {r: Decimal("0") for r in sample}, reason.format("PCL3.2/PCL5.1")))
    out["PCL"] = [
        {"name": n, "scores": {k: dec_str(v) for k, v in s.items()}, "excel": excel_pcl(ws, pcl, s), "platformDivergence": d}
        for n, s, d in cases
    ]
    return out


def main() -> None:
    for spec in WORKBOOKS.values():
        self_check(SOURCES / spec["file"])
    grids = {code: extract_grid(code, spec) for code, spec in WORKBOOKS.items()}
    GRIDS_OUT.write_text(json.dumps({"grids": list(grids.values())}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    cases = build_cases(grids)
    sources = {code: {"file": SOURCE_PREFIX + spec["file"], "sha256": grids[code]["source_sha256"]} for code, spec in WORKBOOKS.items()}
    CASES_OUT.write_text(
        json.dumps({"generator": "arbitrage/tests/excel_parity/generate.py", "sources": sources, **cases}, ensure_ascii=False, indent=1)
        + "\n",
        encoding="utf-8",
    )
    print(f"Ecrit : {GRIDS_OUT.relative_to(BACKEND)} et {CASES_OUT.relative_to(BACKEND)}")


if __name__ == "__main__":
    sys.exit(main())
