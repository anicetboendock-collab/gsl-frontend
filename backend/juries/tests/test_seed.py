"""Seed de demonstration des jurys : idempotent, reinitialisation sans toucher aux lignes en ajout seul."""

import pytest

from accounts.models import User
from core.demo.juries_seed import BOOTCAMP_TITLE, PAST_TITLE, SPECIAL_TITLE, reset_juries, seed_juries
from juries.models import JurySession, Minutes
from juries.tests.conftest import make_follow_up

pytestmark = pytest.mark.django_db


def test_seed_is_idempotent_and_reset_keeps_signed_sessions(make_user, django_capture_on_commit_callbacks):
    from guichets.models import Guichet

    guichet = Guichet.objects.create(code="GCL-S", name="Guichet seed", slug="gcl-s", description="Test", sector="Mines", status="ACTIVE")
    make_follow_up(make_user, guichet)
    logs = []
    seed_juries(None, logs.append)
    seed_juries(None, logs.append)
    special = JurySession.objects.get(title=SPECIAL_TITLE)
    assert special.status == "CONVOQUEE" and special.dossiers.count() == 1 and special.members.count() == 5
    past = JurySession.objects.get(title__in=[PAST_TITLE, BOOTCAMP_TITLE])
    assert past.status == "PV_SIGNE" and Minutes.objects.get(session=past).signatures.count() == 3
    assert past.certification.status == "TRANSMIS"
    assert JurySession.objects.count() == 2
    assert any("déjà présente" in line for line in logs)
    users = list(User.objects.filter(email__endswith=".cd"))
    assert isinstance(reset_juries(users), set)
    assert JurySession.objects.count() == 2  # convocations en ajout seul : conservees


def test_reset_removes_planned_session_without_append_only_rows(make_user):
    seed_juries(None, lambda _: None)
    special = JurySession.objects.get(title=SPECIAL_TITLE)
    assert special.status == "PLANIFIEE" and special.dossiers.count() == 0
    reset_juries(list(User.objects.all()))
    assert not JurySession.objects.filter(title=SPECIAL_TITLE).exists()
