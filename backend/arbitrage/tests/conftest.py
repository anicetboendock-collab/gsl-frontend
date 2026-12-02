import json
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from arbitrage.management.commands.load_arbitrage_referentials import FIXTURE, load_referentials
from arbitrage.models import EvaluatedEntity, Evaluation, EvaluationStatus, GridTemplate
from documents.tests.conftest import object_storage  # noqa: F401 (fixture partagee)

SAMPLE = {
    g["code"]: {c["ref"]: c["sample_score"] for p in g["pillars"] for c in p["criteria"]} for g in json.loads(FIXTURE.read_text())["grids"]
}


@pytest.fixture(autouse=True)
def referentials(db):
    load_referentials()


@pytest.fixture
def actor(make_user, login):
    """`c, user = actor("PRINCIPAL")` : client connecte sur un nouveau compte du role donne."""

    def _actor(role: str):
        user = make_user(role)
        return login(user, APIClient()), user

    return _actor


@pytest.fixture
def entity_of():
    def _make(owner, kind="PRINCIPAL", name=None) -> EvaluatedEntity:
        return EvaluatedEntity.objects.create(owner=owner, kind=kind, name=name or f"{kind} {owner.email}", rccm="CD/LSH/RCCM/26-B-001")

    return _make


@pytest.fixture
def validated():
    """Evaluation validee creee directement (pour les tests qui ne portent pas sur la saisie)."""

    def _make(entity, code, total, disqualified=False, period="2026") -> Evaluation:
        grid = GridTemplate.objects.get(code=code, status="PUBLISHED")
        return Evaluation.objects.create(
            entity=entity,
            grid=grid,
            period=period,
            status=EvaluationStatus.VALIDATED,
            total_score=Decimal(str(total)),
            is_disqualified=disqualified,
            created_by=entity.owner,
            validated_at=timezone.now(),
        )

    return _make


def scores_payload(code: str, **overrides) -> dict:
    values = {**SAMPLE[code], **overrides}
    return {"scores": {ref: {"score": v} for ref, v in values.items()}}


@pytest.fixture
def scored():
    """Evaluation validee avec toutes ses notes (valeurs d'exemple des classeurs, surchargeables)."""
    from arbitrage import engine
    from arbitrage.models import CriterionScore
    from arbitrage.services import _finalize, active_thresholds

    def _make(entity, code, period="2026", **overrides) -> Evaluation:
        grid = GridTemplate.objects.get(code=code, status="PUBLISHED")
        evaluation = Evaluation.objects.create(entity=entity, grid=grid, period=period, created_by=entity.owner)
        values = {**SAMPLE[code], **{k.replace("_", "."): v for k, v in overrides.items()}}
        CriterionScore.objects.bulk_create(
            [CriterionScore(evaluation=evaluation, criterion=c, score=Decimal(str(values[c.ref]))) for c in grid.criteria.all()]
        )
        _finalize(evaluation, engine.Thresholds.from_model(active_thresholds()))
        evaluation.status = EvaluationStatus.VALIDATED
        evaluation.validated_at = timezone.now()
        evaluation.save()
        return evaluation

    return _make
