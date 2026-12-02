"""
Contrat d'interface OpenAPI (jalon J1 du MoU) : briques partagees.

Tout ce module ne sert qu'a DECRIRE l'API : aucun serializer defini ici ni dans
les `schemas.py` des applications n'est utilise pour valider une entree ou
rendre une reponse (les vues construisent leurs reponses elles-memes). La
documentation ne peut donc pas modifier le comportement de l'API.

- `ApiAutoSchema` : ajoute a chaque operation les reponses d'erreur implicites
  deduites de la vue (401 si authentification, 403 si permission RBAC, 400 si
  corps valide, 429 : limite de debit) et fixe la securite (publique, optionnelle
  ou session obligatoire) a partir des permissions reelles de la vue.
- `CookieJWTAuthenticationScheme` : cookie httpOnly OU en-tete Bearer.
- `model_schema` : serializer de documentation calque sur `core.serialization.model_dict`.
- `api_doc` : raccourci `extend_schema` (tag, resume, reponses, erreurs).
"""
from __future__ import annotations

import re

from django.conf import settings
from django.db import models
from drf_spectacular.extensions import OpenApiAuthenticationExtension
from drf_spectacular.openapi import AutoSchema
from drf_spectacular.utils import OpenApiResponse, extend_schema, inline_serializer
from rest_framework import serializers

from core.permissions import AllowAny

# --- Securite ------------------------------------------------------------------------------

COOKIE_SCHEME = "cookieAuth"
BEARER_SCHEME = "bearerAuth"
SESSION_REQUIRED = [{COOKIE_SCHEME: []}, {BEARER_SCHEME: []}]
SESSION_OPTIONAL = [{}, *SESSION_REQUIRED]


class CookieJWTAuthenticationScheme(OpenApiAuthenticationExtension):
    """`core.authentication.CookieJWTAuthentication` : le meme jeton d'acces, par cookie OU par en-tete."""

    target_class = "core.authentication.CookieJWTAuthentication"
    name = [COOKIE_SCHEME, BEARER_SCHEME]

    def get_security_requirement(self, auto_schema):
        return SESSION_REQUIRED  # l'un OU l'autre

    def get_security_definition(self, auto_schema):
        return [
            {
                "type": "apiKey",
                "in": "cookie",
                "name": settings.ACCESS_TOKEN_COOKIE_NAME,
                "description": (
                    "Jeton d'acces JWT court, pose par POST /auth/login et POST /auth/refresh dans un cookie "
                    "httpOnly + Secure + SameSite (navigateur). Nom : `__Host-gcl_access_token` en production, "
                    "`gcl_access_token` en developpement."
                ),
            },
            {
                "type": "http",
                "scheme": "bearer",
                "bearerFormat": "JWT",
                "description": (
                    "Meme jeton d'acces transmis en en-tete `Authorization: Bearer <jeton>` : reserve aux clients "
                    "sans magasin de cookies partage avec le web (application mobile Flutter des brigades). "
                    "Le cookie est prioritaire lorsqu'il est present."
                ),
            },
        ]


# --- Enveloppe d'erreur ----------------------------------------------------------------------

ERROR_DESCRIPTIONS = {
    400: "Requete invalide : corps ou parametre non conforme (VALIDATION_ERROR).",
    401: "Authentification requise, absente, invalide ou expiree (UNAUTHORIZED, MFA_REQUIRED).",
    403: "Authentifie mais non autorise pour cette action ou cette ressource (FORBIDDEN).",
    404: "Ressource introuvable ou hors du perimetre de l'appelant (NOT_FOUND).",
    409: "Conflit avec l'etat actuel de la ressource : doublon, transition interdite (CONFLICT).",
    413: "Corps de requete trop volumineux (PAYLOAD_TOO_LARGE).",
    423: "Compte temporairement verrouille apres des echecs de connexion repetes (ACCOUNT_LOCKED).",
    429: "Limite de debit depassee (RATE_LIMITED) : 50 requetes/min par utilisateur authentifie, limite par IP sinon.",
}


class ErrorBody(serializers.Serializer):
    code = serializers.CharField(
        help_text=(
            "Code stable, a utiliser par les clients : VALIDATION_ERROR, UNAUTHORIZED, MFA_REQUIRED, FORBIDDEN, "
            "NOT_FOUND, CONFLICT, PAYLOAD_TOO_LARGE, ACCOUNT_LOCKED, RATE_LIMITED, METHOD_NOT_ALLOWED, "
            "NOT_ACCEPTABLE, UNSUPPORTED_MEDIA_TYPE, INTERNAL_ERROR."
        )
    )
    message = serializers.CharField(help_text="Message en francais, affichable a l'utilisateur.")
    issues = serializers.JSONField(
        required=False,
        help_text=(
            "Reserve au detail de validation par champ. Non alimente actuellement : les erreurs de validation "
            "ne renvoient que `code` et `message` (le detail n'est jamais expose)."
        ),
    )


class Error(serializers.Serializer):
    """Enveloppe uniforme de toute reponse en erreur ; jamais de trace technique (INFRA-08)."""

    error = ErrorBody()
    correlation_id = serializers.UUIDField(
        help_text="Identifiant de correlation de la requete (aussi renvoye dans l'en-tete `X-Correlation-Id`), a fournir lors d'un signalement."
    )


def error_response(status: int, description: str | None = None) -> OpenApiResponse:
    return OpenApiResponse(response=Error, description=description or ERROR_DESCRIPTIONS.get(status, "Erreur."))


def errors(*statuses: int) -> dict:
    return {status: error_response(status) for status in statuses}


# --- Enveloppes de succes -----------------------------------------------------------------------


class Message(serializers.Serializer):
    message = serializers.CharField()


_envelopes: dict[str, type[serializers.Serializer]] = {}


def envelope(serializer, *, many: bool = False, name: str | None = None, description: str | None = None):
    """`{"data": <serializer>}` (ou `{"data": [<serializer>]}`), enregistre une seule fois par nom."""
    if isinstance(serializer, serializers.BaseSerializer):
        inner = serializer
        base = type(serializer.child if isinstance(serializer, serializers.ListSerializer) else serializer).__name__
    else:
        inner = serializer(many=many)
        base = serializer.__name__
    name = name or (f"{base}ListResponse" if many else f"{base}Response")
    if name not in _envelopes:
        _envelopes[name] = inline_serializer(name=name, fields={"data": inner})
        if description:
            _envelopes[name].__doc__ = description
    return _envelopes[name]


# --- Serializers calques sur les modeles ---------------------------------------------------------

DECIMAL_HELP = "Decimal serialise en chaine, sans zeros inutiles (ex. \"70000\", \"0.5\")."


def _doc_field(field: models.Field) -> serializers.Field:
    """Type expose par `core.serialization.to_json_value` pour une colonne donnee."""
    kwargs = {"allow_null": True} if field.null else {}
    if field.help_text:
        kwargs["help_text"] = str(field.help_text)
    target = field.target_field if field.is_relation else field
    if field.choices and not field.is_relation:
        return serializers.ChoiceField(choices=[c[0] for c in field.choices], **kwargs)
    if isinstance(target, models.UUIDField):
        return serializers.UUIDField(**kwargs)
    if isinstance(target, models.DecimalField):
        kwargs.setdefault("help_text", DECIMAL_HELP)
        return serializers.CharField(**kwargs)
    if isinstance(target, models.DateTimeField):
        return serializers.DateTimeField(**kwargs)
    if isinstance(target, models.DateField):
        return serializers.DateField(**kwargs)
    if isinstance(target, models.BooleanField):
        return serializers.BooleanField(**kwargs)
    if isinstance(target, models.IntegerField | models.BigIntegerField | models.PositiveIntegerField):
        return serializers.IntegerField(**kwargs)
    if isinstance(target, models.FloatField):
        return serializers.FloatField(**kwargs)
    if isinstance(target, models.JSONField):
        return serializers.JSONField(**kwargs)
    return serializers.CharField(**kwargs)


def model_schema(
    model: type[models.Model],
    name: str,
    *,
    exclude=(),
    only=None,
    extra: dict | None = None,
    help_texts: dict | None = None,
    doc: str = "",
):
    """
    Serializer de documentation reproduisant `model_dict(instance, exclude=..., only=...)` :
    memes colonnes, FK sous leur nom de colonne (`guichet_id`), memes types JSON.
    `extra` ajoute les cles composees par la vue (relations incluses, compteurs) ;
    `help_texts` documente des colonnes existantes.
    """
    attrs: dict = {}
    hidden = getattr(model, "API_HIDDEN_FIELDS", ())
    for field in model._meta.concrete_fields:
        if field.attname in exclude or field.name in exclude:
            continue
        if only is None and (field.attname in hidden or field.name in hidden):
            continue
        if only is not None and field.attname not in only and field.name not in only:
            continue
        attrs[field.attname] = _doc_field(field)
        if help_texts and field.attname in help_texts:
            attrs[field.attname].help_text = help_texts[field.attname]
    attrs.update(extra or {})
    attrs["__doc__"] = doc or f"Enregistrement `{model.__name__}` tel qu'expose par l'API."
    attrs["__module__"] = model.__module__
    return type(name, (serializers.Serializer,), attrs)


def doc_serializer(name: str, fields: dict, doc: str = ""):
    """Serializer de documentation nomme (composant OpenAPI `name`)."""
    return type(name, (serializers.Serializer,), {**fields, "__doc__": doc or name, "__module__": __name__})


# --- Raccourci extend_schema ----------------------------------------------------------------------

_UNSET = object()


def api_doc(
    *,
    tag: str,
    summary: str,
    operation_id: str,
    description: str = "",
    request=_UNSET,
    responses: dict,
    errors_: tuple[int, ...] = (),
    parameters=None,
    auth=None,
    examples=None,
):
    """`extend_schema` avec les conventions du contrat : tag francais, erreurs explicites en plus des implicites."""
    all_responses = dict(responses)
    for status in errors_:
        all_responses.setdefault(status, error_response(status))
    kwargs = {
        "tags": [tag],
        "summary": summary,
        "description": description or None,
        "operation_id": operation_id,
        "responses": all_responses,
        "parameters": parameters or None,
        "auth": auth,
        "examples": examples or None,
    }
    kwargs = {k: v for k, v in kwargs.items() if v is not None}
    if request is not _UNSET:
        kwargs["request"] = request  # None : operation sans corps
    return extend_schema(**kwargs)


# --- AutoSchema du projet -----------------------------------------------------------------------------


class ApiAutoSchema(AutoSchema):
    """AutoSchema qui connait les conventions de `core.views.ApiView`."""

    def _is_public(self) -> bool:
        return any(isinstance(p, AllowAny) for p in self.view.get_permissions())

    def _applies_permission(self) -> bool:
        required = getattr(self.view, "required_permission", None)
        if isinstance(required, dict):
            return self.method in required
        return bool(required)

    def get_auth(self):
        if self._is_public():
            # Route publique : session facultative si la vue adapte sa reponse a l'appelant
            # (vues de lecture publique dont les ecritures sont authentifiees).
            return SESSION_OPTIONAL if not getattr(self.view, "public", False) else []
        return super().get_auth()

    def map_parsers(self):
        # Toutes les routes JSON documentent `application/json` seulement ; les televersements
        # et le callback USSD declarent explicitement leur type de contenu.
        media_types = super().map_parsers()
        return [m for m in media_types if m == "application/json"] or media_types

    def get_operation(self, path, path_regex, path_prefix, method, registry):
        operation = super().get_operation(path, path_regex, path_prefix, method, registry)
        if operation is None:
            return None
        implicit = [429]
        if not self._is_public():
            implicit.append(401)
        if self._applies_permission():
            implicit.append(403)
        body_types = operation.get("requestBody", {}).get("content", {})
        if "application/json" in body_types or "multipart/form-data" in body_types:
            implicit.append(400)  # corps valide (ou fichier controle) ; le callback USSD, lui, ne valide rien
        error_ref = self.resolve_serializer(Error, "response").ref
        responses = operation.setdefault("responses", {})
        for status in implicit:
            responses.setdefault(
                str(status),
                {"content": {"application/json": {"schema": error_ref}}, "description": ERROR_DESCRIPTIONS[status]},
            )
        operation["responses"] = dict(sorted(responses.items()))
        return operation


# --- Post-traitement -----------------------------------------------------------------------------------

_PATH_PARAM = re.compile(r"{([a-z0-9_]+)}")


def _camel(name: str) -> str:
    head, *rest = name.split("_")
    return head + "".join(part.title() for part in rest)


def camelize_path_parameters(result, generator, request, public):
    """`{assignment_id}` -> `{assignmentId}` : noms de parametres de chemin alignes sur le reste du contrat."""
    paths = {}
    for path, item in result.get("paths", {}).items():
        new_path = _PATH_PARAM.sub(lambda m: "{" + _camel(m.group(1)) + "}", path)
        for operation in item.values():
            if not isinstance(operation, dict):
                continue
            for parameter in operation.get("parameters", []):
                if parameter.get("in") == "path":
                    parameter["name"] = _camel(parameter["name"])
        paths[new_path] = item
    result["paths"] = paths
    return result
