import uuid

import pytest

from core.models import AuditLog
from guichets.models import Guichet, GuichetResource, Hub, SubGuichet, University
from guichets.tests.factories import (
    make_application,
    make_document,
    make_dsec,
    make_guichet,
    make_hub,
    make_problem,
    make_project,
    make_university,
)

pytestmark = pytest.mark.django_db

GUICHET_KEYS = {
    "id", "code", "name", "slug", "description", "objectives", "sector", "status", "order",
    "isSensitive", "applicationFormSchema", "createdAt", "updatedAt",
    # Presentation publique (fiche B14 du dossier des contenus v1.8).
    "englishName", "importsText", "subjectsText", "disciplinesText", "specialProvisions", "callStatus", "callPeriod",
}  # fmt: skip

NON_ADMIN_ROLES = ["STUDENT", "COMPANY", "PROFESSOR", "EXPERT", "INVESTOR", "PARTNER", "SME", "PRINCIPAL", "REGULATOR", "AUDITOR"]

VALID_GUICHET = {
    "code": "GCL-AGRI",
    "name": "Agriculture",
    "slug": "agri-tech",
    "description": "Guichet dedie a l'agriculture.",
    "sector": "Agriculture",
}


@pytest.fixture
def catalog(make_user):
    """Deux guichets publics (ordre inverse de l'ordre alphabetique), un inactif et GCL-DSEC."""
    b = make_guichet("GCL-BBB", order=0, name="Bravo")
    a = make_guichet("GCL-AAA", order=0, name="Alpha")
    late = make_guichet("GCL-ZZZ", order=5, name="Aaa en dernier")
    inactive = make_guichet("GCL-OFF", status="INACTIVE")
    dsec = make_dsec()
    return {"a": a, "b": b, "late": late, "inactive": inactive, "dsec": dsec}


# --- Listing --------------------------------------------------------------------


def test_anonymous_listing_hides_dsec_and_inactive_with_ordering_and_counts(client, catalog, make_user):
    student = make_user("STUDENT")
    company = make_user("COMPANY")
    make_application(student, catalog["a"])
    make_application(student, catalog["a"], "SUBMITTED")
    make_project(student, catalog["a"])
    make_problem(company, catalog["a"])
    make_problem(company, catalog["a"], "PUBLISHED")
    SubGuichet.objects.create(guichet=catalog["a"], name="Sous-guichet")

    response = client.get("/api/v1/guichets")
    assert response.status_code == 200
    data = response.json()["data"]
    assert [g["code"] for g in data] == ["GCL-AAA", "GCL-BBB", "GCL-ZZZ"]
    first = data[0]
    assert set(first) == GUICHET_KEYS | {"_count", "tdrDownloadUrl", "tdrSizeBytes"}
    # Public : brouillons de candidature et problematiques non publiees ne sont pas comptes.
    assert first["_count"] == {"subGuichets": 1, "applications": 1, "projects": 1, "problems": 1}
    assert data[1]["_count"] == {"subGuichets": 0, "applications": 0, "projects": 0, "problems": 0}


@pytest.mark.parametrize("role", NON_ADMIN_ROLES)
def test_non_admin_roles_see_dsec_when_active_but_never_inactive_ones(as_role, catalog, role):
    """Dossier v1.8 (B14) : DSEC est presente publiquement (dispositions particulieres) des qu'il est ACTIF."""
    c, _ = as_role(role)
    codes = [g["code"] for g in c.get("/api/v1/guichets").json()["data"]]
    assert "GCL-OFF" not in codes and "GCL-DSEC" not in codes  # DSEC encore en brouillon dans ce jeu
    Guichet.objects.filter(id=catalog["dsec"].id).update(status="ACTIVE")
    data = {g["code"]: g for g in c.get("/api/v1/guichets").json()["data"]}
    assert data["GCL-DSEC"]["isSensitive"] is True
    for ref in ("gcl-dsec", str(catalog["dsec"].id)):
        assert c.get(f"/api/v1/guichets/{ref}").status_code == 200
    response = c.get(f"/api/v1/guichets/{catalog['inactive'].id}")
    assert response.status_code == 404
    assert response.json()["error"] == {"code": "NOT_FOUND", "message": "Guichet introuvable."}


def test_public_counts_of_dsec_stay_at_zero(client, catalog, make_user):
    Guichet.objects.filter(id=catalog["dsec"].id).update(status="ACTIVE")
    student, company = make_user("STUDENT"), make_user("COMPANY")
    make_application(student, catalog["dsec"], "SUBMITTED")
    make_problem(company, catalog["dsec"], "PUBLISHED")
    listed = {g["code"]: g for g in client.get("/api/v1/guichets").json()["data"]}["GCL-DSEC"]
    assert listed["_count"] == {"subGuichets": 0, "applications": 0, "projects": 0, "problems": 0}
    detail = client.get("/api/v1/guichets/gcl-dsec").json()["data"]
    assert detail["_count"] == {"applications": 0, "projects": 0, "problems": 0} and detail["problems"] == []


def test_admin_lists_every_guichet_including_dsec(as_role, catalog):
    c, _ = as_role("ADMIN")
    data = c.get("/api/v1/guichets").json()["data"]
    assert {g["code"] for g in data} == {"GCL-AAA", "GCL-BBB", "GCL-ZZZ", "GCL-OFF", "GCL-DSEC"}
    assert c.get("/api/v1/guichets/gcl-dsec").json()["data"]["isSensitive"] is True


# --- Detail ---------------------------------------------------------------------


def test_detail_by_id_and_by_slug_with_relations(client, catalog, make_user):
    admin = make_user("ADMIN")
    guichet = catalog["a"]
    doc = make_document(admin)
    GuichetResource.objects.create(guichet=guichet, title="Termes de reference", document=doc)
    SubGuichet.objects.create(guichet=guichet, name="Sous-guichet", description=None)

    by_slug = client.get("/api/v1/guichets/gcl-aaa")
    by_id = client.get(f"/api/v1/guichets/{guichet.id}")
    assert by_slug.status_code == by_id.status_code == 200
    data = by_slug.json()["data"]
    assert data == by_id.json()["data"]
    assert set(data) == GUICHET_KEYS | {"subGuichets", "resources", "problems", "_count", "tdrDownloadUrl", "tdrSizeBytes"}
    assert data["_count"] == {"applications": 0, "projects": 0, "problems": 0}
    assert data["problems"] == []
    assert set(data["subGuichets"][0]) == {"id", "guichetId", "name", "description", "createdAt"}
    resource = data["resources"][0]
    assert set(resource) == {"id", "guichetId", "title", "kind", "documentId", "createdAt", "document", "downloadUrl"}
    assert set(resource["document"]) == {
        "id", "ownerId", "originalName", "mimeType", "sizeBytes", "storageKey",
        "checksumSha256", "encryptionIvBase64", "confidentiality", "createdAt",
    }  # fmt: skip
    assert resource["document"]["sizeBytes"] == 1024


@pytest.mark.parametrize("ref", ["inconnu", "00000000-0000-0000-0000-000000000000", "gcl-off"])
def test_detail_unknown_or_hidden_is_404(client, catalog, ref):
    response = client.get(f"/api/v1/guichets/{ref}")
    assert response.status_code == 404
    body = response.json()
    assert body["error"] == {"code": "NOT_FOUND", "message": "Guichet introuvable."} and body["correlationId"]


# --- Creation / mise a jour -----------------------------------------------------


def test_create_guichet_requires_authentication_and_guichet_manage(client, as_role):
    assert client.post("/api/v1/guichets", VALID_GUICHET, format="json").status_code == 401
    c, _ = as_role("STUDENT")
    response = c.post("/api/v1/guichets", VALID_GUICHET, format="json")
    assert response.status_code == 403
    assert response.json()["error"] == {"code": "FORBIDDEN", "message": "Permission manquante : guichet:manage"}
    assert not Guichet.objects.exists()


def test_admin_creates_guichet_with_defaults_and_audit(as_role):
    c, admin = as_role("ADMIN")
    response = c.post("/api/v1/guichets", {**VALID_GUICHET, "name": "  Agriculture  "}, format="json")
    assert response.status_code == 201
    data = response.json()["data"]
    assert set(data) == GUICHET_KEYS
    assert data["name"] == "Agriculture" and data["order"] == 0 and data["isSensitive"] is False
    assert data["status"] == "DRAFT" and data["objectives"] is None
    log = AuditLog.objects.get(action="guichet.create")
    assert log.resource_id == data["id"] and str(log.user_id) == str(admin.id)


def test_create_guichet_conflict_on_code_or_slug(as_role):
    c, _ = as_role("ADMIN")
    make_guichet("GCL-AGRI")
    response = c.post("/api/v1/guichets", VALID_GUICHET, format="json")
    assert response.status_code == 409
    assert response.json()["error"]["message"] == "Un guichet avec ce code ou ce slug existe deja."
    response = c.post("/api/v1/guichets", {**VALID_GUICHET, "code": "GCL-NEW", "slug": "gcl-agri"}, format="json")
    assert response.status_code == 409


@pytest.mark.parametrize(
    "patch",
    [
        {"code": "AGRI"},
        {"slug": "Agri Tech"},
        {"description": "court"},
        {"order": 1000},
        {"order": "3"},
        {"isSensitive": "true"},
        {"name": 12345},
    ],
)
def test_create_guichet_validation(as_role, patch):
    c, _ = as_role("ADMIN")
    response = c.post("/api/v1/guichets", {**VALID_GUICHET, **patch}, format="json")
    assert response.status_code == 400
    assert response.json()["error"] == {"code": "VALIDATION_ERROR", "message": "Donnees invalides."}


def test_update_guichet_partial_and_audit(as_role, catalog):
    c, _ = as_role("ADMIN")
    guichet = catalog["dsec"]
    response = c.patch(f"/api/v1/guichets/{guichet.id}", {"status": "ACTIVE", "name": "Defense et securite"}, format="json")
    assert response.status_code == 200
    data = response.json()["data"]
    assert set(data) == GUICHET_KEYS
    assert data["status"] == "ACTIVE" and data["name"] == "Defense et securite"
    assert data["isSensitive"] is True and data["order"] == 0
    log = AuditLog.objects.get(action="guichet.update")
    assert log.before_json["status"] == "DRAFT" and log.after_json["status"] == "ACTIVE"
    # Dossier v1.8 : une fois ACTIF, DSEC est presente au public (toujours marque sensible).
    public = {g["code"]: g for g in c.__class__().get("/api/v1/guichets").json()["data"]}
    assert public["GCL-DSEC"]["isSensitive"] is True


def test_update_guichet_permission_and_not_found(as_role, catalog):
    student, _ = as_role("STUDENT")
    assert student.patch(f"/api/v1/guichets/{catalog['a'].id}", {"name": "Nouveau"}, format="json").status_code == 403
    admin, _ = as_role("ADMIN")
    for ref in ("gcl-aaa", str(uuid.uuid4())):  # PATCH n'accepte que l'id, pas le slug
        response = admin.patch(f"/api/v1/guichets/{ref}", {"name": "Nouveau"}, format="json")
        assert response.status_code == 404
        assert response.json()["error"]["message"] == "Guichet introuvable."
    assert admin.patch(f"/api/v1/guichets/{catalog['a'].id}", {"status": "OPEN"}, format="json").status_code == 400


# --- Sous-guichets et ressources ------------------------------------------------


def test_add_sub_guichet(as_role, catalog):
    guichet = catalog["a"]
    student, _ = as_role("STUDENT")
    assert student.post(f"/api/v1/guichets/{guichet.id}/sub-guichets", {"name": "Filiere"}, format="json").status_code == 403

    c, _ = as_role("ADMIN")
    response = c.post(f"/api/v1/guichets/{guichet.id}/sub-guichets", {"name": " Filiere cacao "}, format="json")
    assert response.status_code == 201
    data = response.json()["data"]
    assert data == {
        "id": data["id"],
        "guichetId": str(guichet.id),
        "name": "Filiere cacao",
        "description": None,
        "createdAt": data["createdAt"],
    }
    assert AuditLog.objects.filter(action="guichet.sub_guichet_added", resource_id=data["id"]).exists()
    assert c.post(f"/api/v1/guichets/{guichet.id}/sub-guichets", {"name": "ab"}, format="json").status_code == 400
    missing = c.post("/api/v1/guichets/gcl-aaa/sub-guichets", {"name": "Filiere"}, format="json")
    assert missing.status_code == 404 and missing.json()["error"]["message"] == "Guichet introuvable."


def test_add_guichet_resource(as_role, catalog):
    guichet = catalog["a"]
    c, admin = as_role("ADMIN")
    doc = make_document(admin)
    response = c.post(f"/api/v1/guichets/{guichet.id}/resources", {"title": "Guide du candidat", "documentId": str(doc.id)}, format="json")
    assert response.status_code == 201
    data = response.json()["data"]
    assert set(data) == {"id", "guichetId", "title", "kind", "documentId", "createdAt"}
    assert data["documentId"] == str(doc.id) and data["guichetId"] == str(guichet.id)
    assert AuditLog.objects.filter(action="guichet.resource_added").count() == 1

    bad = c.post(f"/api/v1/guichets/{guichet.id}/resources", {"title": "Guide", "documentId": "pas-un-uuid"}, format="json")
    assert bad.status_code == 400
    missing = c.post(f"/api/v1/guichets/{uuid.uuid4()}/resources", {"title": "Guide", "documentId": str(doc.id)}, format="json")
    assert missing.status_code == 404

    student, _ = as_role("STUDENT")
    forbidden = student.post(f"/api/v1/guichets/{guichet.id}/resources", {"title": "Guide", "documentId": str(doc.id)}, format="json")
    assert forbidden.status_code == 403


# --- Universites et hubs --------------------------------------------------------


def test_list_universities_is_public_with_counts(client, make_user):
    from accounts.models import StudentProfile

    unikin = make_university("Universite de Kinshasa")
    make_university("Universite de Goma")
    make_hub(unikin)
    StudentProfile.objects.create(user=make_user("STUDENT"), university=unikin)

    data = client.get("/api/v1/universites").json()["data"]
    assert [u["name"] for u in data] == ["Universite de Goma", "Universite de Kinshasa"]
    assert set(data[1]) == {
        "id", "name", "city", "province", "responsable", "contactEmail", "faculties", "createdAt", "updatedAt", "_count",
    }  # fmt: skip
    assert data[1]["_count"] == {"hubs": 1, "studentProfiles": 1}


def test_create_university_permission_and_shape(client, as_role):
    body = {
        "name": "Universite de Lubumbashi",
        "city": "Lubumbashi",
        "province": "Haut-Katanga",
        "contactEmail": "contact@unilu.cd",
        "faculties": ["Polytechnique", "Sciences"],
    }
    assert client.post("/api/v1/universites", body, format="json").status_code == 401
    student, _ = as_role("STUDENT")
    forbidden = student.post("/api/v1/universites", body, format="json")
    assert forbidden.status_code == 403
    assert forbidden.json()["error"]["message"] == "Permission manquante : university:manage"

    c, _ = as_role("ADMIN")
    response = c.post("/api/v1/universites", body, format="json")
    assert response.status_code == 201
    data = response.json()["data"]
    assert data["contactEmail"] == "contact@unilu.cd" and data["faculties"] == ["Polytechnique", "Sciences"]
    assert data["responsable"] is None and "_count" not in data
    assert AuditLog.objects.filter(action="university.create").count() == 1
    assert c.post("/api/v1/universites", {**body, "contactEmail": "invalide"}, format="json").status_code == 400
    assert c.post("/api/v1/universites", {**body, "faculties": ["x"] * 51}, format="json").status_code == 400


def test_list_hubs_only_active_with_university_and_counts(client):
    unikin = make_university()
    make_hub(unikin, name="Hub B")
    make_hub(unikin, name="Hub A")
    make_hub(unikin, status="DRAFT", name="Hub brouillon")

    data = client.get("/api/v1/hubs").json()["data"]
    assert [h["name"] for h in data] == ["Hub A", "Hub B"]
    assert set(data[0]) == {
        "id", "universityId", "name", "city", "province", "latitude", "longitude", "responsable",
        "equipment", "status", "createdAt", "updatedAt", "university", "_count",
    }  # fmt: skip
    assert data[0]["university"] == {"name": "Universite de Kinshasa"}
    assert data[0]["_count"] == {"projects": 0, "events": 0}


def test_create_hub_is_draft_and_requires_hub_manage(as_role):
    unikin = make_university()
    body = {"universityId": str(unikin.id), "name": "Hub Lubumbashi", "city": "Lubumbashi", "province": "Haut-Katanga", "latitude": -11.66}
    student, _ = as_role("STUDENT")
    forbidden = student.post("/api/v1/hubs", body, format="json")
    assert forbidden.status_code == 403
    assert forbidden.json()["error"]["message"] == "Permission manquante : hub:manage"

    c, _ = as_role("ADMIN")
    response = c.post("/api/v1/hubs", body, format="json")
    assert response.status_code == 201
    data = response.json()["data"]
    assert data["status"] == "DRAFT" and data["latitude"] == -11.66 and data["longitude"] is None
    assert data["universityId"] == str(unikin.id) and "university" not in data
    assert Hub.objects.get(id=data["id"]).status == "DRAFT"
    assert AuditLog.objects.filter(action="hub.create").count() == 1
    assert c.get("/api/v1/hubs").json()["data"] == []
    assert c.post("/api/v1/hubs", {**body, "latitude": 91}, format="json").status_code == 400
    assert c.post("/api/v1/hubs", {**body, "universityId": "abc"}, format="json").status_code == 400


# --- Statistiques publiques -----------------------------------------------------


def test_home_stats_shape_and_dsec_excluded(client, catalog, make_user):
    from projects.models import SME

    student = make_user("STUDENT")
    project = make_project(student, catalog["a"], "VALIDATED")
    make_project(student, catalog["dsec"], "DRAFT")
    SME.objects.create(project=project, name="PME", employees_count=7)
    unikin = make_university()
    make_hub(unikin)
    make_hub(unikin, status="DRAFT")

    response = client.get("/api/v1/stats/home")
    assert response.status_code == 200
    assert response.json()["data"] == {
        "projectsCount": 2,
        "validatedProjects": 1,
        "smesCount": 1,
        "activeGuichets": 3,
        "hubsCount": 1,
        "universitiesCount": 1,
        "jobsCreated": 7,
    }
    assert University.objects.count() == 1


def test_home_stats_jobs_created_defaults_to_zero(client):
    assert client.get("/api/v1/stats/home").json()["data"]["jobsCreated"] == 0


def test_public_listing_is_rate_limited_per_ip(client):
    for _ in range(120):
        assert client.get("/api/v1/universites").status_code == 200
    response = client.get("/api/v1/universites")
    assert response.status_code == 429
    assert response.json()["error"]["code"] == "RATE_LIMITED"
