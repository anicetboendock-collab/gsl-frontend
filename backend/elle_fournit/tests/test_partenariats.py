"""
Pages publiques Elle Fournit (note GCL-SITE-2026-11-EF, chapitres 1 et 6, annexe C.5) : formulaire « Je deviens
partenaire » / « Je suis acheteur » (protections des formulaires publics), suivi interne et regle de publication des
logos, export CSV protege, canaux ?canal= (AFF : affiche) jusqu'a la candidature validee.
"""

import uuid

import pytest
from django.core import mail
from django.db import ProgrammingError, connection, transaction
from rest_framework.test import APIClient

from core.models import AuditLog
from core.permissions import AuthContext
from elle_fournit import partenariats_services as services
from elle_fournit.models import ElleFournitApplication
from elle_fournit.partenariats import ElleFournitCanalAttribution, ElleFournitCanalVisit, ElleFournitPartnerRequest

pytestmark = [pytest.mark.django_db, pytest.mark.urls("elle_fournit.tests.urls_partenariats")]

API = "/api/v1"
ADMIN_LIST = f"{API}/admin/elle-fournit/demandes"


def payload(**extra):
    return {
        "kind": "PARTENAIRE",
        "organization": "Banque du Lualaba",
        "sector": "Banque",
        "organizationType": "PRIVEE",
        "contactName": "Kalala Mireille",
        "contactFunction": "Directrice RSE",
        "phone": "+243 812 000 000",
        "whatsapp": "+243 812 000 001",
        "email": "Mireille@Banque.cd",
        "formula": "ACTIVITE",
        "activity": "ACADEMIE",
        "message": "Nous souhaitons soutenir l'Académie.",
        "lang": "fr",
        "canal": "aff",
        "consent": True,
        **extra,
    }


@pytest.fixture
def send(client, django_capture_on_commit_callbacks):
    def _send(url, data, api_client=None):
        with django_capture_on_commit_callbacks(execute=True):
            return (api_client or client).post(url, data, format="json")

    return _send


@pytest.fixture
def as_role(make_user):
    def _as(role: str):
        user = make_user(role)
        api = APIClient()
        api.force_authenticate(user=AuthContext(user_id=str(user.id), roles=[role]))
        return api, user

    return _as


def test_partner_request_is_stored_notified_and_acknowledged(send):
    response = send(f"{API}/elle-fournit/demandes", payload())
    assert response.status_code == 201, response.content
    reference = response.json()["data"]["reference"]
    request = ElleFournitPartnerRequest.objects.get(reference=reference)
    assert request.kind == "PARTENAIRE" and request.status == "NOUVELLE" and request.canal == "AFF"
    assert request.email == "mireille@banque.cd" and request.consent_at and len(request.ip_hash) == 64
    team, ack = mail.outbox
    # Adresse interne Elle Fournit : destinataire des alertes, jamais affichee sur le site.
    assert team.to == ["ellefournit@generationcontenulocal.cd"] and reference in team.subject
    assert "Académie Elle Fournit" in team.body
    assert ack.to == ["mireille@banque.cd"] and reference in ack.body
    assert "sous sept jours" in ack.body and "soutenir l'Académie" not in ack.body


def test_buyer_request_and_language_of_acknowledgement(send):
    response = send(f"{API}/elle-fournit/demandes", payload(kind="ACHETEUR", formula="", activity="", organizationType="PUBLIQUE", lang="en"))
    assert response.status_code == 201, response.content
    request = ElleFournitPartnerRequest.objects.get()
    assert request.kind == "ACHETEUR" and request.formula == ""
    assert "Buyers take part in the Bootcamp by invitation." in mail.outbox[1].body


@pytest.mark.parametrize(
    "extra",
    [
        {"formula": ""},  # partenaire : formule obligatoire
        {"formula": "ACTIVITE", "activity": ""},  # activite a preciser
        {"kind": "ACHETEUR", "organizationType": "MEDIA", "formula": "", "activity": ""},  # acheteur : prive ou public
        {"kind": "ACHETEUR"},  # acheteur : pas de formule
        {"consent": False},
        {"message": "<script>alert(1)</script>"},
        {"inconnu": "x"},
    ],
)
def test_invalid_requests_are_refused(send, extra):
    assert send(f"{API}/elle-fournit/demandes", payload(**extra)).status_code == 400
    assert not ElleFournitPartnerRequest.objects.exists()


def test_honeypot_simulates_success_without_storing(send):
    response = send(f"{API}/elle-fournit/demandes", payload(website="http://spam"))
    assert response.status_code == 201 and response.json()["data"]["reference"].startswith("EFP-")
    assert not ElleFournitPartnerRequest.objects.exists() and not mail.outbox


def test_altcha_is_required_when_enabled(send, settings):
    settings.ALTCHA_ENABLED = True
    assert send(f"{API}/elle-fournit/demandes", payload(altcha="pas-du-base64")).status_code == 400


def test_route_rate_limit(send):
    codes = [send(f"{API}/elle-fournit/demandes", payload()).status_code for _ in range(6)]
    assert codes[:5] == [201] * 5 and codes[5] == 429


def test_admin_follow_up_and_logo_rule(send, as_role):
    send(f"{API}/elle-fournit/demandes", payload())
    request = ElleFournitPartnerRequest.objects.get()
    admin, _ = as_role("ADMIN")
    url = f"{ADMIN_LIST}/{request.id}"
    # Convention signee sans date : refusee ; supports valides sans convention : refuses.
    assert admin.patch(url, {"status": "CONVENTION_SIGNEE"}, format="json").status_code == 400
    assert admin.patch(url, {"supportsValidated": True}, format="json").status_code == 400
    data = admin.patch(url, {"status": "CONTACTEE", "adminNotes": "Appel le 21/11."}, format="json").json()["data"]
    assert data["status"] == "CONTACTEE" and data["adminNotes"] == "Appel le 21/11." and data["logoPublishable"] is False
    data = admin.patch(
        url, {"status": "CONVENTION_SIGNEE", "conventionSignedOn": "2026-12-01", "supportsValidated": True}, format="json"
    ).json()["data"]
    assert data["supportsValidated"] is True and data["supportsValidatedAt"]
    # Sans logo joint, rien n'est publiable : aucun logo publie aujourd'hui.
    assert data["logoPublishable"] is False and services.published_partners() == []
    assert AuditLog.objects.filter(action="elle_fournit.partner_request.update").count() == 2
    listed = admin.get(f"{ADMIN_LIST}?status=CONVENTION_SIGNEE&kind=PARTENAIRE").json()["data"]
    assert [x["reference"] for x in listed] == [request.reference]
    assert admin.get(f"{ADMIN_LIST}?status=REFUSEE").json()["data"] == []


def test_csv_export_neutralizes_formulas(send, as_role):
    send(f"{API}/elle-fournit/demandes", payload(organization='=HYPERLINK("http://x")', sector="@SUM(A1)"))
    admin, _ = as_role("ADMIN")
    response = admin.get(f"{ADMIN_LIST}.csv")
    assert response.status_code == 200 and response["Content-Type"].startswith("text/csv")
    content = response.content.decode("utf-8-sig")
    assert ";\"'=HYPERLINK" in content and ";'@SUM(A1)" in content
    assert AuditLog.objects.filter(action="elle_fournit.partner_request.export").exists()


@pytest.mark.parametrize("role", ["JURY_OFFICER", "SME", "PARTNER", "COMPANY"])
def test_admin_routes_are_reserved_to_admin(as_role, role):
    api, _ = as_role(role)
    assert api.get(ADMIN_LIST).status_code == 403
    assert api.get(f"{API}/admin/elle-fournit/canaux").status_code == 403


def test_anonymous_cannot_read_requests(client):
    assert client.get(ADMIN_LIST).status_code == 401


def test_canal_follows_the_candidate_to_her_submitted_application(client, send, as_role):
    # QR code de l'affiche : /elle-fournit?canal=AFF.
    for _ in range(3):
        assert client.post(f"{API}/elle-fournit/canal/visite", {"canal": "aff", "page": "ACCUEIL"}, format="json").status_code == 201
    client.post(f"{API}/elle-fournit/canal/visite", {"canal": "RADIO1", "page": "PARTENAIRES"}, format="json")
    assert client.post(f"{API}/elle-fournit/canal/visite", {"canal": "pas un code!", "page": "ACCUEIL"}, format="json").status_code == 400
    assert ElleFournitCanalVisit.objects.get(canal="AFF").count == 3
    # Le canal suit la candidate jusqu'a son compte (premier canal conserve), puis jusqu'a sa candidature validee.
    candidate, user = as_role("SME")
    assert candidate.post(f"{API}/elle-fournit/canal/rattacher", {"canal": "AFF"}, format="json").json()["data"] == {"canal": "AFF"}
    assert candidate.post(f"{API}/elle-fournit/canal/rattacher", {"canal": "RADIO1"}, format="json").json()["data"] == {"canal": "AFF"}
    assert ElleFournitCanalAttribution.objects.get(user=user).canal == "AFF"
    _submitted_application(user)
    send(f"{API}/elle-fournit/demandes", payload())
    admin, _ = as_role("ADMIN")
    stats = {s["canal"]: s for s in admin.get(f"{API}/admin/elle-fournit/canaux").json()["data"]}
    aff = stats["AFF"]
    assert aff["label"] == "Affiche (QR code)" and aff["known"] is True
    assert aff["visits"] == 3 and aff["visitsByPage"]["ACCUEIL"] == 3
    assert aff["candidates"] == 1 and aff["submittedApplications"] == 1 and aff["partnerRequests"] == 1
    assert stats["RADIO1"]["known"] is False and stats["RADIO1"]["label"] == "Canal non répertorié"


def _submitted_application(user):
    """Candidature validee. Repli SQL sur les colonnes de 0001 tant que la migration du formulaire (autre lot) manque."""
    try:
        with transaction.atomic():
            ElleFournitApplication.objects.create(user=user, campaign="2027", status="SUBMITTED", reference="EF27-000001")
    except ProgrammingError:
        with connection.cursor() as cursor:
            cursor.execute(
                "INSERT INTO elle_fournit_applications (id, user_id, campaign, status, reference, answers, leader_name, company_name,"
                " province, sector, rccm_key, idnat_key, nif_key, created_at, updated_at)"
                " VALUES (%s, %s, '2027', 'SUBMITTED', 'EF27-000001', '{}', '', '', '', '', '', '', '', now(), now())",
                [str(uuid.uuid4()), str(user.id)],
            )


def test_attaching_a_canal_requires_a_session(client):
    assert client.post(f"{API}/elle-fournit/canal/rattacher", {"canal": "AFF"}, format="json").status_code == 401
