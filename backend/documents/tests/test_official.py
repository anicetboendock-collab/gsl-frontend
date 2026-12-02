"""Documents officiels : emission automatique et manuelle, numerotation, ajout seul, revocation, verification publique, PDF."""

import datetime
import io
import re

import pytest
from django.db import DatabaseError, transaction
from pypdf import PdfReader
from rest_framework.test import APIClient

from applications.testing import grant_endorsements
from core.enums import GuichetStatus
from core.permissions import AuthContext
from documents import official, templates_builder
from documents.models import OfficialDocument, OfficialDocumentKind
from guichets.models import Guichet

FORM = {"university": "Universite de Kinshasa", "faculty": "Faculte Polytechnique", "program": "Genie des Mines", "level": "MASTER"}
PUBLIC_KEYS = {"code", "holder", "title", "object", "issuedAt", "validUntil", "status", "statusLabel"}


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


@pytest.fixture
def actor(make_user):
    def _actor(role: str, **extra):
        user = make_user(role, **extra)
        client = APIClient()
        client.force_authenticate(user=AuthContext(user_id=str(user.id), roles=[role]))
        return client, user

    return _actor


def _submit(client, upload, capture) -> str:
    guichet = Guichet.objects.create(
        code="GCL-MVCS", name="Mines et carrières", slug="mvcs", description="Test", sector="Mines", status=GuichetStatus.ACTIVE
    )
    cv = upload(client).json()["data"]
    draft = ok(client.post("/api/v1/candidatures", {"guichetId": str(guichet.id), "formData": {**FORM, "cv": cv["id"]}}, format="json"), 201)
    grant_endorsements(draft["id"])
    with capture(execute=True):
        ok(client.post(f"/api/v1/candidatures/{draft['id']}/submit", {"documentIds": [cv["id"]]}, format="json"))
    return draft["id"]


def test_receipt_is_issued_on_submission_and_publicly_verifiable(actor, upload, django_capture_on_commit_callbacks):
    student, user = actor("STUDENT", full_name="Awa Mbuyi")
    application_id = _submit(student, upload, django_capture_on_commit_callbacks)

    receipt = OfficialDocument.objects.get(holder=user, kind=OfficialDocumentKind.ACCUSE_RECEPTION)
    year = datetime.date.today().year
    assert re.fullmatch(rf"GCL-ACR-{year}-\d{{6}}", receipt.number)
    assert official.CODE_RE.fullmatch(receipt.verification_code)
    assert "Mines et carrières" in receipt.object and receipt.source_id == application_id
    # Idempotent : un second declenchement ne delivre pas de doublon.
    assert official.issue_application_receipt(application_id).id == receipt.id
    assert OfficialDocument.objects.filter(kind=OfficialDocumentKind.ACCUSE_RECEPTION).count() == 1

    docs = ok(student.get("/api/v1/tableau-de-bord/etudiant/documents"))["official"]["sections"]
    section = next(s for s in docs if s["kind"] == "ACCUSE_RECEPTION")
    assert section["documents"][0]["number"] == receipt.number and section["documents"][0]["status"] == "VALID"

    anonymous = APIClient()
    data = ok(anonymous.get(f"/api/v1/verification/{receipt.verification_code.replace('-', '').lower()}"))
    assert set(data) == PUBLIC_KEYS
    assert data["holder"] == "Awa Mbuyi" and data["status"] == "VALID" and data["validUntil"] is None
    assert anonymous.get("/api/v1/verification/AAAA-BBBB-CCCC").status_code == 404

    response = student.get(f"/api/v1/documents-officiels/{receipt.id}/pdf")
    assert response.status_code == 200 and response["Content-Type"] == "application/pdf"
    text = PdfReader(io.BytesIO(response.content)).pages[0].extract_text()
    assert receipt.number in text and receipt.verification_code in text
    other, _ = actor("STUDENT")
    assert other.get(f"/api/v1/documents-officiels/{receipt.id}/pdf").status_code == 404


def test_official_documents_are_append_only(actor):
    _, user = actor("SME")
    doc = official.issue(holder=user, kind=OfficialDocumentKind.ATTESTATION_GCL, title="Attestation GCL", object="Conformité")
    with pytest.raises(DatabaseError), transaction.atomic():
        OfficialDocument.objects.filter(id=doc.id).update(title="Falsifie")
    with pytest.raises(DatabaseError), transaction.atomic():
        OfficialDocument.objects.filter(id=doc.id).delete()


def test_admin_issues_then_revokes_and_status_stays_verifiable(actor, django_capture_on_commit_callbacks):
    admin, _ = actor("ADMIN")
    _, holder = actor("SME")
    kinds = ok(admin.get("/api/v1/admin/documents-officiels/types"))
    assert {"kind": "ATTESTATION_GCL", "label": "Attestation GCL", "prefix": "ATT", "defaultValidityYears": 2} in kinds

    with django_capture_on_commit_callbacks(execute=True):
        issued = ok(
            admin.post(
                "/api/v1/admin/documents-officiels",
                {"holderId": str(holder.id), "kind": "ATTESTATION_GCL", "object": "Attestation GCL de la PME", "holderName": "Atelier Kolwezi"},
                format="json",
            ),
            201,
        )
    assert issued["number"].startswith(f"GCL-ATT-{datetime.date.today().year}-")
    assert issued["validUntil"] == datetime.date.today().replace(year=datetime.date.today().year + 2).isoformat()
    assert issued["holderName"] == "Atelier Kolwezi" and issued["status"] == "VALID"

    assert admin.post(f"/api/v1/admin/documents-officiels/{issued['id']}/revocation", {"reason": "x"}, format="json").status_code == 400
    revoked = ok(admin.post(f"/api/v1/admin/documents-officiels/{issued['id']}/revocation", {"reason": "Erreur de titulaire"}, format="json"))
    assert revoked["status"] == "REVOKED" and revoked["revocationReason"] == "Erreur de titulaire"
    assert admin.post(f"/api/v1/admin/documents-officiels/{issued['id']}/revocation", {"reason": "Encore"}, format="json").status_code == 409
    public = ok(APIClient().get(f"/api/v1/verification/{issued['verificationCode']}"))
    assert public["status"] == "REVOKED" and public["statusLabel"] == "Révoquée"
    assert [d["status"] for d in ok(admin.get("/api/v1/admin/documents-officiels?status=REVOKED"))] == ["REVOKED"]


def test_expired_document_remains_verifiable(actor):
    _, holder = actor("RESEARCH_CENTER")
    doc = official.issue(
        holder=holder,
        kind=OfficialDocumentKind.ATTESTATION_LABORATOIRE,
        title="Attestation",
        object="Partenaire",
        valid_until=datetime.date(2025, 1, 1),
    )
    assert ok(APIClient().get(f"/api/v1/verification/{doc.verification_code}"))["status"] == "EXPIRED"


def test_issuing_requires_its_permission(actor):
    client, user = actor("SME")
    body = {"holderId": str(user.id), "kind": "ATTESTATION_GCL", "object": "Tentative"}
    assert client.post("/api/v1/admin/documents-officiels", body, format="json").status_code == 403


def test_numbering_is_sequential_per_prefix_and_year(actor):
    _, holder = actor("SME")
    first = official.issue(holder=holder, kind=OfficialDocumentKind.ATTESTATION_GCL, title="A", object="Objet")
    second = official.issue(holder=holder, kind=OfficialDocumentKind.ATTESTATION_PARTICIPATION, title="B", object="Objet")
    report = official.issue(holder=holder, kind=OfficialDocumentKind.RAPPORT_SUIVI, title="C", object="Objet")
    assert int(second.number[-6:]) == int(first.number[-6:]) + 1
    assert report.number.startswith("GCL-RAP-")


def test_templates_are_extracted_without_the_internal_banner():
    for code, template in templates_builder.TEMPLATES.items():
        path = templates_builder.template_path(code)
        assert path is not None, f"Modele {code} absent : python manage.py generate_document_templates"
        import zipfile

        with zipfile.ZipFile(path) as archive:
            xml = archive.read("word/document.xml").decode("utf-8")
        _, items, _ = templates_builder.split_body(xml)
        texts = [templates_builder.text_of(x) for _, x in items]
        assert texts[0].startswith(template.first_text)
        assert not any("À TÉLÉCHARGER" in t for t in texts)
        assert not any("|   téléchargement (.docx)" in t for t in texts)
    # Les fichiers publies sont a jour avec les modeles Word fournis (pack developpeur v3.1).
    for code, template in templates_builder.TEMPLATES.items():
        if template.source.exists():
            assert templates_builder.build(template) == (templates_builder.OUTPUT_DIR / template.filename).read_bytes(), code
