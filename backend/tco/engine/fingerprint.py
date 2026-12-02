"""
Empreinte SHA-256 d'une version, calculee comme le `canon()` des prototypes :
JSON aux cles triees, sans espaces, nombres ecrits comme `JSON.stringify`
(entier si la valeur est entiere), chaines non echappees au-dela du JSON standard.
"""

import hashlib
import json
import math

from tco.engine.jsnum import js_str


def canon(value) -> str:
    if isinstance(value, list | tuple):
        return "[" + ",".join(canon(v) for v in value) + "]"
    if isinstance(value, dict):
        return "{" + ",".join(json.dumps(str(k), ensure_ascii=False) + ":" + canon(value[k]) for k in sorted(value, key=str)) + "}"
    if value is None or isinstance(value, bool):
        return json.dumps(value)
    if isinstance(value, int | float):
        if isinstance(value, float) and not math.isfinite(value):
            return "null"  # JSON.stringify(NaN) === "null"
        return js_str(value)
    return json.dumps(str(value), ensure_ascii=False)


def sha256_hex(value) -> str:
    return hashlib.sha256(canon(value).encode("utf-8")).hexdigest()
