"""
Contenu des termes de reference des 12 guichets (TDR-GCL-<SIGLE>-2026, version octobre 2026).

`data/tdr_guichets.json` est extrait mot pour mot des TDR valides (docs/onboarding-coordinateur/sources-texte), avec
deux normalisations seulement : le tiret long remplace par une virgule et « PME » ecrit « MPME » (terminologie du
site). Rubriques propres a chaque guichet : contexte (§2), objectifs (§4), sous-guichets et exemples de sujets (§5),
problematiques indicatives (§6), entreprises et institutions concernees (§7) ; dispositions particulieres (§11, DSEC).
Rubriques communes aux 12 TDR : fonctionnement (§8), ce que recoivent les laureats (§9), engagements des entreprises
(§10), calendrier (§12), comment participer (§13).
Regeneration : `python fiches/data/extraire_tdr.py <dossier des TDR en texte> fiches/data/tdr_guichets.json`.
"""

import json
from functools import cache
from pathlib import Path

_PATH = Path(__file__).resolve().parent / "data" / "tdr_guichets.json"


@cache
def _data() -> dict:
    with _PATH.open(encoding="utf-8") as fh:
        return json.load(fh)


def for_guichet(code: str) -> dict | None:
    return _data()["guichets"].get(code)


def common() -> dict:
    return _data()["commun"]
