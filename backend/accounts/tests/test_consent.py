"""
Consentement a l'inscription (dossier des contenus v1.8, mode d'emploi §4 et note p. 62) :
case « J'accepte les Conditions d'utilisation et la Politique de confidentialite » obligatoire
cote serveur sur tout formulaire d'inscription, journal en ajout seul avec la version des textes.
Profils ajoutes : detenteur de technologie, laboratoire ou centre de recherche.
"""
import pytest
from django.db import DatabaseError, transaction

from accounts.consent import privacy_version, terms_version
from accounts.models import User, UserConsent
from research.models import ResearchCenter, ResearchCenterMember
from technologies.models import TechHolderProfile

pytestmark = pytest.mark.django_db

PASSWORD = "Ch4ng3-M0i-Svp!"


def _register(client, **body):
    payload = {"email": "nouveau@test.cd", "password": PASSWORD, "fullName": "Nouveau Compte", "role": "COMPANY", **body}
    return client.post("/api/v1/auth/register", payload, format="json")


@pytest.mark.parametrize("accept", [None, False, "non"])
def test_registration_without_consent_is_refused_and_creates_nothing(client, accept):
    body = {} if accept is None else {"acceptTerms": accept}
    response = _register(client, **body)
    assert response.status_code == 400
    assert not User.objects.filter(email="nouveau@test.cd").exists()


def test_registration_records_consent_with_text_versions(client):
    response = _register(client, acceptTerms=True)
    assert response.status_code == 201, response.content
    user = User.objects.get(email="nouveau@test.cd")
    consent = UserConsent.objects.get(user=user)
    assert consent.context == "REGISTER"
    assert (consent.terms_version, consent.privacy_version) == (terms_version(), privacy_version())
    assert consent.accepted_at and consent.ip_hash and consent.ip_hash != "127.0.0.1"


def test_consent_log_is_append_only(client):
    _register(client, acceptTerms=True)
    consent = UserConsent.objects.get()
    with pytest.raises(DatabaseError), transaction.atomic():
        UserConsent.objects.filter(id=consent.id).update(terms_version="0")
    with pytest.raises(DatabaseError), transaction.atomic():
        UserConsent.objects.filter(id=consent.id).delete()


def test_kyu_registration_requires_consent(client):
    body = {"email": "etu@test.cd", "phone": "0812345678", "password": "Inscript!0n-KYU-2026", "acceptDataPolicy": True}
    device = {"HTTP_X_DEVICE_ID": "device-abcdef0123456789"}
    assert client.post("/api/v1/kyu/inscription", body, format="json", **device).status_code == 400
    response = client.post("/api/v1/kyu/inscription", {**body, "acceptTerms": True}, format="json", **device)
    assert response.status_code == 201, response.content
    assert UserConsent.objects.get(user__email="etu@test.cd").context == "REGISTER_KYU"


def test_tech_holder_self_registers_with_profile(client):
    response = _register(
        client,
        email="brevets@techno.example",
        role="TECH_HOLDER",
        organization="Procedes Andins SA",
        holderType="INDUSTRIAL_COMPANY",
        country="Perou",
        acceptTerms=True,
    )
    assert response.status_code == 201, response.content
    user = User.objects.get(email="brevets@techno.example")
    assert list(user.roles.values_list("role", flat=True)) == ["TECH_HOLDER"]
    profile = TechHolderProfile.objects.get(user=user)
    assert (profile.organization, profile.holder_type, profile.country) == ("Procedes Andins SA", "INDUSTRIAL_COMPANY", "Perou")


def test_laboratory_self_registers_as_pending_research_center(client):
    assert _register(client, email="labo@unikin.cd", role="RESEARCH_CENTER", acceptTerms=True).status_code == 400  # nom requis
    response = _register(
        client,
        email="labo@unikin.cd",
        role="RESEARCH_CENTER",
        organization="Laboratoire de Chimie Appliquee",
        organizationAcronym="LCA",
        acceptTerms=True,
    )
    assert response.status_code == 201, response.content
    user = User.objects.get(email="labo@unikin.cd")
    assert list(user.roles.values_list("role", flat=True)) == ["RESEARCH_CENTER"]
    center = ResearchCenter.objects.get(name="Laboratoire de Chimie Appliquee")
    assert center.status == "PENDING" and center.acronym == "LCA" and center.contact_email == "labo@unikin.cd"
    assert ResearchCenterMember.objects.filter(center=center, user=user).exists()
