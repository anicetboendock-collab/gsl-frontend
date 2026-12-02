"""Journal d'audit infalsifiable (E11) : ajout seul, chainage, detection d'une alteration simulee de la base."""

import io

import pytest
from django.core.management import call_command
from django.db import DatabaseError, connection, transaction

from finance import journal
from finance.models import JournalEntry
from finance.tests.conftest import API, err, ok

pytestmark = pytest.mark.django_db


def test_every_action_is_chained(world, flow):
    flow.paid()
    entries = list(JournalEntry.objects.order_by("sequence"))
    assert entries[0].prev_hash == journal.GENESIS_HASH
    assert all(b.prev_hash == a.entry_hash for a, b in zip(entries, entries[1:], strict=False))
    assert journal.verify() == (True, None, len(entries))
    assert {e.action for e in entries} >= {
        "convention.created",
        "budget.version_activated",
        "expense.committed",
        "expense.validated",
        "expense.paid",
        "access.project_assigned",
    }
    paid = JournalEntry.objects.get(action="expense.paid")
    assert (
        paid.actor_id == world.users["payer"].id
        and paid.actor_roles == ["FINANCE_MANAGER"]
        and paid.convention_id == str(world.conventions[1].id)
    )


def test_database_refuses_to_alter_or_delete_journal_rows(world):
    for op in (lambda: JournalEntry.objects.update(action="forged"), lambda: JournalEntry.objects.all().delete()):
        with pytest.raises(DatabaseError), transaction.atomic():
            op()


def _tamper(sql: str, params) -> None:
    """Alteration simulee par quelqu'un qui a la main sur la base (declencheur desactive)."""
    with connection.cursor() as cursor:
        cursor.execute("ALTER TABLE finance_journal DISABLE TRIGGER finance_journal_append_only")
        cursor.execute(sql, params)
        cursor.execute("ALTER TABLE finance_journal ENABLE TRIGGER finance_journal_append_only")


def test_integrity_check_detects_a_simulated_alteration(world, flow):
    e = flow.paid(amount="500")
    target = JournalEntry.objects.get(action="expense.paid", object_id=str(e.id))
    c = world.client("auditor")
    assert ok(c.post(f"{API}/finances/journal/verification"))["intact"] is True
    _tamper("UPDATE finance_journal SET payload = jsonb_set(payload, '{amount}', '\"5.00\"') WHERE id = %s", [str(target.id)])
    result = ok(c.post(f"{API}/finances/journal/verification"))
    assert result == {**result, "intact": False, "brokenAtSequence": target.sequence}
    history = ok(c.get(f"{API}/finances/journal"))["verifications"]
    assert [v["intact"] for v in history[:2]] == [False, True]


def test_integrity_check_detects_a_deleted_row(world, flow):
    flow.commit()
    middle = JournalEntry.objects.order_by("sequence")[2]
    _tamper("DELETE FROM finance_journal WHERE id = %s", [str(middle.id)])
    intact, broken_at, _ = journal.verify()
    assert intact is False and broken_at == middle.sequence + 1


def test_verify_command(world):
    out = io.StringIO()
    call_command("verify_finance_journal", stdout=out)
    assert "intact" in out.getvalue()
    first = JournalEntry.objects.order_by("sequence").first()
    _tamper("UPDATE finance_journal SET action = 'forged' WHERE id = %s", [str(first.id)])
    with pytest.raises(SystemExit):
        call_command("verify_finance_journal", stdout=io.StringIO())


def test_journal_reading_rights_and_filters(world, flow):
    e = flow.commit()
    c = world.client("coordinator")
    rows = ok(c.get(f"{API}/finances/journal?object={e.id}"))["entries"]
    assert [r["action"] for r in rows] == ["expense.committed"]
    assert ok(c.get(f"{API}/finances/journal?action=access."))["entries"]
    first_page = ok(c.get(f"{API}/finances/journal"))["entries"]
    older = ok(c.get(f"{API}/finances/journal?before={first_page[-1]['sequence']}"))["entries"]
    assert all(r["sequence"] < first_page[-1]["sequence"] for r in older)
    for key in ("manager", "validator", "pm1", "partner1"):
        err(world.client(key).get(f"{API}/finances/journal"), 403)
    err(world.client("manager").post(f"{API}/finances/journal/verification"), 403)
