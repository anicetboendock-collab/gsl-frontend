"""
Taches periodiques du module comptes (Celery beat, config/celery.py).

`purge_security_logs` — audit securite F7 : les traces de connexion (adresse IP,
appareil) ne sont conservees que `SECURITY_LOG_RETENTION_DAYS` jours (90 par
defaut). Au-dela :

- notifications de securite (nouvel appareil, verrouillage) : supprimees ;
- jetons de session (refresh tokens) expires ou revoques : supprimes une fois
  expires depuis plus que la duree de conservation (ils ne peuvent plus servir,
  pas meme a la detection de reutilisation, la signature du jeton etant expiree) ;
  les jetons plus anciens encore conserves perdent leur IP et leur agent ;
- derniere adresse de connexion du compte (`users.last_login_ip`) : effacee.

Le journal d'audit chaine (core.AuditLog) n'est PAS touche : l'IP et l'agent
font partie de l'empreinte HMAC de chaque ligne, les modifier casserait la
verification d'integrite. Les journaux en ajout seul proteges par declencheur
(consentements, tentatives de code DCL) ne le sont pas non plus.

Idempotente et en masse (UPDATE/DELETE ensemblistes) : un passage manque est
rattrape au suivant, un second passage ne trouve plus rien.
"""
import logging
from datetime import timedelta

from celery import shared_task
from django.conf import settings
from django.db.models import Q
from django.utils import timezone

logger = logging.getLogger("accounts")

SECURITY_NOTIFICATION_TYPES = ("SECURITY_NEW_DEVICE", "SECURITY_ACCOUNT_LOCKED")


def purge_expired_security_logs(now=None) -> dict:
    from accounts.models import RefreshToken, User
    from notifications.models import Notification

    now = now or timezone.now()
    cutoff = now - timedelta(days=settings.SECURITY_LOG_RETENTION_DAYS)

    notifications, _ = Notification.objects.filter(type__in=SECURITY_NOTIFICATION_TYPES, created_at__lt=cutoff).delete()
    tokens, _ = RefreshToken.objects.filter(
        Q(expires_at__lt=cutoff) | Q(revoked_at__lt=cutoff, expires_at__lt=now)
    ).delete()
    tokens_anonymized = (
        RefreshToken.objects.filter(created_at__lt=cutoff)
        .filter(Q(ip_address__isnull=False) | Q(user_agent__isnull=False))
        .update(ip_address=None, user_agent=None)
    )
    last_login_ips = User.objects.filter(last_login_at__lt=cutoff, last_login_ip__isnull=False).update(last_login_ip=None)
    return {
        "notifications": notifications,
        "refresh_tokens_deleted": tokens,
        "refresh_tokens_anonymized": tokens_anonymized,
        "last_login_ips": last_login_ips,
    }


@shared_task
def purge_security_logs() -> dict:
    result = purge_expired_security_logs()
    logger.info("Conservation des journaux de securite : %s", result)
    return result
