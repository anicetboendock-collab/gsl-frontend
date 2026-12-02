"""
Parametres configurables (section 12), modifiables par l'administrateur sans
redeploiement ; chaque modification est tracee au journal d'audit.

Seules les valeurs modifiees sont en base (`KyuParameter`) ; les autres prennent
la valeur proposee par la specification. Les durees « A definir » valent `None`
et desactivent la purge correspondante tant qu'elles ne sont pas fixees.

Les cles `GESTES_VIDEO`, `TYPES_PIECE`, `NIVEAUX_TERMINAUX`, `SEUIL_SIMILARITE_IMAGE`,
`VALIDITE_DEFI_VIDEO` et `DELAI_RECOURS` completent la section 12 (listes dites
« parametrables » dans le corps de la specification, et recours ajoute).
"""

import json
import re
from dataclasses import dataclass, field

from django.db import transaction

from core.audit import write_audit_log
from core.errors import NotFoundError, ValidationError
from core.ratelimit import get_redis

_CACHE_KEY = "kyu:params:v1"
_CACHE_TTL = 60


@dataclass(frozen=True)
class Param:
    default: object
    unit: str
    label: str
    used_by: str
    kind: str = "int"  # int | list
    minimum: int | None = 0
    maximum: int | None = None
    nullable: bool = False
    addition: bool = False  # absent du tableau de la section 12
    notes: str = ""
    extra: dict = field(default_factory=dict)


DEFAULT_GESTURES = [
    {"code": "TURN_HEAD_LEFT", "label": "Tournez la tête à gauche"},
    {"code": "TURN_HEAD_RIGHT", "label": "Tournez la tête à droite"},
    {"code": "BLINK_TWICE", "label": "Clignez des yeux deux fois"},
    {"code": "RAISE_HAND", "label": "Levez la main"},
]

# Formats de numero indicatifs, a confirmer aupres des autorites emettrices (CENI, DGM, ONIP).
DEFAULT_ID_TYPES = [
    {"code": "VOTER_CARD", "label": "Carte d'électeur", "number_pattern": "^[0-9A-Z]{6,20}$", "expiry_required": False},
    {"code": "PASSPORT", "label": "Passeport", "number_pattern": "^[A-Z0-9]{6,12}$", "expiry_required": True},
    {"code": "NATIONAL_ID", "label": "Carte nationale d'identité", "number_pattern": "^[0-9A-Z]{6,20}$", "expiry_required": True},
]

# Point ouvert §14 : annees terminales par cycle et nombre de releves exiges, A VALIDER.
# `transcripts` = nombre d'annees anterieures du cycle ; `null` = niveau non selectionnable
# tant que l'administrateur ne l'a pas configure.
DEFAULT_TERMINAL_LEVELS = [
    {"code": "L3", "label": "Licence 3 (LMD)", "cycle": "Licence (LMD)", "transcripts": 2, "study_level": "LICENCE"},
    {"code": "G3", "label": "Graduat 3 (ancien système)", "cycle": "Graduat", "transcripts": 2, "study_level": "LICENCE"},
    {"code": "L2", "label": "Licence 2 (ancien système)", "cycle": "Licence (ancien système)", "transcripts": 1, "study_level": "LICENCE"},
    {"code": "M2", "label": "Master 2 (LMD)", "cycle": "Master (LMD)", "transcripts": 1, "study_level": "MASTER"},
    {"code": "AUTRE", "label": "Autre année terminale", "cycle": "Autre", "transcripts": None, "study_level": "LICENCE"},
]

PARAMETERS: dict[str, Param] = {
    "SLA_DECISION": Param(72, "heures", "Délai maximal de décision", "KYU-SLA-01 à 03", minimum=1),
    "SEUIL_ESCALADE": Param(48, "heures", "Seuil d'escalade au superviseur", "KYU-SLA-02", minimum=1),
    "DUREE_VERROU": Param(30, "minutes", "Durée du verrou d'un dossier ouvert", "KYU-REV-02", minimum=5, maximum=480),
    "DELAI_COMPLEMENT": Param(7, "jours", "Délai de réponse à une demande de complément", "KYU-REV-08", minimum=1),
    "MAX_COMPLEMENTS": Param(2, "demandes", "Nombre maximal de demandes de complément par dossier", "KYU-REV-08", minimum=0, maximum=10),
    "DELAI_RESOUMISSION": Param(30, "jours", "Délai avant une nouvelle soumission après un rejet", "KYU-NOT-03"),
    "VALIDITE_LIEN": Param(24, "heures", "Validité du lien de confirmation de l'e-mail", "KYU-INS-02, section 10", minimum=1),
    "DUREE_BROUILLON": Param(30, "jours", "Durée de vie d'un brouillon non soumis", "KYU-INS-12", minimum=1),
    "AGE_MIN": Param(18, "ans", "Âge minimal à la date de soumission", "AUTO-02", minimum=0, maximum=99),
    "MARGE_EXPIRATION": Param(30, "jours", "Marge de validité restante de la pièce d'identité", "AUTO-03"),
    "RESOLUTION_MIN_PIECE": Param(1600, "pixels (grand côté)", "Résolution minimale des pièces photographiées", "KYU-CAP-04", minimum=200),
    "DUREE_VIDEO": Param(5, "secondes", "Durée de la vidéo de présence", "KYU-VID-02", minimum=2, maximum=30),
    "TAILLE_MAX_FICHIER": Param(
        3 * 1024 * 1024, "octets", "Taille maximale d'un fichier", "Section 6", minimum=100_000, maximum=20 * 1024 * 1024
    ),
    "SEUIL_COMPTES_APPAREIL": Param(2, "dossiers", "Dossiers tolérés par appareil ou adresse IP", "AUTO-06", minimum=1),
    "FENETRE_DETECTION": Param(30, "jours", "Fenêtre de détection multi-comptes", "AUTO-06", minimum=1),
    "SEUIL_INSCRIPTIONS": Param(3, "inscriptions par heure", "Inscriptions étudiantes par IP et par appareil", "KYU-SEC-04", minimum=1),
    "CONSERVATION_VIDEO": Param(
        183,
        "jours",
        "Conservation de la vidéo après décision définitive",
        "Section 11",
        nullable=True,
        notes="6 mois ≈ 183 jours ; à valider juridiquement (KYU-CON-02).",
    ),
    "CONSERVATION_LEGALE": Param(
        None,
        "jours",
        "Conservation des pièces d'un dossier validé après la fin de participation",
        "Section 11",
        nullable=True,
        notes="« À définir » : aucune purge tant que la valeur est vide (KYU-CON-02).",
    ),
    "CONSERVATION_REJET": Param(
        183,
        "jours",
        "Conservation d'un dossier rejeté sans fraude",
        "Section 11",
        nullable=True,
        notes="6 mois ≈ 183 jours ; s'applique aussi aux dossiers clos sans réponse ; à valider juridiquement.",
    ),
    "CONSERVATION_FRAUDE": Param(
        None,
        "jours",
        "Conservation d'un dossier rejeté pour fraude",
        "Section 11",
        nullable=True,
        notes="« À définir » : conservation intégrale tant que la valeur est vide.",
    ),
    # --- Complements a la section 12 ---
    "DELAI_RECOURS": Param(
        30,
        "jours",
        "Délai de dépôt d'un recours après un rejet",
        "Recours (ajout)",
        addition=True,
        minimum=1,
    ),
    "VALIDITE_DEFI_VIDEO": Param(10, "minutes", "Validité du geste tiré au sort", "KYU-VID-01/06", addition=True, minimum=1, maximum=60),
    "SEUIL_SIMILARITE_IMAGE": Param(
        4,
        "bits (distance de Hamming sur 64)",
        "Distance maximale entre empreintes perceptuelles",
        "AUTO-08",
        addition=True,
        minimum=0,
        maximum=20,
    ),
    "GESTES_VIDEO": Param(DEFAULT_GESTURES, "liste", "Gestes tirés au sort", "KYU-VID-01", kind="list", addition=True),
    "TYPES_PIECE": Param(DEFAULT_ID_TYPES, "liste", "Types de pièce d'identité acceptés", "Section 5", kind="list", addition=True),
    "NIVEAUX_TERMINAUX": Param(
        DEFAULT_TERMINAL_LEVELS,
        "liste",
        "Années terminales par cycle et relevés exigés",
        "Section 5, AUTO-10",
        kind="list",
        addition=True,
        notes="Point ouvert §14 : liste à valider.",
    ),
}


def _overrides() -> dict:
    client = get_redis()
    cached = client.get(_CACHE_KEY)
    if cached is not None:
        return json.loads(cached)
    from kyu.models import KyuParameter

    values = {p.key: p.value for p in KyuParameter.objects.all()}
    client.set(_CACHE_KEY, json.dumps(values), ex=_CACHE_TTL)
    return values


def get_param(key: str):
    if key not in PARAMETERS:
        raise KeyError(key)
    overrides = _overrides()
    return overrides[key] if key in overrides else PARAMETERS[key].default


def all_params() -> dict:
    overrides = _overrides()
    return {key: (overrides[key] if key in overrides else p.default) for key, p in PARAMETERS.items()}


def describe_params() -> list[dict]:
    values = all_params()
    return [
        {
            "key": key,
            "value": values[key],
            "default": p.default,
            "unit": p.unit,
            "label": p.label,
            "used_by": p.used_by,
            "kind": p.kind,
            "nullable": p.nullable,
            "minimum": p.minimum,
            "maximum": p.maximum,
            "addition": p.addition,
            "notes": p.notes,
        }
        for key, p in PARAMETERS.items()
    ]


def _validate_list(key: str, value) -> list:
    if not isinstance(value, list) or not value or len(value) > 50:
        raise ValidationError(f"{key} : liste non vide attendue (50 éléments au plus).")
    codes = set()
    for item in value:
        if not isinstance(item, dict) or not re.fullmatch(r"[A-Z0-9_]{1,32}", str(item.get("code", ""))):
            raise ValidationError(f"{key} : chaque élément doit porter un `code` (majuscules, chiffres, _).")
        if not isinstance(item.get("label"), str) or not 2 <= len(item["label"]) <= 120:
            raise ValidationError(f"{key} : chaque élément doit porter un `label` de 2 à 120 caractères.")
        if item["code"] in codes:
            raise ValidationError(f"{key} : code en double ({item['code']}).")
        codes.add(item["code"])
        if key == "TYPES_PIECE":
            try:
                re.compile(item.get("number_pattern") or "")
            except re.error as exc:
                raise ValidationError(f"TYPES_PIECE : motif invalide pour {item['code']}.") from exc
            if not isinstance(item.get("expiry_required"), bool):
                raise ValidationError("TYPES_PIECE : `expiry_required` (booléen) obligatoire.")
        if key == "NIVEAUX_TERMINAUX":
            n = item.get("transcripts")
            if n is not None and (isinstance(n, bool) or not isinstance(n, int) or not 0 <= n <= 10):
                raise ValidationError("NIVEAUX_TERMINAUX : `transcripts` entre 0 et 10, ou null (non sélectionnable).")
            if item.get("study_level") not in ("LICENCE", "MASTER", "DOCTORAT"):
                raise ValidationError("NIVEAUX_TERMINAUX : `study_level` parmi LICENCE, MASTER, DOCTORAT.")
    return value


def validate_value(key: str, value):
    param = PARAMETERS[key]
    if value is None:
        if not param.nullable:
            raise ValidationError(f"{key} ne peut pas être vide.")
        return None
    if param.kind == "list":
        return _validate_list(key, value)
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValidationError(f"{key} : nombre entier attendu.")
    if param.minimum is not None and value < param.minimum:
        raise ValidationError(f"{key} : valeur minimale {param.minimum}.")
    if param.maximum is not None and value > param.maximum:
        raise ValidationError(f"{key} : valeur maximale {param.maximum}.")
    return value


def set_param(key: str, value, actor_id) -> dict:
    """Modification tracee (section 12) ; effet immediat (cache invalide)."""
    from kyu.models import KyuParameter

    if key not in PARAMETERS:
        raise NotFoundError("Paramètre inconnu.")
    value = validate_value(key, value)
    before = get_param(key)
    with transaction.atomic():
        KyuParameter.objects.update_or_create(key=key, defaults={"value": value, "updated_by_id": actor_id})
        write_audit_log(
            user_id=actor_id,
            action="kyu.parameter_changed",
            resource_type="KyuParameter",
            resource_id=None,
            before={"key": key, "value": before},
            after={"key": key, "value": value},
        )
        transaction.on_commit(lambda: get_redis().delete(_CACHE_KEY))
    get_redis().delete(_CACHE_KEY)
    return next(p for p in describe_params() if p["key"] == key)


# --- Acces types -------------------------------------------------------------------


def id_types() -> list[dict]:
    return get_param("TYPES_PIECE")


def id_type(code: str) -> dict | None:
    return next((t for t in id_types() if t["code"] == code), None)


def terminal_levels(selectable_only: bool = False) -> list[dict]:
    levels = get_param("NIVEAUX_TERMINAUX")
    return [lv for lv in levels if lv.get("transcripts") is not None] if selectable_only else levels


def terminal_level(code: str) -> dict | None:
    return next((lv for lv in terminal_levels(True) if lv["code"] == code), None)


def gestures() -> list[dict]:
    return get_param("GESTES_VIDEO")
