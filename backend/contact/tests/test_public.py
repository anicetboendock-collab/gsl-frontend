"""Formulaires publics : validation stricte, anti-abus, routage, accuses de reception."""

import base64
import hashlib
import json

import pytest
from django.core import mail

from contact import services
from contact.catalog import FormKind, RoutingScope, Subject, default_routing_email
from contact.models import ContactMessage, FormSubmission, RoutingRule
from core.altcha import create_challenge

pytestmark = [pytest.mark.django_db, pytest.mark.urls("contact.tests.urls")]
API = "/api/v1"


def contact_payload(**extra):
    return {
        "fullName": "Mbuyi Kabasele",
        "organization": "Université de Kinshasa",
        "function": "Doctorant",
        "email": "Mbuyi.K@example.cd",
        "phone": "+243 82 000 0000",
        "audience": "ETUDIANT",
        "subject": "ETUDIANT",
        "message": "Je souhaite connaître le calendrier du Campus Tour.",
        "consent": True,
        **extra,
    }


def solve(challenge: dict) -> str:
    for n in range(challenge["maxnumber"] + 1):
        if hashlib.sha256(f"{challenge['salt']}{n}".encode()).hexdigest() == challenge["challenge"]:
            return base64.b64encode(json.dumps({**challenge, "number": n}).encode()).decode()
    raise AssertionError("defi insoluble")


# --- Contact ---------------------------------------------------------------------------------------------------


def test_contact_message_is_stored_routed_and_acknowledged(send):
    response = send(f"{API}/contact/messages", contact_payload())
    assert response.status_code == 201, response.content
    reference = response.json()["data"]["reference"]
    message = ContactMessage.objects.get(reference=reference)
    assert message.email == "mbuyi.k@example.cd"
    assert message.routed_to == "contact@generationcontenulocal.cd"
    assert message.status == "NEW" and message.consent_at and len(message.ip_hash) == 64
    team, ack = mail.outbox
    assert team.to == ["contact@generationcontenulocal.cd"] and reference in team.subject
    assert "calendrier du Campus Tour" in team.body
    assert ack.to == ["mbuyi.k@example.cd"]
    assert "Nous répondons sous 5 jours ouvrables." in ack.body
    # L'accuse ne reprend jamais le texte saisi (aucun relais de courriel indesirable).
    assert "Campus Tour." not in ack.body and "Mbuyi" not in ack.body


@pytest.mark.parametrize(
    ("subject", "address"),
    [
        ("TECHNIQUE", "support@generationcontenulocal.cd"),
        ("DONNEES", "protection.donnees@generationcontenulocal.cd"),
        ("ABUS", "contact@generationcontenulocal.cd"),
        ("MANQUEMENT", "contact@generationcontenulocal.cd"),
    ],
)
def test_default_routing_by_subject(send, subject, address):
    response = send(f"{API}/contact/messages", contact_payload(subject=subject, audience="UTILISATEUR"))
    assert response.status_code == 201
    assert ContactMessage.objects.get().routed_to == address
    assert mail.outbox[0].to == [address]


def test_confidential_subject_is_flagged(send):
    send(f"{API}/contact/messages", contact_payload(subject="ABUS", audience="AUTRE"))
    team, ack = mail.outbox
    assert "(confidentiel)" in team.subject
    assert "Votre signalement reste confidentiel." in ack.body


def test_admin_routing_rule_overrides_default(send):
    RoutingRule.objects.update_or_create(scope="SUBJECT", code="PRESSE", defaults={"email": "presse@generationcontenulocal.cd"})
    send(f"{API}/contact/messages", contact_payload(subject="PRESSE", audience="PRESSE"))
    assert ContactMessage.objects.get().routed_to == "presse@generationcontenulocal.cd"


def test_default_routing_without_any_rule():
    RoutingRule.objects.all().delete()
    assert services.routing_email("SUBJECT", Subject.TECHNIQUE) == "support@generationcontenulocal.cd"
    assert services.routing_email("FORM", FormKind.NMVF) == "contact@generationcontenulocal.cd"


@pytest.mark.parametrize(
    "override",
    [
        {"consent": False},
        {"consent": None},
        {"subject": "INCONNU"},
        {"audience": "ROBOT"},
        {"email": "pas-une-adresse"},
        {"phone": "appelez-moi"},
        {"message": "court"},
        {"message": "x" * 5001},
        {"fullName": "A"},
        {"fullName": "x" * 121},
        {"message": "Bonjour <script>alert(1)</script> message suffisamment long"},
        {"message": "Bonjour <b>gras</b> et message suffisamment long"},
        {"organization": "Societe &lt;b&gt;"},
        {"message": "Caractere de controle \x00 dans un message assez long"},
        {"isAdmin": True},
    ],
)
def test_contact_validation_is_strict(send, override):
    response = send(f"{API}/contact/messages", contact_payload(**override))
    assert response.status_code == 400, override
    assert not ContactMessage.objects.exists() and not mail.outbox


def test_missing_consent_is_rejected(send):
    payload = contact_payload()
    del payload["consent"]
    assert send(f"{API}/contact/messages", payload).status_code == 400


def test_plain_text_with_angle_brackets_math_is_accepted(send):
    response = send(f"{API}/contact/messages", contact_payload(message="Un rendement 3 < 5 et 7 > 2, est-ce normal ?"))
    assert response.status_code == 201


def test_honeypot_fakes_success_without_storing_or_sending(send):
    response = send(f"{API}/contact/messages", contact_payload(website="http://spam.example"))
    assert response.status_code == 201
    assert response.json()["data"]["reference"].startswith("MSG-")
    assert not ContactMessage.objects.exists() and not mail.outbox


def test_altcha_is_required_when_enabled(send, settings):
    settings.ALTCHA_ENABLED = True
    assert send(f"{API}/contact/messages", contact_payload()).status_code == 400
    assert send(f"{API}/contact/messages", contact_payload(altcha="pas-du-base64")).status_code == 400
    solution = solve(create_challenge())
    assert send(f"{API}/contact/messages", contact_payload(altcha=solution)).status_code == 201
    # Une solution ne sert qu'une fois.
    assert send(f"{API}/contact/messages", contact_payload(altcha=solution)).status_code == 400
    assert ContactMessage.objects.count() == 1


def test_altcha_challenge_route_is_reachable(client):
    challenge = client.get(f"{API}/anti-robot/defi").json()
    assert challenge["algorithm"] == "SHA-256" and challenge["signature"]


def test_rate_limit_per_route_and_ip(send):
    for _ in range(5):
        assert send(f"{API}/contact/messages", contact_payload()).status_code == 201
    response = send(f"{API}/contact/messages", contact_payload())
    assert response.status_code == 429 and response.json()["error"]["code"] == "RATE_LIMITED"
    # Une autre IP n'est pas concernee.
    assert send(f"{API}/contact/messages", contact_payload(), HTTP_X_FORWARDED_FOR="10.0.0.9").status_code == 201


def test_global_rate_limit_across_forms(send, monkeypatch, as_role):
    monkeypatch.setattr(services, "GLOBAL_SUBMIT_LIMIT", (2, 3600))
    assert send(f"{API}/contact/messages", contact_payload()).status_code == 201
    assert send(f"{API}/formulaires/newsletter", {"list": "AGENDA", "email": "a@example.cd", "consent": True}).status_code == 202
    assert send(f"{API}/formulaires/pack-maturite", PAYLOADS[FormKind.PACK_MATURITE]).status_code == 429
    # La limite globale s'applique aussi a un visiteur connecte (meme IP).
    c, _ = as_role("STUDENT")
    assert send(f"{API}/contact/messages", contact_payload(), api_client=c).status_code == 429


# --- Autres formulaires ----------------------------------------------------------------------------------------

BASE = {"fullName": "Kalala Ilunga", "email": "kalala@example.cd", "consent": True}
PAYLOADS = {
    FormKind.PACK_MATURITE: {**BASE, "company": "Kamoto Mining SA"},
    FormKind.DEMANDE_PRESENTATION: {**BASE, "company": "Kamoto Mining SA", "function": "Directeur des achats"},
    FormKind.DIAGNOSTIC: {
        **BASE,
        "company": "Kamoto Mining SA",
        "function": "Responsable conformité",
        "sector": "Mines",
        "message": "Nous voulons un diagnostic préventif.",
    },
    FormKind.RENDEZ_VOUS_INVESTISSEUR: {
        **BASE,
        "organization": "Fonds Impact RDC",
        "investorType": "Investisseurs de la diaspora congolaise",
        "preferredPeriod": "Novembre 2026",
    },
    FormKind.PRESENTATION_PROGRAMME: {
        **BASE,
        "organization": "Banque du Kivu",
        "investorType": "Banques et institutions financières",
    },
    FormKind.CAMPUS_TOUR: {
        **BASE,
        "institutionName": "Université de Lubumbashi",
        "province": "Haut-Katanga",
        "function": "Vice-recteur",
        "phone": "+243 99 000 0000",
        "studentCount": 12000,
        "preferredPeriod": "Mars 2027",
    },
    FormKind.AMBASSADEUR: {
        **BASE,
        "university": "Université de Kisangani",
        "faculty": "Sciences agronomiques",
        "studyLevel": "Master 1",
        "province": "Tshopo",
        "motivation": "Je veux faire connaître le Programme dans ma faculté.",
    },
    FormKind.NMVF: {
        **BASE,
        "profile": "Entrepreneur congolais, y compris de la diaspora",
        "projectName": "Briques de terre stabilisée",
        "projectDescription": "Production de briques compressées à faible coût pour le logement.",
        "technologyValidation": "Prototype testé six mois sur un chantier réel à Mbanza-Ngungu.",
        "strategicPole": "Matériaux de construction",
        "zone": "Espace Congo Ouest",
        "team": "Deux ingénieurs et un technicien.",
        "companyStatus": "Société constituée (MPME)",
    },
    FormKind.PARTENARIAT: {
        **BASE,
        "organization": "Université de Mbandaka",
        "organizationType": "Université",
        "function": "Recteur",
        "partnershipType": "Accueillir une étape du Campus Tour",
        "city": "Mbandaka",
        "message": "Nous proposons d'accueillir une étape en mai.",
    },
    FormKind.CFD_INVESTISSEUR: {
        **BASE,
        "phone": "+243 81 000 0000",
        "investorType": "Diaspora congolaise",
        "intendedAmount": "10 000 USD",
    },
}
SLUGS = {
    FormKind.PACK_MATURITE: "pack-maturite",
    FormKind.DEMANDE_PRESENTATION: "demande-presentation",
    FormKind.DIAGNOSTIC: "diagnostic",
    FormKind.RENDEZ_VOUS_INVESTISSEUR: "rendez-vous-investisseur",
    FormKind.PRESENTATION_PROGRAMME: "presentation-programme",
    FormKind.CAMPUS_TOUR: "campus-tour",
    FormKind.AMBASSADEUR: "ambassadeur",
    FormKind.NMVF: "nmvf",
    FormKind.PARTENARIAT: "partenariat",
    FormKind.CFD_INVESTISSEUR: "cash-flow-direct-investisseurs",
}


@pytest.mark.parametrize("kind", list(FormKind))
def test_every_form_is_stored_with_its_payload(send, kind):
    response = send(f"{API}/formulaires/{SLUGS[kind]}", PAYLOADS[kind])
    assert response.status_code == 201, response.content
    submission = FormSubmission.objects.get(reference=response.json()["data"]["reference"])
    assert submission.kind == kind and submission.full_name == "Kalala Ilunga"
    mailbox = default_routing_email(RoutingScope.FORM, kind)
    assert submission.routed_to == mailbox
    assert not {"consent", "altcha", "website"} & set(submission.payload)
    assert submission.payload["email"] == "kalala@example.cd"
    team, ack = mail.outbox
    assert team.to == [mailbox] and ack.to == ["kalala@example.cd"]


@pytest.mark.parametrize("kind", list(FormKind))
def test_every_form_rejects_unknown_fields_and_missing_consent(send, kind):
    assert send(f"{API}/formulaires/{SLUGS[kind]}", {**PAYLOADS[kind], "role": "ADMIN"}).status_code == 400
    assert send(f"{API}/formulaires/{SLUGS[kind]}", {**PAYLOADS[kind], "consent": False}).status_code == 400
    assert not FormSubmission.objects.exists()


@pytest.mark.parametrize(
    ("kind", "override"),
    [
        (FormKind.CAMPUS_TOUR, {"province": "Atlantide"}),
        (FormKind.CAMPUS_TOUR, {"studentCount": 0}),
        (FormKind.NMVF, {"zone": "Zone Nord"}),
        (FormKind.NMVF, {"companyStatus": "Multinationale"}),
        (FormKind.PRESENTATION_PROGRAMME, {"investorType": "Spéculateur"}),
        (FormKind.PARTENARIAT, {"partnershipType": "Soirée privée"}),
        (FormKind.AMBASSADEUR, {"motivation": "Trop court"}),
    ],
)
def test_form_choice_and_length_rules(send, kind, override):
    assert send(f"{API}/formulaires/{SLUGS[kind]}", {**PAYLOADS[kind], **override}).status_code == 400


def test_form_honeypot(send):
    response = send(f"{API}/formulaires/nmvf", {**PAYLOADS[FormKind.NMVF], "website": "x"})
    assert response.status_code == 201 and response.json()["data"]["reference"].startswith("FRM-")
    pack = send(f"{API}/formulaires/pack-maturite", {**PAYLOADS[FormKind.PACK_MATURITE], "website": "x"})
    assert pack.json()["data"]["packAvailable"] is False
    assert not FormSubmission.objects.exists() and not mail.outbox


def test_pack_request_before_publication_is_kept_pending(send):
    response = send(f"{API}/formulaires/pack-maturite", PAYLOADS[FormKind.PACK_MATURITE])
    data = response.json()["data"]
    assert data["packAvailable"] is False and data["downloadUrl"] is None
    assert "vous sera envoyé par courriel dès sa publication" in mail.outbox[1].body
    assert FormSubmission.objects.get().document_sent_at is None
