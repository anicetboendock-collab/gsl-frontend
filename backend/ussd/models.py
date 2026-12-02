"""
Sondage USSD *404# (MoU chapitre 12) : le menage compose le code, l'agregateur
de l'operateur relaie la session a la plateforme. Le numero n'est jamais stocke
en clair : seule son empreinte HMAC est conservee, ce qui suffit a garantir un
vote par numero et par campagne.
"""
import uuid

from django.db import models


class UssdSession(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    provider_session_id = models.CharField(max_length=120, unique=True)
    msisdn_hash = models.CharField(max_length=64, db_index=True)
    campaign = models.ForeignKey("collecte.Campaign", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    state = models.CharField(max_length=32, default="START")
    answers = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "ussd_sessions"


class UssdVote(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    campaign = models.ForeignKey("collecte.Campaign", on_delete=models.PROTECT, related_name="ussd_votes")
    msisdn_hash = models.CharField(max_length=64)
    # Perception generale (IAC AC1.3) : favorable ou non.
    favorable = models.BooleanField()
    # Reponses complementaires eventuelles (eau, emploi, nuisances).
    answers = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "ussd_votes"
        constraints = [models.UniqueConstraint(fields=["campaign", "msisdn_hash"], name="uniq_campaign_msisdn_vote")]
