"""
Taches periodiques du module contact (Celery beat, config/celery.py).

- `retention_purge` : B11, section 6 — « Formulaires de contact, d'invitation ou
  de téléchargement : 2 ans après le dernier échange ». Les donnees personnelles
  sont effacees ; l'objet, le statut et les dates restent pour les statistiques.
  Les abonnements jamais confirmes (ou desinscrits) sont supprimes apres 30 jours.
- `dispatch_pack_maturity` : envoie le Pack Maturite 2027 aux demandes en
  attente des que le PDF publie est utilisable (analyse antivirale terminee).

Les deux taches sont idempotentes : un passage manque est rattrape au suivant.
"""

import logging
from datetime import timedelta

from celery import shared_task
from django.utils import timezone

logger = logging.getLogger("contact")

RETENTION_DAYS = 2 * 365
UNCONFIRMED_SUBSCRIPTION_DAYS = 30


def anonymize_expired(now=None) -> dict:
    from contact.catalog import SubscriptionStatus
    from contact.models import ContactMessage, EventInvitationRequest, FormSubmission, NewsletterSubscription

    now = now or timezone.now()
    cutoff = now - timedelta(days=RETENTION_DAYS)
    messages = ContactMessage.objects.filter(last_activity_at__lt=cutoff, anonymized_at__isnull=True).update(
        full_name="",
        organization="",
        function="",
        email="",
        phone="",
        message="",
        ip_hash="",
        admin_notes="",
        assigned_to=None,
        anonymized_at=now,
    )
    submissions = FormSubmission.objects.filter(last_activity_at__lt=cutoff, anonymized_at__isnull=True).update(
        full_name="", email="", payload={}, ip_hash="", admin_notes="", anonymized_at=now
    )
    invitations = EventInvitationRequest.objects.filter(last_activity_at__lt=cutoff, anonymized_at__isnull=True).update(
        full_name="", institution="", function="", motive="", email="", ip_hash="", admin_notes="", anonymized_at=now
    )
    stale = now - timedelta(days=UNCONFIRMED_SUBSCRIPTION_DAYS)
    deleted_pending, _ = NewsletterSubscription.objects.filter(status=SubscriptionStatus.PENDING, consent_at__lt=stale).delete()
    deleted_unsubscribed, _ = NewsletterSubscription.objects.filter(status=SubscriptionStatus.UNSUBSCRIBED, unsubscribed_at__lt=stale).delete()
    from contact.sollicitations import anonymize_expired as anonymize_solicitations

    solicitations = anonymize_solicitations(now)
    return {
        "solicitations": solicitations,
        "messages": messages,
        "submissions": submissions,
        "invitations": invitations,
        "subscriptions": deleted_pending + deleted_unsubscribed,
    }


@shared_task
def retention_purge() -> dict:
    result = anonymize_expired()
    logger.info("Purge de conservation des formulaires", extra={"result": result})
    return result


@shared_task
def dispatch_pack_maturity() -> int:
    from contact.services import dispatch_pending_pack

    return dispatch_pending_pack()


@shared_task
def support_retention_purge() -> dict:
    """Fiches Contributeur santé et Partenaire/Sponsor : 2 ans apres le dernier echange, 10 ans si recevable (à confirmer)."""
    from contact.soutiens_services import anonymize_expired as anonymize_support

    result = anonymize_support()
    logger.info("Purge de conservation des fiches de soutien", extra={"result": result})
    return result
