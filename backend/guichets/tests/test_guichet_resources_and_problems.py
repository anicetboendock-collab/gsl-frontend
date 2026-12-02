"""Page publique d'un guichet : compteurs publics, problematiques publiees, ressources telechargeables."""
import pytest

from core.models import AuditLog
from documents.models import Document
from guichets.models import GuichetResource
from guichets.tests.factories import make_application, make_dsec, make_guichet, make_problem

pytestmark = pytest.mark.django_db


def test_public_counts_exclude_drafts_and_unpublished_problems_but_admin_sees_all(client, as_role, make_user):
    guichet = make_guichet("GCL-AAA")
    student, company = make_user("STUDENT"), make_user("COMPANY")
    make_application(student, guichet)  # brouillon
    make_application(student, guichet, "SUBMITTED")
    make_application(student, guichet, "VALIDATED")
    make_problem(company, guichet)  # DRAFT
    make_problem(company, guichet, "SUBMITTED")
    published = make_problem(company, guichet, "PUBLISHED")
    restricted = make_problem(company, guichet, "PUBLISHED")
    restricted.confidentiality = "RESTRICTED"
    restricted.save()

    public = client.get("/api/v1/guichets/gcl-aaa").json()["data"]
    assert public["_count"] == {"applications": 2, "projects": 0, "problems": 1}
    assert [p["id"] for p in public["problems"]] == [str(published.id)]
    problem = public["problems"][0]
    assert problem["company"] == {"name": "Entreprise"} and problem["guichet"]["slug"] == "gcl-aaa"
    assert {"title", "description", "deadline", "budgetIndicative", "requiredSkills"} <= set(problem)
    listed = client.get("/api/v1/guichets").json()["data"][0]["_count"]
    assert listed["applications"] == 2 and listed["problems"] == 1

    admin, _ = as_role("ADMIN")
    full = admin.get("/api/v1/guichets/gcl-aaa").json()["data"]
    assert full["_count"] == {"applications": 3, "projects": 0, "problems": 4}
    # La liste des problematiques reste le catalogue public, meme pour un administrateur.
    assert [p["id"] for p in full["problems"]] == [str(published.id)]
    assert admin.get("/api/v1/guichets").json()["data"][0]["_count"]["problems"] == 4


def _resource(admin_client, guichet, upload, *, confidentiality="PUBLIC", name="tdr.pdf", title="Termes de reference"):
    document = upload(admin_client, name=name, confidentiality=confidentiality).json()["data"]
    response = admin_client.post(
        f"/api/v1/guichets/{guichet.id}/resources", {"title": title, "documentId": document["id"]}, format="json"
    )
    assert response.status_code == 201, response.content
    return response.json()["data"], document


def test_public_resource_download_streams_the_original_file(client, as_role, upload):
    admin, _ = as_role("ADMIN")
    guichet = make_guichet("GCL-AAA")
    resource, document = _resource(admin, guichet, upload, name="Termes de référence.pdf")

    detail = client.get("/api/v1/guichets/gcl-aaa").json()["data"]
    url = detail["resources"][0]["downloadUrl"]
    assert url == f"/api/v1/guichets/{guichet.id}/ressources/{resource['id']}/telechargement"

    response = client.get(url)
    assert response.status_code == 200
    assert response.content.startswith(b"%PDF")
    assert response["Content-Type"] == "application/pdf"
    assert response["Content-Disposition"].startswith("attachment;")
    assert "filename*=UTF-8''Termes%20de%20r%C3%A9f%C3%A9rence.pdf" in response["Content-Disposition"]
    assert response["X-Content-Type-Options"] == "nosniff"


def test_non_public_or_unusable_documents_are_hidden_and_not_downloadable(client, as_role, upload):
    admin, _ = as_role("ADMIN")
    guichet = make_guichet("GCL-AAA")
    internal, _ = _resource(admin, guichet, upload, confidentiality="INTERNAL", title="Note interne")
    pending, pending_doc = _resource(admin, guichet, upload, title="En cours d'analyse")
    Document.objects.filter(id=pending_doc["id"]).update(scan_status="PENDING")

    public = client.get("/api/v1/guichets/gcl-aaa").json()["data"]["resources"]
    # La ressource INTERNAL n'est pas listee publiquement ; celle en analyse l'est, sans lien.
    assert [r["title"] for r in public] == ["En cours d'analyse"] and public[0]["downloadUrl"] is None
    for resource in (internal, pending):
        response = client.get(f"/api/v1/guichets/{guichet.id}/ressources/{resource['id']}/telechargement")
        assert response.status_code == 404
        assert response.json()["error"]["message"] == "Ressource introuvable."
    # L'administrateur voit toutes les ressources (sans lien public pour la piece INTERNAL).
    managed = admin.get(f"/api/v1/guichets/{guichet.id}").json()["data"]["resources"]
    assert {r["title"]: r["downloadUrl"] for r in managed}["Note interne"] is None


def test_resources_of_inactive_or_sensitive_guichets_and_wrong_ids_are_404(client, as_role, upload):
    admin, _ = as_role("ADMIN")
    inactive = make_guichet("GCL-OFF", status="INACTIVE")
    dsec = make_dsec()
    active = make_guichet("GCL-AAA")
    off_resource, _ = _resource(admin, inactive, upload)
    dsec_resource, _ = _resource(admin, dsec, upload)
    for guichet, resource in ((inactive, off_resource), (dsec, dsec_resource), (active, off_resource)):
        assert client.get(f"/api/v1/guichets/{guichet.id}/ressources/{resource['id']}/telechargement").status_code == 404
    assert client.get(f"/api/v1/guichets/{active.id}/ressources/pas-un-uuid/telechargement").status_code == 404


def test_admin_removes_a_resource_with_audit_and_keeps_the_document(client, as_role, upload):
    admin, admin_user = as_role("ADMIN")
    guichet = make_guichet("GCL-AAA")
    resource, document = _resource(admin, guichet, upload)

    student, _ = as_role("STUDENT")
    assert student.delete(f"/api/v1/guichets/{guichet.id}/ressources/{resource['id']}").status_code == 403
    assert client.delete(f"/api/v1/guichets/{guichet.id}/ressources/{resource['id']}").status_code == 401
    other = make_guichet("GCL-BBB")
    assert admin.delete(f"/api/v1/guichets/{other.id}/ressources/{resource['id']}").status_code == 404

    response = admin.delete(f"/api/v1/guichets/{guichet.id}/ressources/{resource['id']}")
    assert response.status_code == 204
    assert not GuichetResource.objects.filter(id=resource["id"]).exists()
    assert Document.objects.filter(id=document["id"]).exists()
    log = AuditLog.objects.get(action="guichet.resource_removed")
    assert str(log.user_id) == str(admin_user.id) and str(log.resource_id) == resource["id"]
    assert client.get(f"/api/v1/guichets/{guichet.id}/ressources/{resource['id']}/telechargement").status_code == 404
    assert admin.delete(f"/api/v1/guichets/{guichet.id}/ressources/{resource['id']}").status_code == 404


def test_tdr_button_link_only_when_a_public_tdr_resource_exists(client, as_role, upload):
    """Fiche B14 : « Telecharger le TDR » n'apparait que si une ressource de type TDR est televersee."""
    admin, admin_user = as_role("ADMIN")
    guichet = make_guichet("GCL-AAA")
    resource, _ = _resource(admin, guichet, upload)
    assert resource["kind"] == "OTHER"
    assert client.get("/api/v1/guichets/gcl-aaa").json()["data"]["tdrDownloadUrl"] is None
    assert client.get("/api/v1/guichets").json()["data"][0]["tdrDownloadUrl"] is None

    student, _ = as_role("STUDENT")
    url = f"/api/v1/guichets/{guichet.id}/ressources/{resource['id']}"
    assert student.patch(url, {"kind": "TDR"}, format="json").status_code == 403
    assert admin.patch(url, {"kind": "PDF"}, format="json").status_code == 400
    response = admin.patch(url, {"kind": "TDR"}, format="json")
    assert response.status_code == 200 and response.json()["data"]["kind"] == "TDR"
    log = AuditLog.objects.get(action="guichet.resource_kind_changed")
    assert str(log.user_id) == str(admin_user.id) and log.after_json["kind"] == "TDR"

    expected = f"/api/v1/guichets/{guichet.id}/ressources/{resource['id']}/telechargement"
    detail = client.get("/api/v1/guichets/gcl-aaa").json()["data"]
    assert detail["tdrDownloadUrl"] == expected
    assert [r["kind"] for r in detail["resources"]] == ["TDR"]
    assert client.get("/api/v1/guichets").json()["data"][0]["tdrDownloadUrl"] == expected

    # Televersement direct d'un TDR ; un document INTERNAL ne donne jamais de lien public.
    internal = upload(admin, name="interne.pdf", confidentiality="INTERNAL").json()["data"]
    other = make_guichet("GCL-BBB", order=1)
    created = admin.post(
        f"/api/v1/guichets/{other.id}/resources", {"title": "TDR", "documentId": internal["id"], "kind": "TDR"}, format="json"
    )
    assert created.status_code == 201 and created.json()["data"]["kind"] == "TDR"
    assert client.get("/api/v1/guichets/gcl-bbb").json()["data"]["tdrDownloadUrl"] is None
