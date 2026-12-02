"""Seed de demonstration des tableaux de bord : contenu, idempotence, `--reset-demo` puis rechargement."""

import io

import pytest
from django.apps import apps
from django.core.management import call_command

from core.demo import dashboards_seed
from dashboards.models import PieceStatus, PieceSubmission
from documents.models import OfficialDocument
from tco.models import TcoShare

pytestmark = pytest.mark.django_db


@pytest.fixture
def seed(django_capture_on_commit_callbacks):
    def _run(*args) -> str:
        out = io.StringIO()
        with django_capture_on_commit_callbacks(execute=True):
            call_command("seed_demo", *args, stdout=out)
        return out.getvalue()

    return _run


def _counts() -> dict:
    return {m._meta.db_table: m.objects.count() for m in apps.get_models() if m._meta.managed}


def test_dashboards_seed_cycle(seed):
    seed()
    statuses = dict(PieceSubmission.objects.filter(user__email=dashboards_seed.PME).values_list("piece_code", "status"))
    assert statuses == {"statuts-rccm-idnat-nif": PieceStatus.VALIDATED, "attestations-fiscale-cnss": PieceStatus.CORRECTION}
    assert PieceSubmission.objects.get(user__email=dashboards_seed.RESEARCHER).status == PieceStatus.IN_REVIEW
    attestation = OfficialDocument.objects.get(holder__email=dashboards_seed.PME, kind="ATTESTATION_GCL")
    assert attestation.valid_until and attestation.number.startswith("GCL-ATT-")
    assert OfficialDocument.objects.filter(holder__email=dashboards_seed.RESEARCHER, revocation__isnull=False).count() == 1
    # Accuses de reception delivres automatiquement aux candidatures soumises du seed.
    assert OfficialDocument.objects.filter(kind="ACCUSE_RECEPTION", holder__email=dashboards_seed.RESEARCHER).exists()
    assert TcoShare.objects.filter(recipient__email=dashboards_seed.PRINCIPAL, revoked_at__isnull=True).count() == 1

    before = _counts()
    seed()
    assert _counts() == before

    seed("--reset-demo")
    assert not PieceSubmission.objects.exists() and not TcoShare.objects.exists()
    kept = OfficialDocument.objects.count()
    assert kept >= 3  # documents officiels en ajout seul : conserves

    seed()
    assert PieceSubmission.objects.filter(user__email=dashboards_seed.PME).count() == 2
    assert OfficialDocument.objects.filter(kind="ATTESTATION_GCL").count() == 1
