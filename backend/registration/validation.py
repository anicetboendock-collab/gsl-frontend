"""
Validation des fiches d'enregistrement, construite a partir de leur definition.

- `answers_serializer(definition)` : serializer DRF strict de la version de la fiche (types,
  listes de valeurs, longueurs, grilles) ; toute cle inconnue est refusee.
- `requirements(...)` : rubriques obligatoires dans l'etat courant des reponses (conditions
  « Obligatoire si... » comprises), avec leur etat ; sert a la progression et a la soumission.
"""

from __future__ import annotations

import datetime
from functools import cache

from rest_framework import serializers

from core.errors import ValidationError
from registration.definitions.base import (
    CHECKBOX,
    CHOICE,
    DATE,
    EMAIL,
    MATRIX,
    MULTI,
    NUMBER,
    PHONE,
    TABLE,
    TEXTAREA,
    FicheDefinition,
    Field,
    When,
)

PHONE_RE = r"^\+?[0-9\s-]{8,20}$"
PRECISION_SUFFIX = "_precision"
PRECISION_MAX = 500


# --- Conditions ------------------------------------------------------------------------------------


def holds(when: When | None, ctx: dict) -> bool:
    if when is None:
        return True
    value = ctx.get(when.field)
    if isinstance(value, list):
        hit = any(v in when.values for v in value)
    else:
        hit = value in when.values
    return hit != when.negate


def is_visible(f: Field, ctx: dict) -> bool:
    return holds(f.show_if, ctx)


def is_required(f: Field, ctx: dict) -> bool:
    if not is_visible(f, ctx):
        return False
    if isinstance(f.required, When):
        return holds(f.required, ctx)
    return bool(f.required)


# --- Champs composes -----------------------------------------------------------------------------------


class MatrixField(serializers.Field):
    """Grille a cocher : {ligne: {colonne: valeur}} ; lignes, colonnes et valeurs fermees."""

    def __init__(self, definition: Field, **kwargs):
        self.definition = definition
        super().__init__(**kwargs)

    def to_internal_value(self, data):
        if not isinstance(data, dict):
            raise serializers.ValidationError("Grille attendue.")
        rows = {r.name for r in self.definition.rows}
        columns = {c.name: {o.value for o in c.options} for c in self.definition.columns}
        out = {}
        for row, cells in data.items():
            if row not in rows or not isinstance(cells, dict):
                raise serializers.ValidationError("Ligne inconnue.")
            clean = {}
            for column, value in cells.items():
                if column not in columns:
                    raise serializers.ValidationError("Colonne inconnue.")
                if value in (None, ""):
                    continue
                if value not in columns[column]:
                    raise serializers.ValidationError("Valeur inconnue.")
                clean[column] = value
            if clean:
                out[row] = clean
        return out

    def to_representation(self, value):
        return value


class TableField(serializers.Field):
    """Grille a saisir : {ligne: valeur} (texte, ou nombre entier positif selon la ligne)."""

    def __init__(self, definition: Field, **kwargs):
        self.definition = definition
        super().__init__(**kwargs)

    def to_internal_value(self, data):
        if not isinstance(data, dict):
            raise serializers.ValidationError("Grille attendue.")
        rows = {r.name: r for r in self.definition.rows}
        out = {}
        for name, value in data.items():
            row = rows.get(name)
            if row is None:
                raise serializers.ValidationError("Ligne inconnue.")
            if value in (None, ""):
                continue
            if row.input == NUMBER:
                try:
                    number = int(str(value).replace(" ", ""))
                except ValueError as exc:
                    raise serializers.ValidationError("Nombre attendu.") from exc
                if number < 0 or number > 10**12:
                    raise serializers.ValidationError("Nombre hors limites.")
                out[name] = number
            else:
                text = str(value).strip()[:300]
                if text:
                    out[name] = text
        return out

    def to_representation(self, value):
        return value


def _precision_options(f: Field) -> bool:
    return any(o.precision for o in f.options)


def _drf_field(f: Field) -> serializers.Field:
    common = {"required": False, "allow_null": True}
    if f.type == TEXTAREA:
        return serializers.CharField(max_length=f.max_length or 5000, allow_blank=True, **common)
    if f.type == DATE:
        return serializers.DateField(**common)
    if f.type == EMAIL:
        return serializers.EmailField(max_length=255, allow_blank=True, **common)
    if f.type == PHONE:
        return serializers.RegexField(PHONE_RE, allow_blank=True, **common)
    if f.type == NUMBER:
        return serializers.IntegerField(min_value=f.minimum if f.minimum is not None else 0, max_value=f.maximum or 10**9, **common)
    if f.type == CHOICE:
        return serializers.ChoiceField(choices=[o.value for o in f.options], allow_blank=True, **common)
    if f.type == MULTI:
        return serializers.ListField(child=serializers.ChoiceField(choices=[o.value for o in f.options]), max_length=len(f.options), **common)
    if f.type == CHECKBOX:
        return serializers.BooleanField(**common)
    if f.type == MATRIX:
        return MatrixField(f, **common)
    if f.type == TABLE:
        return TableField(f, **common)
    return serializers.CharField(max_length=f.max_length or 300, allow_blank=True, **common)


def _build(name: str, fields: list[Field], declarations=()) -> type[serializers.Serializer]:
    attrs: dict = {}
    for f in fields:
        attrs[f.name] = _drf_field(f)
        if f.type in (CHOICE, MULTI) and _precision_options(f):
            attrs[f.name + PRECISION_SUFFIX] = serializers.CharField(max_length=PRECISION_MAX, required=False, allow_blank=True, allow_null=True)
    for d in declarations:
        attrs[d.name] = serializers.BooleanField(required=False, allow_null=True)
    return type(name, (serializers.Serializer,), attrs)


@cache
def answers_serializer(definition: FicheDefinition) -> type[serializers.Serializer]:
    return _build(f"Answers_{definition.kind}_{definition.version}".replace(".", "_"), definition.all_fields(), definition.declarations)


@cache
def review_serializer(definition: FicheDefinition) -> type[serializers.Serializer]:
    return _build(f"Review_{definition.kind}_{definition.version}".replace(".", "_"), list(definition.review_fields))


def _labels(fields: list[Field], declarations=()) -> dict[str, str]:
    labels = {}
    for f in fields:
        labels[f.name] = f.label
        labels[f.name + PRECISION_SUFFIX] = f.label
    for d in declarations:
        labels[d.name] = d.label
    return labels


def _run(serializer_class, labels: dict, data) -> dict:
    if not isinstance(data, dict):
        raise ValidationError("Réponses attendues sous forme d'objet.")
    allowed = set(serializer_class().fields)
    unknown = [k for k in data if k not in allowed]
    if unknown:
        raise ValidationError(f"Champ inconnu dans cette version de la fiche : {unknown[0]}.")
    serializer = serializer_class(data=data)
    if not serializer.is_valid():
        first = next(iter(serializer.errors))
        label = labels.get(first, first)
        raise ValidationError(f"Valeur invalide : « {label[:120]} ».")
    out = {}
    for key, value in serializer.validated_data.items():
        if isinstance(value, datetime.date):
            value = value.isoformat()
        elif isinstance(value, str):
            value = value.strip()
        out[key] = value
    return out


def validate_answers(definition: FicheDefinition, data) -> dict:
    """Reponses envoyees (partielles : enregistrement automatique) ; None ou "" efface la reponse."""
    return _run(answers_serializer(definition), _labels(definition.all_fields(), definition.declarations), data)


def validate_review(definition: FicheDefinition, data) -> dict:
    return _run(review_serializer(definition), _labels(list(definition.review_fields)), data)


# --- Rubriques obligatoires ----------------------------------------------------------------------------


def _text(value) -> bool:
    if isinstance(value, dict):  # valeur chiffree
        return bool(value.get("enc"))
    return value is not None and str(value).strip() != ""


def is_filled(f: Field, ctx: dict) -> bool:
    value = ctx.get(f.name)
    if f.type == CHECKBOX:
        return value is True
    if f.type == NUMBER:
        return value is not None and value != ""
    if f.type == CHOICE:
        option = next((o for o in f.options if o.value == value), None)
        if option is None:
            return False
        return not option.precision or _text(ctx.get(f.name + PRECISION_SUFFIX))
    if f.type == MULTI:
        if not value:
            return False
        precise = [o for o in f.options if o.precision and o.value in value]
        return not precise or _text(ctx.get(f.name + PRECISION_SUFFIX))
    if f.type == MATRIX:
        cells = value or {}
        return all(cells.get(r.name, {}).get(c.name) for r in f.rows for c in f.columns)
    if f.type == TABLE:
        cells = value or {}
        return all(_text(cells.get(r.name)) for r in f.rows)
    return _text(value)


def requirements(definition: FicheDefinition, ctx: dict, *, documents: dict[str, int], reused_slots: set[str], header: dict) -> list[dict]:
    """
    Rubriques obligatoires (dans l'ordre de la fiche) : {field, label, section, filled}.
    `documents` : nombre de pieces utilisables par rubrique ; `header` : colonnes de la fiche.
    """
    items: list[dict] = []

    def add(key, label, section, filled):
        items.append({"field": key, "label": label, "section": section, "filled": bool(filled)})

    if definition.has_application_type and header.get("application_type") == "RESUBMISSION":
        add("previous_reference", "N° du dossier précédent", "En-tête", _text(header.get("previous_reference")))
    for section in definition.sections:
        if not holds(section.show_if, ctx):
            continue
        for f in section.fields:
            if is_required(f, ctx):
                add(f.name, f.label, section.title, is_filled(f, ctx))
    for slot in definition.documents:
        required = holds(slot.required, ctx) if isinstance(slot.required, When) else slot.required
        if required and slot.code not in reused_slots:
            add(f"document:{slot.code}", slot.label, definition.documents_title, documents.get(slot.code, 0) > 0)
    for d in definition.declarations:
        add(d.name, d.label, definition.declarations_title, ctx.get(d.name) is True)
    for f in definition.declaration_fields:
        if is_required(f, ctx):
            add(f.name, f.label, definition.declarations_title, is_filled(f, ctx))
    add("signatory_name", definition.signature_label, definition.declarations_title, len((header.get("signatory_name") or "").strip()) >= 2)
    if definition.signature_function_label:
        add("signatory_function", definition.signature_function_label, definition.declarations_title, _text(header.get("signatory_function")))
    for check in definition.checks:
        for key, message in check(ctx, ctx):
            section = definition.section_of(key)
            add(key, message, section.title if section else "", False)
    return items


def progress_of(items: list[dict]) -> int:
    total = len(items)
    return min(100, round(100 * sum(1 for i in items if i["filled"]) / total)) if total else 100
