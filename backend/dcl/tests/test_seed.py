"""Seed de demonstration du module : une communaute par tradition, pasteur, fidele, projet en etude ; idempotent."""

import pytest

from dcl.models import Eglise, Projet

pytestmark = pytest.mark.django_db


def test_seed_is_idempotent(make_user):
    from core.demo.dcl_seed import seed_dcl
    from core.demo.runtime import seeding_side_effects

    admin = make_user("ADMIN")
    with seeding_side_effects():
        seed_dcl(admin, lambda *_: None)
        seed_dcl(admin, lambda *_: None)
    churches = Eglise.objects.filter(nom__contains="(démonstration)")
    assert sorted(churches.values_list("tradition", flat=True)) == ["ADVENTISTE_SABBAT", "CHRETIEN_DIMANCHE", "MUSULMAN_VENDREDI"]
    assert all(e.statut == "ACTIVE" and e.code_eglise for e in churches)
    projet = Projet.objects.get(porteur__email="fidele.dcl@gcl.demo.cd")
    assert projet.statut == "EN_ETUDE" and "démonstration" in projet.titre


def test_seed_plans_a_past_fundraising_and_internal_accounts_have_mfa(make_user):
    """Le PV de demonstration se rattache a une levee de fonds passee (§6.2) ; le jury, compte interne, a un secret TOTP connu."""
    from core.demo.dcl_seed import JURY, OFFICER, VALIDATEUR, seed_dcl
    from core.demo.runtime import seeding_side_effects
    from dcl import calendar
    from dcl.models import Dimanche

    admin = make_user("ADMIN")
    with seeding_side_effects():
        seed_dcl(admin, lambda *_: None)
        seed_dcl(admin, lambda *_: None)
    today = calendar.today()
    past = Dimanche.objects.filter(tradition="CHRETIEN_DIMANCHE", type="LEVEE_FONDS", date__lt=today).order_by("-date")
    assert past.exists()
    latest = past.first()
    assert (today - latest.date).days <= 100 and latest.date == calendar.levee_fonds(
        *calendar.parse_trimestre(latest.trimestre), "CHRETIEN_DIMANCHE"
    )
    assert Dimanche.objects.filter(tradition="CHRETIEN_DIMANCHE", type="LEVEE_FONDS", date=latest.date).count() == 1
    from accounts.models import User

    for email in (OFFICER, VALIDATEUR, JURY):
        assert User.objects.get(email=email).mfa_enabled
