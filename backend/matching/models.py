"""
Matching : aucune table de score (les suggestions sont recalculees a chaque lecture, a partir des fiches, des
profils, des problematiques publiees et des liens d'encadrement). Seule trace conservee : la disponibilite
qu'un professeur a signalee a un candidat suggere (`SupervisionInterest`), pour ne la signaler qu'une fois.
"""

import uuid

from django.db import models


class SupervisionInterest(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    professor = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="+")
    candidate = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "matching_supervision_interests"
        constraints = [models.UniqueConstraint(fields=["professor", "candidate"], name="uniq_matching_interest")]
