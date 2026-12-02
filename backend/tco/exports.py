"""
Export CSV d'une version (meme structure que `exportCsv()` des prototypes) : separateur
point-virgule, UTF-8 avec BOM, virgule decimale, fins de ligne CRLF ; s'ouvre tel quel dans Excel.
"""

from django.core.exceptions import ObjectDoesNotExist
from django.utils import timezone

from tco import engine
from tco.engine import schema as sc
from tco.engine.finance import PAY_LABELS
from tco.engine.jsnum import jround, js_str
from tco.models import RateSource, TcoVersion

# Mention obligatoire (dossier des contenus v1.8, Partie C) sur tout ecran, PDF et CSV des calculateurs.
TOOL_VERSION = "2026.10"
INDICATIVE_NOTICE = "Outil indicatif, en attente de revue indépendante"
INDICATIVE_NOTICE_FULL = f"{INDICATIVE_NOTICE} (note méthodologique version {TOOL_VERSION})."
# Bandeau des calculateurs de reference v2026.10 (pack developpeur v3.1), repris sous la mention obligatoire.
INDICATIVE_DETAIL = (
    "Les formules et les repères sont en attente de revue indépendante et de calibrage sur des données réelles. Les résultats ne "
    "constituent ni une attestation, ni un avis juridique ou fiscal, et ne peuvent fonder seuls une décision. Voir la note méthodologique."
)
DISCLAIMER = "Résultats indicatifs, établis à partir des hypothèses ci-dessus. Outil méthodologique du Programme Génération Contenu Local."
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _number_cell(value: float) -> str:
    """`csvCell` du prototype pour un nombre : arrondi au centime, virgule decimale."""
    return js_str(jround(value * 100) / 100).replace(".", ",")


class NumberText(str):
    """Nombre deja mis en forme (virgule decimale) : jamais pris pour une formule."""


def csv_cell(value) -> str:
    if isinstance(value, NumberText):
        text = str(value)
    elif value is None:
        text = ""
    elif isinstance(value, bool):
        text = "oui" if value else "non"
    elif isinstance(value, int | float):
        text = _number_cell(float(value))
    else:
        text = str(value)
        # Une cellule de texte commencant par « = », « + », « - » ou « @ » serait executee comme une formule par Excel.
        if text.startswith(_FORMULA_PREFIXES):
            text = "'" + text
    if any(c in text for c in ';"\n\r'):
        return '"' + text.replace('"', '""') + '"'
    return text


def _input_cell(value) -> object:
    """Valeur saisie : nombre ecrit sans arrondi (virgule decimale), texte tel quel."""
    if isinstance(value, bool) or not isinstance(value, int | float):
        return value
    return NumberText(js_str(value).replace(".", ","))


def _unit(field_units: dict, path: str) -> str:
    key = path.rsplit(".", 1)[-1]
    return field_units.get(key, "")


def build_csv(version: TcoVersion, params: dict) -> str:
    dossier = version.dossier
    schema = engine.form_schema(dossier.tool, dossier.tab, params)
    hyp = engine.normalize(dossier.tool, dossier.tab, version.hypotheses, params)
    units = {}
    for section in schema["sections"]:
        fields = section["fields"] if section["kind"] == "fields" else [f for g in section["groups"] for f in g["fields"]]
        for f in fields:
            units.setdefault(f["key"], f.get("unit", ""))
    signature = getattr(version, "signature", None) if _signed(version) else None
    rate_label = ""
    if version.exchange_rate_value is not None:
        rate_label = (
            f"CDF pour 1 USD, {RateSource(version.exchange_rate_source).label if version.exchange_rate_source else 'BCC'}, "
            f"taux du {version.exchange_rate_date.strftime('%d/%m/%Y') if version.exchange_rate_date else ''}"
        )
    fin = version.finances
    rows: list[list] = [
        ["Outil", engine.TOOL_LABELS[dossier.tool]],
        ["Avertissement", INDICATIVE_NOTICE_FULL],
        ["Version de l'outil", TOOL_VERSION],
        ["Dossier", dossier.title],
        ["Version", version.number],
        ["Onglet", engine.TAB_LABELS[dossier.tab]],
        ["Saisi par", version.author_name or "(non renseigné)"],
        ["Organisation", version.author_organisation],
        ["Établi le", timezone.localtime(version.created_at).strftime("%d/%m/%Y %H:%M:%S")],
        ["Empreinte SHA-256", version.fingerprint],
        [
            "Signature",
            f"{signature.signer_name}, le {timezone.localtime(signature.signed_at).strftime('%d/%m/%Y %H:%M')}"
            if signature
            else "Version non signée",
        ],
        ["Version des paramètres de référence", version.params_version],
        ["Devise de saisie", version.currency],
        ["Taux de change", _input_cell(float(version.exchange_rate_value)) if version.exchange_rate_value is not None else "", rate_label],
        [],
        ["HYPOTHÈSES", "Valeur", "Unité"],
        *[[label, _input_cell(value), _unit(units, path)] for path, label, value in sc.flatten(schema, hyp)],
        [],
        ["PARAMÈTRES FINANCIERS COMMUNS", "", ""],
        ["Taux d'actualisation", _input_cell(fin.get("r")), "% par an"],
        ["Inflation des coûts importés", _input_cell(fin.get("g")), "% par an"],
        ["Inflation des coûts locaux", _input_cell(fin.get("gl", fin.get("g"))), "% par an"],
        ["Paiement de l'offre locale", PAY_LABELS.get(fin.get("pay"), fin.get("pay")), ""],
        ["Dépréciation attendue du CDF", _input_cell(fin.get("dep")), "% par an"],
        [],
        ["RÉSULTATS", "Valeur", "Unité"],
        *[list(r) for r in version.results.get("rows", [])],
        [],
        [DISCLAIMER],
    ]
    return "\ufeff" + "\r\n".join(";".join(csv_cell(c) for c in row) for row in rows)


def _signed(version: TcoVersion) -> bool:
    try:
        return version.signature is not None
    except ObjectDoesNotExist:
        return False


def export_filename(version: TcoVersion, extension: str) -> str:
    dossier = version.dossier
    return f"GCL_{dossier.tool}_{dossier.tab}_v{version.number}_{timezone.localtime(version.created_at).strftime('%Y-%m-%d')}.{extension}"
