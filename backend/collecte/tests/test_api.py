import io
import time
import uuid
from datetime import timedelta
from urllib.parse import urlencode

import pytest
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from arbitrage.management.commands.load_arbitrage_referentials import load_referentials
from arbitrage.models import EvaluatedEntity
from collecte.models import Campaign, SurveySubmission
from collecte.services import canonical_submission, survey_questions
from core.crypto import sha256_hex
from documents.tests.conftest import object_storage  # noqa: F401 (fixture partagee)
from ussd import services as ussd_services
from ussd.models import UssdSession, UssdVote

pytestmark = pytest.mark.django_db
POLYGON = {"type": "Polygon", "coordinates": [[[25.40, -10.75], [25.50, -10.75], [25.50, -10.65], [25.40, -10.65], [25.40, -10.75]]]}
CHEFFERIES = ["Kawama", "Musompo", "Mutshatsha"]


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


@pytest.fixture(autouse=True)
def referentials(db):
    load_referentials()


@pytest.fixture
def setup(make_user, login):
    admin = make_user("ADMIN")
    admin_c = login(admin, APIClient())
    principal = make_user("PRINCIPAL")
    entity = EvaluatedEntity.objects.create(owner=principal, kind="PRINCIPAL", name="Kamoto Mining SA")
    surveyor = make_user("FIELD_SURVEYOR")
    surveyor_c = login(surveyor, APIClient())
    campaign = ok(
        admin_c.post(
            "/api/v1/collecte/campagnes",
            {"entityId": str(entity.id), "title": "Barometre IAC Kolwezi 2026", "period": "2026", "polygon": POLYGON, "chefferies": CHEFFERIES},
            format="json",
        ),
        201,
    )
    return {"admin": admin_c, "surveyor_c": surveyor_c, "surveyor": surveyor, "campaign": campaign, "entity": entity}


def png(seed: int) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (32, 32), (seed % 255, 80, 120)).save(buffer, format="PNG")
    return buffer.getvalue()


def upload_photo(c, seed):
    data = png(seed)
    file = io.BytesIO(data)
    file.name = f"photo-{seed}.png"
    photo = ok(c.post("/api/v1/collecte/photos", {"file": file}, format="multipart"), 201)
    assert photo["originalSha256"] == sha256_hex(data)
    return photo


def form(campaign_id, photos, **overrides):
    item = {
        "client_submission_id": str(uuid.uuid4()),
        "campaign_id": campaign_id,
        "household_id": f"MEN-{uuid.uuid4().hex[:6]}",
        "chefferie": "Kawama",
        "latitude": "-10.700000",
        "longitude": "25.450000",
        "gps_accuracy_m": "6.00",
        "device_captured_at": (timezone.now() - timedelta(minutes=30)).replace(microsecond=0),
        "answers": {q["ref"]: 3 for q in survey_questions()},
        "photo_ids": [p["id"] for p in photos],
        "photo_hashes": [p["originalSha256"] for p in photos],
        "informed_consent": True,
    }
    item.update(overrides)
    item["content_hash"] = sha256_hex(canonical_submission({**item, "device_captured_at": item["device_captured_at"]}))
    payload = {
        "clientSubmissionId": item["client_submission_id"],
        "campaignId": item["campaign_id"],
        "householdId": item["household_id"],
        "chefferie": item["chefferie"],
        "latitude": item["latitude"],
        "longitude": item["longitude"],
        "gpsAccuracyM": item["gps_accuracy_m"],
        "deviceCapturedAt": item["device_captured_at"].isoformat().replace("+00:00", "Z"),
        "answers": item["answers"],
        "photoIds": item["photo_ids"],
        "photoHashes": item["photo_hashes"],
        "contentHash": item["content_hash"],
        "informedConsent": item["informed_consent"],
    }
    return payload


def test_surveyor_only_sees_assigned_open_campaigns_and_must_be_assigned(setup):
    c, campaign = setup["surveyor_c"], setup["campaign"]
    assert ok(c.get("/api/v1/collecte/campagnes")) == []
    ok(
        setup["admin"].post(f"/api/v1/collecte/campagnes/{campaign['id']}/enqueteurs", {"surveyorId": str(setup["surveyor"].id)}, format="json"),
        201,
    )
    assert ok(c.get("/api/v1/collecte/campagnes")) == []  # encore en brouillon
    ok(setup["admin"].post(f"/api/v1/collecte/campagnes/{campaign['id']}/statut", {"status": "OPEN"}, format="json"))
    listed = ok(c.get("/api/v1/collecte/campagnes"))
    assert [x["id"] for x in listed] == [campaign["id"]]
    detail = ok(c.get(f"/api/v1/collecte/campagnes/{campaign['id']}"))
    assert "AC1.3" not in {q["ref"] for q in detail["questions"]} and detail["polygon"] == POLYGON


def test_sync_accepts_valid_forms_rejects_bad_ones_and_is_idempotent(setup):
    c, campaign, admin = setup["surveyor_c"], setup["campaign"], setup["admin"]
    admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/enqueteurs", {"surveyorId": str(setup["surveyor"].id)}, format="json")
    admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/statut", {"status": "OPEN"}, format="json")
    photos = [upload_photo(c, 1), upload_photo(c, 2)]
    good = form(campaign["id"], photos)
    outside = form(campaign["id"], [upload_photo(c, 3), upload_photo(c, 4)], latitude="-10.600000")
    one_photo = form(campaign["id"], [upload_photo(c, 5)])

    results = ok(c.post("/api/v1/collecte/synchronisation", {"submissions": [good, outside, one_photo]}, format="json"))
    assert [r["status"] for r in results] == ["ACCEPTED", "REJECTED", "REJECTED"]
    assert any("perimetre" in reason for reason in results[1]["reasons"])
    assert any("photos" in reason for reason in results[2]["reasons"])

    again = ok(c.post("/api/v1/collecte/synchronisation", {"submissions": [good]}, format="json"))
    assert again[0]["alreadyReceived"] and again[0]["id"] == results[0]["id"]
    assert SurveySubmission.objects.count() == 3

    # Meme menage : doublon ecarte ; photos deja utilisees : refusees.
    dup = form(campaign["id"], [upload_photo(c, 6), upload_photo(c, 7)], household_id=good["householdId"])
    reused = form(campaign["id"], photos)
    results = ok(c.post("/api/v1/collecte/synchronisation", {"submissions": [dup, reused]}, format="json"))
    assert "doublon" in " ".join(results[0]["reasons"]) and "deja rattachee" in " ".join(results[1]["reasons"])


def test_tampered_form_is_rejected(setup):
    c, campaign, admin = setup["surveyor_c"], setup["campaign"], setup["admin"]
    admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/enqueteurs", {"surveyorId": str(setup["surveyor"].id)}, format="json")
    admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/statut", {"status": "OPEN"}, format="json")
    payload = form(campaign["id"], [upload_photo(c, 1), upload_photo(c, 2)])
    payload["answers"] = {**payload["answers"], "AC2.1": 0}
    result = ok(c.post("/api/v1/collecte/synchronisation", {"submissions": [payload]}, format="json"))[0]
    assert result["status"] == "REJECTED" and "Empreinte du formulaire" in result["reasons"][0]


def test_unassigned_surveyor_and_other_roles_cannot_sync(setup, make_user, login):
    campaign = setup["campaign"]
    setup["admin"].post(f"/api/v1/collecte/campagnes/{campaign['id']}/statut", {"status": "OPEN"}, format="json")
    stranger = login(make_user("FIELD_SURVEYOR"), APIClient())
    payload = form(campaign["id"], [])
    assert stranger.post("/api/v1/collecte/synchronisation", {"submissions": [payload]}, format="json").status_code == 404
    sme = login(make_user("SME"), APIClient())
    assert sme.post("/api/v1/collecte/synchronisation", {"submissions": [payload]}, format="json").status_code == 403


def _accepted(campaign, surveyor, count, chefferies):
    SurveySubmission.objects.bulk_create(
        [
            SurveySubmission(
                client_submission_id=uuid.uuid4(),
                campaign_id=campaign["id"],
                surveyor=surveyor,
                household_id=f"H{i}",
                chefferie=chefferies[i % len(chefferies)],
                latitude="-10.7",
                longitude="25.45",
                gps_accuracy_m="5",
                device_captured_at=timezone.now(),
                server_received_at=timezone.now(),
                answers={q["ref"]: 4 if i % 2 else 3 for q in survey_questions()},
                content_hash="0" * 64,
                status="ACCEPTED",
            )
            for i in range(count)
        ]
    )


def test_iac_is_computed_only_on_a_receivable_closed_campaign(setup):
    admin, campaign = setup["admin"], setup["campaign"]
    admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/statut", {"status": "OPEN"}, format="json")
    _accepted(campaign, setup["surveyor"], 150, CHEFFERIES[:2])
    assert admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/iac").status_code == 409  # encore ouverte
    admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/statut", {"status": "CLOSED"}, format="json")
    refused = admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/iac")
    assert refused.status_code == 409 and "chefferie" in refused.json()["error"]["message"]

    SurveySubmission.objects.all().delete()
    _accepted(campaign, setup["surveyor"], 100, CHEFFERIES)
    for i in range(80):
        UssdVote.objects.create(campaign_id=campaign["id"], msisdn_hash=f"{i:064d}", favorable=i < 60)  # 75 % favorable
    progress = ok(admin.get(f"/api/v1/collecte/campagnes/{campaign['id']}"))["progress"]
    assert progress["quorumReached"] and progress["ussd"]["ac13Points"] == "6"

    evaluation = ok(admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/iac"), 201)
    assert evaluation["gridCode"] == "IAC" and evaluation["status"] == "SUBMITTED" and evaluation["campaignId"] == campaign["id"]
    scores = {s["ref"]: s["score"] for s in evaluation["scores"]}
    assert scores["AC1.3"] == "6"
    assert admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/iac").status_code == 409


# --- USSD *404# ------------------------------------------------------------------------------


@pytest.fixture
def ussd_campaign(setup):
    Campaign.objects.filter(id=setup["campaign"]["id"]).update(status="OPEN")
    return setup["campaign"]


def callback(client, text, session="S1", phone="+243990000001", secret_ok=True, ts=None):
    body = urlencode({"sessionId": session, "phoneNumber": phone, "serviceCode": "*404#", "text": text}).encode()
    ts = str(ts or int(time.time()))
    signature = ussd_services.sign(ts, body) if secret_ok else "0" * 64
    return client.post(
        "/api/v1/ussd/callback",
        body,
        content_type="application/x-www-form-urlencoded",
        HTTP_X_USSD_TIMESTAMP=ts,
        HTTP_X_USSD_SIGNATURE=signature,
    )


def test_ussd_flow_records_one_anonymous_vote_per_number(client, ussd_campaign):
    first = callback(client, "")
    assert first.status_code == 200 and first.content.decode().startswith("CON ") and "Kamoto Mining SA" in first.content.decode()
    assert callback(client, "1").content.decode().startswith("CON ")
    assert callback(client, "1*3").content.decode().startswith("CON ")
    assert callback(client, "1*3*1").content.decode().startswith("END Merci")
    vote = UssdVote.objects.get()
    assert vote.favorable and vote.answers == {"eau": "nsp", "emploi": "oui"}
    assert "990000001" not in vote.msisdn_hash and len(vote.msisdn_hash) == 64
    assert "deja participe" in callback(client, "", session="S2").content.decode()
    assert UssdSession.objects.count() == 2


def test_ussd_callback_rejects_bad_or_stale_signatures(client, ussd_campaign):
    assert callback(client, "", secret_ok=False).status_code == 401
    assert callback(client, "", ts=int(time.time()) - 3600).status_code == 401
    assert UssdVote.objects.count() == 0


def test_ussd_invalid_answer_ends_session(client, ussd_campaign):
    assert callback(client, "7").content.decode().startswith("END Reponse invalide")


def test_ussd_simulator_is_restricted(setup, ussd_campaign, settings):
    settings.USSD_SIMULATOR_ENABLED = True
    reply = ok(setup["admin"].post("/api/v1/ussd/simulateur", {"sessionId": "SIM", "phoneNumber": "+243810000000", "text": ""}, format="json"))
    assert reply["reply"].startswith("CON ")
    assert setup["surveyor_c"].post("/api/v1/ussd/simulateur", {"sessionId": "X", "phoneNumber": "1"}, format="json").status_code == 403
    settings.USSD_SIMULATOR_ENABLED = False
    assert setup["admin"].post("/api/v1/ussd/simulateur", {"sessionId": "Y", "phoneNumber": "1"}, format="json").status_code == 404


def test_same_position_in_the_same_chefferie_is_a_duplicate(setup):
    c, campaign, admin = setup["surveyor_c"], setup["campaign"], setup["admin"]
    admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/enqueteurs", {"surveyorId": str(setup["surveyor"].id)}, format="json")
    admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/statut", {"status": "OPEN"}, format="json")
    first = form(campaign["id"], [upload_photo(c, 1), upload_photo(c, 2)])
    one_metre = form(campaign["id"], [upload_photo(c, 3), upload_photo(c, 4)], latitude="-10.700009")
    ten_metres = form(campaign["id"], [upload_photo(c, 5), upload_photo(c, 6)], latitude="-10.700090")
    results = ok(c.post("/api/v1/collecte/synchronisation", {"submissions": [first, one_metre, ten_metres]}, format="json"))
    assert [r["status"] for r in results] == ["ACCEPTED", "REJECTED", "ACCEPTED"]
    assert "meme position" in results[1]["reasons"][0]

    from core.models import AuditLog

    entry = AuditLog.objects.filter(action="collecte.submission_received", resource_id=results[0]["id"]).get()
    assert entry.after_json["photoHashes"] == sorted(first["photoHashes"])


def test_form_without_informed_consent_is_rejected(setup):
    c, campaign, admin = setup["surveyor_c"], setup["campaign"], setup["admin"]
    admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/enqueteurs", {"surveyorId": str(setup["surveyor"].id)}, format="json")
    admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/statut", {"status": "OPEN"}, format="json")
    payload = form(campaign["id"], [upload_photo(c, 1), upload_photo(c, 2)])
    payload.pop("informedConsent")
    result = ok(c.post("/api/v1/collecte/synchronisation", {"submissions": [payload]}, format="json"))[0]
    assert result["status"] == "REJECTED" and "Consentement" in result["reasons"][0]


def test_form_synced_after_the_campaign_closed_gets_a_verdict(setup):
    c, campaign, admin = setup["surveyor_c"], setup["campaign"], setup["admin"]
    admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/enqueteurs", {"surveyorId": str(setup["surveyor"].id)}, format="json")
    admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/statut", {"status": "OPEN"}, format="json")
    payload = form(campaign["id"], [upload_photo(c, 1), upload_photo(c, 2)])
    admin.post(f"/api/v1/collecte/campagnes/{campaign['id']}/statut", {"status": "CLOSED"}, format="json")
    result = ok(c.post("/api/v1/collecte/synchronisation", {"submissions": [payload]}, format="json"))[0]
    assert result["status"] == "REJECTED" and "Campagne fermee" in result["reasons"][0]
