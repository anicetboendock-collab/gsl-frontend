"""Commande `load_guichet_tdr` : TDR officiels du pack v3.1 (fiche B14) charges comme ressources de type TDR."""
from pathlib import Path

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError

from core.models import AuditLog
from documents.tests.conftest import make_pdf
from guichets.management.commands.load_guichet_tdr import DEFAULT_DIR, load_guichet_tdr
from guichets.models import GuichetResource
from guichets.tests.factories import make_guichet

pytestmark = pytest.mark.django_db

PACK_CODES = ["ATRC", "BLAS", "CEIDA", "DFIC", "DSEC", "GIC", "HCRC", "HGTT", "MVCS", "RAIT", "SECE", "SMAP"]


def test_pack_ships_the_twelve_official_tdr_with_the_backend():
    names = sorted(p.name for p in DEFAULT_DIR.glob("*.pdf"))
    assert names == [f"TDR-GCL-{code}-2026.pdf" for code in PACK_CODES]


def test_loads_each_tdr_once_and_exposes_the_public_download(client, make_user, django_capture_on_commit_callbacks, tmp_path: Path):
    admin = make_user("ADMIN")
    mvcs = make_guichet("GCL-MVCS")
    dsec = make_guichet("GCL-DSEC", is_sensitive=True, order=1)
    (tmp_path / "TDR-GCL-MVCS-2026.pdf").write_bytes(make_pdf("TDR MVCS"))
    (tmp_path / "TDR-GCL-DSEC-2026.pdf").write_bytes(make_pdf("TDR DSEC"))
    (tmp_path / "TDR-GCL-ZZZ-2026.pdf").write_bytes(make_pdf("inconnu"))
    (tmp_path / "notes.pdf").write_bytes(make_pdf("hors convention"))

    with django_capture_on_commit_callbacks(execute=True):
        stats = load_guichet_tdr(tmp_path, admin.email, log=lambda *_: None)
    assert stats == {"loaded": 2, "unchanged": 0, "replaced": 0, "unknown": 1}

    for guichet in (mvcs, dsec):
        resource = GuichetResource.objects.get(guichet=guichet)
        assert resource.kind == "TDR" and resource.document.confidentiality == "PUBLIC"
        assert resource.document.owner_id == admin.id
        url = client.get(f"/api/v1/guichets/{guichet.slug}").json()["data"]["tdrDownloadUrl"]
        assert url == f"/api/v1/guichets/{guichet.id}/ressources/{resource.id}/telechargement"
        response = client.get(url)
        assert response.status_code == 200 and response["Content-Type"] == "application/pdf"
        assert f"TDR-{guichet.code}-2026.pdf" in response["Content-Disposition"]
    assert AuditLog.objects.filter(action="guichet.resource_added").count() == 2

    # Idempotence : rien n'est recharge.
    assert load_guichet_tdr(tmp_path, admin.email, log=lambda *_: None)["unchanged"] == 2
    assert GuichetResource.objects.count() == 2


def test_new_version_replaces_the_previous_one_but_keeps_admin_uploads(make_user, tmp_path: Path):
    admin = make_user("ADMIN")
    guichet = make_guichet("GCL-GIC")
    path = tmp_path / "TDR-GCL-GIC-2026.pdf"
    path.write_bytes(make_pdf("version 1"))
    load_guichet_tdr(tmp_path, admin.email, log=lambda *_: None)
    first = GuichetResource.objects.get(guichet=guichet)
    manual = GuichetResource.objects.create(guichet=guichet, title="TDR televerse", kind="TDR", document=first.document)

    path.write_bytes(make_pdf("version 2"))
    assert load_guichet_tdr(tmp_path, admin.email, log=lambda *_: None)["replaced"] == 1
    remaining = GuichetResource.objects.filter(guichet=guichet)
    assert not remaining.filter(id=first.id).exists()
    assert remaining.filter(id=manual.id).exists()
    assert remaining.exclude(id=manual.id).get().source_sha256 not in ("", first.source_sha256)
    assert AuditLog.objects.filter(action="guichet.resource_removed", resource_id=first.id).exists()


def test_without_admin_account_the_command_fails_cleanly(tmp_path: Path):
    make_guichet("GCL-MVCS")
    (tmp_path / "TDR-GCL-MVCS-2026.pdf").write_bytes(make_pdf())
    with pytest.raises(CommandError):
        call_command("load_guichet_tdr", "--dir", str(tmp_path))
