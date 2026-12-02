"""
Formulaires dynamiques par guichet (section 13.1 / 18 du cahier des charges).

Un guichet stocke sa definition de formulaire en JSON (`Guichet.application_form_schema`,
cles camelCase jamais reecrites) ; l'admin peut la modifier sans deploiement.
Port fidele de `src/modules/forms/dynamic-form.ts` : memes types de champs,
memes messages, memes conversions (semantique JavaScript reproduite pour
`Number()`, `Boolean()` et `new Date()`).
"""
import math
import re
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime

from core.errors import ValidationError

FIELD_TYPES = ("text", "textarea", "number", "date", "select", "multiselect", "checkbox", "file")

# Profils de candidat : un champ portant `profiles` n'est montre (et exige) que pour ces profils ;
# sans `profiles`, il s'applique a tous. L'etudiant et le chercheur ne fournissent pas les memes informations.
APPLICANT_PROFILES = ("STUDENT", "RESEARCHER")
RESEARCHER_GRADES = ["Assistant", "Chef de travaux", "Professeur", "Chercheur", "Chercheur indépendant", "Autre"]
RESEARCHER_DEGREES = ["Master", "DEA", "Doctorat", "Post-doctorat", "Autre"]

# Schema applique quand un guichet n'a pas defini `application_form_schema` (cf. submit_application).
DEFAULT_APPLICATION_FORM_SCHEMA: list[dict] = [
    # --- Etudiant : inscription universitaire ---
    {"name": "university", "label": "Université", "type": "text", "required": True, "maxLength": 200, "profiles": ["STUDENT"]},
    {"name": "faculty", "label": "Faculté", "type": "text", "required": True, "maxLength": 150, "profiles": ["STUDENT"]},
    {"name": "program", "label": "Filière", "type": "text", "required": True, "maxLength": 150, "profiles": ["STUDENT"]},
    {
        "name": "level",
        "label": "Niveau",
        "type": "select",
        "required": True,
        "options": ["LICENCE", "MASTER", "DOCTORAT"],
        "profiles": ["STUDENT"],
    },
    # --- Chercheur : affiliation et parcours scientifique ---
    {
        "name": "institution",
        "label": "Institution de rattachement",
        "type": "text",
        "required": True,
        "maxLength": 200,
        "profiles": ["RESEARCHER"],
    },
    {
        "name": "grade",
        "label": "Grade ou fonction",
        "type": "select",
        "required": True,
        "options": RESEARCHER_GRADES,
        "profiles": ["RESEARCHER"],
    },
    {
        "name": "highest_degree",
        "label": "Diplôme le plus élevé",
        "type": "select",
        "required": True,
        "options": RESEARCHER_DEGREES,
        "profiles": ["RESEARCHER"],
    },
    {
        "name": "research_domains",
        "label": "Domaines de recherche",
        "type": "textarea",
        "required": True,
        "maxLength": 500,
        "profiles": ["RESEARCHER"],
    },
    {"name": "orcid", "label": "Identifiant ORCID (facultatif)", "type": "text", "required": False, "maxLength": 19, "profiles": ["RESEARCHER"]},
    # --- Commun ---
    {"name": "skills", "label": "Compétences (séparées par des virgules)", "type": "textarea", "required": False, "maxLength": 1000},
    {"name": "experience", "label": "Expérience pertinente", "type": "textarea", "required": False, "maxLength": 2000},
    {"name": "cv", "label": "CV (PDF)", "type": "file", "required": True},
    {"name": "memoire", "label": "Mémoire, article ou note de synthèse (PDF)", "type": "file", "required": False},
]


def fields_for_profile(schema: list[dict], profile: str | None) -> list[dict]:
    """Champs applicables au profil du candidat (tous si `profile` est nul)."""
    if not profile:
        return list(schema)
    return [f for f in schema if not f.get("profiles") or profile in f["profiles"]]


_DOCUMENT_REF_RE = re.compile(r"^[0-9a-f-]{36}$", re.IGNORECASE)
_NAN = float("nan")


def _js_length(value: str) -> int:
    """`String.prototype.length` compte des unites UTF-16, pas des points de code."""
    return len(value.encode("utf-16-le")) // 2


def _js_truthy(value) -> bool:
    if value is None or value is False:
        return False
    if isinstance(value, bool):
        return True
    if isinstance(value, int | float):
        return not (value == 0 or (isinstance(value, float) and math.isnan(value)))
    if isinstance(value, str):
        return value != ""
    return True  # objets et tableaux, meme vides, sont "truthy" en JavaScript


def _js_string(value) -> str:
    """`String(value)` pour une valeur JSON (seul le cas des tableaux est utile ici)."""
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int | float):
        num = _json_number(float(value))
        return str(num)
    if isinstance(value, list):
        return ",".join("" if v is None else _js_string(v) for v in value)
    if isinstance(value, dict):
        return "[object Object]"
    return str(value)


def _js_number(value) -> float:
    """Reproduit `Number(value)` pour les valeurs issues d'un JSON."""
    if value is None:
        return 0.0
    if isinstance(value, bool):
        return 1.0 if value else 0.0
    if isinstance(value, int | float):
        return float(value)
    if isinstance(value, list):
        return _js_number(_js_string(value))  # Number([]) === 0, Number(["7"]) === 7, Number([1, 2]) est NaN
    if isinstance(value, dict):
        return _NAN
    text = value.strip()
    if text == "":
        return 0.0
    lowered = text.lower()
    for prefix, base in (("0x", 16), ("0o", 8), ("0b", 2)):
        if lowered.startswith(prefix):
            try:
                return float(int(text[2:], base))
            except ValueError:
                return _NAN
    if text in ("Infinity", "+Infinity"):
        return math.inf
    if text == "-Infinity":
        return -math.inf
    if not re.fullmatch(r"[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?", text):
        return _NAN
    return float(text)


def _json_number(num: float):
    """Un nombre JavaScript entier se serialise sans partie decimale (`12`, pas `12.0`)."""
    if math.isinf(num):
        return None  # JSON.stringify(Infinity) === "null"
    return int(num) if num.is_integer() else num


def _js_date(value) -> datetime | None:
    """Reproduit `new Date(value)` pour un nombre (epoch ms) ou une chaine ISO/RFC 2822."""
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, int | float):
        try:
            return datetime.fromtimestamp(value / 1000, tz=UTC)
        except (OverflowError, OSError, ValueError):
            return None
    if not isinstance(value, str):
        return None
    text = value.strip()
    try:
        parsed = datetime.fromisoformat(text.replace("Z", "+00:00") if text.endswith("Z") else text)
    except ValueError:
        try:
            parsed = parsedate_to_datetime(text)
        except (TypeError, ValueError, IndexError):
            return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return parsed.astimezone(UTC)


def _iso_string(value: datetime) -> str:
    """`Date.prototype.toISOString()` : millisecondes et suffixe Z."""
    return value.strftime("%Y-%m-%dT%H:%M:%S.") + f"{value.microsecond // 1000:03d}Z"


def validate_dynamic_form_data(schema: list[dict], data, profile: str | None = None) -> dict:
    """
    GEN-02 : validation stricte cote serveur des reponses d'un formulaire
    dynamique contre le schema declare du guichet. Retourne les donnees
    nettoyees (typees/trimees), jamais les donnees brutes.

    Leve ValidationError (« Le formulaire contient des erreurs. ») avec le
    detail par champ si un champ requis manque ou si une valeur ne respecte
    pas le type/les options declares. Avec `profile`, seuls les champs de ce
    profil de candidat sont valides (et conserves).
    """
    if not isinstance(data, dict):
        data = {}
    schema = fields_for_profile(schema, profile)
    cleaned: dict = {}
    errors: dict[str, str] = {}

    for field in schema:
        name = field.get("name")
        raw = data.get(name)
        is_empty = raw is None or raw == ""

        if field.get("required") and is_empty:
            errors[name] = "Champ obligatoire."
            continue
        if is_empty:
            continue

        field_type = field.get("type")
        options = field.get("options") or []

        if field_type in ("text", "textarea"):
            if not isinstance(raw, str):
                errors[name] = "Valeur texte attendue."
                continue
            max_length = field.get("maxLength")
            if max_length and _js_length(raw) > max_length:
                errors[name] = f"Maximum {max_length} caracteres."
                continue
            cleaned[name] = raw.strip()
        elif field_type == "number":
            num = _js_number(raw)
            if math.isnan(num):
                errors[name] = "Valeur numerique attendue."
                continue
            cleaned[name] = _json_number(num)
        elif field_type == "date":
            date = _js_date(raw)
            if date is None:
                errors[name] = "Date invalide."
                continue
            cleaned[name] = _iso_string(date)
        elif field_type == "select":
            if not isinstance(raw, str) or raw not in options:
                errors[name] = "Valeur non autorisee."
                continue
            cleaned[name] = raw
        elif field_type == "multiselect":
            if not isinstance(raw, list) or not all(isinstance(v, str) and v in options for v in raw):
                errors[name] = "Valeurs non autorisees."
                continue
            cleaned[name] = raw
        elif field_type == "checkbox":
            cleaned[name] = _js_truthy(raw)
        elif field_type == "file":
            # Les fichiers sont uploades separement (POST /api/v1/documents) puis references
            # ici par documentId (UUID) - jamais de contenu binaire dans le JSON du formulaire.
            if not isinstance(raw, str) or not _DOCUMENT_REF_RE.match(raw):
                errors[name] = "Reference de document invalide."
                continue
            cleaned[name] = raw

    if errors:
        raise ValidationError("Le formulaire contient des erreurs.", errors)
    return cleaned
