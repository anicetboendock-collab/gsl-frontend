import pytest

from accounts.models import User
from core.audit import verify_chain, write_audit_log
from core.models import AuditLog

pytestmark = pytest.mark.django_db


def test_deleting_a_user_leaves_the_audit_chain_intact(make_user):
    user = make_user("STUDENT")
    write_audit_log(user_id=user.id, action="test.event", resource_type="User", resource_id=str(user.id))
    User.objects.filter(id=user.id).delete()
    assert AuditLog.objects.get(action="test.event").user_id == user.id
    assert verify_chain() == (True, None)


def test_database_refuses_to_alter_or_delete_audit_rows(make_user):
    from django.db import DatabaseError, transaction

    write_audit_log(action="test.immutable", resource_type="Test")
    for op in (lambda: AuditLog.objects.filter(action="test.immutable").update(action="forged"),
               lambda: AuditLog.objects.filter(action="test.immutable").delete()):
        with pytest.raises(DatabaseError), transaction.atomic():
            op()
    assert AuditLog.objects.filter(action="test.immutable").count() == 1
