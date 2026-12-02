"""
Valeurs « à confirmer » des fiches d'enregistrement, arbitrees par la direction du Programme.

Les fiches du client portent des « ENCADRÉ DE VÉRIFICATION » (notes internes, jamais publiees) :
la base de remuneration des encadreurs et celle de la compensation des structures d'accueil ne
sont pas encore arbitrees dans le corpus GCL. La section concernee affiche le texte parametre
ici ; tant que la direction ne l'a pas fixe, la valeur par defaut ci-dessous s'applique et
l'administration la voit signalee comme « valeur par défaut, à confirmer ».
"""

from dataclasses import dataclass

from django.db import transaction

from core.audit import write_audit_log
from core.errors import NotFoundError, ValidationError


@dataclass(frozen=True)
class Param:
    label: str
    default: str
    note: str


# A CONFIRMER par la direction (fiches FE-GCL-ENCADREUR-2026 et FE-GCL-LABORATOIRE-2026, section 10).
PARAMETERS: dict[str, Param] = {
    "encadreur_remuneration": Param(
        "Fiche encadreur, section 10 : base de rémunération des encadreurs scientifiques",
        "Les modalités de versement des frais d'encadrement vous seront communiquées par GCL avant toute affectation à un binôme.",
        "Valeur par défaut, à confirmer : la base de rémunération (montant forfaitaire par binôme, montant indexé aux jalons "
        "J3/J5, ou autre modalité) n'est pas encore arbitrée et doit l'être avant toute diffusion externe de la fiche.",
    ),
    "laboratoire_compensation": Param(
        "Fiche laboratoire, section 10 : base de compensation des structures d'accueil",
        "Les modalités d'une éventuelle compensation vous seront communiquées par GCL après l'examen de votre fiche.",
        "Valeur par défaut, à confirmer : la base de compensation (frais forfaitaires, prise en charge des consommables, autre "
        "modalité) n'est pas encore arbitrée et doit l'être avant toute diffusion externe de la fiche.",
    ),
}


PARAMETER_KEYS = sorted(PARAMETERS)


def _overrides() -> dict[str, str]:
    from registration.models import RegistrationParameter

    return dict(RegistrationParameter.objects.values_list("key", "value"))


def get_param(key: str) -> str:
    return _overrides().get(key) or PARAMETERS[key].default


def public_values() -> dict[str, str]:
    overrides = _overrides()
    return {key: overrides.get(key) or p.default for key, p in PARAMETERS.items()}


def describe() -> list[dict]:
    overrides = _overrides()
    return [
        {
            "key": key,
            "label": p.label,
            "value": overrides.get(key) or p.default,
            "default": p.default,
            "is_default": key not in overrides,
            "note": p.note,
        }
        for key, p in PARAMETERS.items()
    ]


def set_param(key: str, value: str | None, actor_id) -> list[dict]:
    """`value` vide : retour a la valeur par defaut."""
    from registration.models import RegistrationParameter

    if key not in PARAMETERS:
        raise NotFoundError("Paramètre inconnu.")
    text = (value or "").strip()
    if text and len(text) < 10:
        raise ValidationError("Texte trop court (10 caractères au moins).")
    with transaction.atomic():
        before = _overrides().get(key)
        if text:
            RegistrationParameter.objects.update_or_create(key=key, defaults={"value": text, "updated_by_id": actor_id})
        else:
            RegistrationParameter.objects.filter(key=key).delete()
        write_audit_log(
            user_id=actor_id,
            action="registration.parameter_update",
            resource_type="RegistrationParameter",
            resource_id=None,
            before={"key": key, "value": before},
            after={"key": key, "value": text or None},
        )
    return describe()
