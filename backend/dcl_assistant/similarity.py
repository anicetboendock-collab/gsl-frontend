"""
Contrôle anti-copie (section 8.2) : « Les plans trop semblables entre plusieurs porteurs sont signalés à l'analyste. »

Signature MinHash (64 valeurs) des suites de trois mots du texte libre du plan, calculée avec une empreinte à clé
(BLAKE2b, clé dérivée de la clé de signature du journal) : non réversible, comparable sans déchiffrer les réponses
des autres porteurs. Similarité estimée = part des valeurs identiques (estimation de l'indice de Jaccard).
"""

from __future__ import annotations

import hashlib
import re
import unicodedata

from django.conf import settings

SIZE = 64
SHINGLE = 3
TEXT_KEYS = (
    "metier_actuel",
    "phrase_projet",
    "apprentissages",
    "motivation",
    "promesses_detail",
    "grande_entreprise_detail",
    "concurrents",
    "pourquoi_chez_vous",
    "equipe_detail",
    "fournisseurs",
    "saison_detail",
)


def _words(text: str) -> list[str]:
    plain = unicodedata.normalize("NFKD", text.lower())
    plain = "".join(c for c in plain if not unicodedata.combining(c))
    return re.findall(r"[a-z0-9]+", plain)


def plan_text(answers: dict) -> str:
    parts = [answers.get(k) or "" for k in TEXT_KEYS]
    parts += [r.get("solution") or "" for r in answers.get("risques") or []]
    return " ".join(p for p in parts if p)


def _key() -> bytes:
    return hashlib.sha256(f"dcl-assistant-similarity:{settings.AUDIT_LOG_SIGNING_KEY}".encode()).digest()[:32]


def signature(answers: dict) -> list[int]:
    words = _words(plan_text(answers))
    shingles = {" ".join(words[i : i + SHINGLE]) for i in range(len(words) - SHINGLE + 1)}
    if len(shingles) < 5:
        return []
    key = _key()
    out = []
    for seed in range(SIZE):
        salt = seed.to_bytes(2, "big")
        out.append(min(int.from_bytes(hashlib.blake2b(s.encode(), key=key, salt=salt, digest_size=8).digest(), "big") for s in shingles))
    return out


def similarity(a: list[int], b: list[int]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    return sum(1 for x, y in zip(a, b, strict=True) if x == y) / len(a)
