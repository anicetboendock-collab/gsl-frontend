from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from arbitrage.models import EvaluatedEntity
from core.crypto import decrypt_text
from core.models import AuditLog
from doleances.models import Grievance

pytestmark = [pytest.mark.django_db, pytest.mark.urls("doleances.tests.urls")]
URL = "/api/v1/doleances"


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


@pytest.fixture
def concession(make_user):
    return EvaluatedEntity.objects.create(owner=make_user("PRINCIPAL"), kind="PRINCIPAL", name="Kamoto Mining SA", territory="Mutshatsha")


def payload(concession, **extra):
    return {
        "entityId": str(concession.id),
        "chefferie": "Kawama",
        "category": "ENVIRONNEMENT",
        "description": "Le forage du quartier est en panne depuis trois semaines.",
        **extra,
    }


def test_anonymous_citizen_files_and_tracks_a_grievance(client, concession):
    assert [c["name"] for c in ok(client.get(f"{URL}/concessions"))] == ["Kamoto Mining SA"]
    created = ok(client.post(URL, payload(concession, contact="+243990000001"), format="json"), 201)
    code = created["trackingCode"]
    assert code.startswith("DOL-") and created["status"] == "RECEIVED"

    grievance = Grievance.objects.get(tracking_code=code)
    assert grievance.channel == "WEB" and grievance.submitted_by is None
    assert "990000001" not in grievance.contact_encrypted and decrypt_text(grievance.contact_encrypted) == "+243990000001"
    entry = AuditLog.objects.get(action="grievance.submitted", resource_id=str(grievance.id))
    assert "contact" not in str(entry.after_json)

    tracked = ok(client.get(f"{URL}/suivi/{code.lower()}"))
    assert tracked["status"] == "RECEIVED" and "description" not in tracked and "contact" not in str(tracked).lower()
    assert client.get(f"{URL}/suivi/DOL-XXXX-XXXX").status_code == 404


def test_public_filing_requires_the_anti_robot_proof(client, concession, settings):
    settings.ALTCHA_ENABLED = True
    refused = client.post(URL, payload(concession), format="json")
    assert refused.status_code == 400 and "anti-robot" in refused.json()["error"]["message"]


def test_surveyor_files_from_the_app_without_proof(make_user, login, concession, settings):
    settings.ALTCHA_ENABLED = True
    surveyor = make_user("FIELD_SURVEYOR")
    c = login(surveyor, APIClient())
    ok(c.post(URL, payload(concession), format="json"), 201)
    grievance = Grievance.objects.get()
    assert grievance.channel == "APP" and grievance.submitted_by_id == surveyor.id
    assert [g["id"] for g in ok(c.get(URL))] == [str(grievance.id)]


def test_concession_holder_handles_only_its_own_grievances(client, make_user, login, concession):
    code = ok(client.post(URL, payload(concession), format="json"), 201)["trackingCode"]
    grievance = Grievance.objects.get(tracking_code=code)
    owner_c = login(concession.owner, APIClient())
    other_c = login(make_user("PRINCIPAL"), APIClient())

    assert ok(other_c.get(URL)) == []
    assert other_c.post(f"{URL}/{grievance.id}/traiter", {"status": "ACKNOWLEDGED"}, format="json").status_code == 404
    listed = ok(owner_c.get(URL))
    assert listed[0]["hasContact"] is False and "contactEncrypted" not in listed[0]

    ok(owner_c.post(f"{URL}/{grievance.id}/traiter", {"status": "ACKNOWLEDGED"}, format="json"))
    assert owner_c.post(f"{URL}/{grievance.id}/traiter", {"status": "RESOLVED", "response": "court"}, format="json").status_code == 400
    ok(owner_c.post(f"{URL}/{grievance.id}/traiter", {"status": "RESOLVED", "response": "Forage repare le 12 octobre."}, format="json"))
    assert owner_c.post(f"{URL}/{grievance.id}/traiter", {"status": "IN_PROGRESS"}, format="json").status_code == 409
    tracked = ok(client.get(f"{URL}/suivi/{code}"))
    assert tracked["status"] == "RESOLVED" and tracked["response"] == "Forage repare le 12 octobre."


def test_statistics_for_the_programme(client, make_user, login, concession):
    for _ in range(3):
        ok(client.post(URL, payload(concession), format="json"), 201)
    first, second, third = Grievance.objects.order_by("created_at")
    Grievance.objects.filter(id=third.id).update(created_at=timezone.now() - timedelta(days=4))
    owner_c = login(concession.owner, APIClient())
    ok(owner_c.post(f"{URL}/{first.id}/traiter", {"status": "RESOLVED", "response": "Probleme regle avec le chef."}, format="json"))
    ok(owner_c.post(f"{URL}/{second.id}/traiter", {"status": "REJECTED", "response": "Hors perimetre de la concession."}, format="json"))
    programme_c = login(make_user("ADMIN"), APIClient())
    stats = ok(programme_c.get(f"{URL}/statistiques?entityId={concession.id}"))
    assert stats["total"] == 3 and stats["resolved"] == 1 and stats["resolutionRate"] == 50.0
    assert stats["overdueAcknowledgements"] == 1 and stats["byCategory"] == {"ENVIRONNEMENT": 3}
    student_c = login(make_user("STUDENT"), APIClient())
    assert student_c.get(URL).status_code == 403


def test_surveyor_resend_is_idempotent_and_expired_session_gets_401(make_user, login, concession, client):
    import uuid

    c = login(make_user("FIELD_SURVEYOR"), APIClient())
    client_id = str(uuid.uuid4())
    first = ok(c.post(URL, payload(concession, clientGrievanceId=client_id), format="json"), 201)
    again = ok(c.post(URL, payload(concession, clientGrievanceId=client_id), format="json"), 201)
    assert first["trackingCode"] == again["trackingCode"] and Grievance.objects.count() == 1

    expired = APIClient()
    expired.cookies["gcl_access_token"] = "expired.or.garbage"
    assert expired.post(URL, payload(concession), format="json").status_code == 401


def test_malformed_entity_filter_is_a_400_not_a_500(make_user, login):
    c = login(make_user("ADMIN"), APIClient())
    assert c.get(f"{URL}?entityId=nope").status_code == 400
    assert c.get(f"{URL}/statistiques?entityId=nope").status_code == 400


# --- Barometre citoyen de l'acceptabilite (note GCL-SITE-2026-11-BAR du 14 novembre 2026) -----------------------------


def _png() -> bytes:
    import io

    from PIL import Image

    buffer = io.BytesIO()
    Image.new("RGB", (4, 4), (0, 80, 184)).save(buffer, format="PNG")
    return buffer.getvalue()


def test_ten_categories_of_the_barometer():
    from doleances.models import GrievanceCategory

    assert GrievanceCategory.labels == [
        "Emploi local",
        "Salaires et conditions de travail",
        "Sous-traitance et achats locaux",
        "Prête-nom",
        "Engagements envers la communauté",
        "Environnement et santé",
        "Terres et ressources",
        "Sécurité et respect des personnes",
        "Bonne pratique à saluer",
        "Autre",
    ]


def test_legacy_categories_from_the_app_are_converted(client, concession):
    for old, new in (("EAU", "ENVIRONNEMENT"), ("NUISANCES", "ENVIRONNEMENT"), ("INFRASTRUCTURES", "ENGAGEMENTS"), ("EMPLOI", "EMPLOI")):
        code = ok(client.post(URL, payload(concession, category=old), format="json"), 201)["trackingCode"]
        assert Grievance.objects.get(tracking_code=code).category == new
    assert client.post(URL, payload(concession, category="INCONNUE"), format="json").status_code == 400


def test_company_or_site_outside_the_list(client, make_user, login, concession):
    body = payload(concession, entityId=None, otherEntity="Supermarché du Boulevard, Lubumbashi", category="BONNE_PRATIQUE")
    code = ok(client.post(URL, body, format="json"), 201)["trackingCode"]
    grievance = Grievance.objects.get(tracking_code=code)
    assert grievance.entity is None and grievance.other_entity == "Supermarché du Boulevard, Lubumbashi"
    assert ok(client.get(f"{URL}/suivi/{code}"))["entityName"] == "Supermarché du Boulevard, Lubumbashi"
    # Ni concession ni nom libre : refuse.
    assert client.post(URL, payload(concession, entityId=None), format="json").status_code == 400
    # La concession ne voit pas le signalement hors liste ; le Programme le voit et le traite.
    assert ok(login(concession.owner, APIClient()).get(URL)) == []
    programme = login(make_user("ADMIN"), APIClient())
    listed = ok(programme.get(URL))
    assert listed[0]["entityName"] == "Supermarché du Boulevard, Lubumbashi" and listed[0]["entityId"] is None
    ok(programme.post(f"{URL}/{grievance.id}/traiter", {"status": "ACKNOWLEDGED"}, format="json"))
    # Une concession de la liste l'emporte sur un nom libre envoye en meme temps.
    code = ok(client.post(URL, payload(concession, otherEntity="Autre"), format="json"), 201)["trackingCode"]
    assert Grievance.objects.get(tracking_code=code).other_entity == ""


def test_long_location_is_accepted(client, concession):
    place = "Haut-Katanga, Lubumbashi, commune Annexe, quartier Kasapa, chefferie Kaponda, village Kawama"
    code = ok(client.post(URL, payload(concession, chefferie=place), format="json"), 201)["trackingCode"]
    assert Grievance.objects.get(tracking_code=code).chefferie == place


def test_photo_goes_through_secure_upload_and_only_the_programme_reads_it(client, make_user, login, concession):
    import io

    make_user("ADMIN")
    image = io.BytesIO(_png())
    image.name = "forage.png"
    body = {k: v for k, v in payload(concession).items()} | {"photo": image}
    code = ok(client.post(URL, body, format="multipart"), 201)["trackingCode"]
    grievance = Grievance.objects.select_related("photo").get(tracking_code=code)
    assert grievance.photo.mime_type == "image/png" and grievance.photo.confidentiality == "CONFIDENTIAL"
    owner_c = login(concession.owner, APIClient())
    assert ok(owner_c.get(URL))[0]["hasPhoto"] is True
    assert owner_c.get(f"{URL}/{grievance.id}/photo").status_code == 403
    programme = login(make_user("ADMIN"), APIClient())
    res = programme.get(f"{URL}/{grievance.id}/photo")
    assert res.status_code == 200 and res.content.startswith(b"\x89PNG")
    # Decision du 14 novembre 2026 : le profil d'autorite « Regulateur » ne lit ni les signalements ni les photos.
    regulator = login(make_user("REGULATOR"), APIClient())
    assert regulator.get(f"{URL}/{grievance.id}/photo").status_code == 403
    assert regulator.get(URL).status_code == 403
    # Type refuse (executable deguise) : rien n'est enregistre.
    fake = io.BytesIO(b"MZ executable deguise")
    fake.name = "photo.png"
    assert client.post(URL, payload(concession) | {"photo": fake}, format="multipart").status_code == 400
    assert Grievance.objects.count() == 1


def test_public_status_labels_follow_the_four_steps():
    from doleances.models import GrievanceStatus

    assert GrievanceStatus.RECEIVED.label == "Réception"
    assert GrievanceStatus.RESOLVED.label.startswith("Clôture") and GrievanceStatus.REJECTED.label.startswith("Clôture")
