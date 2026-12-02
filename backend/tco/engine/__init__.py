"""
Moteur de calcul TCO unique (aucune dependance Django).

Porte les formules des trois prototypes HTML fournis par le Programme (dossier
`docs/tco/prototypes/`) : un module par onglet, plus le moteur financier commun.
Un calcul n'existe qu'ici : le front, l'API, le CSV et le PDF affichent ce que
`compute()` renvoie.

    TOOLS                                    outils et onglets disponibles
    form_schema(tool, tab, params)           schema du formulaire (rendu generique, etiquettes CSV)
    blank(tool, tab, params)                 saisie vierge normalisee
    example(tool, tab, params, variant)      exemple du prototype (variantes « bien »/« serv » pour ETU)
    normalize(tool, tab, hypotheses, params) saisie typee comme le `n()` des prototypes
    compute(tool, tab, hypotheses, finances, params) -> {"results", "rows", "report"}
"""

import copy
import math

from tco.engine import equip_do, equip_pme, importer, intrant, service, viability
from tco.engine import schema as sc
from tco.engine.finance import PAY_LABELS, normalize_finances
from tco.engine.params import DEFAULT_PARAMS, resolve

TOOLS: dict[str, list[str]] = {"DO": ["equip", "intrant", "service"], "PME": ["equip", "intrant", "service", "imp"], "ETU": ["etu"]}
TOOL_LABELS = {
    "DO": "Calculateur TCO : donneur d'ordre",
    "PME": "Argumentaire TCO : MPME",
    "ETU": "Calculateur de viabilité : étudiants-chercheurs",
}
TAB_LABELS = {
    "equip": "Équipement",
    "intrant": "Intrant ou fourniture récurrente",
    "service": "Service ou consultance",
    "imp": "MPME importatrice",
    "etu": "Fiche de viabilité",
}
VARIANTS = {("ETU", "etu"): ["bien", "serv"]}
FINANCE_FIELDS = [
    sc.field("r", "Taux d'actualisation", hint="% par an, coût de l'argent", unit="% par an", step=0.5, min=0, max=80),
    sc.field("g", "Inflation des coûts importés", hint="% par an, en USD", unit="% par an", step=0.5, min=0, max=80),
    sc.field(
        "gl",
        "Inflation des coûts locaux",
        hint="% par an, en USD ; peut différer de celle des coûts importés",
        unit="% par an",
        step=0.5,
        min=0,
        max=80,
    ),
    sc.select("pay", "Paiement de l'offre locale", [{"value": k, "label": v[0].upper() + v[1:]} for k, v in PAY_LABELS.items()]),
    sc.field(
        "dep",
        "Dépréciation attendue du CDF",
        hint="% par an face à l'USD, hypothèse à justifier",
        unit="% par an",
        step=1,
        min=0,
        max=200,
        visibleWhen={"field": "finances.pay", "equals": "CDF_fixe"},
    ),
]

__all__ = [
    "TOOLS",
    "TOOL_LABELS",
    "TAB_LABELS",
    "DEFAULT_PARAMS",
    "FINANCE_FIELDS",
    "form_schema",
    "blank",
    "example",
    "normalize",
    "compute",
    "normalize_finances",
    "resolve",
    "is_valid",
]


class UnknownToolError(ValueError):
    pass


def is_valid(tool: str, tab: str) -> bool:
    return tab in TOOLS.get(tool, [])


def _check(tool: str, tab: str) -> None:
    if not is_valid(tool, tab):
        raise UnknownToolError(f"Onglet inconnu : {tool}/{tab}")


def _module_call(tool: str, tab: str, name: str, params: dict, *args):
    module = {"equip": equip_do if tool == "DO" else equip_pme, "intrant": intrant, "service": service, "imp": importer, "etu": viability}[tab]
    fn = getattr(module, name)
    if tab == "service":
        return fn(*args, params, pme=tool == "PME") if name == "compute" else fn(params, pme=tool == "PME")
    if name == "compute":
        return fn(*args, params)
    return fn(params, *args)


def form_schema(tool: str, tab: str, params: dict | None = None) -> dict:
    _check(tool, tab)
    params = resolve(params)
    out = {"tool": tool, "tab": tab, "toolLabel": TOOL_LABELS[tool], "tabLabel": TAB_LABELS[tab]}
    out.update(_module_call(tool, tab, "form_schema", params))
    out.setdefault("presets", [])
    out.setdefault("variants", [])
    out["financeFields"] = copy.deepcopy(FINANCE_FIELDS)
    return out


def blank(tool: str, tab: str, params: dict | None = None) -> dict:
    _check(tool, tab)
    return copy.deepcopy(_module_call(tool, tab, "blank", resolve(params)))


def normalize(tool: str, tab: str, hypotheses, params: dict | None = None) -> dict:
    _check(tool, tab)
    params = resolve(params)
    return sc.normalize(form_schema(tool, tab, params), blank(tool, tab, params), hypotheses)


def example(tool: str, tab: str, params: dict | None = None, variant: str | None = None) -> dict:
    _check(tool, tab)
    params = resolve(params)
    if tab == "etu":
        raw = viability.example(params, variant)
    else:
        raw = copy.deepcopy(_module_call(tool, tab, "example", params))
    ex = normalize(tool, tab, raw, params)
    settings = ex["settings"]
    if "coef" in settings:
        settings["coef"] = params["ivp_bonus_coefficient"]
    if tab in ("intrant", "service"):
        settings["u"] = params["default_uncertainty"]
    # Le taux d'apprentissage de l'exemple reste celui du prototype (85 %) : depuis la v2026.10 du pack v3.1,
    # le taux par defaut (90 %, `default_learning_rate`) ne vaut que pour une saisie vierge.
    return ex


def monetary_keys(tool: str, tab: str, params: dict | None = None) -> dict[str, list[str]]:
    """Chemins des champs monetaires : {"settings": [...], "offers": [...]}."""
    out: dict[str, list[str]] = {}
    for section in form_schema(tool, tab, params)["sections"]:
        fields = section["fields"] if section["kind"] == "fields" else [f for g in section["groups"] for f in g["fields"]]
        out.setdefault(section["path"], []).extend(f["key"] for f in fields if f.get("monetary"))
    return out


def to_usd(tool: str, tab: str, hypotheses: dict, rate: float, params: dict | None = None) -> dict:
    """Hypotheses normalisees, montants saisis en CDF convertis en USD (taux = CDF pour 1 USD)."""
    params = resolve(params)
    return sc.to_usd(form_schema(tool, tab, params), normalize(tool, tab, hypotheses, params), rate)


def compute(tool: str, tab: str, hypotheses, finances, params: dict | None = None) -> dict:
    _check(tool, tab)
    params = resolve(params)
    hyp = normalize(tool, tab, hypotheses, params)
    fin = normalize_finances(finances)
    out = _module_call(tool, tab, "compute", params, hyp, fin)
    return _sanitize({"results": out["results"], "rows": out["rows"], "report": out["report"]})


def _sanitize(value):
    """JSON strict : infinis et NaN deviennent null (le prototype les afficherait « ∞ » ou « NaN »)."""
    if isinstance(value, float):
        return value if math.isfinite(value) else None
    if isinstance(value, dict):
        return {k: _sanitize(v) for k, v in value.items()}
    if isinstance(value, list | tuple):
        return [_sanitize(v) for v in value]
    return value
