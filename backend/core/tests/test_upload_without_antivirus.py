import pytest

from documents.tests.conftest import make_pdf, object_storage  # noqa: F401 (fixture partagee)

pytestmark = pytest.mark.django_db


def test_without_antivirus_the_document_is_usable_immediately(make_user):
    from core.enums import DocumentConfidentiality
    from documents.services import upload_document

    doc = upload_document(make_pdf(), "cv.pdf", str(make_user("STUDENT").id), DocumentConfidentiality.INTERNAL)
    assert doc.scan_status == "NOT_SCANNED" and doc.scanned_at is not None and doc.is_usable
