"""
Parametres du module « Foi et Prospérité » modifiables sans redeploiement (pack, README §5 et
`parametre_module`) : delais, options, horaire du Sabbat, nom du Prix, devise affichee, conditions de
maturite. Les valeurs par defaut sont celles du pack ; une valeur fixee par l'administrateur GCL
(table `dcl_parametres`) les remplace. Chaque modification est journalisee (audit chaine).

Les regles du Prix du Bon Berger par edition (critere, date d'arret, seuil du sondage) sont dans la
table `dcl_prix_editions` (une ligne par edition), elle aussi modifiable par l'administrateur.
"""

import json
from dataclasses import dataclass

from django.db import transaction

from core.audit import write_audit_log
from core.errors import NotFoundError, ValidationError
from dcl.enums import SabbatHoraire


@dataclass(frozen=True)
class Param:
    label: str
    kind: str  # int | bool | text | choice | json
    default: object
    choices: tuple[str, ...] = ()


DEFAULT_MATURITY_CONDITIONS = [
    {"code": "ENTREPRISE_ACTIVE", "libelle": "Entreprise formalisée et active"},
    {"code": "ATTESTATION_GCL", "libelle": "Attestation GCL en cours de validité"},
    {"code": "CLIENT_REGULIER", "libelle": "Au moins un client régulier"},
    {
        "code": "CHARGES_COUVERTES",
        "libelle": "Couverture des charges sans nouveau soutien de l'Église sur les 3 derniers mois",
    },
]

PARAMETERS: dict[str, Param] = {
    "delai_cloture_jours": Param("Clôture des soumissions avant la levée de fonds (jours)", "int", 21),
    "delai_publication_jours": Param("Publication du montant réuni après la levée de fonds (jours)", "int", 7),
    "delai_signature_pv_heures": Param("Délai de co-signature d'un PV de comptage avant alerte (heures)", "int", 48),
    "delai_envoi_fiches_jours": Param("Envoi des fiches-projets aux communautés, au plus tard (jours avant)", "int", 7),
    "delai_recommandation_jours": Param("Délai de validation de la qualité de membre (jours)", "int", 5),
    "relance_recommandation_jours": Param("Relance de la demande de validation (jours)", "int", 3),
    "ambassadeurs_max": Param("Nombre maximal d'Ambassadeurs GCL par communauté", "int", 2),
    "code_essais_max": Param("Essais de code d'Église erronés avant blocage", "int", 5),
    "code_blocage_minutes": Param("Durée du blocage après trop d'essais (minutes)", "int", 30),
    "signataires_pv_min": Param("Signatures minimales d'un PV de comptage (dont un membre extérieur)", "int", 3),
    "age_max_jeune": Param("Âge maximal d'un porteur « jeune » (ans)", "int", 35),
    "option_participation_capital": Param("Option « prise de participation » des fidèles (en attente de revue juridique)", "bool", False),
    "option_abondement": Param("Abondement par les partenaires de l'Incubateur", "bool", False),
    "sabbat_horaire": Param(
        "Horaire du Sabbat du Contenu Local (Session et collecte)",
        "choice",
        SabbatHoraire.APRES_COUCHER_SOLEIL.value,
        tuple(SabbatHoraire.values),
    ),
    "nom_prix": Param("Nom du Prix", "text", "Prix du Bon Berger du Contenu Local"),
    "devise_affichee": Param("Devise affichée", "choice", "USD", ("USD", "CDF")),
    "conditions_maturite": Param("Conditions de maturité (liste)", "json", DEFAULT_MATURITY_CONDITIONS),
}
PARAMETER_KEYS = sorted(PARAMETERS)


def _overrides() -> dict[str, str]:
    from dcl.models import DclParameter

    return dict(DclParameter.objects.values_list("key", "value"))


def _decode(param: Param, raw: str):
    if param.kind == "int":
        return int(raw)
    if param.kind == "bool":
        return raw.lower() in ("1", "true", "oui", "yes")
    if param.kind == "json":
        return json.loads(raw)
    return raw


def get(key: str):
    param = PARAMETERS[key]
    raw = _overrides().get(key)
    if raw is None:
        return param.default
    try:
        return _decode(param, raw)
    except (ValueError, TypeError):
        return param.default


def values() -> dict:
    overrides = _overrides()
    out = {}
    for key, param in PARAMETERS.items():
        try:
            out[key] = _decode(param, overrides[key]) if key in overrides else param.default
        except (ValueError, TypeError):
            out[key] = param.default
    return out


def describe() -> list[dict]:
    overrides = _overrides()
    current = values()
    return [
        {
            "key": key,
            "label": p.label,
            "kind": p.kind,
            "value": current[key],
            "default": p.default,
            "is_default": key not in overrides,
            "choices": list(p.choices),
        }
        for key, p in PARAMETERS.items()
    ]


def _encode(param: Param, value) -> str:
    if param.kind == "int":
        try:
            number = int(value)
        except (TypeError, ValueError) as exc:
            raise ValidationError("Nombre entier attendu.") from exc
        if number < 0 or number > 100000:
            raise ValidationError("Valeur hors limites.")
        return str(number)
    if param.kind == "bool":
        if not isinstance(value, bool):
            raise ValidationError("Valeur vrai/faux attendue.")
        return "true" if value else "false"
    if param.kind == "choice":
        if value not in param.choices:
            raise ValidationError("Valeur hors liste.")
        return str(value)
    if param.kind == "json":
        if (
            not isinstance(value, list)
            or not value
            or not all(isinstance(c, dict) and str(c.get("code") or "").strip() and str(c.get("libelle") or "").strip() for c in value)
        ):
            raise ValidationError("Liste de conditions attendue ({code, libelle}).")
        return json.dumps([{"code": str(c["code"]).strip(), "libelle": str(c["libelle"]).strip()} for c in value], ensure_ascii=False)
    text = str(value or "").strip()
    if not text or len(text) > 300:
        raise ValidationError("Texte attendu (300 caractères au plus).")
    return text


def set_values(changes: dict, actor_id) -> list[dict]:
    """`changes[key] = None` : retour a la valeur par defaut."""
    from dcl.models import DclParameter

    for key in changes:
        if key not in PARAMETERS:
            raise NotFoundError(f"Paramètre inconnu : {key}.")
    with transaction.atomic():
        before = values()
        for key, value in changes.items():
            if value is None:
                DclParameter.objects.filter(key=key).delete()
            else:
                DclParameter.objects.update_or_create(key=key, defaults={"value": _encode(PARAMETERS[key], value), "updated_by_id": actor_id})
        after = values()
        write_audit_log(
            user_id=actor_id,
            action="dcl.parameters_update",
            resource_type="DclParameter",
            before={k: before[k] for k in changes},
            after={k: after[k] for k in changes},
        )
    return describe()
