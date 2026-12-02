"""Guichet international : accord de confidentialite prealable, fiche FE-GCL-BREVET-2026, revue et appariement."""
import pytest
from django.db import DatabaseError, transaction

from core.models import AuditLog
from notifications.models import Notification
from problems.models import Problem
from problems.tests.helpers import client_for, make_account, make_guichet
from technologies.models import NdaAcceptance, NdaVersion, Technology

pytestmark = pytest.mark.django_db

COMPLETE = {
    "title": "Revetements anti-usure par rechargement laser",
    "description": "Procede de rechargement laser de pieces d'usure de broyeurs, exploite depuis 2019 dans trois mines andines.",
    "trl": 9,
    "maturityEvidence": "Exploitation industrielle continue depuis 2019.",
    "applications": "Revetements de broyeurs a boulets, godets, pieces de concasseurs.",
    "sectors": ["MINES_METALLURGIE"],
    "industrialReferences": "Mine de cuivre de Cerro Verde (Perou), 2019-2026.",
    "patentStatus": "GRANTED",
    "patentNumber": "PE 2019-000123",
    "patentCountries": ["Perou", "Chili"],
    "licenceConditions": "Licence non exclusive par territoire, redevance sur le chiffre d'affaires.",
}


@pytest.fixture
def holder():
    user = make_account("TECH_HOLDER", full_name="Ana Quispe")
    return user, client_for(user)


def _sign(c, version=1):
    return c.post(
        "/api/v1/detenteur/accord-confidentialite/accepter",
        {"version": version, "signatureName": "Ana Quispe", "accept": True},
        format="json",
    )


def test_nda_is_required_before_any_technology_exchange(holder):
    user, c = holder
    nda = c.get("/api/v1/detenteur/accord-confidentialite").json()["data"]
    assert nda["accepted"] is False and nda["current"]["version"] == 1
    assert "à valider par la direction" in nda["current"]["body"]
    refused = c.post("/api/v1/technologies", {"title": "Ma technologie"}, format="json")
    assert refused.status_code == 403 and "accord de confidentialité" in refused.json()["error"]["message"]

    assert _sign(c, version=2).status_code == 409  # version qui n'est pas en vigueur
    signed = _sign(c)
    assert signed.status_code == 200 and signed.json()["data"]["accepted"] is True
    assert _sign(c).status_code == 200  # idempotent
    acceptance = NdaAcceptance.objects.get(user=user)
    assert acceptance.signature_name == "Ana Quispe" and acceptance.ip_hash
    assert c.post("/api/v1/technologies", {"title": "Ma technologie"}, format="json").status_code == 201

    # Signature en ajout seul.
    with pytest.raises(DatabaseError), transaction.atomic():
        NdaAcceptance.objects.filter(id=acceptance.id).update(signature_name="Autre")


def test_new_nda_version_blocks_until_signed_again(holder):
    user, c = holder
    _sign(c)
    tech_id = c.post("/api/v1/technologies", {"title": "Ma technologie"}, format="json").json()["data"]["id"]
    admin = client_for(make_account("ADMIN"))
    published = admin.post(
        "/api/v1/admin/accords-confidentialite",
        {"title": "Accord de confidentialite v2", "body": "Nouveau texte de l'accord. " * 5},
        format="json",
    )
    assert published.status_code == 201 and published.json()["data"]["version"] == 2
    assert c.patch(f"/api/v1/technologies/{tech_id}", {"description": "x"}, format="json").status_code == 403
    assert _sign(c, version=2).status_code == 200
    assert c.patch(f"/api/v1/technologies/{tech_id}", {"description": "x"}, format="json").status_code == 200
    versions = admin.get("/api/v1/admin/accords-confidentialite").json()["data"]
    assert [(v["version"], v["isCurrent"], v["acceptancesCount"]) for v in versions] == [(2, True, 1), (1, False, 1)]
    # Une version publiee ne change plus.
    with pytest.raises(DatabaseError), transaction.atomic():
        NdaVersion.objects.filter(version=1).update(body="modifie")


def test_draft_autosave_submit_review_match_and_licence(holder, make_document, django_capture_on_commit_callbacks):
    user, c = holder
    _sign(c)
    other = client_for(make_account("TECH_HOLDER"))
    draft = c.post("/api/v1/technologies", {"title": "Brouillon"}, format="json").json()["data"]
    tid = draft["id"]
    assert draft["status"] == "DRAFT" and draft["formCode"] == "FE-GCL-BREVET-2026" and draft["missingForSubmission"]
    assert other.get(f"/api/v1/technologies/{tid}").status_code == 404  # fiche d'un autre detenteur

    incomplete = c.post(f"/api/v1/technologies/{tid}/soumettre")
    assert incomplete.status_code == 400 and "Fiche incomplète" in incomplete.json()["error"]["message"]
    assert c.patch(f"/api/v1/technologies/{tid}", {"sectors": ["INCONNU"]}, format="json").status_code == 400
    saved = c.patch(f"/api/v1/technologies/{tid}", COMPLETE, format="json").json()["data"]
    assert saved["missingForSubmission"] == [] and saved["patentCountries"] == ["Perou", "Chili"]

    document = make_document(user, confidentiality="CONFIDENTIAL")
    attached = c.post(f"/api/v1/technologies/{tid}/pieces", {"documentId": str(document.id), "kind": "PATENT"}, format="json")
    assert attached.status_code == 200 and attached.json()["data"]["documents"][0]["kind"] == "PATENT"
    foreign = make_document(make_account("TECH_HOLDER"))
    assert c.post(f"/api/v1/technologies/{tid}/pieces", {"documentId": str(foreign.id)}, format="json").status_code == 400

    submitted = c.post(f"/api/v1/technologies/{tid}/soumettre").json()["data"]
    assert submitted["status"] == "SUBMITTED" and submitted["reference"].startswith("BREVET-")
    assert c.patch(f"/api/v1/technologies/{tid}", {"title": "Modifie"}, format="json").status_code == 409

    # Administration : examen, rapprochement avec un verrou publie, rapport.
    admin_user = make_account("ADMIN")
    admin = client_for(admin_user)
    assert c.get("/api/v1/admin/technologies").status_code == 403
    listing = admin.get("/api/v1/admin/technologies").json()["data"]
    assert [t["id"] for t in listing] == [tid] and listing[0]["holder"]["fullName"] == "Ana Quispe"
    assert admin.post(f"/api/v1/admin/technologies/{tid}/revue", {"decision": "REJECTED"}, format="json").status_code == 400
    review = admin.post(
        f"/api/v1/admin/technologies/{tid}/revue", {"decision": "UNDER_REVIEW", "comment": "Dossier recevable."}, format="json"
    )
    assert review.status_code == 200 and review.json()["data"]["status"] == "UNDER_REVIEW"

    guichet = make_guichet("GCL-MVCS")
    company = make_account("COMPANY")
    problem = Problem.objects.create(
        company=company.company_profile,
        guichet=guichet,
        title="Fabrication locale des pieces d'usure des broyeurs",
        description="Pieces d'usure importees avec des delais de 10 a 14 semaines.",
        challenge="Identifier les pieces d'usure fabricables localement.",
        status="PUBLISHED",
    )
    hidden = Problem.objects.create(
        company=company.company_profile, guichet=guichet, title="Brouillon", description="d" * 30, challenge="c" * 30
    )
    candidates = admin.get(f"/api/v1/admin/technologies/{tid}/verrous-candidats").json()["data"]
    assert [p["id"] for p in candidates] == [str(problem.id)]
    match_url = f"/api/v1/admin/technologies/{tid}/appariements"
    assert admin.post(match_url, {"problemId": str(hidden.id), "rationale": "Non publie, refuse."}, format="json").status_code == 404
    report_url = f"/api/v1/admin/technologies/{tid}/rapport"
    assert admin.post(report_url, {"summary": "Rapport sans verrou rapproche."}, format="json").status_code == 409
    matched = admin.post(match_url, {"problemId": str(problem.id), "rationale": "Le rechargement laser repond au besoin."}, format="json")
    assert matched.status_code == 200
    # Avant publication du rapport, le detenteur ne voit rien.
    assert c.get(f"/api/v1/technologies/{tid}").json()["data"]["matchReport"] is None
    assert c.get("/api/v1/detenteur/verrous-compatibles").json()["data"] == []

    with django_capture_on_commit_callbacks(execute=True):
        with_report = admin.post(report_url, {"summary": "Votre technologie correspond a un verrou du secteur minier."}, format="json")
    assert with_report.status_code == 200 and with_report.json()["data"]["status"] == "MATCHED"
    seen = c.get(f"/api/v1/technologies/{tid}").json()["data"]
    assert seen["status"] == "MATCHED" and seen["matchReport"]["matches"][0]["problem"]["id"] == str(problem.id)
    assert [r["decision"] for r in seen["reviews"]] == ["UNDER_REVIEW", "COMMENT"]
    compatible = c.get("/api/v1/detenteur/verrous-compatibles").json()["data"]
    assert compatible[0]["technology"]["id"] == tid and compatible[0]["rationale"].startswith("Le rechargement")
    assert Notification.objects.filter(user=user, title="Rapport d'appariement disponible").exists()

    # Proposition de conditions de licence.
    licence = c.put(
        f"/api/v1/technologies/{tid}/licence",
        {"licenceType": "NON_EXCLUSIVE", "territory": "RDC", "royalties": "3 % du chiffre d'affaires", "submit": True},
        format="json",
    )
    assert licence.status_code == 200
    proposal = licence.json()["data"]["licenceProposal"]
    assert proposal["licenceType"] == "NON_EXCLUSIVE" and proposal["submittedAt"]
    assert admin.get(f"/api/v1/admin/technologies/{tid}").json()["data"]["licenceProposal"]["royalties"].startswith("3 %")

    actions = set(AuditLog.objects.filter(resource_id=tid).values_list("action", flat=True))
    assert {"technology.create", "technology.submit", "technology.review", "technology.match_add", "technology.match_report_publish"} <= actions
    overview = c.get("/api/v1/detenteur/vue-ensemble").json()["data"]
    assert overview["ndaAccepted"] is True and overview["matchedProblems"] == 1 and overview["submitted"] == 1


def test_changes_requested_returns_to_draft(holder):
    user, c = holder
    _sign(c)
    tid = c.post("/api/v1/technologies", COMPLETE, format="json").json()["data"]["id"]
    c.post(f"/api/v1/technologies/{tid}/soumettre")
    admin = client_for(make_account("ADMIN"))
    response = admin.post(
        f"/api/v1/admin/technologies/{tid}/revue",
        {"decision": "CHANGES_REQUESTED", "comment": "Ajoutez les preuves de maturite."},
        format="json",
    )
    assert response.json()["data"]["status"] == "DRAFT"
    assert c.patch(f"/api/v1/technologies/{tid}", {"maturityEvidence": "Rapport d'essais joint."}, format="json").status_code == 200
    resubmitted = c.post(f"/api/v1/technologies/{tid}/soumettre").json()["data"]
    assert resubmitted["status"] == "SUBMITTED" and Technology.objects.get(id=tid).reference == resubmitted["reference"]


def test_profile_and_permissions(holder):
    user, c = holder
    profile = c.get("/api/v1/detenteur/profil").json()["data"]
    assert profile["organization"] == "Ana Quispe" and profile["holderType"] is None
    updated = c.patch(
        "/api/v1/detenteur/profil",
        {"organization": "Laser Andes SAC", "holderType": "INDUSTRIAL_COMPANY", "country": "Perou", "function": "Directrice"},
        format="json",
    ).json()["data"]
    assert updated["organization"] == "Laser Andes SAC" and updated["country"] == "Perou"
    student = client_for(make_account("STUDENT"))
    assert student.get("/api/v1/detenteur/profil").status_code == 403
    assert student.get("/api/v1/technologies").status_code == 403
