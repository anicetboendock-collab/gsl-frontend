"""Catalogue des métiers (section 9) : chargement initial depuis `data/metiers.json`, lecture et modification par GCL."""

from __future__ import annotations

import json
import re
from pathlib import Path

from django.db import transaction

from core.audit import write_audit_log
from core.errors import ConflictError, NotFoundError, ValidationError

DATA_FILE = Path(__file__).resolve().parent / "data" / "metiers.json"
TRADITIONS = ("DIMANCHE", "VENDREDI", "SABBAT")
CODE_RE = re.compile(r"^[A-Z]{3}-\d{2}$")


def load_data() -> dict:
    return json.loads(DATA_FILE.read_text(encoding="utf-8"))


def seed(apps=None) -> int:
    """Charge les familles et métiers absents (jamais d'écrasement d'une fiche modifiée par GCL)."""
    get = (lambda name: apps.get_model("dcl_assistant", name)) if apps else None
    if get:
        Family, Metier = get("MetierFamily"), get("Metier")
    else:
        from dcl_assistant.models import Metier
        from dcl_assistant.models import MetierFamily as Family
    data = load_data()
    for order, fam in enumerate(data["familles"]):
        Family.objects.get_or_create(code=fam["code"], defaults={"label": fam["libelle"], "sort_order": order})
    created = 0
    for order, m in enumerate(data["metiers"]):
        _, was_created = Metier.objects.get_or_create(
            code=m["code"],
            defaults={
                "family_id": m["famille"],
                "label": m["libelle"],
                "equipment": m["materiel"],
                "stock": m["stock"],
                "monthly_costs": m["charges"],
                "sale_units": m["unites"],
                "vigilance": m["vigilance"],
                "offered_to": m["propose_aux"],
                "offered_to_text": m["propose_aux_texte"],
                "sort_order": order,
            },
        )
        created += int(was_created)
    return created


def metier_dict(m) -> dict:
    return {
        "code": m.code,
        "family": m.family_id,
        "label": m.label,
        "equipment": m.equipment,
        "stock": m.stock,
        "monthly_costs": m.monthly_costs,
        "sale_units": m.sale_units,
        "vigilance": m.vigilance,
        "offered_to": m.offered_to,
        "offered_to_text": m.offered_to_text,
        "active": m.active,
    }


def catalogue(*, include_inactive: bool = False) -> dict:
    from dcl_assistant.models import Metier, MetierFamily

    qs = Metier.objects.all() if include_inactive else Metier.objects.filter(active=True)
    metiers = list(qs)
    other = load_data()["autre_activite"]
    return {
        "families": [
            {"code": f.code, "label": f.label, "metiers": [metier_dict(m) for m in metiers if m.family_id == f.code]}
            for f in MetierFamily.objects.all()
        ],
        "other": {"code": other["code"], "label": other["libelle"], "text": other["texte"]},
    }


def active_codes() -> set[str]:
    from dcl_assistant.models import Metier

    return set(Metier.objects.filter(active=True).values_list("code", flat=True))


def _list(name: str, value) -> list[str]:
    if not isinstance(value, list) or len(value) > 40 or not all(isinstance(x, str) and 0 < len(x.strip()) <= 200 for x in value):
        raise ValidationError(f"« {name} » : liste de 40 postes au plus, de 1 à 200 caractères.")
    return [x.strip() for x in value]


def _clean(data: dict) -> dict:
    out = {}
    if "label" in data:
        label = (data["label"] or "").strip()
        if not label or len(label) > 200:
            raise ValidationError("Libellé obligatoire (200 caractères au plus).")
        out["label"] = label
    for key in ("equipment", "stock", "monthly_costs", "sale_units"):
        if key in data:
            out[key] = _list(key, data[key])
    if "vigilance" in data:
        out["vigilance"] = (data["vigilance"] or "").strip()[:2000]
    if "offered_to" in data:
        if not isinstance(data["offered_to"], list) or set(data["offered_to"]) - set(TRADITIONS):
            raise ValidationError("Traditions attendues : DIMANCHE, VENDREDI, SABBAT.")
        out["offered_to"] = [x for x in TRADITIONS if x in data["offered_to"]]
    if "offered_to_text" in data:
        out["offered_to_text"] = (data["offered_to_text"] or "").strip()[:120]
    if "active" in data:
        out["active"] = bool(data["active"])
    return out


def update(code: str, data: dict, actor_id) -> dict:
    from dcl_assistant.models import Metier

    with transaction.atomic():
        m = Metier.objects.select_for_update().filter(code=code).first()
        if m is None:
            raise NotFoundError("Métier introuvable.")
        changes = _clean(data)
        before = {k: getattr(m, k) for k in changes}
        for k, v in changes.items():
            setattr(m, k, v)
        m.updated_by_id = actor_id
        m.save()
        write_audit_log(
            user_id=actor_id, action="dcl_assistant.metier_update", resource_type="Metier", resource_id=code, before=before, after=changes
        )
    return metier_dict(m)


def create(data: dict, actor_id) -> dict:
    """« GCL ajoute un nouveau métier à la liste dès qu'il revient souvent. »"""
    from dcl_assistant.models import Metier, MetierFamily

    code = (data.get("code") or "").strip().upper()
    if not CODE_RE.match(code):
        raise ValidationError("Code attendu au format FAM-00 (ex. ART-06).")
    family = MetierFamily.objects.filter(code=data.get("family")).first()
    if family is None:
        raise ValidationError("Famille inconnue.")
    if "label" not in data:
        raise ValidationError("Libellé obligatoire.")
    with transaction.atomic():
        if Metier.objects.filter(code=code).exists():
            raise ConflictError("Ce code de métier existe déjà.")
        values = _clean({"offered_to": list(TRADITIONS), **data})
        m = Metier.objects.create(code=code, family=family, sort_order=Metier.objects.count(), updated_by_id=actor_id, **values)
        write_audit_log(user_id=actor_id, action="dcl_assistant.metier_create", resource_type="Metier", resource_id=code, after=values)
    return metier_dict(m)
