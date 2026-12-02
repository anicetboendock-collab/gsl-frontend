import uuid

from django.db import models


class AuditLog(models.Model):
    """
    Journal d'audit en ajout seul, a empreintes chainees (MoU §14, ISO 37001).

    Chaque ligne porte `entry_hash = HMAC(cle, prev_hash || representation canonique)`.
    Modifier ou supprimer une ligne casse la chaine a partir de ce point ; le
    HMAC empeche de recalculer une chaine coherente sans la cle. Ecriture
    exclusivement via `core.audit.write_audit_log`, jamais d'insert direct.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sequence = models.BigIntegerField(unique=True)
    # Sans contrainte ni cascade : supprimer un compte ne doit jamais modifier une ligne
    # du journal (l'identifiant fait partie de l'empreinte chainee).
    user = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.DO_NOTHING, db_constraint=False, related_name="audit_logs"
    )
    action = models.CharField(max_length=100)
    resource_type = models.CharField(max_length=100)
    resource_id = models.CharField(max_length=36, null=True, blank=True)
    before_json = models.JSONField(null=True, blank=True)
    after_json = models.JSONField(null=True, blank=True)
    ip_address = models.CharField(max_length=64, null=True, blank=True)
    user_agent = models.CharField(max_length=255, null=True, blank=True)
    correlation_id = models.CharField(max_length=36)
    prev_hash = models.CharField(max_length=64)
    entry_hash = models.CharField(max_length=64, unique=True)
    created_at = models.DateTimeField()

    class Meta:
        db_table = "audit_logs"
        ordering = ["sequence"]
        indexes = [
            models.Index(fields=["resource_type", "resource_id"]),
            models.Index(fields=["user"]),
            models.Index(fields=["created_at"]),
        ]
