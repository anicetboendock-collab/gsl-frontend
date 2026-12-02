"""
Signatures du Manifeste GCL-MAN-2026-01 : depot -> confirmation par courriel -> validation par l'Incubateur ->
publication ; confidentialite (jamais de courriel ni de telephone publics), doublons, limite de debit, journal.
"""

import datetime
import re

import pytest
from django.core import mail
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import AuditLog
from core.permissions import AuthContext
from core.ratelimit import get_redis
from manifeste.models import ManifestoSignature, SignatureStatus

SIGN = "/api/v1/manifeste/signatures"
CONFIRM = "/api/v1/manifeste/signatures/confirmer"
PUBLIC = "/api/v1/manifeste/signataires"
ADMIN = "/api/v1/admin/manifeste/signatures"

EMAIL = "Signataire.Test@Example.cd"
PHONE = "+243 812 345 678"


def payload(**extra) -> dict:
    data = {
        "fullName": "Kalala Ilunga",
        "quality": "Ingénieur électromécanicien",
        "organisation": "",
        "category": "CITOYEN",
        "province": "Haut-Katanga",
        "email": EMAIL,
        "phone": PHONE,
        "acceptOaths": True,
        "acceptPublication": True,
        "acceptPrivacy": True,
    }
    data.update(extra)
    return data


@pytest.fixture
def send(client, django_capture_on_commit_callbacks):
    def _send(url, data, api_client=None):
        with django_capture_on_commit_callbacks(execute=True):
            return (api_client or client).post(url, data, format="json")

    return _send


@pytest.fixture
def admin_client(make_user):
    admin = make_user("ADMIN")
    c = APIClient()
    c.force_authenticate(user=AuthContext(user_id=str(admin.id), roles=["ADMIN"]))
    return c


def token_from_mail() -> str:
    body = mail.outbox[-1].body
    match = re.search(r"/manifeste/confirmation\?jeton=([A-Za-z0-9_\-]+)", body)
    assert match, body
    return match.group(1)


def public_names(client) -> list[str]:
    data = client.get(PUBLIC).json()["data"]
    return [s["fullName"] for g in data["groups"] for s in g["signatories"]]


@pytest.mark.django_db
def test_full_flow_submit_confirm_validate_publish(client, send, admin_client):
    # Avant toute signature : la premiere signature permanente est affichee et comptee.
    data = client.get(PUBLIC).json()["data"]
    assert data["count"] == 1
    assert data["founder"]["fullName"] == "Henrys ZAWADI ZAGABE"
    assert data["founder"]["quality"] == "Président du Conseil d'Administration"

    res = send(SIGN, payload())
    assert res.status_code == 202, res.content
    signature = ManifestoSignature.objects.get()
    assert signature.status == SignatureStatus.PENDING_EMAIL
    assert len(mail.outbox) == 1 and mail.outbox[0].to == [EMAIL.lower()]
    assert "Kalala Ilunga" not in public_names(client)

    # Lien de confirmation : usage unique.
    token = token_from_mail()
    res = client.post(CONFIRM, {"token": token}, format="json")
    assert res.status_code == 200, res.content
    assert res.json()["data"]["status"] == "CONFIRMED"
    assert client.post(CONFIRM, {"token": token}, format="json").status_code == 404
    signature.refresh_from_db()
    assert signature.status == SignatureStatus.CONFIRMED and signature.confirm_token_hash == ""
    # Confirmee mais pas encore validee : toujours absente de la liste publique.
    assert "Kalala Ilunga" not in public_names(client)

    listing = admin_client.get(ADMIN, {"status": "CONFIRMED"}).json()["data"]
    assert listing["counts"]["CONFIRMED"] == 1
    row = listing["items"][0]
    assert row["email"] == EMAIL.lower() and row["phone"] == PHONE

    with_mail = send(f"{ADMIN}/{signature.id}/valider", {"identityVerified": False, "note": ""}, admin_client)
    assert with_mail.status_code == 200, with_mail.content
    assert mail.outbox[-1].subject.endswith("Votre signature du Manifeste est publiée") or "publiée" in mail.outbox[-1].subject

    data = client.get(PUBLIC).json()["data"]
    assert data["count"] == 2
    citizens = next(g for g in data["groups"] if g["category"] == "CITOYEN")
    assert [s["fullName"] for s in citizens["signatories"]] == ["Kalala Ilunga"]
    assert set(citizens["signatories"][0]) == {"fullName", "quality", "organisation", "category", "categoryLabel", "province", "validatedAt"}

    actions = set(AuditLog.objects.filter(resource_type="ManifestoSignature").values_list("action", flat=True))
    assert {"manifeste.signature.submitted", "manifeste.signature.confirmed", "manifeste.signature.validated"} <= actions


@pytest.mark.django_db
def test_email_and_phone_never_public_and_stored_encrypted(client, send, admin_client):
    send(SIGN, payload())
    signature = ManifestoSignature.objects.get()
    assert EMAIL.lower() not in signature.email_encrypted and "812" not in signature.phone_encrypted
    client.post(CONFIRM, {"token": token_from_mail()}, format="json")
    send(f"{ADMIN}/{signature.id}/valider", {}, admin_client)
    body = client.get(PUBLIC).content.decode()
    assert "Kalala Ilunga" in body
    for secret in (EMAIL, EMAIL.lower(), "example.cd", PHONE, "812 345", "email", "phone"):
        assert secret not in body
    # Le journal d'audit ne contient pas davantage les coordonnees.
    for row in AuditLog.objects.filter(resource_type="ManifestoSignature"):
        assert "example.cd" not in str(row.after_json) and "812" not in str(row.after_json)


@pytest.mark.django_db
def test_expired_token_is_refused(client, send):
    send(SIGN, payload())
    token = token_from_mail()
    ManifestoSignature.objects.update(confirm_token_expires_at=timezone.now() - datetime.timedelta(minutes=1))
    assert client.post(CONFIRM, {"token": token}, format="json").status_code == 404
    assert client.post(CONFIRM, {"token": "x" * 43}, format="json").status_code == 404


@pytest.mark.django_db
def test_dedupe_on_email_with_identical_response(client, send):
    first = send(SIGN, payload())
    second = send(SIGN, payload(fullName="Autre Nom", email=EMAIL.upper()))
    assert first.status_code == second.status_code == 202
    assert first.json() == second.json()
    assert ManifestoSignature.objects.count() == 1
    assert len(mail.outbox) == 1  # pas de nouvel envoi dans les 10 minutes


@pytest.mark.django_db
def test_rate_limited_per_ip(client):
    statuses = [client.post(SIGN, payload(email=f"s{i}@example.cd"), format="json").status_code for i in range(6)]
    assert statuses[:5] == [202] * 5
    assert statuses[5] == 429


@pytest.mark.django_db
def test_honeypot_and_required_consents(client, send):
    assert send(SIGN, payload(website="http://spam")).status_code == 202
    assert ManifestoSignature.objects.count() == 0
    for consent in ("acceptOaths", "acceptPublication", "acceptPrivacy"):
        assert client.post(SIGN, payload(**{consent: False}), format="json").status_code == 400
    # Organisation obligatoire hors categorie « Citoyen » ; province du referentiel.
    assert client.post(SIGN, payload(category="UNIVERSITE"), format="json").status_code == 400
    get_redis().flushdb()  # limite de 5 envois / 10 min / IP atteinte
    assert client.post(SIGN, payload(province="Atlantide"), format="json").status_code == 400
    assert client.post(SIGN, payload(unknown="x"), format="json").status_code == 400


@pytest.mark.django_db
def test_organisation_requires_identity_check_and_reject_with_reason(client, send, admin_client):
    send(SIGN, payload(category="UNIVERSITE", organisation="Université de Lubumbashi", fullName="Prof. Mwamba"))
    signature = ManifestoSignature.objects.get()
    # Non confirmee : la validation est refusee.
    assert admin_client.post(f"{ADMIN}/{signature.id}/valider", {"identityVerified": True, "note": "Appel"}, format="json").status_code == 409
    client.post(CONFIRM, {"token": token_from_mail()}, format="json")
    assert admin_client.post(f"{ADMIN}/{signature.id}/valider", {"identityVerified": False, "note": "x"}, format="json").status_code == 400
    assert admin_client.post(f"{ADMIN}/{signature.id}/valider", {"identityVerified": True, "note": ""}, format="json").status_code == 400
    res = admin_client.post(f"{ADMIN}/{signature.id}/valider", {"identityVerified": True, "note": "Rappel du rectorat"}, format="json")
    assert res.status_code == 200, res.content
    assert res.json()["data"]["identityVerified"] is True
    assert "Prof. Mwamba" in public_names(client)

    # Refus (retrait de publication) : motif obligatoire, journalise.
    assert admin_client.post(f"{ADMIN}/{signature.id}/rejeter", {"reason": "x"}, format="json").status_code == 400
    res = send(f"{ADMIN}/{signature.id}/rejeter", {"reason": "Mandat non confirmé par l'université"}, admin_client)
    assert res.status_code == 200
    assert "Prof. Mwamba" not in public_names(client)
    log = AuditLog.objects.get(action="manifeste.signature.rejected")
    assert log.after_json["reason"] == "Mandat non confirmé par l'université"
    # Une signature refusee libere l'adresse : nouveau depot possible.
    send(SIGN, payload(category="UNIVERSITE", organisation="Université de Lubumbashi", fullName="Prof. Mwamba"))
    assert ManifestoSignature.objects.filter(status=SignatureStatus.PENDING_EMAIL).count() == 1


@pytest.mark.django_db
def test_mpme_attestation_status_is_matched_automatically(client, send, admin_client, make_user):
    from documents import official
    from documents.models import OfficialDocumentKind

    sme = make_user("SME", email="gerance@atelier-test.cd")
    official.issue(
        holder=sme, kind=OfficialDocumentKind.ATTESTATION_GCL, title="Attestation GCL", object="Parcours PME", holder_name="Atelier Test SARL"
    )
    send(SIGN, payload(category="MPME_ATTESTATION", organisation="atelier test sarl", email="direction@autre.cd", fullName="Gérant Test"))
    send(SIGN, payload(category="MPME_ATTESTATION", organisation="Inconnue SARL", email="x@inconnue.cd", fullName="Gérant Inconnu"))
    for token in [re.search(r"jeton=([A-Za-z0-9_\-]+)", m.body).group(1) for m in mail.outbox]:
        client.post(CONFIRM, {"token": token}, format="json")
    items = {i["fullName"]: i for i in admin_client.get(ADMIN).json()["data"]["items"]}
    matched = items["Gérant Test"]["attestation"]
    assert matched["found"] is True and matched["status"] == "VALID" and matched["matchedOn"] == "organisation"
    assert items["Gérant Inconnu"]["attestation"]["found"] is False
    # Correspondance par courriel du compte MPME.
    send(SIGN, payload(category="MPME_ATTESTATION", organisation="Nom commercial", email="gerance@atelier-test.cd", fullName="Gérant Courriel"))
    items = {i["fullName"]: i for i in admin_client.get(ADMIN).json()["data"]["items"]}
    assert items["Gérant Courriel"]["attestation"]["matchedOn"] == "email"


@pytest.mark.django_db
def test_admin_routes_are_reserved(client, make_user):
    assert client.get(ADMIN).status_code == 401
    for role in ("PARTNER", "SME", "CHIEF_ECONOMIST", "INSTITUTION"):
        user = make_user(role)
        c = APIClient()
        c.force_authenticate(user=AuthContext(user_id=str(user.id), roles=[role]))
        assert c.get(ADMIN).status_code == 403
