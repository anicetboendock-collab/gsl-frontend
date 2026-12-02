import json

import pytest
from django.core.management import call_command

from documents.tests.conftest import make_pdf, object_storage  # noqa: F401 (fixture partagee)

pytestmark = pytest.mark.django_db


def test_export_produces_open_formats_without_credentials(tmp_path, make_user):
    from core.enums import DocumentConfidentiality
    from documents.services import upload_document

    user = make_user("STUDENT", email="export@test.cd")
    pdf = make_pdf("Piece exportee")
    upload_document(pdf, "memoire.pdf", str(user.id), DocumentConfidentiality.INTERNAL)
    out = tmp_path / "export"
    call_command("export_data", output=str(out), skip_sql=True)

    users = json.loads((out / "donnees" / "users.json").read_text())
    assert any(u["email"] == "export@test.cd" for u in users)
    assert all("password_hash" not in u for u in users)
    assert (out / "donnees" / "users.csv").read_text().startswith("id,")
    assert not (out / "donnees" / "refresh_tokens.json").exists()
    pieces = list((out / "pieces").iterdir())
    assert len(pieces) == 1 and pieces[0].read_bytes().startswith(b"%PDF")
    manifest = json.loads((out / "manifeste.json").read_text())
    assert manifest["documents"] == 1 and "donnees/users.json" in manifest["files"]
