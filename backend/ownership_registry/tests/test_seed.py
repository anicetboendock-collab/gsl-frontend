"""Seed de demonstration : donnees « EXEMPLE », un dossier par statut, idempotent, retire par --reset-demo."""

import pytest

from core.demo import ownership_registry_seed as seed
from core.demo.runtime import seeding_side_effects
from ownership_registry import journal
from ownership_registry.models import Declaration, RegistryCompany


@pytest.mark.django_db
def test_seed_creates_examples_and_is_idempotent(object_storage, django_capture_on_commit_callbacks):
    logs = []
    with django_capture_on_commit_callbacks(execute=True), seeding_side_effects():
        seed.seed_ownership_registry(None, logs.append)
    statuses = dict(Declaration.objects.values_list("company__name", "status"))
    assert statuses["Pêcheries du Lac Tumba (EXEMPLE) SARL"] == "PROPOSITION"
    assert statuses["Boulangerie Lisanga (EXEMPLE) SARL"] == "DEPOSEE"
    assert statuses["Imprimerie du Kasaï (EXEMPLE) SARL"] == "INCOMPLETE"
    assert statuses["Agro-Mayombe (EXEMPLE) SA"] == "EN_RECOURS"
    lac = Declaration.objects.get(company__name__startswith="Pêcheries")
    assert lac.computation["indicator1"]["display"] == "75,00 %" and lac.computation["pcr"]["display"] == "61,00 %"
    assert all(c.is_example for c in RegistryCompany.objects.all())
    count = Declaration.objects.count()
    with django_capture_on_commit_callbacks(execute=True), seeding_side_effects():
        seed.seed_ownership_registry(None, logs.append)
    assert Declaration.objects.count() == count
    assert journal.verify()[0] is True
    from accounts.models import User

    users = list(User.objects.filter(email__in=seed.all_emails()))
    assert seed.reset_ownership_registry(users) == 4
    assert not RegistryCompany.objects.exists()


@pytest.mark.django_db
def test_seed_skipped_when_module_closed(settings):
    settings.OWNERSHIP_REGISTRY_ENABLED = False
    logs = []
    seed.seed_ownership_registry(None, logs.append)
    assert "module fermé" in logs[0] and not RegistryCompany.objects.exists()


def test_seed_drafts_declare_a_legal_rep_phone_for_sms_signature():
    """Kanyama (« Brouillon ») et les autres dossiers du seed signent par SMS : telephone du representant legal en section A."""
    from kyu.validation import normalize_phone

    company = seed._company("Kanyama Equipements Industriels SARL", "CD/KNG/RCCM/21-B-07001", "Fourniture d'équipements industriels")
    phone = normalize_phone(company["legal_rep_phone"])
    assert phone and phone.startswith("+24399000")
