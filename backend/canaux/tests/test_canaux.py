"""
Note GCL-SITE-2026-11-RIT (chapitres 1.1 et 2.3) : visites arrivees par ?canal= sur /guichet-brevets et
/reserve-ingenieurs, comptees par canal, page et jour (heure de Kinshasa), sans donnee personnelle ; statistiques
reservees a l'administration.
"""

import datetime

import pytest
from rest_framework.test import APIClient

from canaux import services
from canaux.models import CanalVisit
from core.permissions import AuthContext

pytestmark = [pytest.mark.django_db, pytest.mark.urls("canaux.tests.urls")]

API = "/api/v1"
VISIT = f"{API}/canaux/visite"
STATS = f"{API}/admin/canaux"


@pytest.fixture
def as_role(make_user):
    def _as(role: str):
        user = make_user(role)
        api = APIClient()
        api.force_authenticate(user=AuthContext(user_id=str(user.id), roles=[role]))
        return api

    return _as


def test_visits_are_counted_per_canal_page_and_day(client):
    for _ in range(3):
        response = client.post(VISIT, {"canal": "ap-rit", "page": "RESERVE_INGENIEURS"}, format="json")
        assert response.status_code == 201
        assert response.json()["data"] == {"canal": "AP-RIT", "known": True}
    client.post(VISIT, {"canal": "PB-EN", "page": "GUICHET_BREVETS_EN"}, format="json")
    client.post(VISIT, {"canal": "PB-EN", "page": "GUICHET_BREVETS"}, format="json")
    assert CanalVisit.objects.get(canal="AP-RIT").count == 3
    assert CanalVisit.objects.filter(canal="PB-EN").count() == 2
    # Aucune donnee personnelle : le compteur ne garde que le canal, la page, le jour et le total.
    assert {f.name for f in CanalVisit._meta.get_fields()} == {"id", "canal", "page", "day", "count"}


def test_invalid_canal_or_page_is_refused(client):
    assert client.post(VISIT, {"canal": "pas un code!", "page": "GUICHET_BREVETS"}, format="json").status_code == 400
    assert client.post(VISIT, {"canal": "X" * 17, "page": "GUICHET_BREVETS"}, format="json").status_code == 400
    assert client.post(VISIT, {"canal": "PB-FR", "page": "ACCUEIL"}, format="json").status_code == 400
    assert client.post(VISIT, {"canal": "PB-FR", "page": "GUICHET_BREVETS", "ip": "1.2.3.4"}, format="json").status_code == 400
    assert not CanalVisit.objects.exists()


def test_unknown_but_well_formed_canal_is_counted_and_flagged(client):
    response = client.post(VISIT, {"canal": "RADIO1", "page": "GUICHET_BREVETS"}, format="json")
    assert response.status_code == 201 and response.json()["data"] == {"canal": "RADIO1", "known": False}
    row = next(s for s in services.canal_stats() if s["canal"] == "RADIO1")
    assert row["label"] == "Canal non répertorié" and row["targetPage"] == "" and row["visits"] == 1


def test_day_follows_kinshasa_time(monkeypatch):
    # 23 h 30 UTC le 30 novembre 2026 = 0 h 30 le 1er decembre a Kinshasa (UTC+1).
    now = datetime.datetime(2026, 11, 30, 23, 30, tzinfo=datetime.UTC)
    monkeypatch.setattr(services.timezone, "now", lambda: now)
    services.record_visit("dev-rit", "RESERVE_INGENIEURS")
    assert CanalVisit.objects.get().day == datetime.date(2026, 12, 1)


def test_stats_list_every_code_of_the_note_with_visits_by_page(as_role):
    services.record_visit("SY-ZH", "GUICHET_BREVETS")
    services.record_visit("SY-ZH", "GUICHET_BREVETS")
    services.record_visit("SY-ZH", "GUICHET_BREVETS_EN")
    response = as_role("ADMIN").get(STATS)
    assert response.status_code == 200
    rows = response.json()["data"]
    codes = [r["canal"] for r in rows]
    assert codes[:11] == ["NC-RIT", "AP-RIT", "LT-RIT", "DEV-RIT", "PB-FR", "PBC-FR", "PB-EN", "PBC-EN", "SY-AR", "SY-ZH", "TT-FR"]
    zh = next(r for r in rows if r["canal"] == "SY-ZH")
    assert zh["visits"] == 3 and zh["targetPage"] == "GUICHET_BREVETS" and zh["known"]
    assert zh["visitsByPage"] == {"GUICHET_BREVETS": 2, "GUICHET_BREVETS_EN": 1, "RESERVE_INGENIEURS": 0}
    nc = next(r for r in rows if r["canal"] == "NC-RIT")
    assert nc["visits"] == 0 and nc["targetPage"] == "RESERVE_INGENIEURS"


@pytest.mark.parametrize("role", ["SME", "TECH_HOLDER", "PARTNER", "PRINCIPAL"])
def test_stats_are_reserved_to_the_administration(as_role, role):
    assert as_role(role).get(STATS).status_code == 403


def test_anonymous_cannot_read_stats(client):
    assert client.get(STATS).status_code == 401


def test_stats_count_engineer_dossiers_per_canal(as_role, make_user):
    from reserve_ingenieurs.models import EngineerDossier, EngineerStatus

    EngineerDossier.objects.create(user=make_user("RESERVE_ENGINEER"), canal="AP-RIT")
    EngineerDossier.objects.create(user=make_user("RESERVE_ENGINEER"), canal="AP-RIT", status=EngineerStatus.INSCRIT)
    EngineerDossier.objects.create(user=make_user("RESERVE_ENGINEER"), canal="")
    rows = as_role("ADMIN").get(STATS).json()["data"]
    ap = next(r for r in rows if r["canal"] == "AP-RIT")
    assert ap["engineerDossiers"] == 2 and ap["engineerSubmitted"] == 1
    assert all(r["engineerDossiers"] == 0 for r in rows if r["canal"] != "AP-RIT")
