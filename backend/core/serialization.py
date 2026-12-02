"""
Serialisation des objets metier au format du contrat d'interface.

Le contrat (herite de l'API Node/Prisma, dont depend le front) expose les
enregistrements tels quels : cles de cles etrangeres `<relation>Id`, decimaux
en chaine sans zeros inutiles (`"70000"`), UUID en chaine. Les cles sont
produites en snake_case ici et converties en camelCase par le rendu DRF.
"""
import datetime
import decimal
import uuid

from django.db import models


def to_json_value(value):
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, decimal.Decimal):
        normalized = value.normalize()
        # normalize() peut produire une notation exponentielle (1E+5) : on la developpe.
        return format(normalized, "f")
    if isinstance(value, datetime.datetime):
        # Meme format que Date.toISOString() (millisecondes, UTC) attendu par le front.
        return value.astimezone(datetime.UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    if isinstance(value, datetime.date):
        return value.isoformat()
    return value


def model_dict(instance: models.Model, *, exclude: tuple[str, ...] = (), only: tuple[str, ...] | None = None) -> dict:
    """Tous les champs concrets d'un enregistrement ; les FK sous leur nom de colonne (`user_id`)."""
    data = {}
    # Colonnes ajoutees sans changer le contrat existant (ex. `Application.sujet`, module Sujets) : jamais rendues,
    # sauf si `only` les nomme explicitement.
    hidden = getattr(type(instance), "API_HIDDEN_FIELDS", ())
    for field in instance._meta.concrete_fields:
        name = field.attname
        if only is None and (name in hidden or field.name in hidden):
            continue
        if name in exclude or field.name in exclude:
            continue
        if only is not None and name not in only and field.name not in only:
            continue
        data[name] = to_json_value(getattr(instance, name))
    return data


def decimal_or_none(value):
    return to_json_value(value) if value is not None else None
