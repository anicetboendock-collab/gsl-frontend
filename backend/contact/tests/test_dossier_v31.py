"""Dossier des contenus v3.1 (fiche B12) : partenariats@, sponsoring@ et disponibilite du Pack Maturite 2027."""

import io

import pytest
from django.core import mail

from contact.catalog import Audience, RoutingScope, Subject, default_routing_email
from contact.models import ContactMessage, RoutingRule
from contact.tests.test_public import contact_payload

pytestmark = [pytest.mark.django_db, pytest.mark.urls("contact.tests.urls")]
API = "/api/v1"


def test_sponsor_audience_and_subject_use_the_exact_wording_of_b12():
    assert Audience.SPONSOR.label == "Entreprise souhaitant sponsoriser un événement"
    assert Subject.SPONSORING.label == (
        "Sponsoring du lancement, des ateliers, des journées fournisseurs, du Campus Tour ou du Local Content Share Award "
        "(Trophées du Contenu Local)"
    )


def test_default_routing_sends_partners_and_sponsors_to_their_mailboxes():
    assert default_routing_email(RoutingScope.SUBJECT, Subject.INVESTISSEUR) == "partenariats@generationcontenulocal.cd"
    assert default_routing_email(RoutingScope.SUBJECT, Subject.SPONSORING) == "sponsoring@generationcontenulocal.cd"
    assert default_routing_email(RoutingScope.SUBJECT, Subject.TECHNIQUE) == "support@generationcontenulocal.cd"
    assert default_routing_email(RoutingScope.SUBJECT, Subject.AUTRE) == "contact@generationcontenulocal.cd"
    # La migration de donnees a pose les deux regles.
    rules = dict(RoutingRule.objects.filter(scope="SUBJECT").values_list("code", "email"))
    assert rules["INVESTISSEUR"] == "partenariats@generationcontenulocal.cd"
    assert rules["SPONSORING"] == "sponsoring@generationcontenulocal.cd"


@pytest.mark.parametrize(
    ("audience", "subject", "mailbox"),
    [
        ("SPONSOR", "SPONSORING", "sponsoring@generationcontenulocal.cd"),
        ("INVESTISSEUR", "INVESTISSEUR", "partenariats@generationcontenulocal.cd"),
    ],
)
def test_contact_messages_are_routed_to_the_new_mailboxes(send, audience, subject, mailbox):
    response = send(f"{API}/contact/messages", contact_payload(audience=audience, subject=subject))
    assert response.status_code == 201, response.content
    message = ContactMessage.objects.get(reference=response.json()["data"]["reference"])
    assert message.routed_to == mailbox
    assert mail.outbox[0].to == [mailbox]


def test_pack_availability_is_public_and_follows_the_publication(client, as_role, django_capture_on_commit_callbacks):
    from documents.tests.conftest import make_pdf

    response = client.get(f"{API}/formulaires/pack-maturite/disponibilite")
    assert response.status_code == 200
    assert response.json()["data"] == {"available": False, "publishedAt": None}

    admin, _ = as_role("ADMIN")
    upload = io.BytesIO(make_pdf("Pack Maturite 2027"))
    upload.name = "pack-maturite-2027.pdf"
    with django_capture_on_commit_callbacks(execute=True):
        assert admin.post(f"{API}/admin/pack-maturite", {"file": upload}, format="multipart").status_code == 201
    data = client.get(f"{API}/formulaires/pack-maturite/disponibilite").json()["data"]
    assert data["available"] is True and data["publishedAt"]
