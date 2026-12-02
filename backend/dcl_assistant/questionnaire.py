"""
Le questionnaire en 8 étapes (section 2) : questions, champs de réponse, validation stricte, contrôles
automatiques, progression et pré-remplissage par métier.

Les textes (question, réponse attendue, aide et exemple, contrôles, « Alimente ») sont dans `locales` sous les
clés `q.<question>.label|answer|help` et `step<n>.*` ; ce module ne porte que la structure. Le front rend la
définition servie par l'API, une question à la fois, sans dupliquer les textes.

Clés des réponses (`answers`, jamais converties en camelCase) : celles des champs ci-dessous. Les questions 2 à 4
de l'étape 4 (coût de revient, prix, ventes) et la question « Que ferez-vous si cela arrive ? » de l'étape 8
modifient des parties de `produits` et `risques`.
"""

from __future__ import annotations

import calendar
import datetime as dt
import math
from dataclasses import dataclass, field

from core.errors import ValidationError
from dcl_assistant import formulas
from dcl_assistant.locales import t

STEPS = 8
FINAL_STEP = 9  # relecture, engagements et dépôt
AUTRE_METIER = "AUTRE"
MAX_NUMBER = 1e12

CLIENT_TYPES = ("PARTICULIERS", "ECOLES", "COMMERCANTS", "ENTREPRISES", "ADMINISTRATIONS", "GRANDES_ENTREPRISES")
WORK_PLACES = ("CHEZ_MOI", "LOCAL_LOUE", "MARCHE", "SITE_CLIENT", "AUTRE")
RISK_TYPES = ("PANNE", "CLIENTS", "PRIX", "MALADIE", "VOL", "AUTRE")
MILESTONES = ("M3", "M6", "M12", "M18", "M24")
MILESTONE_MONTHS = {"M3": 3, "M6": 6, "M12": 12, "M18": 18, "M24": 24}
LEGAL_FORM_UNKNOWN = "JE_NE_SAIS_PAS"
ENGAGEMENTS = ("sincerite", "nompropre", "etude", "redevabilite")
CURRENCIES = ("USD", "CDF")


@dataclass(frozen=True)
class Field:
    key: str
    kind: str
    label: str | None = None  # clé de texte du libellé du champ (sinon : libellé de la question)
    max_length: int | None = None
    options: tuple[str, ...] = ()
    option_group: str | None = None
    show_if: tuple[str, object] | None = None
    rewordable: bool = False
    part: str | None = None  # partie de `produits` / `risques` éditée par la question


@dataclass(frozen=True)
class Question:
    id: str
    step: int
    fields: tuple[Field, ...]
    per_item: str | None = None  # « produits » ou « risques » : question posée pour chaque élément
    required: bool = False
    extra: dict = field(default_factory=dict)


def _q(id_, step, *fields, per_item=None, required=False, **extra) -> Question:
    return Question(id_, step, tuple(fields), per_item, required, extra)


QUESTIONS: tuple[Question, ...] = (
    # Étape 1 — Moi et mon projet
    _q("nom_projet", 1, Field("nom_projet", "text", max_length=120), added=True),
    _q("metier_actuel", 1, Field("metier_actuel", "text", max_length=200, rewordable=True)),
    _q(
        "metier_code",
        1,
        Field("metier_code", "metier"),
        Field("metier_autre_libelle", "text", label="f.metier_autre_libelle.label", max_length=120, show_if=("metier_code", AUTRE_METIER)),
    ),
    _q("phrase_projet", 1, Field("phrase_projet", "text", max_length=200, rewordable=True), required=True),
    _q(
        "activite_existante",
        1,
        Field("activite_existante", "bool"),
        Field("activite_depuis", "text", label="f.activite_depuis.label", max_length=100, show_if=("activite_existante", True)),
        Field("ventes_actuelles_mois", "number", label="f.ventes_actuelles_mois.label", show_if=("activite_existante", True)),
    ),
    _q("apprentissages", 1, Field("apprentissages", "textarea", max_length=1500, rewordable=True)),
    _q("motivation", 1, Field("motivation", "textarea", max_length=1500, rewordable=True)),
    # Étape 2 — Mes clients et mon marché
    _q("types_clients", 2, Field("types_clients", "multi", options=CLIENT_TYPES, option_group="client"), required=True),
    _q(
        "lieu_clients",
        2,
        Field("lieu_commune", "text", label="f.lieu_commune.label", max_length=150),
        Field("lieu_ville", "text", label="f.lieu_ville.label", max_length=100),
        required=True,
    ),
    _q("clients_par_mois", 2, Field("clients_par_mois", "integer")),
    _q(
        "promesses",
        2,
        Field("promesses", "bool"),
        Field("promesses_detail", "textarea", max_length=1000, show_if=("promesses", True), rewordable=True),
        attachment="COMMANDE",
    ),
    _q(
        "grande_entreprise",
        2,
        Field("grande_entreprise", "bool"),
        Field("grande_entreprise_detail", "textarea", max_length=1000, show_if=("grande_entreprise", True), rewordable=True),
    ),
    _q("pole_zone", 2, Field("pole_zone", "pole", max_length=200)),
    # Étape 3 — Mes concurrents et ma différence
    _q("concurrents", 3, Field("concurrents", "textarea", max_length=1000, rewordable=True)),
    _q(
        "prix_concurrents",
        3,
        Field("prix_concurrents_texte", "text", max_length=300),
        Field("prix_concurrents", "number", label="f.prix_concurrents.label"),
    ),
    _q("pourquoi_chez_vous", 3, Field("pourquoi_chez_vous", "textarea", max_length=1000, rewordable=True), required=True),
    # Étape 4 — Ce que je vends et mes prix
    _q("devise", 4, Field("devise", "choice", options=CURRENCIES), added=True),
    _q("produits", 4, Field("produits", "products", part="nom"), required=True),
    _q("cout_revient", 4, Field("produits", "products", part="couts"), per_item="produits"),
    _q("prix_vente", 4, Field("produits", "products", part="prix_vente"), per_item="produits", required=True),
    _q("ventes_mois", 4, Field("produits", "products", part="ventes"), per_item="produits", required=True),
    # Étape 5 — Ce dont j'ai besoin pour démarrer
    _q("materiel", 5, Field("materiel", "lines_owned"), attachment="DEVIS"),
    _q("stock", 5, Field("stock", "lines")),
    _q("frais", 5, Field("frais", "lines")),
    _q("fonds_roulement", 5, Field("fonds_roulement", "number")),
    _q(
        "apport",
        5,
        Field("apport_montant", "number", label="f.apport_montant.label"),
        Field("apport_detail", "text", label="f.apport_detail.label", max_length=300),
    ),
    # Étape 6 — Mes charges et mes ventes chaque mois
    _q("charges", 6, Field("charges", "lines")),
    _q("remuneration_porteur", 6, Field("remuneration_porteur", "number")),
    _q(
        "saisonnalite",
        6,
        Field("saison_varie", "bool"),
        Field("saison_detail", "text", max_length=500, show_if=("saison_varie", True), rewordable=True),
        Field("saison_coefficients", "coefficients", label="f.saison_coefficients.label", show_if=("saison_varie", True)),
    ),
    # Étape 7 — Mon organisation et mon équipe
    _q(
        "lieu_travail",
        7,
        Field("lieu_travail", "choice", options=WORK_PLACES, option_group="lieu"),
        Field("lieu_travail_detail", "text", max_length=300, rewordable=True),
    ),
    _q(
        "emplois",
        7,
        Field("emplois_total", "integer", label="f.emplois_total.label"),
        Field("emplois_temps_plein", "integer", label="f.emplois_temps_plein.label"),
        Field("emplois_temps_partiel", "integer", label="f.emplois_temps_partiel.label"),
        Field("emplois_apprentis", "integer", label="f.emplois_apprentis.label"),
        Field("emplois_femmes", "integer", label="f.emplois_femmes.label"),
        Field("emplois_jeunes", "integer", label="f.emplois_jeunes.label"),
        Field("equipe_detail", "textarea", max_length=1000, rewordable=True),
        required=True,
    ),
    _q("forme_juridique", 7, Field("forme_juridique", "legal_form", max_length=200)),
    _q("fournisseurs", 7, Field("fournisseurs", "textarea", max_length=1000, rewordable=True)),
    # Étape 8 — Mes risques et mon calendrier
    _q("risques", 8, Field("risques", "risks", part="risque"), required=True),
    _q("solutions", 8, Field("risques", "risks", part="solution"), per_item="risques", required=True),
    _q("jalons", 8, Field("date_demarrage", "date", label="f.date_demarrage.label"), Field("jalons", "milestones")),
)

QUESTION_BY_ID = {q.id: q for q in QUESTIONS}
FIELDS: dict[str, Field] = {}
for _question in QUESTIONS:
    for _field in _question.fields:
        FIELDS.setdefault(_field.key, _field)
REWORDABLE_FIELDS = tuple(f.key for f in FIELDS.values() if f.rewordable)


# --- Validation stricte -----------------------------------------------------------------------------


def _err(key: str, message: str) -> ValidationError:
    return ValidationError(f"Réponse « {key} » invalide : {message}")


def _number(key: str, value, *, integer=False):
    if value is None or value == "":
        return None
    if isinstance(value, bool):
        raise _err(key, "nombre attendu.")
    x = formulas.num(value)
    if x is None:
        raise _err(key, "nombre attendu.")
    if x < 0 or x > MAX_NUMBER:
        raise _err(key, "nombre positif attendu.")
    if integer:
        if not float(x).is_integer():
            raise _err(key, "nombre entier attendu.")
        return int(x)
    return round(x, 2)


def _text(key: str, value, max_length: int | None):
    if value is None:
        return None
    if not isinstance(value, str):
        raise _err(key, "texte attendu.")
    text = value.replace("\r\n", "\n").strip()
    if max_length and len(text) > max_length:
        raise _err(key, f"{max_length} caractères au plus.")
    return text or None


def _date(key: str, value):
    if value in (None, ""):
        return None
    if not isinstance(value, str):
        raise _err(key, "date attendue (AAAA-MM-JJ).")
    try:
        return dt.date.fromisoformat(value).isoformat()
    except ValueError as exc:
        raise _err(key, "date attendue (AAAA-MM-JJ).") from exc


def _lines(key: str, value, *, owned=False, limit=40):
    if value in (None, ""):
        return []
    if not isinstance(value, list) or len(value) > limit:
        raise _err(key, f"liste de {limit} lignes au plus.")
    out = []
    for line in value:
        if not isinstance(line, dict):
            raise _err(key, "ligne invalide.")
        unknown = set(line) - {"libelle", "montant", "deja"}
        if unknown:
            raise _err(key, "champ de ligne inconnu.")
        clean = {"libelle": _text(key, line.get("libelle"), 150) or "", "montant": _number(key, line.get("montant"))}
        if owned:
            clean["deja"] = bool(line.get("deja"))
        out.append(clean)
    return out


def _products(key: str, value):
    if value in (None, ""):
        return []
    if not isinstance(value, list) or len(value) > formulas.MAX_PRODUCTS:
        raise _err(key, f"{formulas.MAX_PRODUCTS} produits au plus.")
    allowed = {"nom", "unite", "couts", "prix_vente", "ventes_debut", "ventes_6_mois", "prix_concurrents"}
    out = []
    for p in value:
        if not isinstance(p, dict) or set(p) - allowed:
            raise _err(key, "produit invalide.")
        out.append(
            {
                "nom": _text(key, p.get("nom"), 120) or "",
                "unite": _text(key, p.get("unite"), 60) or "",
                "couts": _lines(key, p.get("couts"), limit=20),
                "prix_vente": _number(key, p.get("prix_vente")),
                "ventes_debut": _number(key, p.get("ventes_debut")),
                "ventes_6_mois": _number(key, p.get("ventes_6_mois")),
                "prix_concurrents": _number(key, p.get("prix_concurrents")),
            }
        )
    return out


def _risks(key: str, value):
    if value in (None, ""):
        return []
    if not isinstance(value, list) or len(value) > 10:
        raise _err(key, "10 risques au plus.")
    out = []
    for r in value:
        if not isinstance(r, dict) or set(r) - {"type", "libelle", "solution"}:
            raise _err(key, "risque invalide.")
        kind = r.get("type") or "AUTRE"
        if kind not in RISK_TYPES:
            raise _err(key, "type de risque inconnu.")
        out.append({"type": kind, "libelle": _text(key, r.get("libelle"), 150) or "", "solution": _text(key, r.get("solution"), 500) or ""})
    return out


def _coefficients(key: str, value):
    if value in (None, ""):
        return {}
    if not isinstance(value, dict) or set(value) - {str(m) for m in range(1, 13)}:
        raise _err(key, "coefficients des mois 1 à 12 attendus.")
    out = {}
    for month, raw in value.items():
        number = _number(key, raw)
        if number is not None and number > 1000:
            raise _err(key, "1000 % au plus.")
        if number is not None:
            out[month] = number
    return out


def _milestones(key: str, value):
    if value in (None, ""):
        return {}
    if not isinstance(value, dict) or set(value) - set(MILESTONES):
        raise _err(key, "jalons M3, M6, M12, M18 et M24 attendus.")
    return {m: _date(key, v) for m, v in value.items() if v not in (None, "")}


def clean_value(key: str, value, *, metier_codes: set[str], parameters: dict):
    f = FIELDS.get(key)
    if f is None:
        raise ValidationError(f"Réponse inconnue : « {key} ».")
    kind = f.kind
    if kind in ("text", "textarea"):
        return _text(key, value, f.max_length)
    if kind == "number":
        return _number(key, value)
    if kind == "integer":
        return _number(key, value, integer=True)
    if kind == "bool":
        if value in (None, ""):
            return None
        if not isinstance(value, bool):
            raise _err(key, "oui ou non attendu.")
        return value
    if kind == "choice":
        if value in (None, ""):
            return None
        if value not in f.options:
            raise _err(key, "choix hors liste.")
        return value
    if kind == "multi":
        if value in (None, ""):
            return []
        if not isinstance(value, list) or any(v not in f.options for v in value):
            raise _err(key, "choix hors liste.")
        return [o for o in f.options if o in value]
    if kind == "metier":
        if value in (None, ""):
            return None
        if value != AUTRE_METIER and value not in metier_codes:
            raise _err(key, "métier inconnu.")
        return value
    if kind == "pole":
        text = _text(key, value, f.max_length)
        listed = parameters.get("poles_zones") or []
        if text and listed and text not in listed:
            raise _err(key, "choix hors liste.")
        return text
    if kind == "legal_form":
        text = _text(key, value, f.max_length)
        if text and text != LEGAL_FORM_UNKNOWN and text not in (parameters.get("formes_juridiques") or []):
            raise _err(key, "choix hors liste.")
        return text
    if kind == "lines":
        return _lines(key, value)
    if kind == "lines_owned":
        return _lines(key, value, owned=True)
    if kind == "products":
        return _products(key, value)
    if kind == "risks":
        return _risks(key, value)
    if kind == "coefficients":
        return _coefficients(key, value)
    if kind == "milestones":
        return _milestones(key, value)
    if kind == "date":
        return _date(key, value)
    raise ValidationError("Type de réponse inconnu.")  # pragma: no cover


# --- Calculs, contrôles, progression ------------------------------------------------------------------


FORMULA_KEYS = (
    "devise",
    "produits",
    "prix_concurrents",
    "materiel",
    "stock",
    "frais",
    "fonds_roulement",
    "apport_montant",
    "charges",
    "remuneration_porteur",
    "saison_varie",
    "saison_coefficients",
    "date_demarrage",
)


def formula_inputs(answers: dict) -> dict:
    out = {k: answers.get(k) for k in FORMULA_KEYS}
    out["devise"] = answers.get("devise") or "USD"
    return out


def calc_templates(language: str | None = None) -> dict:
    from dcl_assistant.locales import texts

    return {k: v for k, v in texts(language).items() if k.startswith(("calc.", "alert."))}


def _filled(value) -> bool:
    if value is None or value == "" or value == [] or value == {}:
        return False
    return True


def _visible(f: Field, answers: dict) -> bool:
    if not f.show_if:
        return True
    key, expected = f.show_if
    return answers.get(key) == expected


def _product_part_filled(p: dict, part: str) -> bool:
    if part == "nom":
        return bool(p.get("nom"))
    if part == "couts":
        return any(formulas.num(c.get("montant")) is not None for c in p.get("couts") or [])
    if part == "prix_vente":
        return p.get("prix_vente") is not None
    if part == "ventes":
        return p.get("ventes_debut") is not None
    return False


def question_answered(q: Question, answers: dict) -> bool:
    f = q.fields[0]
    if f.kind == "products":
        products = [p for p in answers.get("produits") or [] if p.get("nom")]
        if not products:
            return False
        return all(_product_part_filled(p, f.part or "nom") for p in products)
    if f.kind == "risks":
        risks = [r for r in answers.get("risques") or [] if r.get("libelle") or r.get("type") != "AUTRE"]
        if not risks:
            return False
        return all(r.get("solution") for r in risks) if f.part == "solution" else True
    if q.id == "fonds_roulement":
        # « Calculé, modifiable » : la proposition de l'assistant vaut réponse tant qu'elle n'est pas modifiée.
        return _filled(answers.get("fonds_roulement")) or bool(answers.get("charges"))
    return any(_filled(answers.get(fl.key)) for fl in q.fields if _visible(fl, answers))


def missing(answers: dict, computed: dict, parameters: dict, language: str | None = None) -> list[dict]:
    """Contrôles bloquants (réponses obligatoires) ; la finalisation est refusée tant que la liste n'est pas vide."""
    out: list[dict] = []

    def add(step, question, key, message_key=None, message=None):
        out.append({"step": step, "question": question, "field": key, "message": message or t(message_key, language)})

    phrase = answers.get("phrase_projet")
    if not phrase:
        add(1, "phrase_projet", "phrase_projet", "q.phrase_projet.label")
    if answers.get("activite_existante") is True and answers.get("ventes_actuelles_mois") is None:
        add(1, "activite_existante", "ventes_actuelles_mois", "alert.ventes_actuelles")
    if not answers.get("types_clients"):
        add(2, "types_clients", "types_clients", "q.types_clients.label")
    if not (answers.get("lieu_commune") or answers.get("lieu_ville")):
        add(2, "lieu_clients", "lieu_commune", "q.lieu_clients.label")
    if not answers.get("pourquoi_chez_vous"):
        add(3, "pourquoi_chez_vous", "pourquoi_chez_vous", "q.pourquoi_chez_vous.label")
    products = [p for p in answers.get("produits") or [] if p.get("nom")]
    if not products:
        add(4, "produits", "produits", "q.produits.label")
    for index, p in enumerate(products):
        if p.get("prix_vente") is None:
            add(4, "prix_vente", f"produits.{index}.prix_vente", message=f"{p['nom']} : {t('q.prix_vente.label', language)}")
        if p.get("ventes_debut") is None:
            add(4, "ventes_mois", f"produits.{index}.ventes_debut", message=f"{p['nom']} : {t('q.ventes_mois.label', language)}")
    band = (computed.get("fourchette") or {}).get("statut")
    if parameters.get("fourchette_bloquante") and band in ("EN_DESSOUS", "AU_DESSUS"):
        add(5, "apport", "montant_demande", "amount.below" if band == "EN_DESSOUS" else "amount.above")
    if answers.get("emplois_total") is None:
        add(7, "emplois", "emplois_total", "step7.controls")
    risks = [r for r in answers.get("risques") or [] if (r.get("libelle") or r.get("type") != "AUTRE") and r.get("solution")]
    if len(risks) < 2:
        add(8, "risques", "risques", "step8.controls")
    return out


def warnings(answers: dict, computed: dict, language: str | None = None) -> list[dict]:
    """Alertes non bloquantes : prix, trésorerie, fourchette, pièce jointe proposée, détail des emplois."""
    out: list[dict] = []
    for p in computed.get("produits") or []:
        for alert in p.get("alertes") or []:
            out.append({"step": 4, "question": "prix_vente", "code": alert["code"], "message": alert["text"]})
    for alert in computed.get("alertes") or []:
        out.append({"step": 6, "question": "charges", "code": alert["code"], "message": alert["text"]})
    band = (computed.get("fourchette") or {}).get("statut")
    if band == "EN_DESSOUS":
        out.append({"step": 5, "question": "apport", "code": "MONTANT_EN_DESSOUS", "message": t("amount.below", language)})
    elif band == "AU_DESSUS":
        out.append({"step": 5, "question": "apport", "code": "MONTANT_AU_DESSUS", "message": t("amount.above", language)})
    elif band == "TAUX_MANQUANT":
        out.append({"step": 5, "question": "apport", "code": "TAUX_MANQUANT", "message": t("alert.taux_manquant", language)})
    if answers.get("promesses") is True:
        out.append({"step": 2, "question": "promesses", "code": "PIECE_COMMANDE", "message": t("alert.promesse_piece", language)})
    total_jobs = answers.get("emplois_total")
    if total_jobs is not None:
        parts = [answers.get(k) or 0 for k in ("emplois_temps_plein", "emplois_temps_partiel", "emplois_apprentis")]
        if sum(parts) > total_jobs or (answers.get("emplois_femmes") or 0) > total_jobs or (answers.get("emplois_jeunes") or 0) > total_jobs:
            out.append({"step": 7, "question": "emplois", "code": "EMPLOIS_DETAIL", "message": t("alert.emplois_detail", language)})
    return out


def progress(answers: dict, engagements: dict) -> dict:
    steps = []
    answered_total = 0
    for step in range(1, STEPS + 1):
        questions = [q for q in QUESTIONS if q.step == step]
        done = [q.id for q in questions if question_answered(q, answers)]
        answered_total += len(done)
        steps.append(
            {
                "step": step,
                "answered": len(done),
                "total": len(questions),
                "remaining": [q.id for q in questions if q.id not in done],
            }
        )
    engaged = all(engagements.get(k) for k in ENGAGEMENTS)
    total = len(QUESTIONS) + 1
    percent = math.floor(100 * (answered_total + (1 if engaged else 0)) / total)
    return {"percent": percent, "steps": steps, "engagements_done": engaged}


def proposed_milestones(start: str | None) -> dict:
    """« Dates proposées » : date de démarrage + 3, 6, 12, 18 et 24 mois."""
    if not start:
        return {}
    base = dt.date.fromisoformat(start)
    out = {}
    for code, months in MILESTONE_MONTHS.items():
        month_index = base.month - 1 + months
        year, month = base.year + month_index // 12, month_index % 12 + 1
        day = min(base.day, calendar.monthrange(year, month)[1])
        out[code] = dt.date(year, month, day).isoformat()
    return out


def capitalize(text: str) -> str:
    return text[:1].upper() + text[1:] if text else text


def prefill_from_metier(answers: dict, metier) -> list[str]:
    """Listes types du métier (postes seulement, montants vides) dans les listes encore vides ; rien n'est écrasé."""
    changed = []
    if not answers.get("materiel") and metier.equipment:
        answers["materiel"] = [{"libelle": capitalize(x), "montant": None, "deja": False} for x in metier.equipment]
        changed.append("materiel")
    if not answers.get("stock") and metier.stock:
        answers["stock"] = [{"libelle": capitalize(x), "montant": None} for x in metier.stock]
        changed.append("stock")
    if not answers.get("charges") and metier.monthly_costs:
        answers["charges"] = [{"libelle": capitalize(x), "montant": None} for x in metier.monthly_costs]
        changed.append("charges")
    if not answers.get("produits") and metier.sale_units:
        answers["produits"] = [
            {
                "nom": "",
                "unite": capitalize(metier.sale_units[0]),
                "couts": [],
                "prix_vente": None,
                "ventes_debut": None,
                "ventes_6_mois": None,
                "prix_concurrents": None,
            }
        ]
        changed.append("produits")
    return changed


# --- Définition servie au front ----------------------------------------------------------------------------


def _field_dict(f: Field, language: str | None, parameters: dict) -> dict:
    options = []
    if f.kind in ("choice", "multi"):
        options = [{"value": o, "label": t(f"opt.{f.option_group}.{o}", language) if f.option_group else o} for o in f.options]
    elif f.kind == "pole":
        options = [{"value": v, "label": v} for v in parameters.get("poles_zones") or []]
    elif f.kind == "legal_form":
        options = [{"value": v, "label": v} for v in parameters.get("formes_juridiques") or []] + [
            {"value": LEGAL_FORM_UNKNOWN, "label": t("opt.forme.JE_NE_SAIS_PAS", language)}
        ]
    elif f.kind == "risks":
        options = [{"value": o, "label": t(f"opt.risque.{o}", language)} for o in RISK_TYPES]
    return {
        "key": f.key,
        "kind": f.kind,
        "label": t(f.label, language) if f.label else None,
        "max_length": f.max_length,
        "options": options,
        "show_if": {"field": f.show_if[0], "value": f.show_if[1]} if f.show_if else None,
        "rewordable": f.rewordable,
        "part": f.part,
    }


def definition(language: str | None, parameters: dict) -> dict:
    steps = []
    for step in range(1, STEPS + 1):
        steps.append(
            {
                "step": step,
                "title": t(f"step{step}.title", language),
                "objective": t(f"step{step}.objective", language),
                "controls": t(f"step{step}.controls", language).split("|"),
                "feeds": t(f"step{step}.feeds", language),
                "questions": [
                    {
                        "id": q.id,
                        "label": t(f"q.{q.id}.label", language),
                        "answer_type": t(f"q.{q.id}.answer", language),
                        "help": t(f"q.{q.id}.help", language),
                        "required": q.required,
                        "per_item": q.per_item,
                        "attachment": q.extra.get("attachment"),
                        "added": bool(q.extra.get("added")),
                        "fields": [_field_dict(f, language, parameters) for f in q.fields],
                    }
                    for q in QUESTIONS
                    if q.step == step
                ],
            }
        )
    return {
        "steps": steps,
        "final": {
            "title": t("final.title", language),
            "items": [t(f"final.{i}", language) for i in range(1, 5)],
            "engagements": [{"key": k, "label": t(f"engagement.{k}", language)} for k in ENGAGEMENTS],
            "no_guarantee": t("assistant.no_guarantee", language),
        },
        "milestones": [{"code": m, "month": MILESTONE_MONTHS[m], "label": t(f"jalon.{m}", language)} for m in MILESTONES],
    }
