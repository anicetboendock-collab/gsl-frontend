"""Migration 0004 (Barometre citoyen) : les anciennes categories des doleances existantes sont reportees proprement."""
import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor

pytestmark = pytest.mark.django_db(transaction=True)

BEFORE = [("doleances", "0003_rup_reports")]
AFTER = [("doleances", "0004_barometre_citoyen")]


def _migrate(targets):
    executor = MigrationExecutor(connection)
    executor.loader.build_graph()
    executor.migrate(targets)
    return executor.loader.project_state(targets).apps


def test_old_categories_are_mapped_to_the_ten_new_ones():
    old_apps = _migrate(BEFORE)
    User = old_apps.get_model("accounts", "User")
    Entity = old_apps.get_model("arbitrage", "EvaluatedEntity")
    Grievance = old_apps.get_model("doleances", "Grievance")
    owner = User.objects.create(email="migration-0004@example.org", password_hash="x", full_name="Test Migration")
    entity = Entity.objects.create(owner=owner, kind="PRINCIPAL", name="Concession test 0004")
    expected = {
        "EAU": "ENVIRONNEMENT",
        "NUISANCES": "ENVIRONNEMENT",
        "INFRASTRUCTURES": "ENGAGEMENTS",
        "EMPLOI": "EMPLOI",
        "TERRES": "TERRES",
        "SECURITE": "SECURITE",
        "AUTRE": "AUTRE",
    }
    ids = {}
    for i, old in enumerate(expected):
        g = Grievance.objects.create(
            tracking_code=f"DOL-MIGR-{i:04d}", entity=entity, chefferie="Kawama", category=old, description="x" * 20, channel="WEB"
        )
        ids[old] = g.id
    try:
        new_apps = _migrate(AFTER)
        NewGrievance = new_apps.get_model("doleances", "Grievance")
        for old, new in expected.items():
            assert NewGrievance.objects.get(id=ids[old]).category == new
            assert NewGrievance.objects.get(id=ids[old]).tracking_code.startswith("DOL-MIGR-")
    finally:
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())
