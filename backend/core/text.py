"""Normalisation de texte partagee (KYU-DON-01) : majuscules, sans accents, espaces reduits."""
import re
import unicodedata

_SPACES = re.compile(r"\s+")


def strip_accents(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value)
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def normalize_text(value: str | None) -> str:
    """« Kabasélé-Tshi  Mbuyi » -> « KABASELE-TSHI MBUYI » ; apostrophes typographiques unifiees."""
    if not value:
        return ""
    text = strip_accents(value).replace("’", "'").replace("‘", "'")
    return _SPACES.sub(" ", text).strip().upper()


def normalize_identifier(value: str | None) -> str:
    """Numero de piece, matricule : majuscules, sans accents, sans espaces ni separateurs."""
    if not value:
        return ""
    return re.sub(r"[\s\-./]", "", strip_accents(value)).upper()
