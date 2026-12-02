"""Parametres et table des seuils (lecture) ; la modification passe par `services` (Responsable, journalisee)."""

import datetime
from decimal import Decimal

from django.db.models import Q
from django.utils import timezone

from ownership_registry import defaults
from ownership_registry.models import Parameter, SectorThreshold, TextVersion


def get(key: str) -> str:
    row = Parameter.objects.filter(key=key).first()
    return row.value if row else defaults.PARAMETERS[key]


def decimal(key: str) -> Decimal:
    return Decimal(get(key))


def integer(key: str) -> int:
    return int(Decimal(get(key)))


def all_parameters() -> dict:
    stored = dict(Parameter.objects.values_list("key", "value"))
    return {k: stored.get(k, v) for k, v in defaults.PARAMETERS.items()}


def current_thresholds(day: datetime.date | None = None):
    day = day or timezone.localdate()
    return SectorThreshold.objects.filter(valid_from__lte=day).filter(Q(valid_to__isnull=True) | Q(valid_to__gt=day)).order_by("order", "code")


def threshold_for(code: str, day: datetime.date | None = None) -> SectorThreshold | None:
    return current_thresholds(day).filter(code=code).first() if code else None


def applicable_threshold(primary: str, others: list | None = None, override: str = "", day=None) -> dict:
    """
    Seuil applicable : celui de l'activite principale ; en cas d'activites multiples, le plus eleve (Art. 16), sauf
    choix motive de la Cellule (`override`). Secteur minier : « seuil fixé par la législation sectorielle ».
    """
    codes = [override] if override else [c for c in [primary, *(others or [])] if c]
    rows = [r for r in (threshold_for(c, day) for c in dict.fromkeys(codes)) if r]
    if not rows:
        return {
            "code": primary or "",
            "label": "",
            "natural_person": None,
            "workers": None,
            "sector_legislation": False,
            "general_rule": False,
            "known": False,
        }
    numbered = [r for r in rows if r.natural_person_threshold is not None]
    chosen = max(numbered, key=lambda r: r.natural_person_threshold) if numbered else rows[0]
    return {
        "code": chosen.code,
        "label": chosen.label,
        "natural_person": chosen.natural_person_threshold,
        "workers": chosen.worker_threshold,
        "sector_legislation": chosen.sector_legislation,
        "general_rule": chosen.worker_general_rule,
        "known": True,
        "multiple": len(rows) > 1,
        "override": bool(override),
    }


def active_text(code: str) -> TextVersion:
    text = TextVersion.objects.filter(code=code, active=True).order_by("-created_at").first()
    if text is None:  # pragma: no cover - referentiel charge par la migration 0002
        raise RuntimeError(f"Texte {code} absent du référentiel")
    return text
