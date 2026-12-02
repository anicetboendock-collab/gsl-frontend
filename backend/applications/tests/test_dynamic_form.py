import pytest

from applications.dynamic_form import DEFAULT_APPLICATION_FORM_SCHEMA, validate_dynamic_form_data
from core.errors import ValidationError

CV = "c3d60e61-f061-4d68-bac9-2cf3181afbe2"


def _field(type_, **extra):
    return [{"name": "f", "label": "F", "type": type_, "required": extra.pop("required", True), **extra}]


def test_default_schema_reports_every_missing_required_field():
    with pytest.raises(ValidationError) as exc:
        validate_dynamic_form_data(DEFAULT_APPLICATION_FORM_SCHEMA, {"university": "", "skills": None}, "STUDENT")
    assert exc.value.message == "Le formulaire contient des erreurs."
    assert exc.value.issues == {n: "Champ obligatoire." for n in ("university", "faculty", "program", "level", "cv")}


def test_default_schema_cleans_and_drops_unknown_keys():
    data = {"university": " UNIKIN ", "faculty": "Poly", "program": "Mines", "level": "MASTER", "cv": CV, "extra": 1, "memoire": ""}
    assert validate_dynamic_form_data(DEFAULT_APPLICATION_FORM_SCHEMA, data, "STUDENT") == {
        "university": "UNIKIN", "faculty": "Poly", "program": "Mines", "level": "MASTER", "cv": CV,
    }


def test_researcher_fields_replace_student_fields():
    with pytest.raises(ValidationError) as exc:
        validate_dynamic_form_data(DEFAULT_APPLICATION_FORM_SCHEMA, {"university": "UNIKIN"}, "RESEARCHER")
    assert exc.value.issues == {n: "Champ obligatoire." for n in ("institution", "grade", "highest_degree", "research_domains", "cv")}
    data = {
        "institution": " CRGM ", "grade": "Chef de travaux", "highest_degree": "Doctorat", "research_domains": "Hydrogeologie",
        "cv": CV, "university": "ignoree", "level": "MASTER",
    }
    assert validate_dynamic_form_data(DEFAULT_APPLICATION_FORM_SCHEMA, data, "RESEARCHER") == {
        "institution": "CRGM", "grade": "Chef de travaux", "highest_degree": "Doctorat", "research_domains": "Hydrogeologie", "cv": CV,
    }


def test_fields_without_profiles_apply_to_everyone():
    schema = [{"name": "a", "label": "A", "type": "text", "required": True}]
    for profile in (None, "STUDENT", "RESEARCHER"):
        with pytest.raises(ValidationError):
            validate_dynamic_form_data(schema, {}, profile)


@pytest.mark.parametrize(
    ("schema", "value", "expected"),
    [
        (_field("number"), "12", 12),
        (_field("number"), " 1.5 ", 1.5),
        (_field("number"), True, 1),
        (_field("number"), [], 0),
        (_field("number"), ["7"], 7),
        (_field("date"), "2026-03-01", "2026-03-01T00:00:00.000Z"),
        (_field("date"), "2026-03-01T10:20:30.123+01:00", "2026-03-01T09:20:30.123Z"),
        (_field("date"), 0, "1970-01-01T00:00:00.000Z"),
        (_field("checkbox"), [], True),
        (_field("checkbox"), 0, False),
        (_field("select", options=["A", "B"]), "A", "A"),
        (_field("multiselect", options=["A", "B"]), ["A", "B"], ["A", "B"]),
        (_field("file"), CV.upper(), CV.upper()),
    ],
)
def test_values_are_typed_like_javascript(schema, value, expected):
    assert validate_dynamic_form_data(schema, {"f": value}) == {"f": expected}


@pytest.mark.parametrize(
    ("schema", "value", "message"),
    [
        (_field("text"), 5, "Valeur texte attendue."),
        (_field("textarea", maxLength=3), "abcd", "Maximum 3 caracteres."),
        (_field("number"), "abc", "Valeur numerique attendue."),
        (_field("number"), {}, "Valeur numerique attendue."),
        (_field("date"), "pas une date", "Date invalide."),
        (_field("select", options=["A"]), "B", "Valeur non autorisee."),
        (_field("multiselect", options=["A"]), ["A", "C"], "Valeurs non autorisees."),
        (_field("multiselect", options=["A"]), "A", "Valeurs non autorisees."),
        (_field("file"), "../../etc/passwd", "Reference de document invalide."),
    ],
)
def test_invalid_values_are_reported_per_field(schema, value, message):
    with pytest.raises(ValidationError) as exc:
        validate_dynamic_form_data(schema, {"f": value})
    assert exc.value.issues == {"f": message}


def test_optional_empty_values_are_skipped():
    assert validate_dynamic_form_data(_field("number", required=False), {"f": ""}) == {}
