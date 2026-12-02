"""
Note GCL-SITE-2026-11-TRA : « Signaler une sollicitation suspecte » (page Transparence et équité).
Formulaire public anonyme possible, piece jointe par le televersement securise, transmis a la Coordination Generale.
"""

import io
from datetime import timedelta

import pytest
from django.core import mail
from django.utils import timezone

from contact import tasks
from contact.models import SolicitationReport
from contact.tests.conftest import make_pdf
from notifications.models import Notification

pytestmark = [pytest.mark.django_db, pytest.mark.urls("contact.tests.urls")]
API = "/api/v1"
URL = f"{API}/formulaires/sollicitation-suspecte"


def _png() -> bytes:
    from PIL import Image

    buffer = io.BytesIO()
    Image.new("RGB", (4, 4), (200, 30, 30)).save(buffer, format="PNG")
    return buffer.getvalue()


PNG = _png()


def payload(**extra):
    return {
        "place": "Kinshasa, Gombe",
        "incidentDate": (timezone.localdate() - timedelta(days=2)).isoformat(),
        "description": "Un homme m'a demandé 50 dollars pour m'inscrire au Parcours MPME.",
        "impersonator": "+243 81 000 0000, « Monsieur Jean »",
        **extra,
    }


@pytest.fixture
def post(client, django_capture_on_commit_callbacks):
    def _post(data, file=None):
        body = dict(data)
        if file is not None:
            body["file"] = file
        with django_capture_on_commit_callbacks(execute=True):
            return client.post(URL, body, format="multipart")

    return _post


def test_anonymous_report_is_stored_and_sent_to_the_coordination(post, make_user):
    admin = make_user("ADMIN")
    make_user("STUDENT")
    response = post(payload())
    assert response.status_code == 201, response.content
    reference = response.json()["data"]["reference"]
    assert reference.startswith("SIG-")
    report = SolicitationReport.objects.get(reference=reference)
    assert report.reporter_name_encrypted == "" and report.reporter_contact_encrypted == ""
    assert report.status == "NEW" and report.attachment_id is None and len(report.ip_hash) == 64
    # Courriel a la Coordination Generale (table de routage), sans accuse a l'auteur (anonyme).
    assert len(mail.outbox) == 1
    assert mail.outbox[0].to == ["contact@generationcontenulocal.cd"] and reference in mail.outbox[0].subject
    assert "Signalement anonyme : oui" in mail.outbox[0].body
    # Notification dans l'application : comptes ADMIN seulement.
    notes = Notification.objects.filter(title="Nouvelle sollicitation suspecte signalée")
    assert {n.user_id for n in notes} == {admin.id}


def test_named_report_requires_consent_and_encrypts_contact(post, make_user, as_role):
    make_user("ADMIN")
    assert post(payload(fullName="Mbuyi", contact="mbuyi@example.cd")).status_code == 400
    response = post(payload(fullName="Mbuyi", contact="mbuyi@example.cd", consent="true"))
    assert response.status_code == 201, response.content
    report = SolicitationReport.objects.get(reference=response.json()["data"]["reference"])
    assert "mbuyi" not in report.reporter_contact_encrypted and "Mbuyi" not in report.reporter_name_encrypted
    # Le courriel interne ne reprend jamais l'identite du declarant.
    assert "mbuyi" not in mail.outbox[0].body.lower()
    admin, _ = as_role("ADMIN")
    rows = admin.get(f"{API}/admin/sollicitations").json()["data"]
    assert rows[0]["fullName"] == "Mbuyi" and rows[0]["contact"] == "mbuyi@example.cd" and rows[0]["anonymous"] is False


def test_validation_rejects_missing_fields_html_future_date_and_unknown_keys(post, make_user):
    make_user("ADMIN")
    for bad in (
        {k: v for k, v in payload().items() if k != "place"},
        payload(description="<b>court</b> mais balise"),
        payload(incidentDate=(timezone.localdate() + timedelta(days=1)).isoformat()),
        payload(montant="100"),
    ):
        assert post(bad).status_code == 400, bad
    assert SolicitationReport.objects.count() == 0


def test_honeypot_simulates_success_without_storing(post):
    response = post(payload(website="https://spam.example"))
    assert response.status_code == 201
    assert SolicitationReport.objects.count() == 0 and mail.outbox == []


def test_attachment_goes_through_secure_upload_and_admin_download(post, make_user, as_role):
    make_user("ADMIN")
    image = io.BytesIO(PNG)
    image.name = "capture.png"
    response = post(payload(), file=image)
    assert response.status_code == 201, response.content
    report = SolicitationReport.objects.select_related("attachment").get(reference=response.json()["data"]["reference"])
    assert report.attachment.mime_type == "image/png" and report.attachment.confidentiality == "CONFIDENTIAL"
    admin, _ = as_role("ADMIN")
    res = admin.get(f"{API}/admin/sollicitations/{report.id}/piece-jointe")
    assert res.status_code == 200 and res.content.startswith(b"\x89PNG")
    # Type refuse (texte deguise) : rien n'est enregistre.
    fake = io.BytesIO(b"MZ executable deguise")
    fake.name = "capture.png"
    assert post(payload(), file=fake).status_code == 400
    assert SolicitationReport.objects.count() == 1


def test_pdf_attachment_accepted(post, make_user):
    make_user("ADMIN")
    pdf = io.BytesIO(make_pdf("Capture"))
    pdf.name = "message.pdf"
    assert post(payload(), file=pdf).status_code == 201


def test_admin_list_update_and_access_control(post, make_user, as_role, client):
    make_user("ADMIN")
    post(payload())
    report = SolicitationReport.objects.get()
    admin, _ = as_role("ADMIN")
    res = admin.patch(f"{API}/admin/sollicitations/{report.id}", {"status": "CLOSED", "adminNotes": "Transmis."}, format="json")
    assert res.status_code == 200 and res.json()["data"]["status"] == "CLOSED"
    report.refresh_from_db()
    assert report.closed_at is not None
    for role in ("PARTNER", "COORDINATOR", "STUDENT", "ANTICORRUPTION_CELL"):
        c, _ = as_role(role)
        assert c.get(f"{API}/admin/sollicitations").status_code == 403, role
    assert client.get(f"{API}/admin/sollicitations").status_code == 401


def test_retention_purge_erases_personal_data_and_attachment(post, make_user):
    make_user("ADMIN")
    image = io.BytesIO(PNG)
    image.name = "capture.png"
    post(payload(fullName="Mbuyi", consent="true"), file=image)
    report = SolicitationReport.objects.get()
    SolicitationReport.objects.filter(id=report.id).update(last_activity_at=timezone.now() - timedelta(days=800))
    assert tasks.anonymize_expired()["solicitations"] == 1
    report.refresh_from_db()
    assert report.anonymized_at and report.reporter_name_encrypted == "" and report.description == ""
    assert report.attachment_id is None
