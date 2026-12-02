"""Lot 2a : champs facultatifs ajoutes aux fiches (niveau precis de l'etudiant, domaines complementaires du laboratoire)."""

from registration.definitions import CURRENT
from registration.testing import sample_answers
from registration.validation import validate_answers
from sujets import referentiels as ref

ETU, LABO = CURRENT["ETUDIANT"], CURRENT["LABORATOIRE"]


def test_new_fields_are_optional_and_at_the_end_of_their_section():
    for definition, name, section in ((ETU, "niveau_etudes_precis", "2"), (LABO, "domaines_secondaires", "3")):
        f = definition.get_field(name)
        assert f is not None and f.required is False
        assert definition.section_of(name).id == section
        assert definition.section_of(name).fields[-1].name == name


def test_old_fiches_without_the_new_fields_stay_valid():
    for definition, name in ((ETU, "niveau_etudes_precis"), (LABO, "domaines_secondaires")):
        answers = sample_answers(definition)
        answers.pop(name, None)
        cleaned = validate_answers(definition, answers)
        assert name not in cleaned or cleaned[name] in (None, "", [])


def test_new_fields_accept_the_shared_vocabulary_only():
    import pytest

    from core.errors import ValidationError

    assert {o.value for o in ETU.get_field("niveau_etudes_precis").options} <= set(ref.NIVEAUX_ETUDES)
    validate_answers(ETU, {**sample_answers(ETU), "niveau_etudes_precis": "M2"})
    validate_answers(LABO, {**sample_answers(LABO), "domaines_secondaires": ["TEXTILE_CUIR", "SANTE"]})
    with pytest.raises(ValidationError):
        validate_answers(ETU, {**sample_answers(ETU), "niveau_etudes_precis": "BAC"})
    with pytest.raises(ValidationError):
        validate_answers(LABO, {**sample_answers(LABO), "domaines_secondaires": ["INCONNU"]})
