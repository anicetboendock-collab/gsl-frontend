"""
Paramètres de l'assistant fixés par GCL, modifiables par l'administration sans redéploiement (journalisés).

- Bornes du montant demandé : 10 000 et 25 000 USD (décision GCL, section 1.5).
- Taux du jour (CDF pour 1 USD) : saisi par GCL, JAMAIS lu auprès d'un service extérieur. Tant qu'il n'est pas
  fixé, la fourchette d'un plan en francs congolais ne peut pas être vérifiée (le plan le signale).
- Listes à charger par GCL : neuf pôles stratégiques et cinq zones économiques du Programme (étape 2) — absentes
  du document de conception, donc vides par défaut (le fidèle répond alors en texte libre) ; formes juridiques
  de l'étape 7 (formes OHADA usuelles par défaut, à confirmer).
- Choix d'application des formules (écart de prix « très éloigné », pas d'arrondi du fonds de roulement, seuil
  du contrôle anti-copie) : valeurs par défaut de l'outil, à confirmer par GCL.
"""

from dataclasses import dataclass
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.utils import timezone

from core.audit import write_audit_log
from core.errors import NotFoundError, ValidationError


@dataclass(frozen=True)
class Param:
    label: str
    kind: str  # decimal | list | bool
    default: object
    note: str = ""
    minimum: float | None = 0
    maximum: float | None = None
    nullable: bool = False


DEFAULT_LEGAL_FORMS = [
    "Entreprise individuelle (Établissements)",
    "Société à responsabilité limitée (SARL)",
    "Société à responsabilité limitée unipersonnelle (SARLU)",
    "Société par actions simplifiée (SAS)",
    "Société anonyme (SA)",
    "Société coopérative",
]

PARAMETERS: dict[str, Param] = {
    "montant_min_usd": Param("Montant demandé minimal (USD)", "decimal", 10000, "Décision GCL, section 1.5.", minimum=0),
    "montant_max_usd": Param("Montant demandé maximal (USD)", "decimal", 25000, "Décision GCL, section 1.5.", minimum=0),
    "taux_cdf_usd": Param(
        "Taux du jour : francs congolais pour 1 USD",
        "decimal",
        None,
        "Saisi par GCL (jamais lu auprès d'un service extérieur) ; sert à vérifier la fourchette d'un plan en CDF.",
        minimum=0.0001,
        nullable=True,
    ),
    "fourchette_bloquante": Param(
        "Finalisation refusée hors de la fourchette",
        "bool",
        True,
        "Valeur par défaut, à confirmer : « Le montant demandé doit être compris entre 10 000 et 25 000 USD » (étape 5).",
    ),
    "ecart_prix_pct": Param(
        "Écart de prix « très éloigné » des concurrents (%)",
        "decimal",
        30,
        "Valeur par défaut de l'outil, à confirmer (étape 4 : alerte si le prix est très éloigné de celui des concurrents).",
        minimum=1,
        maximum=1000,
    ),
    "arrondi_fonds_roulement_usd": Param(
        "Arrondi au-dessus du fonds de roulement proposé (USD)", "decimal", 100, "Valeur par défaut de l'outil (section 3.2).", minimum=0
    ),
    "arrondi_fonds_roulement_cdf": Param(
        "Arrondi au-dessus du fonds de roulement proposé (CDF)", "decimal", 100000, "Valeur par défaut de l'outil (section 3.2).", minimum=0
    ),
    "seuil_similarite": Param(
        "Seuil du contrôle anti-copie (similarité de 0 à 1)",
        "decimal",
        0.7,
        "Valeur par défaut de l'outil, à confirmer (section 8.2 : plans trop semblables signalés à l'analyste).",
        minimum=0.1,
        maximum=1,
    ),
    "poles_zones": Param(
        "Pôles stratégiques et zones économiques du Programme (étape 2)",
        "list",
        [],
        "À charger par GCL : « Liste des neuf pôles stratégiques et des cinq zones économiques du Programme ». Vide : réponse libre.",
    ),
    "formes_juridiques": Param(
        "Formes juridiques proposées (étape 7)",
        "list",
        DEFAULT_LEGAL_FORMS,
        "Formes OHADA usuelles, à confirmer par GCL ; « je ne sais pas » est toujours proposé.",
    ),
}

PARAMETER_KEYS = sorted(PARAMETERS)


def _overrides() -> dict:
    from dcl_assistant.models import AssistantParameter

    return {row.key: row for row in AssistantParameter.objects.all()}


def _plain(value):
    return float(value) if isinstance(value, Decimal) else value


def values() -> dict:
    rows = _overrides()
    return {key: _plain(rows[key].value) if key in rows else p.default for key, p in PARAMETERS.items()}


def formula_params(currency: str, current: dict | None = None) -> dict:
    v = current or values()
    return {
        "montant_min_usd": v["montant_min_usd"],
        "montant_max_usd": v["montant_max_usd"],
        "taux_cdf_usd": v["taux_cdf_usd"],
        "ecart_prix_pct": v["ecart_prix_pct"],
        "arrondi_fonds_roulement": v["arrondi_fonds_roulement_cdf" if currency == "CDF" else "arrondi_fonds_roulement_usd"],
    }


def describe() -> list[dict]:
    rows = _overrides()
    out = []
    for key, p in PARAMETERS.items():
        row = rows.get(key)
        out.append(
            {
                "key": key,
                "label": p.label,
                "kind": p.kind,
                "value": row.value if row else p.default,
                "default": p.default,
                "is_default": row is None,
                "note": p.note,
                "updated_at": row.updated_at.isoformat() if row else None,
            }
        )
    return out


def _clean(p: Param, raw):
    if raw is None or raw == "":
        if p.nullable:
            return None
        raise ValidationError("Valeur obligatoire.")
    if p.kind == "bool":
        if not isinstance(raw, bool):
            raise ValidationError("Valeur attendue : vrai ou faux.")
        return raw
    if p.kind == "list":
        if not isinstance(raw, list) or not all(isinstance(x, str) and 0 < len(x.strip()) <= 200 for x in raw) or len(raw) > 60:
            raise ValidationError("Liste attendue : 60 libellés au plus, de 1 à 200 caractères.")
        return [x.strip() for x in raw]
    try:
        number = Decimal(str(raw).replace(",", "."))
    except InvalidOperation as exc:
        raise ValidationError("Nombre attendu.") from exc
    if not number.is_finite() or (p.minimum is not None and number < Decimal(str(p.minimum))):
        raise ValidationError(f"Valeur minimale : {p.minimum}.")
    if p.maximum is not None and number > Decimal(str(p.maximum)):
        raise ValidationError(f"Valeur maximale : {p.maximum}.")
    return float(number)


def set_param(key: str, raw, *, reset: bool, actor_id) -> list[dict]:
    from dcl_assistant.models import AssistantParameter

    if key not in PARAMETERS:
        raise NotFoundError("Paramètre inconnu.")
    p = PARAMETERS[key]
    with transaction.atomic():
        before = _overrides().get(key)
        if reset:
            AssistantParameter.objects.filter(key=key).delete()
            after = None
        else:
            after = _clean(p, raw)
            AssistantParameter.objects.update_or_create(key=key, defaults={"value": after, "updated_by_id": actor_id})
        current = values()
        if current["montant_min_usd"] > current["montant_max_usd"]:
            raise ValidationError("Le montant minimal ne peut pas dépasser le montant maximal.")
        write_audit_log(
            user_id=actor_id,
            action="dcl_assistant.parameter_update",
            resource_type="AssistantParameter",
            before={"key": key, "value": before.value if before else None},
            after={"key": key, "value": after, "reset": reset, "at": timezone.now().isoformat()},
        )
    return describe()
