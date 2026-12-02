"""Lecture des fixtures dorees capturees sur les prototypes HTML (navigateur sans interface)."""

import json
import re
from pathlib import Path

from tco.engine.service import NATURES as NATURES_SERVICE

FIXTURES = json.loads((Path(__file__).parent / "fixtures" / "prototype_golden.json").read_text(encoding="utf-8"))


def to_engine_input(fx: dict) -> tuple[dict, dict]:
    """Etat natif du prototype -> (hypotheses normalisees, finances)."""
    tool, tab, st, fin = fx["tool"], fx["tab"], fx["state"], fx["finances"]
    finances = {"r": fin["r"], "g": fin["g"], "gl": fin.get("gl", fin["g"]), "pay": fin["pay"], "dep": fin["dep"]}
    if tab == "equip" and tool == "DO":
        finances.update(r=st["settings"]["taux"], g=st["settings"]["infl"])
        settings = {k: v for k, v in st["settings"].items() if k not in ("taux", "infl")}
        return {"settings": settings, "offers": st["offers"]}, finances
    if tab == "equip":
        finances.update(r=st["s"]["taux"], g=st["s"]["infl"])
        settings = {k: v for k, v in st["s"].items() if k not in ("taux", "infl")}
        return {"settings": settings, "offers": [st["me"], st["imp"]]}, finances
    if tab == "service":
        return {"settings": st["set"], "offers": st["off"]}, finances
    if tab == "imp":
        settings = {k: v for k, v in st.items() if k not in ("c", "p", "st")}
        return {"settings": settings, "costs": [st["c"], st["p"]], "stages": [st["st"][k] for k in ("t", "a", "b")]}, finances
    return {"settings": st}, finances


# Le client a fait retirer le tiret long de tous les textes affiches (6 novembre 2026) ; les prototypes et les resultats
# de reference le gardent. On applique a leurs textes exactement les substitutions faites dans le moteur, dans cet
# ordre (cas particuliers d'abord, puis « nom — mesure » devenu « nom : mesure »), et l'on compare toujours mot pour mot.
TIRET_LONG = (
    (re.compile(r" — (bas|haut)\b"), r" (\1)"),
    (re.compile(r"Le reste — (exploitation, arrêts, stock, risque) — "), r"Le reste (\1) "),
    (re.compile(r" — (résultat fragile|exemple fictif|année |usine de Kolwezi|Kolwezi)"), r", \1"),
    (re.compile(r" — IVP "), " ; IVP "),
    (re.compile("(" + "|".join(re.escape(x) for x in NATURES_SERVICE) + ") — "), r"\1, "),  # « objet : nature, client »
    (re.compile(r" — "), " : "),
)


def sans_tiret_long(text: str) -> str:
    for pattern, replacement in TIRET_LONG:
        text = pattern.sub(replacement, text)
    return text


def normalize_text(text: str) -> str:
    text = text.replace(" ", " ").replace(" ", " ").replace("_", "")
    return re.sub(r"\s+", " ", text).strip()
