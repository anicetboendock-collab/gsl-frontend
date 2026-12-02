"""
Acceptation en ligne des politiques (dossier v7.5, p. 162) : Politique anticorruption (GCL-POL-COR-2026-05) et
Politique de tolerance zero (GCL-POL-ETH-2026-02), avec l'acte d'engagement individuel. Journal en ajout seul :
une ligne par politique et par acceptation, horodatee, avec la version du texte accepte.
"""

import uuid

from django.db import models


class PolicyAcceptance(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="policy_acceptances")
    policy_code = models.CharField(max_length=40)
    version = models.CharField(max_length=20)
    # REGISTER (inscription), REGISTER_INVITATION, LOGIN (ecran d'acceptation a la connexion suivante), DEMO.
    context = models.CharField(max_length=24)
    adult_certified = models.BooleanField(default=False)
    accepted_at = models.DateTimeField()
    ip_hash = models.CharField(max_length=64, null=True, blank=True)
    user_agent = models.CharField(max_length=255, null=True, blank=True)

    class Meta:
        db_table = "policy_acceptances"
        indexes = [models.Index(fields=["user", "policy_code"])]
