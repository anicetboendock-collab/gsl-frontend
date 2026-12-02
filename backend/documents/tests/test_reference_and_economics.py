"""
Integration du 6 novembre 2026 :
- registre des documents de reference (GCL-NT-2026-01, GCL-MAN-2026-01) et verification publique par numero ;
- classeurs du modele economique servis par la bibliotheque protegee : version « bailleurs » (PARTNER, INVESTOR,
  ADMIN), version INTERNE (ADMIN, CHIEF_ECONOMIST avec double authentification) ; jamais sous public/.
"""

import hashlib
from pathlib import Path

import pytest
from django.conf import settings
from django.db import DatabaseError, transaction
from rest_framework.test import APIClient

from accounts.models import User
from core.enums import RoleName
from core.permissions import AuthContext
from dashboards.documents import consult_items
from dashboards.spaces import SPACES
from documents import library_files, reference_documents
from documents.models import ReferenceDocument
from documents.tests.test_budget_partenaires import validated_partner

REPO = Path(settings.BASE_DIR).parent
INTERNAL = "modele-economique-interne"
BAILLEURS = "modele-economique-bailleurs"
FILE_URL = "/api/v1/bibliotheque/code/{code}/fichier"


def client_for(user, *roles) -> APIClient:
    c = APIClient()
    c.force_authenticate(user=AuthContext(user_id=str(user.id), roles=list(roles)))
    return c


# --- Verification des documents de reference ------------------------------------------------------------------


@pytest.mark.django_db
def test_reference_documents_loaded_with_sha256_of_published_file(client):
    assert reference_documents.load() == {"GCL-NT-2026-01": "created", "GCL-MAN-2026-01": "created"}
    assert reference_documents.load() == {"GCL-NT-2026-01": "unchanged", "GCL-MAN-2026-01": "unchanged"}  # idempotent
    # Note technique publique depuis le 23 novembre 2026 (lien « modele economique » de la page A propos).
    for ref, path, url, restricted in (
        (
            "GCL-NT-2026-01",
            REPO / "public" / "telechargements" / "GCL_Note_technique_modele_economique_v2_nov2026.pdf",
            "/telechargements/GCL_Note_technique_modele_economique_v2_nov2026.pdf",
            False,
        ),
        (
            "GCL-MAN-2026-01",
            REPO / "public" / "telechargements" / "GCL_Manifeste_Transformateurs_Pionniers_v2.pdf",
            "/telechargements/GCL_Manifeste_Transformateurs_Pionniers_v2.pdf",
            False,
        ),
    ):
        res = client.get(f"/api/v1/verification/reference/{ref}")
        assert res.status_code == 200, res.content
        data = res.json()["data"]
        assert data["sha256"] == hashlib.sha256(path.read_bytes()).hexdigest()
        assert data["downloadUrl"] == url and data["restricted"] is restricted
        assert data["status"] == "IN_FORCE" and data["statusLabel"] == "En vigueur"
        assert data["date"] == "novembre 2026" and data["version"] == "v2"
        assert data["sizeBytes"] == path.stat().st_size


@pytest.mark.django_db
def test_reference_lookup_is_case_and_space_tolerant_and_unknown_is_404(client):
    reference_documents.load()
    for raw in ("gcl-nt-2026-01", "%20%20GcL-Man-2026-01%20", "GCL – MAN – 2026 – 01"):
        assert client.get(f"/api/v1/verification/reference/{raw}").status_code == 200, raw
    for raw in ("GCL-NT-2026-02", "GCL-XYZ-2026-01", "ABCD-EFGH-JKLM", "n'importe quoi"):
        res = client.get(f"/api/v1/verification/reference/{raw}")
        assert res.status_code == 404
        assert res.json()["error"]["message"] == "Document inconnu."
    assert reference_documents.looks_like_ref(" gcl-man-2026-01 ")
    assert not reference_documents.looks_like_ref("ABCD-EFGH-JKLM")
    assert not reference_documents.looks_like_ref("GCL-ATT-2026-000123")


@pytest.mark.django_db
def test_reference_register_is_immutable_and_supersession_once(client):
    reference_documents.load()
    doc = ReferenceDocument.objects.get(ref="GCL-NT-2026-01")
    with pytest.raises(DatabaseError), transaction.atomic():
        ReferenceDocument.objects.filter(id=doc.id).update(sha256="0" * 64)
    with pytest.raises(DatabaseError), transaction.atomic():
        ReferenceDocument.objects.filter(id=doc.id).delete()
    # Nouvelle version : l'ancienne passe « Remplacé », une seule fois.
    spec = reference_documents.ReferenceSpec(
        ref="GCL-NT-2026-02",
        title="Note technique (version suivante)",
        version="v3",
        date_label="décembre 2026",
        file_name="GCL_Note_technique_modele_economique_v2_nov2026.pdf",
        supersedes="GCL-NT-2026-01",
        library_code="note-technique-modele-economique",
    )
    assert reference_documents.load(specs=(spec,))["GCL-NT-2026-01"] == "superseded"
    data = client.get("/api/v1/verification/reference/GCL-NT-2026-01").json()["data"]
    assert data["status"] == "SUPERSEDED" and data["statusLabel"] == "Remplacé"
    assert data["supersededBy"]["ref"] == "GCL-NT-2026-02"
    with pytest.raises(DatabaseError), transaction.atomic():
        ReferenceDocument.objects.filter(ref="GCL-NT-2026-01").update(status="IN_FORCE", superseded_by=None)


@pytest.mark.django_db
def test_admin_reference_register(make_user):
    reference_documents.load()
    admin = make_user("ADMIN")
    rows = client_for(admin, "ADMIN").get("/api/v1/admin/documents-references").json()["data"]
    assert [r["ref"] for r in rows] == ["GCL-MAN-2026-01", "GCL-NT-2026-01"]
    partner = make_user("PARTNER")
    assert client_for(partner, "PARTNER").get("/api/v1/admin/documents-references").status_code == 403


# --- Classeurs du modele economique ------------------------------------------------------------------------------


@pytest.fixture
def economics(make_user, monkeypatch, django_capture_on_commit_callbacks):
    """Les deux classeurs charges dans la bibliotheque (fichiers chiffres), comme `load_library_documents`."""
    admin = make_user("ADMIN")
    specs = tuple(f for f in library_files.LIBRARY_FILES if f.code in (INTERNAL, BAILLEURS))
    monkeypatch.setattr(library_files, "LIBRARY_FILES", specs)
    with django_capture_on_commit_callbacks(execute=True):  # analyse antivirale (tache eager) au commit
        assert library_files.load(admin.id) == {BAILLEURS: "created", INTERNAL: "created"}
    return admin


def test_files_are_byte_identical_and_never_under_public():
    sources = REPO / "docs" / "contenus" / "integration-2026-11-06"
    for code in (INTERNAL, BAILLEURS):
        spec = library_files.BY_CODE[code]
        assert spec.path.read_bytes() == (sources / spec.filename).read_bytes()
    public_names = {p.name.lower() for p in (REPO / "public").rglob("*")}
    assert not [n for n in public_names if n.endswith((".xlsx", ".xls")) and "modele_economique" in n]
    assert not [n for n in public_names if "simulation" in n]


@pytest.mark.django_db
def test_internal_workbook_only_for_admin_and_chief_economist(economics, make_user):
    url = FILE_URL.format(code=INTERNAL)
    res = client_for(economics, "ADMIN").get(url)
    assert res.status_code == 200
    assert res.content == library_files.BY_CODE[INTERNAL].path.read_bytes()
    assert "GCL_Modele_economique_simulation_interne_v2.xlsx" in res["Content-Disposition"]

    economist = make_user("CHIEF_ECONOMIST")
    # Double authentification obligatoire avant tout acces.
    res = client_for(economist, "CHIEF_ECONOMIST").get(url)
    assert res.status_code == 403 and res.json()["error"]["code"] == "MFA_REQUIRED"
    assert client_for(economist, "CHIEF_ECONOMIST").get("/api/v1/economiste/documents").status_code == 403
    User.objects.filter(id=economist.id).update(mfa_enabled=True)
    assert client_for(economist, "CHIEF_ECONOMIST").get(url).status_code == 200
    items = client_for(economist, "CHIEF_ECONOMIST").get("/api/v1/economiste/documents").json()["data"]
    assert [i["code"] for i in items] == [INTERNAL] and items[0]["available"] is True
    # L'Economiste en chef n'a pas la version des bailleurs, ni aucune autre rubrique.
    assert client_for(economist, "CHIEF_ECONOMIST").get(FILE_URL.format(code=BAILLEURS)).status_code == 403

    from documents.models import LibraryDocument

    library_id = LibraryDocument.objects.get(code=INTERNAL).id
    for role in RoleName.values:
        if role in ("ADMIN", "CHIEF_ECONOMIST"):
            continue
        user = make_user(role)
        c = client_for(user, role)
        assert c.get(url).status_code in (403, 404), role
        assert c.get(f"/api/v1/bibliotheque/{library_id}/fichier").status_code in (403, 404), role
        assert c.get("/api/v1/economiste/documents").status_code == 403, role
    assert APIClient().get(url).status_code == 401


@pytest.mark.django_db
def test_internal_workbook_never_listed_elsewhere(economics, make_user):
    for space in SPACES.values():
        codes = {item["code"] for item in consult_items(space)}
        titles = " ".join(item["title"] for item in consult_items(space))
        assert INTERNAL not in codes and BAILLEURS not in codes, space.code
        assert "version interne" not in titles
    for role in ("PARTNER", "INVESTOR", "ADMIN"):
        user = make_user(role) if role == "ADMIN" else validated_partner(make_user, role)
        rows = client_for(user, role).get("/api/v1/documents-du-programme").json()["data"]
        assert BAILLEURS in [r["code"] for r in rows] and INTERNAL not in [r["code"] for r in rows], role


@pytest.mark.django_db
def test_bailleurs_workbook_for_partners_and_investors_only(economics, make_user):
    url = FILE_URL.format(code=BAILLEURS)
    for role in ("PARTNER", "INVESTOR", "ADMIN"):
        user = make_user(role) if role == "ADMIN" else validated_partner(make_user, role)
        res = client_for(user, role).get(url)
        assert res.status_code == 200, role
        assert res.content == library_files.BY_CODE[BAILLEURS].path.read_bytes()
    # Note GCL-SITE-2026-11-TRA : document chiffre ; un compte PARTNER ou INVESTOR d'inscription libre est refuse.
    for role in ("PARTNER", "INVESTOR"):
        assert client_for(make_user(role), role).get(url).status_code == 403, role
    rows = client_for(validated_partner(make_user), "PARTNER").get("/api/v1/documents-du-programme").json()["data"]
    row = next(r for r in rows if r["code"] == BAILLEURS)
    assert row["title"] == "Modèle de simulation économique (annexe chiffrée de la Note technique GCL-NT-2026-01)"
    assert row["href"] == url and row["fileName"] == "GCL_Modele_economique_simulation_annexe_bailleurs_v2.xlsx"
    for role in ("SME", "COMPANY", "STUDENT", "INSTITUTION", "CHIEF_ECONOMIST", "PARRAIN", "COORDINATOR"):
        c = client_for(make_user(role), role)
        assert c.get(url).status_code == 403, role
        assert c.get("/api/v1/documents-du-programme").status_code == 403, role
    assert APIClient().get(url).status_code == 401
