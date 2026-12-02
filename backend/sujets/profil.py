"""
Lecture du champ `profil_candidats` (plan d'integration §1.1) : disciplines et niveaux d'etudes admis.

Le texte suit une convention stable : « disciplines : ... ; niveau [d'études] : ... ; [âge :] moins de 40 ans ... ».
Les disciplines sont reprises telles quelles (libelles d'origine) ; les niveaux sont normalises en codes
(`referentiels.NIVEAUX_ETUDES`). Le texte complet reste affiche tel quel dans le cahier (`CahierVersion`).
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from core.text import normalize_text

_DISCIPLINES = re.compile(r"disciplines?\s*:\s*(?P<value>.*?)\s*;\s*niveau", re.IGNORECASE | re.DOTALL)
_NIVEAU = re.compile(r"niveau[^:;]*:\s*(?P<value>[^;]*)", re.IGNORECASE)
ORDER = ("LICENCE", "M1", "M2", "ING5", "DOCTORANT", "POSTDOC", "CHERCHEUR")


@dataclass
class Profil:
    disciplines: list[str] = field(default_factory=list)
    niveaux_admis: list[str] = field(default_factory=list)
    # Equipe conduite par un doctorant ou un post-doctorant (46 sujets) : niveaux exiges du chef d'equipe.
    niveaux_chef_equipe: list[str] = field(default_factory=list)
    # « Ouvert aussi à la licence lorsque ce niveau sera ouvert » (38 sujets) : parametre SUJETS_LICENCE_OUVERTE.
    licence_conditionnelle: bool = False


def _split_top_level(text: str) -> list[str]:
    """Decoupe sur « , », « ; » et « ou » hors parentheses : « génie civil (matériaux), chimie ou physique »."""
    parts, depth, current, i = [], 0, [], 0
    while i < len(text):
        ch = text[i]
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth = max(0, depth - 1)
        if depth == 0 and (ch in ",;" or text[i : i + 4].lower() == " ou "):
            parts.append("".join(current))
            current = []
            i += 4 if ch not in ",;" else 1
            continue
        current.append(ch)
        i += 1
    parts.append("".join(current))
    return [p.strip(" .") for p in parts if p.strip(" .")]


def disciplines(profil: str | None) -> list[str]:
    match = _DISCIPLINES.search(profil or "")
    if not match:
        return []
    seen: list[str] = []
    for item in _split_top_level(match.group("value")):
        if item not in seen:
            seen.append(item)
    return seen


def _niveaux(text: str) -> list[str]:
    t = normalize_text(text)
    found: set[str] = set()
    if re.search(r"\bM1\b|MASTER 1\b", t):
        found.add("M1")
    if re.search(r"\bM2\b|MASTER 2\b", t):
        found.add("M2")
    if "INGENIEUR" in t:
        found.add("ING5")
    if "POST-DOCTORANT" in t or "POSTDOCTORANT" in t:
        found.add("POSTDOC")
    if re.search(r"(?<!POST-)(?<!POST)DOCTORANT", t):
        found.add("DOCTORANT")
    if "CHERCHEUR INDEPENDANT" in t:
        found.add("CHERCHEUR")
    return [code for code in ORDER if code in found]


def parse(profil: str | None) -> Profil:
    text = profil or ""
    result = Profil(disciplines=disciplines(text))
    match = _NIVEAU.search(text)
    niveau = match.group("value") if match else ""
    result.niveaux_admis = _niveaux(niveau)
    normalized = normalize_text(niveau)
    if "EQUIPE CONDUITE PAR" in normalized:
        head = normalized.split("AVEC", 1)[0]
        result.niveaux_chef_equipe = _niveaux(head)
    result.licence_conditionnelle = "LICENCE" in normalize_text(text)
    return result
