import pytest
from django.core import mail
from rest_framework.test import APIClient

from core.models import AuditLog
from problems.models import Problem
from problems.tests.helpers import client_for, make_account, make_guichet

pytestmark = pytest.mark.django_db

PROBLEM_BODY = {
    "title": "Traitement des eaux industrielles",
    "description": "Description detaillee du probleme industriel a resoudre.",
    "challenge": "Batir une preuve de concept fonctionnelle et chiffree.",
    "requiredSkills": ["Genie des procedes"],
    "budgetIndicative": 70000,
    "deadline": "2026-12-31T00:00:00.000Z",
}


def _create(client, guichet, **overrides):
    return client.post("/api/v1/problematiques", {**PROBLEM_BODY, "guichetId": str(guichet.id), **overrides}, format="json")


def _problem(company, guichet, *, status="PUBLISHED", confidentiality="PUBLIC", title="Problematique existante"):
    return Problem.objects.create(
        company=company.company_profile,
        guichet=guichet,
        title=title,
        description="d" * 30,
        challenge="c" * 30,
        status=status,
        confidentiality=confidentiality,
    )


def test_company_creates_problem_with_prisma_shape_and_audit():
    guichet = make_guichet()
    company = make_account("COMPANY")
    response = _create(client_for(company), guichet)
    assert response.status_code == 201, response.content
    data = response.json()["data"]
    assert set(data) == {
        "id", "companyId", "guichetId", "title", "description", "challenge", "constraints", "requiredSkills",
        "deliverables", "location", "budgetIndicative", "deadline", "confidentiality", "isAnonymous", "isPublicInstitution",
        "status", "createdAt", "updatedAt",
    }  # fmt: skip
    assert data["status"] == "SUBMITTED" and data["confidentiality"] == "PUBLIC"
    assert data["budgetIndicative"] == "70000"
    assert data["companyId"] == str(company.company_profile.id)
    log = AuditLog.objects.get(action="problem.submit")
    assert log.after_json == {"title": PROBLEM_BODY["title"], "guichetId": str(guichet.id)}


def test_create_validation_and_business_errors():
    guichet = make_guichet()
    company = make_account("COMPANY")
    c = client_for(company)
    bad = _create(c, guichet, title="abc")
    assert bad.status_code == 400 and bad.json()["error"] == {"code": "VALIDATION_ERROR", "message": "Donnees invalides."}
    assert _create(c, guichet, budgetIndicative="70000").status_code == 400  # z.number() : pas de coercition
    assert _create(c, guichet, deadline="2026-12-31").status_code == 400  # z.string().datetime()
    sensitive = make_guichet("GCL-DSEC", sensitive=True)
    r = _create(c, sensitive)
    assert r.status_code == 404 and r.json()["error"]["message"] == "Guichet introuvable ou inactif."
    # Document d'un tiers : refuse.
    r = _create(c, guichet, documentIds=["00000000-0000-4000-8000-000000000000"])
    assert r.status_code == 400 and r.json()["error"]["message"] == "Documents references invalides."
    # Role sans permission problem:create-own.
    r = _create(client_for(make_account("STUDENT")), guichet)
    assert r.status_code == 403 and r.json()["error"]["message"] == "Permission manquante : problem:create-own"
    assert _create(APIClient(), guichet).status_code == 401


def test_owner_sees_own_problem_other_company_cannot():
    guichet = make_guichet()
    owner = make_account("COMPANY")
    other = make_account("COMPANY")
    created = _create(client_for(owner), guichet, confidentiality="CONFIDENTIAL").json()["data"]

    own = client_for(owner).get("/api/v1/problematiques?scope=own").json()["data"]
    assert [p["id"] for p in own] == [created["id"]]
    assert own[0]["guichet"] == {"id": str(guichet.id), "name": guichet.name, "code": guichet.code}
    assert client_for(other).get("/api/v1/problematiques?scope=own").json()["data"] == []

    detail = client_for(owner).get(f"/api/v1/problematiques/{created['id']}")
    assert detail.status_code == 200
    body = detail.json()["data"]
    assert body["company"] == {"id": str(owner.company_profile.id), "name": owner.company_profile.name, "userId": str(owner.id)}
    assert body["guichet"]["isSensitive"] is False and body["documents"] == []

    denied = client_for(other).get(f"/api/v1/problematiques/{created['id']}")
    assert denied.status_code == 403 and denied.json()["error"] == {"code": "FORBIDDEN", "message": "Acces refuse."}
    assert APIClient().get(f"/api/v1/problematiques/{created['id']}").status_code == 403
    # L'entreprise ne peut pas evaluer (meme la sienne).
    assert client_for(owner).post(f"/api/v1/problematiques/{created['id']}/review", {"decision": "PUBLISHED"}, format="json").status_code == 403


def test_scope_own_without_company_profile_is_validation_error():
    r = client_for(make_account("STUDENT")).get("/api/v1/problematiques?scope=own")
    assert r.status_code == 400 and r.json()["error"]["message"] == "Profil entreprise incomplet."


def test_public_listing_hides_non_public_and_sensitive():
    guichet = make_guichet()
    dsec = make_guichet("GCL-DSEC", sensitive=True)
    company = make_account("COMPANY")
    visible = _problem(company, guichet, title="Visible")
    _problem(company, guichet, status="DRAFT")
    _problem(company, guichet, status="SUBMITTED")
    _problem(company, guichet, confidentiality="RESTRICTED")
    _problem(company, guichet, confidentiality="CONFIDENTIAL")
    _problem(company, dsec, title="Secret defense")

    response = APIClient().get("/api/v1/problematiques?scope=public")
    assert response.status_code == 200
    data = response.json()["data"]
    assert [p["id"] for p in data] == [str(visible.id)]
    assert data[0]["guichet"] == {"id": str(guichet.id), "name": guichet.name, "code": guichet.code, "slug": guichet.slug}
    assert data[0]["company"] == {"name": company.company_profile.name}
    # Filtre guichetId, y compris mal forme.
    assert APIClient().get(f"/api/v1/problematiques?guichetId={dsec.id}").json()["data"] == []
    assert APIClient().get("/api/v1/problematiques?guichetId=zzz").json()["data"] == []
    # Detail public sans compte ; id inconnu ou mal forme -> 404 metier.
    assert APIClient().get(f"/api/v1/problematiques/{visible.id}").status_code == 200
    r = APIClient().get("/api/v1/problematiques/pas-un-uuid")
    assert r.status_code == 404 and r.json()["error"]["message"] == "Problematique introuvable."


def test_admin_review_publishes_and_investor_then_sees_it(django_capture_on_commit_callbacks):
    guichet = make_guichet()
    company = make_account("COMPANY")
    created = _create(client_for(company), guichet).json()["data"]
    admin = client_for(make_account("ADMIN"))

    queue = admin.get("/api/v1/problematiques?scope=review").json()["data"]
    assert [p["id"] for p in queue] == [created["id"]]
    assert queue[0]["company"] == {"name": company.company_profile.name}

    investor = client_for(make_account("INVESTOR"))
    assert investor.get("/api/v1/problematiques").json()["data"] == []

    with django_capture_on_commit_callbacks(execute=True):
        r = admin.post(f"/api/v1/problematiques/{created['id']}/review", {"decision": "PUBLISHED"}, format="json")
    assert r.status_code == 200 and r.json()["data"]["status"] == "PUBLISHED"
    assert len(mail.outbox) == 1 and mail.outbox[0].subject == "Problématique publiée"
    log = AuditLog.objects.get(action="problem.review")
    assert log.before_json == {"status": "SUBMITTED"} and log.after_json == {"status": "PUBLISHED"}

    assert [p["id"] for p in investor.get("/api/v1/problematiques").json()["data"]] == [created["id"]]
    # Un investisseur demandant scope=review retombe sur la liste publique.
    assert [p["id"] for p in investor.get("/api/v1/problematiques?scope=review").json()["data"]] == [created["id"]]


def test_review_errors():
    guichet = make_guichet()
    company = make_account("COMPANY")
    draft = _problem(company, guichet, status="DRAFT")
    admin = client_for(make_account("ADMIN"))
    r = admin.post(f"/api/v1/problematiques/{draft.id}/review", {"decision": "PUBLISHED"}, format="json")
    assert r.status_code == 409 and r.json()["error"]["message"] == "Une problematique en brouillon ne peut pas etre evaluee."
    assert admin.post(f"/api/v1/problematiques/{draft.id}/review", {"decision": "DRAFT"}, format="json").status_code == 400
    r = admin.post("/api/v1/problematiques/zzz/review", {"decision": "PUBLISHED"}, format="json")
    assert r.status_code == 404 and r.json()["error"]["message"] == "Problematique introuvable."
    assert APIClient().post(f"/api/v1/problematiques/{draft.id}/review", {"decision": "PUBLISHED"}, format="json").status_code == 401
