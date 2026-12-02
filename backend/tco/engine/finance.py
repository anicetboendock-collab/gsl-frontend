"""
Calculs financiers communs a tous les onglets (moteur commun des prototypes).

`finances` = {"r": 12, "g": 4, "gl": 4, "pay": "USD" | "CDF_fixe" | "CDF_indexe", "dep": 15},
taux en % par an. `g` est l'inflation des couts importes (g_i du moteur commun v2026.10), `gl`
celle des couts locaux (g_l) ; une saisie sans `gl` (versions anterieures au pack v3.1, ou appel
d'API qui ne l'envoie pas) reprend `g`, ce qui conserve l'inflation unique d'avant.
Le taux de change n'intervient jamais dans le calcul.
"""

import math

from tco.engine.jsnum import div, jceil, jmin, jround, n, nf, num_out, pw

PAY_LABELS = {"USD": "en USD", "CDF_fixe": "en CDF à prix fixe", "CDF_indexe": "en CDF indexé sur l'USD"}
DEFAULT_FINANCES = {"r": 12, "g": 4, "gl": 4, "pay": "USD", "dep": 15}
# Garde-fou serveur : au-dela, une saisie aberrante ferait tourner une boucle sans fin.
MAX_YEARS = 100


def normalize_finances(finances: dict | None) -> dict:
    src = finances if isinstance(finances, dict) else {}
    pay = src.get("pay")
    g = _num(src.get("g", DEFAULT_FINANCES["g"]))
    return {
        "r": _num(src.get("r", DEFAULT_FINANCES["r"])),
        "g": g,
        "gl": _num(src["gl"]) if src.get("gl") is not None else g,
        "pay": pay if pay in PAY_LABELS else "USD",
        "dep": _num(src.get("dep", DEFAULT_FINANCES["dep"])),
    }


def _num(value):
    return num_out(n(value))


def rates(finances: dict) -> dict:
    """Equivalent de `F()` : taux en fraction ; `gi` = inflation des couts importes (= `g`), `gl` = couts locaux."""
    g = n(finances["g"]) / 100
    gl = n(finances["gl"]) / 100 if "gl" in finances else g
    return {"r": n(finances["r"]) / 100, "g": g, "gi": g, "gl": gl, "pay": finances["pay"], "dep": n(finances["dep"]) / 100}


def _periods(years: float) -> int:
    count = jceil(min(years, MAX_YEARS) - 1e-9)
    return int(count) if math.isfinite(count) and count > 0 else 0


def pv(per_year: float, years: float, finances: dict, g: float | None = None) -> float:
    """
    Valeur actualisee d'un montant annuel indexe sur l'inflation, verse en fin d'annee t = 1..annees (derniere au prorata).
    `g` (fraction) : inflation a appliquer, `rates(finances)["gi"]` ou `["gl"]` ; par defaut celle des couts importes.
    """
    f = rates(finances)
    gg = f["g"] if g is None else g
    years = jmin(years, MAX_YEARS)
    s = 0.0
    for t in range(1, _periods(years) + 1):
        w = jmin(1, years - (t - 1))
        s += div(per_year * w * pw(1 + gg, t - 1), pw(1 + f["r"], t))
    return s


def pv0(per_year: float, years: float, finances: dict, g: float | None = None) -> float:
    """Meme chose, versements en debut d'annee t = 0..annees-1 (prestations payees a l'avance)."""
    f = rates(finances)
    gg = f["g"] if g is None else g
    years = jmin(years, MAX_YEARS)
    s = 0.0
    for t in range(0, _periods(years)):
        w = jmin(1, years - t)
        s += div(per_year * w * pw(1 + gg, t), pw(1 + f["r"], t))
    return s


def cdf_loss(rev_per_year: float, years: float, finances: dict) -> float:
    """Perte actualisee d'une entreprise payee en CDF a prix fixe quand le franc se deprecie face a l'USD."""
    f = rates(finances)
    if f["pay"] != "CDF_fixe" or f["dep"] <= 0:
        return 0.0
    years = jmin(years, MAX_YEARS)
    s = 0.0
    for t in range(1, _periods(years) + 1):
        w = jmin(1, years - (t - 1))
        s += div(rev_per_year * w * (1 - pw(1 + f["dep"], -t)), pw(1 + f["r"], t))
    return s


def fin_note(finances: dict) -> str:
    f = rates(finances)
    dep = f", dépréciation attendue du CDF {nf(f['dep'] * 100)} % par an" if f["pay"] == "CDF_fixe" else ""
    return (
        f"Paramètres financiers communs à tous les onglets : actualisation {nf(f['r'] * 100)} % par an, "
        f"inflation des coûts importés {nf(f['gi'] * 100)} % et des coûts locaux {nf(f['gl'] * 100)} % par an, "
        f"offre locale payée {PAY_LABELS.get(f['pay'], f['pay'])}{dep}."
    )


def cdf_advice(loss: float, rev: float, finances: dict) -> list[dict]:
    """Avertissement de change (bloc de rapport), vide si aucune perte."""
    if not loss > 0:
        return []
    f = rates(finances)
    share = div(loss, rev) * 100 if rev > 0 else 0
    return [
        {
            "type": "paragraph",
            "tone": "ko",
            "text": (
                f"⚠ Risque de change pour le fournisseur local. Payé en francs congolais à prix fixe, il perdrait environ "
                f"{nf(jround(loss))} USD en valeur actualisée sur la durée du contrat ({nf(share)} % du chiffre d'affaires "
                f"actualisé), si le CDF se déprécie de {nf(f['dep'] * 100)} % par an. Prévoyez une clause d'indexation sur "
                "l'USD ou une facturation en USD."
            ),
        }
    ]
