"""
Guichet Brevets Cle en Main (envoi du 23 novembre 2026) : lettres d'accompagnement du Pack Bienvenue (GCL-GBC-2026-03),
rubrique des tableaux de bord des donneurs d'ordre et des institutions, servie par la bibliotheque protegee.
"""

from pathlib import Path

import pytest
from django.conf import settings
from rest_framework.test import APIClient

from core.enums import RoleName
from core.permissions import AuthContext
from documents import library_files

REPO = Path(settings.BASE_DIR).parent
CODE = "lettres-accompagnement-pack-bienvenue"
LIST_URL = "/api/v1/guichet-brevets/lettres"
FILE_URL = f"/api/v1/bibliotheque/code/{CODE}/fichier"
ALLOWED = ("PRINCIPAL", "INSTITUTION", "PUBLIC_BUYER", "ADMIN")


def client_for(user, role) -> APIClient:
    c = APIClient()
    c.force_authenticate(user=AuthContext(user_id=str(user.id), roles=[role]))
    return c


@pytest.fixture
def letters(make_user, monkeypatch, django_capture_on_commit_callbacks):
    admin = make_user("ADMIN")
    monkeypatch.setattr(library_files, "LIBRARY_FILES", (library_files.BY_CODE[CODE],))
    with django_capture_on_commit_callbacks(execute=True):
        assert set(library_files.load(admin.id).values()) == {"created"}
    return admin


def test_letters_published_verbatim_and_never_public():
    spec = library_files.BY_CODE[CODE]
    assert spec.path.read_bytes() == spec.source_path().read_bytes()
    assert spec.filename not in {p.name for p in (REPO / "public").rglob("*")}
    assert spec.rubrique == library_files.RUBRIQUE_GUICHET_BREVETS and spec.roles == ALLOWED


@pytest.mark.django_db
def test_letters_for_principals_and_institutions_only(letters, make_user):
    for role in ALLOWED:
        user = make_user(role)
        rows = client_for(user, role).get(LIST_URL).json()["data"]
        assert [r["code"] for r in rows] == [CODE], role
        assert rows[0]["available"] is True and rows[0]["href"] == FILE_URL
        assert client_for(user, role).get(FILE_URL).status_code == 200, role
    for role in RoleName.values:
        if role in ALLOWED:
            continue
        user = make_user(role)
        assert client_for(user, role).get(LIST_URL).status_code == 403, role
        assert client_for(user, role).get(FILE_URL).status_code == 403, role
    assert APIClient().get(LIST_URL).status_code == 401
    assert APIClient().get(FILE_URL).status_code == 401
