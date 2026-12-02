"""
Briques des schemas de formulaire et traitements generiques qui en decoulent.

Le schema d'un onglet decrit les champs (libelle, aide, unite, pas, bornes,
options, caractere monetaire, fourchette de reference). Il est consomme par le
rendu generique du front, par l'etiquetage du CSV et de l'historique, et ici par :
- `normalize` : fusion avec la saisie vierge et conversion de chaque valeur comme
  le `n()` des prototypes (cles inconnues ignorees, cles manquantes reprises du vierge) ;
- `to_usd` : conversion des montants saisis en CDF ;
- `flatten` : liste (chemin, libelle, valeur) des hypotheses.
"""

import copy

from tco.engine.jsnum import div, n, num_out

TEXT_MAX = 300


def field(key: str, label: str, *, type: str = "number", monetary: bool = False, **extra) -> dict:
    out = {"key": key, "label": label, "type": type, "monetary": monetary}
    for name, value in extra.items():
        if value is not None:
            out[name] = value
    return out


def money(key: str, label: str, **extra) -> dict:
    return field(key, label, monetary=True, unit=extra.pop("unit", "USD"), **extra)


def text(key: str, label: str, **extra) -> dict:
    return field(key, label, type="text", **extra)


def select(key: str, label: str, options: list, **extra) -> dict:
    opts = [o if isinstance(o, dict) else {"value": o, "label": o} for o in options]
    return field(key, label, type="select", options=opts, **extra)


def range_field(item: dict, *, hint: str, step: float = 0.5) -> dict:
    """Champ d'un facteur f1-f10 ou d'un risque r1-r4, avec sa fourchette de reference."""
    rng = {"lo": item["lo"], "hi": item["hi"], "source": item["source"]}
    if item.get("note"):
        rng["note"] = item["note"]
    return field(item["key"], item["label"], unit="%", hint=hint, step=step, min=0, max=200, range=rng)


def fields_section(sid: str, title: str, fields: list, *, lead: str = "", path: str = "settings", **extra) -> dict:
    out = {"id": sid, "title": title, "lead": lead, "kind": "fields", "path": path, "fields": fields}
    out.update({k: v for k, v in extra.items() if v is not None})
    return out


def matrix_section(sid: str, title: str, path: str, columns: list[str], groups: list[dict], *, lead: str = "", **extra) -> dict:
    out = {"id": sid, "title": title, "lead": lead, "kind": "matrix", "path": path, "columns": columns, "groups": groups}
    out.update({k: v for k, v in extra.items() if v is not None})
    return out


def _coerce(spec: dict, value, default):
    if spec["type"] == "number":
        return num_out(n(value))
    if spec["type"] == "select":
        allowed = {o["value"] for o in spec["options"]}
        return value if isinstance(value, str) and value in allowed else default
    if value is None:
        return ""
    if isinstance(value, bool | int | float):
        value = str(num_out(float(value))) if not isinstance(value, bool) else ("true" if value else "false")
    return str(value)[:TEXT_MAX]


def _section_fields(section: dict) -> list[dict]:
    if section["kind"] == "fields":
        return section["fields"]
    return [f for g in section["groups"] for f in g["fields"]]


def normalize(schema: dict, blank: dict, hypotheses) -> dict:
    """Saisie complete et typee : chaque section reprend le vierge, puis les valeurs fournies converties."""
    src = hypotheses if isinstance(hypotheses, dict) else {}
    out = copy.deepcopy(blank)
    for section in schema["sections"]:
        path = section["path"]
        fields = _section_fields(section)
        if section["kind"] == "fields":
            given = src.get(path) if isinstance(src.get(path), dict) else {}
            for spec in fields:
                if spec["key"] in given:
                    out[path][spec["key"]] = _coerce(spec, given[spec["key"]], blank[path][spec["key"]])
        else:
            given = src.get(path) if isinstance(src.get(path), list) else []
            for i in range(len(section["columns"])):
                row = given[i] if i < len(given) and isinstance(given[i], dict) else {}
                for spec in fields:
                    if spec["key"] in row:
                        out[path][i][spec["key"]] = _coerce(spec, row[spec["key"]], blank[path][i][spec["key"]])
    return out


def to_usd(schema: dict, hypotheses: dict, rate: float) -> dict:
    """Montants saisis en CDF ramenes en USD (division par le taux CDF pour 1 USD)."""
    out = copy.deepcopy(hypotheses)
    for section in schema["sections"]:
        path = section["path"]
        keys = [f["key"] for f in _section_fields(section) if f.get("monetary")]
        rows = [out[path]] if section["kind"] == "fields" else out[path]
        for row in rows:
            for key in keys:
                row[key] = div(n(row[key]), rate)
    return out


def flatten(schema: dict, hypotheses: dict) -> list[tuple[str, str, object]]:
    """(chemin, libelle, valeur) de chaque champ, dans l'ordre du formulaire ; colonnes : « libelle — colonne »."""
    rows = []
    for section in schema["sections"]:
        path = section["path"]
        fields = _section_fields(section)
        if section["kind"] == "fields":
            for spec in fields:
                rows.append((f"{path}.{spec['key']}", spec["label"], hypotheses[path][spec["key"]]))
        else:
            for spec in fields:
                for i, column in enumerate(section["columns"]):
                    rows.append((f"{path}[{i}].{spec['key']}", f"{spec['label']} : {column}", hypotheses[path][i][spec["key"]]))
    return rows
