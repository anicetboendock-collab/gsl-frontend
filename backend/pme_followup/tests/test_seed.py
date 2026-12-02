"""Seed de demonstration : idempotent, separation des taches respectee, reinitialisation sans perte d'historique."""

import pytest

from arbitrage.models import EvaluatedEntity
from core.demo import pme_followup_seed as seed
from documents.models import Document
from pme_followup.models import DossierStatus, PmeJourney, StepClosure
from pme_followup.tests.conftest import ok

pytestmark = pytest.mark.django_db


@pytest.fixture
def demo_world(world, ivp, make_user, object_storage):  # noqa: F811
    w = world()
    owners = {}
    for name, score, cls in (
        ("Atelier Mecanique Tshikala SARL", "90", "A"),
        ("Transports Kayembe & Fils SARL", "55", "C"),
        ("Mbuyu Securite & Gardiennage SARL", "68", "B"),
    ):
        owner = make_user("SME")
        entity = EvaluatedEntity.objects.create(kind="SME", name=name, owner=owner)
        owners[name] = owner
        w.entity = entity
        ivp(w, score, cls)
    EvaluatedEntity.objects.create(kind="PRINCIPAL", name=seed.PRINCIPAL, owner=make_user("PRINCIPAL"))
    return w, owners


def test_seed_is_idempotent_and_respects_separation_of_duties(demo_world, capture):
    w, owners = demo_world
    logs = []
    with capture():
        seed.seed_pme_followup(w.admin_user, logs.append)
    assert not [line for line in logs if "incomplet" in line], logs
    tshikala = PmeJourney.objects.get(entity__name="Atelier Mecanique Tshikala SARL")
    assert tshikala.diagnostic_closed_at and tshikala.upgrade_closed_at and tshikala.training_closed_at
    assert tshikala.attestation_dossiers.get().status == DossierStatus.SOUMIS
    assert tshikala.contracts.count() == 1 and tshikala.referrals.get().status == "RETENU"
    for closure in StepClosure.objects.select_related("validated_by").prefetch_related("pieces__document"):
        assert all(p.document.owner_id != closure.validated_by_id for p in closure.pieces.all())
    mbuyu = PmeJourney.objects.get(entity__name="Mbuyu Securite & Gardiennage SARL")
    from pme_followup import services

    assert [a["kind"] for a in services.journey_state(services.journeys_queryset().get(id=mbuyu.id)).alerts()] == ["PLAN_EN_RETARD"]
    counts = StepClosure.objects.count(), Document.objects.count()
    with capture():
        seed.seed_pme_followup(w.admin_user, logs.append)
    assert (StepClosure.objects.count(), Document.objects.count()) == counts
    # L'Incubateur (administration) peut decider le dossier soumis par le responsable du suivi.
    dossier = tshikala.attestation_dossiers.get()
    with capture():
        ok(
            w.admin.post(
                f"/api/v1/suivi-pme/attestations/{dossier.id}/decision", {"outcome": "ACCORDEE", "motivation": "Conforme"}, format="json"
            )
        )


def test_reset_keeps_history_and_relinks(demo_world, capture):
    w, owners = demo_world
    with capture():
        seed.seed_pme_followup(w.admin_user, lambda _: None)
    users = list(owners.values())
    plain = PmeJourney.objects.create(
        entity_name="Sans historique", entity=None, registered_at=w.entity.created_at, last_activity_at=w.entity.created_at
    )
    keep = seed.reset_pme_followup(users + [w.owner_user])
    tshikala = PmeJourney.objects.get(entity__name="Atelier Mecanique Tshikala SARL")
    assert set(tshikala.pieces.values_list("document_id", flat=True)) <= keep
    # Les entites de demonstration sont supprimees puis recreees : le parcours est detache puis rattache.
    assert PmeJourney.objects.filter(id=plain.id).exists()  # hors perimetre de demonstration : conserve
    assert not PmeJourney.objects.filter(entity__name="Atelier Test SARL").exists()  # inscription seule : supprimee
    entity = tshikala.entity
    PmeJourney.objects.filter(id=tshikala.id).update(entity=None)
    EvaluatedEntity.objects.filter(id=entity.id).update(name="ancienne")
    fresh = EvaluatedEntity.objects.create(kind="SME", name="Atelier Mecanique Tshikala SARL", owner=entity.owner)
    with capture():
        seed.seed_pme_followup(w.admin_user, lambda _: None)
    assert PmeJourney.objects.get(id=tshikala.id).entity_id == fresh.id
