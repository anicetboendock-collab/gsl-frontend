"""Regles de format du dictionnaire des donnees (section 5) et listes locales (INS-03, nationalites)."""

import json
import re
from datetime import date
from functools import lru_cache
from pathlib import Path

from core.text import normalize_text

DATA_DIR = Path(__file__).resolve().parent / "data"
E164_RE = re.compile(r"^\+[1-9][0-9]{7,14}$")
ACADEMIC_YEAR_RE = re.compile(r"^(\d{4})-(\d{4})$")
NAME_EXTRA_CHARS = set(" -'’")


def is_valid_name(value: str, min_len: int, max_len: int) -> bool:
    """Lettres (accents compris), espaces, tirets, apostrophes ; au moins deux lettres."""
    value = (value or "").strip()
    if not min_len <= len(value) <= max_len:
        return False
    if not all(ch.isalpha() or ch in NAME_EXTRA_CHARS for ch in value):
        return False
    return sum(ch.isalpha() for ch in value) >= 2


def normalize_phone(raw: str | None) -> str | None:
    """E.164, +243 par defaut : « 081 234 5678 » -> « +243812345678 ». None si invalide."""
    if not raw:
        return None
    digits = re.sub(r"[\s\-.()]", "", raw.strip())
    if digits.startswith("00"):
        digits = "+" + digits[2:]
    if not digits.startswith("+"):
        if digits.startswith("243"):
            digits = "+" + digits
        elif digits.startswith("0") and len(digits) == 10:
            digits = "+243" + digits[1:]
        elif len(digits) == 9:
            digits = "+243" + digits
        else:
            return None
    if not E164_RE.match(digits):
        return None
    if digits.startswith("+243") and len(digits) != 13:
        return None
    return digits


@lru_cache(maxsize=1)
def disposable_domains() -> frozenset[str]:
    path = DATA_DIR / "disposable_email_domains.txt"
    with path.open(encoding="utf-8") as handle:
        return frozenset(line.strip().lower() for line in handle if line.strip() and not line.startswith("#"))


def is_disposable_email(email: str) -> bool:
    """Le domaine et chacun de ses domaines parents (sous.mailinator.com -> mailinator.com)."""
    domain = email.rsplit("@", 1)[-1].lower().strip(".")
    parts = domain.split(".")
    blocked = disposable_domains()
    return any(".".join(parts[i:]) in blocked for i in range(len(parts) - 1))


@lru_cache(maxsize=1)
def nationalities() -> list[dict]:
    with (DATA_DIR / "nationalites_iso3166_fr.json").open(encoding="utf-8") as handle:
        return json.load(handle)["pays"]


@lru_cache(maxsize=1)
def nationality_codes() -> frozenset[str]:
    return frozenset(c["code"] for c in nationalities())


def nationality_label(code: str) -> str:
    return next((c["nom"] for c in nationalities() if c["code"] == code), code)


def academic_year_bounds(value: str) -> tuple[int, int] | None:
    match = ACADEMIC_YEAR_RE.match(value or "")
    if not match:
        return None
    start, end = int(match.group(1)), int(match.group(2))
    return (start, end) if end == start + 1 else None


def is_current_academic_year(value: str, today: date) -> bool:
    """
    « Annee en cours » (section 5). Les calendriers universitaires varient d'un
    etablissement a l'autre : une annee AAAA-(AAAA+1) est admise du 1er septembre
    AAAA au 31 decembre AAAA+1 (interpretation documentee, a valider).
    """
    bounds = academic_year_bounds(value)
    if not bounds:
        return False
    return date(bounds[0], 9, 1) <= today <= date(bounds[1], 12, 31)


def age_on(birth: date, on: date) -> int:
    return on.year - birth.year - ((on.month, on.day) < (birth.month, birth.day))


def similarity_key(value: str) -> str:
    """Nom d'etablissement compare sans accents, ponctuation ni mots vides (UNI-07)."""
    text = re.sub(r"[^A-Z0-9 ]", " ", normalize_text(value))
    stop = {"DE", "DU", "DES", "LA", "LE", "LES", "D", "L", "ET", "EN"}
    return " ".join(w for w in text.split() if w not in stop)
