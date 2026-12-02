"""Abonnements a double consentement, demandes d'invitation et Pack Maturite 2027."""

import re
from datetime import timedelta
from urllib.parse import unquote

import pytest
from django.core import mail, signing
from django.utils import timezone

from contact import services
from contact.models import EventInvitationRequest, FormSubmission, NewsletterSubscription
from core.enums import EventStatus
from projects.models import Event

pytestmark = [pytest.mark.django_db, pytest.mark.urls("contact.tests.urls")]
API = "/api/v1"


def token_from(body: str, path: str) -> str:
    match = re.search(rf"{re.escape(path)}\?jeton=(\S+)", body)
    assert match, body
    return unquote(match.group(1))


# --- Abonnements ------------------------------------------------------------------------------------------------


def test_double_opt_in_then_unsubscribe(send, client):
    response = send(f"{API}/formulaires/newsletter", {"list": "ACTUALITES", "email": "Lecteur@Example.cd", "consent": True})
    assert response.status_code == 202
    subscription = NewsletterSubscription.objects.get()
    assert subscription.status == "PENDING" and subscription.email == "lecteur@example.cd"
    (confirmation,) = mail.outbox
    assert confirmation.to == ["lecteur@example.cd"]
    token = token_from(confirmation.body, "/formulaires/newsletter/confirmation")

    confirmed = send(f"{API}/formulaires/newsletter/confirmer", {"token": token})
    assert confirmed.status_code == 200 and confirmed.json()["data"] == {"list": "ACTUALITES", "status": "CONFIRMED"}
    subscription.refresh_from_db()
    assert subscription.confirmed_at is not None
    # Idempotent : un second clic ne renvoie pas de courriel.
    assert send(f"{API}/formulaires/newsletter/confirmer", {"token": token}).status_code == 200
    assert len(mail.outbox) == 2
    unsubscribe_token = token_from(mail.outbox[1].body, "/formulaires/newsletter/desinscription")

    left = send(f"{API}/formulaires/newsletter/desinscrire", {"token": unsubscribe_token})
    assert left.json()["data"]["status"] == "UNSUBSCRIBED"
    assert send(f"{API}/formulaires/newsletter/desinscrire", {"token": unsubscribe_token}).status_code == 200
    # Un lien de confirmation ne reactive pas un abonnement desinscrit.
    assert send(f"{API}/formulaires/newsletter/confirmer", {"token": token}).status_code == 404


def test_subscription_stores_only_email_and_consent(send):
    payload = {"list": "AGENDA", "email": "a@example.cd", "consent": True, "fullName": "Awa", "organization": "ONG"}
    send(f"{API}/formulaires/newsletter", payload)
    fields = {f.name for f in NewsletterSubscription._meta.concrete_fields}
    assert not {"ip_hash", "ip_address", "phone"} & fields
    # Nom et organisation (facultatifs) ne sont gardes que pour l'avis d'ouverture de l'index LSO (GCL-LSO-2026-01-DEV, §7).
    subscription = NewsletterSubscription.objects.get(email="a@example.cd")
    assert (subscription.full_name, subscription.organization) == ("", "")


def test_subscription_requires_consent_and_valid_list(send):
    assert send(f"{API}/formulaires/newsletter", {"list": "AGENDA", "email": "a@example.cd"}).status_code == 400
    assert send(f"{API}/formulaires/newsletter", {"list": "PROMO", "email": "a@example.cd", "consent": True}).status_code == 400
    assert not NewsletterSubscription.objects.exists()


def test_subscription_does_not_reveal_existing_addresses(send):
    payload = {"list": "AGENDA", "email": "a@example.cd", "consent": True}
    first = send(f"{API}/formulaires/newsletter", payload)
    again = send(f"{API}/formulaires/newsletter", payload)
    assert first.json() == again.json()
    assert len(mail.outbox) == 1  # pas de renvoi dans les 10 minutes
    NewsletterSubscription.objects.update(confirmation_sent_at=timezone.now() - timedelta(hours=1))
    send(f"{API}/formulaires/newsletter", payload)
    assert len(mail.outbox) == 2
    NewsletterSubscription.objects.update(status="CONFIRMED")
    send(f"{API}/formulaires/newsletter", payload)
    assert len(mail.outbox) == 2 and NewsletterSubscription.objects.count() == 1


def test_resubscribe_after_unsubscribe_needs_new_confirmation(send):
    payload = {"list": "AGENDA", "email": "a@example.cd", "consent": True}
    send(f"{API}/formulaires/newsletter", payload)
    NewsletterSubscription.objects.update(status="UNSUBSCRIBED", unsubscribed_at=timezone.now())
    send(f"{API}/formulaires/newsletter", payload)
    assert NewsletterSubscription.objects.get().status == "PENDING"
    assert len(mail.outbox) == 2


def test_subscription_honeypot(send):
    response = send(f"{API}/formulaires/newsletter", {"list": "AGENDA", "email": "a@example.cd", "consent": True, "website": "x"})
    assert response.status_code == 202
    assert not NewsletterSubscription.objects.exists() and not mail.outbox


def test_invalid_or_expired_tokens(send, monkeypatch):
    assert send(f"{API}/formulaires/newsletter/confirmer", {"token": "faux-jeton-1234"}).status_code == 404
    assert send(f"{API}/formulaires/newsletter/desinscrire", {"token": "faux-jeton-1234"}).status_code == 404
    assert send(f"{API}/formulaires/newsletter/confirmer", {"token": "x"}).status_code == 400
    send(f"{API}/formulaires/newsletter", {"list": "AGENDA", "email": "a@example.cd", "consent": True})
    token = token_from(mail.outbox[0].body, "/formulaires/newsletter/confirmation")
    monkeypatch.setattr(services, "CONFIRMATION_MAX_AGE", -1)
    assert send(f"{API}/formulaires/newsletter/confirmer", {"token": token}).status_code == 404
    # Jeton valide d'un abonnement supprime entre-temps.
    NewsletterSubscription.objects.all().delete()
    monkeypatch.setattr(services, "CONFIRMATION_MAX_AGE", 3600)
    assert send(f"{API}/formulaires/newsletter/confirmer", {"token": token}).status_code == 404
    # Jeton correctement signe mais sans identifiant exploitable.
    bad = signing.dumps({"s": "pas-un-uuid"}, salt="contact.newsletter.confirm", compress=True)
    assert send(f"{API}/formulaires/newsletter/confirmer", {"token": bad}).status_code == 404


def test_token_routes_are_rate_limited(send):
    for _ in range(20):
        send(f"{API}/formulaires/newsletter/confirmer", {"token": "faux-jeton-1234"})
    assert send(f"{API}/formulaires/newsletter/confirmer", {"token": "faux-jeton-1234"}).status_code == 429


# --- Demandes d'invitation ----------------------------------------------------------------------------------------


def make_event(days=10, **extra):
    defaults = {"name": "Lancement officiel du Programme", "type": "LANCEMENT", "location": "Kinshasa", "is_published": True}
    defaults.update(extra)
    return Event.objects.create(start_date=timezone.now() + timedelta(days=days), **defaults)


INVITATION = {
    "fullName": "Ngalula Mukendi",
    "institution": "Gécamines",
    "function": "Directrice des achats",
    "email": "ngalula@example.cd",
    "motive": "Présenter nos besoins d'achat aux PME.",
    "consent": True,
}


def test_invitation_request_on_an_open_event(send, client):
    event = make_event()
    summary = client.get(f"{API}/formulaires/evenements/{event.id}")
    assert summary.status_code == 200 and summary.json()["data"]["name"] == event.name
    response = send(f"{API}/formulaires/evenements/{event.id}/invitation", INVITATION)
    assert response.status_code == 201
    request = EventInvitationRequest.objects.get()
    assert request.status == "PENDING" and request.reference == response.json()["data"]["reference"]
    team, ack = mail.outbox
    assert team.to == ["contact@generationcontenulocal.cd"] and event.name in team.subject
    assert ack.to == ["ngalula@example.cd"]
    # Une demande en attente pour la meme adresse n'est pas dupliquee.
    again = send(f"{API}/formulaires/evenements/{event.id}/invitation", INVITATION)
    assert again.json()["data"]["reference"] == request.reference
    assert EventInvitationRequest.objects.count() == 1


@pytest.mark.parametrize(
    "event_kwargs",
    [
        {"days": -1},
        {"days": 5, "status": EventStatus.CANCELLED},
        {"days": 5, "status": EventStatus.COMPLETED},
        {"days": 5, "is_published": False},
    ],
)
def test_invitation_refused_for_closed_events(send, client, event_kwargs):
    event = make_event(**event_kwargs)
    assert client.get(f"{API}/formulaires/evenements/{event.id}").status_code == 404
    assert send(f"{API}/formulaires/evenements/{event.id}/invitation", INVITATION).status_code == 404
    assert not EventInvitationRequest.objects.exists()


def test_invitation_refused_for_unknown_or_undated_events(send, client):
    assert client.get(f"{API}/formulaires/evenements/pas-un-uuid").status_code == 404
    assert client.get(f"{API}/formulaires/evenements/00000000-0000-0000-0000-000000000000").status_code == 404
    undated = Event.objects.create(name="Journée fournisseurs", type="JOURNEE_FOURNISSEURS", is_published=True)
    assert client.get(f"{API}/formulaires/evenements/{undated.id}").status_code == 404


def test_invitation_validation_and_honeypot(send):
    event = make_event()
    url = f"{API}/formulaires/evenements/{event.id}/invitation"
    assert send(url, {**INVITATION, "motive": "court"}).status_code == 400
    assert send(url, {**INVITATION, "consent": False}).status_code == 400
    assert send(url, {**INVITATION, "website": "http://x"}).status_code == 201
    assert not EventInvitationRequest.objects.exists() and not mail.outbox


# --- Pack Maturite 2027 ---------------------------------------------------------------------------------------------


PACK = {"fullName": "Kalala Ilunga", "company": "Kamoto Mining SA", "email": "kalala@example.cd", "consent": True}


def test_pack_publication_sends_pending_requests_and_serves_pdf(send, as_role, client, django_capture_on_commit_callbacks):
    from documents.tests.conftest import make_pdf

    send(f"{API}/formulaires/pack-maturite", PACK)
    send(f"{API}/formulaires/pack-maturite", {**PACK, "email": "autre@example.cd"}, HTTP_X_FORWARDED_FOR="10.0.0.2")
    mail.outbox.clear()
    admin, _ = as_role("ADMIN")
    pdf = make_pdf("Pack Maturite 2027")
    import io

    upload = io.BytesIO(pdf)
    upload.name = "pack-maturite-2027.pdf"
    with django_capture_on_commit_callbacks(execute=True):
        response = admin.post(f"{API}/admin/pack-maturite", {"file": upload}, format="multipart")
    assert response.status_code == 201, response.content
    # Etat au moment de la publication ; la diffusion part apres la transaction.
    assert response.json()["data"]["pendingRequests"] == 2
    assert admin.get(f"{API}/admin/pack-maturite").json()["data"]["pendingRequests"] == 0
    assert sorted(m.to[0] for m in mail.outbox) == ["autre@example.cd", "kalala@example.cd"]
    assert FormSubmission.objects.filter(document_sent_at__isnull=True).count() == 0
    token = token_from(mail.outbox[0].body, "/api/v1/formulaires/pack-maturite/telechargement")
    download = client.get(f"{API}/formulaires/pack-maturite/telechargement", {"jeton": token})
    assert download.status_code == 200 and download["Content-Type"] == "application/pdf"
    assert download.content.startswith(b"%PDF")
    # Rejouer la diffusion n'envoie rien de plus (idempotence).
    assert services.dispatch_pending_pack() == 0

    # Apres publication, une nouvelle demande recoit le lien immediatement.
    mail.outbox.clear()
    later = send(f"{API}/formulaires/pack-maturite", {**PACK, "email": "nouveau@example.cd"}, HTTP_X_FORWARDED_FOR="10.0.0.3")
    data = later.json()["data"]
    assert data["packAvailable"] is True and "/formulaires/pack-maturite/telechargement?jeton=" in data["downloadUrl"]
    assert "Téléchargez le Pack Maturité 2027" in mail.outbox[1].body


def test_pack_download_rejects_bad_tokens(client, send):
    assert client.get(f"{API}/formulaires/pack-maturite/telechargement", {"jeton": "faux"}).status_code == 404
    assert client.get(f"{API}/formulaires/pack-maturite/telechargement").status_code == 404
    send(f"{API}/formulaires/pack-maturite", PACK)
    submission = FormSubmission.objects.get()
    # Jeton valide mais aucun PDF publie.
    token = services.pack_download_url(submission).split("jeton=")[1]
    assert client.get(f"{API}/formulaires/pack-maturite/telechargement", {"jeton": token}).status_code == 404


def test_pack_upload_requires_a_pdf_and_permission(as_role):
    import io

    student, _ = as_role("STUDENT")
    assert student.post(f"{API}/admin/pack-maturite", {}, format="multipart").status_code == 403
    admin, _ = as_role("ADMIN")
    assert admin.post(f"{API}/admin/pack-maturite", {}, format="multipart").status_code == 400
    from PIL import Image

    buffer = io.BytesIO()
    Image.new("RGB", (4, 4)).save(buffer, format="PNG")
    buffer.seek(0)
    buffer.name = "pack.png"
    assert admin.post(f"{API}/admin/pack-maturite", {"file": buffer}, format="multipart").status_code == 400
    too_big = admin.post(f"{API}/admin/pack-maturite", {"file": io.BytesIO(b"x")}, format="multipart", CONTENT_LENGTH=str(10**9))
    assert too_big.status_code == 413
