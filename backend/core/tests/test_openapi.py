"""Contrat d'interface OpenAPI (jalon J1) : genere sans avertissement, valide, et couvre les routes cles."""
import pytest
from drf_spectacular.drainage import GENERATOR_STATS
from drf_spectacular.generators import SchemaGenerator
from drf_spectacular.validation import validate_schema

KEY_OPERATIONS = [
    ("/auth/login", "post"),
    ("/auth/me", "get"),
    ("/guichets", "get"),
    ("/guichets/{id}", "get"),
    ("/candidatures", "post"),
    ("/documents", "post"),
    ("/documents/download", "get"),
    ("/admin/roles/{assignmentId}", "delete"),
    ("/arbitrage/entites/{id}/decisions", "post"),
    ("/collecte/synchronisation", "post"),
    ("/ussd/callback", "post"),
    ("/doleances", "post"),
    ("/health", "get"),
    # Module Sujets (livrable du 7 novembre 2026).
    ("/sujets", "get"),
    ("/sujets/{code}", "get"),
]


@pytest.fixture(scope="module")
def schema():
    GENERATOR_STATS.reset()
    generated = SchemaGenerator().get_schema(request=None, public=True)
    warnings, errors = dict(GENERATOR_STATS._warn_cache), dict(GENERATOR_STATS._error_cache)
    GENERATOR_STATS.reset()
    return generated, warnings, errors


def test_schema_generates_without_warning_and_is_valid(schema):
    generated, warnings, errors = schema
    assert not errors, errors
    assert not warnings, warnings
    validate_schema(generated)


def test_key_operations_are_documented_with_error_envelope(schema):
    paths = schema[0]["paths"]
    for path, method in KEY_OPERATIONS:
        assert method in paths.get(path, {}), f"{method.upper()} {path} absent de la specification"
    login = paths["/auth/login"]["post"]
    assert "security" not in login  # route publique
    assert login["responses"]["423"]["content"]["application/json"]["schema"] == {"$ref": "#/components/schemas/Error"}
    me = paths["/auth/me"]["get"]
    assert me["security"] == [{"cookieAuth": []}, {"bearerAuth": []}]
    assert "401" in me["responses"] and "429" in me["responses"]
    assert "multipart/form-data" in paths["/documents"]["post"]["requestBody"]["content"]
    assert "text/plain" in paths["/ussd/callback"]["post"]["responses"]["200"]["content"]


def test_every_operation_has_a_french_tag_summary_and_unique_id(schema):
    operations = [op for item in schema[0]["paths"].values() for op in item.values()]
    ids = [op["operationId"] for op in operations]
    assert len(ids) == len(set(ids))
    assert all(op.get("tags") and op.get("summary") for op in operations)


def test_schema_is_served_publicly(client, db):
    response = client.get("/api/docs/openapi.json")
    assert response.status_code == 200
    assert response.json()["info"]["version"] == "1.0.0"
