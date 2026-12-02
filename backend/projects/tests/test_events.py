"""Agenda des evenements (fiche B10) : regles de publication, archives automatiques, filtres, administration."""
from datetime import timedelta

import pytest
from django.utils import timezone

from core.models import AuditLog
from projects.models import Event

pytestmark = pytest.mark.django_db


def make_event(**kwargs) -> Event:
    defaults = {
        "name": "Journée fournisseurs",
        "type": "JOURNEE_FOURNISSEURS",
        "city": "Kinshasa",
        "audiences": ["PME"],
        "audience_label": "PME",
        "start_date": timezone.now() + timedelta(days=10),
        "is_published": True,
    }
    return Event.objects.create(**{**defaults, **kwargs})


def test_public_agenda_only_lists_published_dated_and_not_cancelled_events(client):
    visible = make_event(
        speakers=[{"name": "Intervenant confirmé", "role": "Acheteur", "confirmed": True}, {"name": "Pressenti", "confirmed": False}]
    )
    make_event(name="Brouillon", is_published=False)
    make_event(name="Sans date", start_date=None, is_published=False)
    make_event(name="Annulé", status="CANCELLED")
    past = make_event(name="Passé", start_date=timezone.now() - timedelta(days=3), report="Compte rendu.")

    data = client.get("/api/v1/evenements").json()["data"]
    assert [e["id"] for e in data["events"]] == [str(visible.id)]
    event = data["events"][0]
    assert event["speakers"] == [{"name": "Intervenant confirmé", "role": "Acheteur"}]
    assert event["isPast"] is False and event["report"] == ""
    assert not {"participants", "participantsCount", "isPublished"} & set(event)

    archives = client.get("/api/v1/evenements?periode=passes").json()["data"]["events"]
    assert [e["id"] for e in archives] == [str(past.id)] and archives[0]["report"] == "Compte rendu."

    assert client.get(f"/api/v1/evenements/{visible.id}").status_code == 200
    for hidden in Event.objects.exclude(id__in=[visible.id, past.id]):
        assert client.get(f"/api/v1/evenements/{hidden.id}").status_code == 404
    assert client.get("/api/v1/evenements/pas-un-uuid").status_code == 404


def test_public_agenda_filters_by_audience_and_city(client):
    make_event(name="Campus Tour", type="CAMPUS_TOUR", city="Lubumbashi", audiences=["ETUDIANTS"])
    make_event(name="Atelier", type="ATELIER", city="Kinshasa", audiences=["PME", "ENTREPRISES"])
    data = client.get("/api/v1/evenements?public=ETUDIANTS").json()["data"]
    assert [e["name"] for e in data["events"]] == ["Campus Tour"] and data["cities"] == ["Lubumbashi"]
    data = client.get("/api/v1/evenements?ville=kinshasa").json()["data"]
    assert [e["name"] for e in data["events"]] == ["Atelier"] and data["cities"] == ["Kinshasa", "Lubumbashi"]


def test_admin_manages_events_and_cannot_publish_without_date(as_role):
    student, _ = as_role("STUDENT")
    assert student.get("/api/v1/admin/evenements").status_code == 403
    admin, admin_user = as_role("ADMIN")
    body = {"name": "Lancement officiel du Programme", "type": "LANCEMENT", "city": "Kinshasa", "isPublished": True}
    refused = admin.post("/api/v1/admin/evenements", body, format="json")
    assert refused.status_code == 400

    created = admin.post("/api/v1/admin/evenements", {**body, "isPublished": False}, format="json")
    assert created.status_code == 201, created.content
    event_id = created.json()["data"]["id"]
    assert AuditLog.objects.filter(action="event.create", user_id=admin_user.id).exists()
    start = (timezone.now() + timedelta(days=30)).isoformat()
    updated = admin.patch(
        f"/api/v1/admin/evenements/{event_id}",
        {"startDate": start, "isPublished": True, "speakers": [{"name": "Intervenante", "confirmed": True}]},
        format="json",
    )
    assert updated.status_code == 200 and updated.json()["data"]["isPublished"] is True
    assert [e["id"] for e in admin.get("/api/v1/admin/evenements").json()["data"]] == [event_id]
    assert admin.patch("/api/v1/admin/evenements/00000000-0000-0000-0000-000000000000", {}, format="json").status_code == 404


def test_event_types_renamed_conference_and_trophies_and_cap_contenu_local(as_role):
    """Note GCL-SITE-2026-11-TRA, section 6 : plus de « Forum », trophees renommes, type Cap Contenu Local."""
    import importlib

    from django.apps import apps

    from projects.events import EVENT_TYPES

    assert "FORUM_SANTE" not in EVENT_TYPES and "LOCAL_CONTENT_AWARDS" not in EVENT_TYPES
    assert {"CONFERENCE_SANTE", "LOCAL_CONTENT_SHARE_AWARD", "CAP_CONTENU_LOCAL"} <= set(EVENT_TYPES)

    admin, _ = as_role("ADMIN")
    body = {"name": "Cap Contenu Local 2027", "type": "CAP_CONTENU_LOCAL", "city": "Kinshasa", "isPublished": False}
    assert admin.post("/api/v1/admin/evenements", body, format="json").status_code == 201
    assert admin.post("/api/v1/admin/evenements", {**body, "type": "FORUM_SANTE"}, format="json").status_code == 400

    # Migration 0003 : les evenements deja saisis sous les anciens codes sont renommes (et inversement).
    forum = Event.objects.create(name="Conférence", type="FORUM_SANTE")
    awards = Event.objects.create(name="Trophées", type="LOCAL_CONTENT_AWARDS")
    migration = importlib.import_module("projects.migrations.0003_event_types_conference_trophees")
    migration.forward(apps, None)
    forum.refresh_from_db()
    awards.refresh_from_db()
    assert (forum.type, awards.type) == ("CONFERENCE_SANTE", "LOCAL_CONTENT_SHARE_AWARD")
    migration.backward(apps, None)
    forum.refresh_from_db()
    assert forum.type == "FORUM_SANTE"
