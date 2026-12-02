"""
Ouverture et fermeture automatiques des conversations : chaque ecriture d'une demande d'encadrement, d'une
candidature ou d'un dossier de suivi resynchronise les paires concernees (messagerie.links). Les modules
d'origine ne sont pas modifies : la messagerie s'abonne a leurs enregistrements.
"""

from django.db import transaction
from django.db.models.signals import post_save
from django.dispatch import receiver

from messagerie.links import safe_sync_pair


def _later(candidate_id, professor_id) -> None:
    # Apres validation de la transaction de l'appelant : le lien est lu dans son etat final.
    transaction.on_commit(lambda: safe_sync_pair(candidate_id, professor_id))


@receiver(post_save, sender="applications.ApplicationEndorsement", dispatch_uid="messagerie_endorsement_saved")
def endorsement_saved(sender, instance, **kwargs):
    if instance.kind != "SUPERVISOR" or not instance.user_id:
        return
    candidate_id = type(instance).objects.filter(pk=instance.pk).values_list("application__user_id", flat=True).first()
    _later(candidate_id, instance.user_id)


@receiver(post_save, sender="applications.Application", dispatch_uid="messagerie_application_saved")
def application_saved(sender, instance, created, **kwargs):
    if created:
        return
    from applications.models import ApplicationEndorsement

    professors = (
        ApplicationEndorsement.objects.filter(application_id=instance.pk, kind="SUPERVISOR", user__isnull=False)
        .values_list("user_id", flat=True)
        .distinct()
    )
    for professor_id in professors:
        _later(instance.user_id, professor_id)


@receiver(post_save, sender="followup.FollowUp", dispatch_uid="messagerie_followup_saved")
def follow_up_saved(sender, instance, **kwargs):
    from messagerie.models import Conversation

    professors = {str(p) for p in Conversation.objects.filter(candidate_id=instance.scholar_id).values_list("professor_id", flat=True)}
    if instance.supervisor_id:
        professors.add(str(instance.supervisor_id))
    if instance.application_id:
        from applications.models import ApplicationEndorsement

        professors |= {
            str(p)
            for p in ApplicationEndorsement.objects.filter(
                application_id=instance.application_id, kind="SUPERVISOR", user__isnull=False
            ).values_list("user_id", flat=True)
        }
    for professor_id in professors:
        _later(instance.scholar_id, professor_id)
