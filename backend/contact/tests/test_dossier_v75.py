"""Dossier des contenus v7.5 : fiches B8 (investisseurs de Cash-Flow Direct) et B17 (convention des donneurs d'ordre)."""

import pytest
from django.core import mail

from contact.catalog import CFD_INVESTOR_TYPES, FormKind, Subject
from contact.models import ContactMessage, FormSubmission, RoutingRule
from contact.tests.test_public import contact_payload

pytestmark = [pytest.mark.django_db, pytest.mark.urls("contact.tests.urls")]
API = "/api/v1"
URL = f"{API}/formulaires/cash-flow-direct-investisseurs"
PAYLOAD = {
    "fullName": "Mbuyi Tshibangu",
    "email": "mbuyi@example.cd",
    "phone": "+243 81 000 0000",
    "investorType": "Particuliers",
    "consent": True,
}


def test_labels_follow_the_wording_of_the_fiches():
    assert Subject.CFD_CONVENTION.label == "Donneur d'ordre : convention Cash-Flow Direct"
    assert FormKind.CFD_INVESTISSEUR.label == "Être informé de l'ouverture aux investisseurs de Cash-Flow Direct"
    assert "Particuliers" in CFD_INVESTOR_TYPES and "Diaspora congolaise" in CFD_INVESTOR_TYPES


def test_routing_rows_are_seeded_by_the_migration():
    rules = {(r.scope, r.code): r.email for r in RoutingRule.objects.all()}
    assert rules[("FORM", "CFD_INVESTISSEUR")] == "partenariats@generationcontenulocal.cd"
    assert rules[("SUBJECT", "CFD_CONVENTION")] == "contact@generationcontenulocal.cd"


def test_investor_registration_without_amount_is_stored_and_acknowledged(send):
    response = send(URL, PAYLOAD)
    assert response.status_code == 201, response.content
    submission = FormSubmission.objects.get(reference=response.json()["data"]["reference"])
    assert submission.kind == FormKind.CFD_INVESTISSEUR
    assert submission.payload["intended_amount"] == ""
    assert submission.routed_to == "partenariats@generationcontenulocal.cd"
    team, ack = mail.outbox
    assert team.to == ["partenariats@generationcontenulocal.cd"]
    assert "aucune collecte d'argent" in ack.body


@pytest.mark.parametrize(
    "override",
    [{"phone": ""}, {"investorType": "Spéculateur"}, {"intendedAmount": "x" * 121}, {"iban": "CD00"}],
)
def test_investor_registration_validation(send, override):
    assert send(URL, {**PAYLOAD, **override}).status_code == 400
    assert not FormSubmission.objects.exists()


def test_convention_subject_is_accepted_by_the_contact_form(send):
    response = send(f"{API}/contact/messages", contact_payload(audience="DONNEUR_ORDRE", subject="CFD_CONVENTION"))
    assert response.status_code == 201, response.content
    message = ContactMessage.objects.get(reference=response.json()["data"]["reference"])
    assert message.subject == Subject.CFD_CONVENTION
    assert message.routed_to == "contact@generationcontenulocal.cd"
