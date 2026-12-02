import pytest
from rest_framework.test import APIClient

from articles.models import Article, ArticleCategory
from articles.services import slugify
from core.models import AuditLog
from problems.tests.helpers import client_for, make_account

pytestmark = pytest.mark.django_db

BODY = {
    "title": "Lancement officiel du programme Génération Contenu Local",
    "excerpt": "Resume court.",
    "content": "Contenu de l'article suffisamment long pour etre valide.",
    "tags": ["lancement"],
}


def test_slugify_matches_typescript():
    assert slugify("Campus Tour 2026 : étape à l'Université de Goma") == "campus-tour-2026-etape-a-l-universite-de-goma"
    assert slugify("  --Été!!  ") == "ete"


def test_create_publish_archive_and_public_visibility():
    admin_user = make_account("ADMIN", full_name="Administrateur GCL")
    admin = client_for(admin_user)
    category = ArticleCategory.objects.create(name="Actualites", slug="actualites-programme")

    created = admin.post("/api/v1/actualites", {**BODY, "categoryId": str(category.id)}, format="json")
    assert created.status_code == 201, created.content
    article = created.json()["data"]
    assert article["status"] == "DRAFT" and article["publishedAt"] is None
    assert article["slug"] == "lancement-officiel-du-programme-generation-contenu-local"
    assert set(article) == {
        "id", "title", "slug", "excerpt", "content", "coverImageDocumentId", "authorId", "categoryId", "tags",
        "status", "publishedAt", "createdAt", "updatedAt",
    }  # fmt: skip
    assert AuditLog.objects.filter(action="article.create", resource_id=article["id"]).exists()

    # Collision de slug : suffixe incremental a partir de 2.
    second = admin.post("/api/v1/actualites", BODY, format="json").json()["data"]
    assert second["slug"] == article["slug"] + "-2"

    # Brouillon : invisible publiquement.
    anon = APIClient()
    assert anon.get("/api/v1/actualites").json()["data"] == []
    r = anon.get(f"/api/v1/actualites/{article['slug']}")
    assert r.status_code == 404 and r.json()["error"]["message"] == "Article introuvable."

    published = admin.post(f"/api/v1/actualites/{article['id']}/status", {"status": "PUBLISHED"}, format="json")
    assert published.status_code == 200 and published.json()["data"]["publishedAt"]
    log = AuditLog.objects.get(action="article.status_change")
    assert log.before_json == {"status": "DRAFT"} and log.after_json == {"status": "PUBLISHED"}

    again = admin.post(f"/api/v1/actualites/{article['id']}/status", {"status": "PUBLISHED"}, format="json")
    assert again.status_code == 409 and again.json()["error"] == {"code": "CONFLICT", "message": "Article deja publie."}

    listing = anon.get("/api/v1/actualites").json()["data"]
    assert [a["id"] for a in listing] == [article["id"]]
    assert listing[0]["category"] == {"id": str(category.id), "name": "Actualites", "slug": "actualites-programme"}
    assert listing[0]["author"] == {"fullName": "Administrateur GCL"}
    assert [a["id"] for a in anon.get("/api/v1/actualites?category=actualites-programme").json()["data"]] == [article["id"]]
    assert anon.get("/api/v1/actualites?category=autre").json()["data"] == []

    detail = anon.get(f"/api/v1/actualites/{article['slug']}")
    assert detail.status_code == 200 and detail.json()["data"]["id"] == article["id"]

    # Vue moderation : tous les statuts (le brouillon compris) ; ignoree sans la permission.
    assert len(admin.get("/api/v1/actualites?admin=true").json()["data"]) == 2
    assert len(client_for(make_account("STUDENT")).get("/api/v1/actualites?admin=true").json()["data"]) == 1

    published_at = Article.objects.get(id=article["id"]).published_at
    archived = admin.post(f"/api/v1/actualites/{article['id']}/status", {"status": "ARCHIVED"}, format="json")
    assert archived.status_code == 200 and archived.json()["data"]["status"] == "ARCHIVED"
    assert Article.objects.get(id=article["id"]).published_at == published_at  # jamais ecrase
    assert anon.get("/api/v1/actualites").json()["data"] == []
    assert anon.get(f"/api/v1/actualites/{article['slug']}").status_code == 404


def test_article_permissions_and_validation():
    admin = client_for(make_account("ADMIN"))
    assert APIClient().post("/api/v1/actualites", BODY, format="json").status_code == 401
    r = client_for(make_account("COMPANY")).post("/api/v1/actualites", BODY, format="json")
    assert r.status_code == 403 and r.json()["error"]["message"] == "Permission manquante : article:create"
    assert admin.post("/api/v1/actualites", {**BODY, "title": "abc"}, format="json").status_code == 400
    assert admin.post("/api/v1/actualites", {**BODY, "tags": ["x"] * 16}, format="json").status_code == 400
    assert admin.post("/api/v1/actualites/xx/status", {"status": "DRAFT"}, format="json").status_code == 400
    r = admin.post("/api/v1/actualites/xx/status", {"status": "PUBLISHED"}, format="json")
    assert r.status_code == 404 and r.json()["error"]["message"] == "Article introuvable."
    r = client_for(make_account("STUDENT")).post("/api/v1/actualites/xx/status", {"status": "PUBLISHED"}, format="json")
    assert r.status_code == 403
