"""Profil Particuliers (dossier v7.5, p. 207-209) : fiche FE-GCL-PARTICULIER-2026, rubriques selon les usages."""

import datetime
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from conftest import TEST_PASSWORD
from core.permissions import AuthContext
from particuliers.models import ParentalAuthorization, ParticulierProfile

pytestmark = pytest.mark.django_db
API = "/api/v1/particulier"
FICHE = {
    "fullName": "Mukendi Tshibola Grâce", "sex": "FEMME", "ageRange": "36_50", "nationality": "Congolaise",
    "residence": "RDC, Kinshasa", "phone": "+243 810 000 111", "preferredLanguage": "LN",
    "usages": ["DONATEUR", "PORTEUR_IDEE", "PARENT"],
    "ideaSectorProvince": "Agroalimentaire, Kwilu", "ideaDescription": "Transformation du manioc en farine", "ideaStage": "INFORMELLE",
    "childName": "Mukendi Joël", "childAgeSchool": "15 ans, Institut Lumumba", "childRelationship": "Mère",
    "acceptTerms": True, "namePublication": "REFUSE", "newsletter": True,
}  # fmt: skip


def client_for(user, *roles):
    c = APIClient()
    c.force_authenticate(user=AuthContext(user_id=str(user.id), roles=list(roles) or list(user.roles.values_list("role", flat=True))))
    return c


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


def test_self_registration_as_particulier(client):
    body = {
        "email": "grace@test.cd", "password": TEST_PASSWORD, "fullName": "Grâce Mukendi", "role": "PARTICULIER",
        "acceptTerms": True, "acceptPolicies": True,
    }  # fmt: skip
    assert client.post("/api/v1/auth/register", body, format="json").status_code == 201
    assert User.objects.get(email="grace@test.cd").roles.filter(role="PARTICULIER").exists()


def test_fiche_drives_rubriques_and_keeps_child_data_encrypted(make_user):
    user = make_user("PARTICULIER")
    c = client_for(user)
    assert ok(c.get(f"{API}/fiche"))["completed"] is False
    assert c.put(f"{API}/fiche", {**FICHE, "usages": []}, format="json").status_code == 400  # au moins un usage
    assert c.put(f"{API}/fiche", {**FICHE, "ideaDescription": ""}, format="json").status_code == 400  # rubrique 4.2
    assert c.put(f"{API}/fiche", {**FICHE, "namePublication": ""}, format="json").status_code == 400  # donateurs
    fiche = ok(c.put(f"{API}/fiche", {**FICHE, "faithCommunity": "Hors usage"}, format="json"))
    assert fiche["reference"] == "FE-GCL-PARTICULIER-2026-000001" and fiche["childName"] == "Mukendi Joël"
    profile = ParticulierProfile.objects.get(user=user)
    assert "Joël" not in profile.child_encrypted and profile.faith_community == ""  # donnees minimales
    dashboard = ok(c.get(f"{API}/tableau-de-bord"))
    assert dashboard["rubriques"] == ["MES_DONS", "TRANSPARENCE", "MES_DOCUMENTS", "MON_IDEE", "ORIENTATION", "MON_ENFANT"]
    assert any("Aucune offre de placement" in r for r in dashboard["rules"])


def test_donations_are_matched_by_email_without_payment(make_user):
    from contact.models import HealthContribution

    user = make_user("PARTICULIER", email="donateur@test.cd")
    HealthContribution.objects.create(
        reference="CS-2026-000001", source="SITE", contributor_type="PARTICULIER", full_name="Donateur", country="RDC", city="Kinshasa",
        email="Donateur@Test.cd", amount=Decimal("50"), currency="USD", nature="DON", allocation="ECSM", wants_report=True,
        wants_attestation=False, public_listing=False, signature_name="Donateur", signed_on=datetime.date(2026, 10, 1),
        consent_at=timezone.now(), routed_to="sante@test.cd",
    )  # fmt: skip
    HealthContribution.objects.create(
        reference="CS-2026-000002", source="SITE", contributor_type="PARTICULIER", full_name="Autre", country="RDC", city="Kinshasa",
        email="autre@test.cd", amount=Decimal("10"), currency="USD", nature="DON", allocation="ECSM", wants_report=True,
        wants_attestation=False, public_listing=False, signature_name="Autre", signed_on=datetime.date(2026, 10, 1),
        consent_at=timezone.now(), routed_to="sante@test.cd",
    )  # fmt: skip
    assert [d["reference"] for d in ok(client_for(user).get(f"{API}/dons"))] == ["CS-2026-000001"]


def test_idea_orientation_mentoring_child_and_interest(make_user):
    user = make_user("PARTICULIER")
    admin = client_for(make_user("ADMIN"))
    c = client_for(user)
    idea = ok(
        c.post(
            f"{API}/idees", {"sectorProvince": "BTP, Kinshasa", "description": "Briques de terre compressée", "stage": "IDEE"}, format="json"
        ),
        201,
    )
    oriented = ok(
        admin.post(
            f"/api/v1/admin/particuliers/idees/{idea['id']}/orienter",
            {"orientation": "PARCOURS_MPME", "note": "Ouvrez un profil MPME"},
            format="json",
        )
    )
    assert oriented["status"] == "ORIENTED"
    assert ok(c.get(f"{API}/idees"))[0]["orientation"] == "PARCOURS_MPME"
    offer_body = {
        "domains": "Comptabilité",
        "experience": "20 ans",
        "availabilityLanguages": "4 h, français",
        "confidentialityEngagement": False,
        "noFeeEngagement": True,
    }
    assert c.put(f"{API}/mentorat", offer_body, format="json").status_code == 400
    assert ok(c.put(f"{API}/mentorat", {**offer_body, "confidentialityEngagement": True}, format="json"))["offer"]["confidentialitySignedAt"]
    auth = ok(
        c.post(
            f"{API}/enfant", {"childName": "Joël", "childAgeSchool": "15 ans", "childRelationship": "Père", "authorize": True}, format="json"
        ),
        201,
    )
    assert "Joël" not in ParentalAuthorization.objects.get().child_encrypted
    assert (
        ok(admin.post(f"/api/v1/admin/particuliers/autorisations/{auth['id']}/decision", {"status": "VALIDATED"}, format="json"))["status"]
        == "VALIDATED"
    )
    assert ok(c.post(f"{API}/cash-flow-direct/etre-informe"))["interested"] is True
    assert ok(admin.get("/api/v1/admin/particuliers"))["cashFlowInterests"] == 1


def test_other_profiles_have_no_particulier_access(make_user):
    for role in ("STUDENT", "COMPANY", "PARRAIN"):
        assert client_for(make_user(role)).get(f"{API}/tableau-de-bord").status_code == 403
    assert client_for(make_user("PARTICULIER")).get("/api/v1/admin/particuliers").status_code == 403
