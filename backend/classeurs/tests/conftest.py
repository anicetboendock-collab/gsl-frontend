import io
from pathlib import Path

import pytest
from botocore.exceptions import ClientError
from openpyxl import load_workbook
from rest_framework.test import APIClient

from core import storage
from core.permissions import AuthContext

PILOTE = Path(__file__).resolve().parent / "data" / "Classeur_DTI_GCL-DTI-2026-01-CLS.xlsx"
STRUCTURE_PILOTE = "7c7b8fefba96e97b348196b0c2065f5f34b9890cc315ecf9a165a5fd4aee12d2"
DONNEES_PILOTE = "b042673f0b85977df290ce49fe396362daa41692c47665ab8bcfd891d0bc9cf0"


class _FakeS3:
    """Stockage objet en memoire (aucun service externe pendant les tests du module)."""

    def __init__(self):
        self.objects: dict[tuple[str, str], bytes] = {}

    def put_object(self, *, Bucket, Key, Body, **_):
        self.objects[(Bucket, Key)] = Body

    def get_object(self, *, Bucket, Key):
        if (Bucket, Key) not in self.objects:
            raise ClientError({"Error": {"Code": "NoSuchKey", "Message": "absent"}}, "GetObject")
        return {"Body": io.BytesIO(self.objects[(Bucket, Key)])}

    def delete_object(self, *, Bucket, Key):
        self.objects.pop((Bucket, Key), None)


@pytest.fixture(autouse=True)
def _classeurs(settings, monkeypatch):
    settings.CLASSEURS_ENABLED = True
    settings.CLASSEURS_VERIFICATION_BASE_URL = "https://generationcontenulocal.cd"
    settings.CLASSEURS_MOTEUR_RECALCUL = "aucun"
    fake = _FakeS3()
    monkeypatch.setattr(storage, "_s3", lambda: fake)
    return fake


@pytest.fixture
def pilote() -> bytes:
    return PILOTE.read_bytes()


@pytest.fixture
def api(make_user):
    """`c, user = api("RESEARCHER")` : client authentifie (jeton force) pour un nouvel utilisateur du role."""

    def _api(role: str, full_name: str | None = None):
        user = make_user(role, full_name=full_name or f"Test {role}")
        c = APIClient()
        c.force_authenticate(user=AuthContext(user_id=str(user.id), roles=[role], mfa_verified=True))
        return c, user

    return _api


@pytest.fixture
def modele_enregistre(api, pilote):
    """Version 1.0 du classeur pilote enregistree par l'administration."""
    admin, _ = api("ADMIN", "Administratrice Incubateur")
    response = upload(
        admin,
        "/api/v1/admin/classeurs/versions",
        pilote,
        "Classeur_DTI.xlsx",
        outil="DTI-2026-01",
        version="1.0",
        libelleVersion="1.0, novembre 2026",
    )
    assert response.status_code == 201, response.content
    return admin, response.json()["data"]


def upload(client: APIClient, url: str, content: bytes, name: str = "classeur.xlsx", **fields):
    fichier = io.BytesIO(content)
    fichier.name = name
    return client.post(url, {"file": fichier, **fields}, format="multipart")


def modifier(content: bytes, operation) -> bytes:
    """Ouvre un classeur avec openpyxl (comme un outil externe), applique `operation(wb)` et renvoie le fichier."""
    wb = load_workbook(io.BytesIO(content))
    operation(wb)
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()
