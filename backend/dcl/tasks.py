"""
Taches periodiques du module (specification §10), idempotentes : un passage manque est rattrape au suivant.

- demande de validation sans reponse a J+3 : relance SMS ; a J+5 : ESCALADE, signalee au pasteur et au
  referent GCL. Une demande n'est JAMAIS validee automatiquement ;
- PV non co-signe a H+48 : alerte au referent GCL et au pasteur ;
- J-7 avant un rendez-vous : SMS a la communaute hote (mensuel) ou a toutes les communautes (levee de fonds) ;
  jamais pendant les heures du sabbat pour une communaute adventiste ;
- J+7 apres une levee de fonds : montant publie (porteurs) ; projets sous le montant cible -> PARTIELLEMENT_FINANCE ;
- jalon a echeance dans 15 jours : porteur et mentor.
"""

import datetime

from celery import shared_task
from django.db import transaction

from dcl import calendar, notify, params
from dcl.enums import RoleEglise, StatutDemande, StatutEglise, StatutProjet, Tradition, TypeDimanche
from dcl.models import DemandeAdhesion, Dimanche, Eglise, Jalon, Projet, PvComptage
from dcl.services.common import D, change_status, now


def watch_requests() -> int:
    stamp, count = now(), 0
    relance = datetime.timedelta(days=params.get("relance_recommandation_jours"))
    for d in DemandeAdhesion.objects.filter(
        statut=StatutDemande.EN_ATTENTE, relance_le__isnull=True, soumise_le__lte=stamp - relance
    ).select_related("eglise"):
        notify.notify(
            notify.church_users(d.eglise_id, RoleEglise.AMBASSADEUR, RoleEglise.PASTEUR),
            "DEMANDE_RELANCE",
            "Demande de validation en attente",
            (
                f"Une demande de validation attend votre réponse depuis {relance.days} jours "
                f"(échéance : {d.echeance_le.astimezone(calendar.KINSHASA):%d/%m/%Y})."
            ),
            (notify.IN_APP, notify.SMS),
            reminder=True,
        )
        DemandeAdhesion.objects.filter(id=d.id).update(relance_le=stamp)
        count += 1
    for d in DemandeAdhesion.objects.filter(statut=StatutDemande.EN_ATTENTE, echeance_le__lte=stamp).select_related("eglise"):
        DemandeAdhesion.objects.filter(id=d.id, statut=StatutDemande.EN_ATTENTE).update(statut=StatutDemande.ESCALADE, escalade_le=stamp)
        notify.notify(
            notify.church_users(d.eglise_id, RoleEglise.PASTEUR) + notify.gcl_officers(),
            "DEMANDE_HORS_DELAI",
            "Demande de validation hors délai",
            f"{d.eglise.nom} : une demande de validation de la qualité de membre est sans "
            f"réponse après {params.get('delai_recommandation_jours')} jours. "
            "Elle n'est jamais validée automatiquement.",
            (notify.IN_APP, notify.EMAIL),
            reminder=True,
        )
        count += 1
    return count


def watch_pv() -> int:
    limit = now() - datetime.timedelta(hours=params.get("delai_signature_pv_heures"))
    count = 0
    for pv in PvComptage.objects.filter(verrouille_le__isnull=True, alerte_le__isnull=True, saisi_le__lte=limit).select_related("eglise"):
        notify.notify(
            notify.gcl_officers() + notify.church_users(pv.eglise_id, RoleEglise.PASTEUR),
            "PV_NON_SIGNE",
            "PV de comptage non co-signé",
            (
                f"{pv.eglise.nom} : le PV de comptage du {pv.dimanche.date:%d/%m/%Y} n'est pas "
                f"co-signé après {params.get('delai_signature_pv_heures')} heures."
            ),
            (notify.IN_APP, notify.EMAIL),
            reminder=True,
        )
        PvComptage.objects.filter(id=pv.id).update(alerte_le=now())
        count += 1
    return count


def watch_meetings() -> int:
    today, count = calendar.today(), 0
    for t in Tradition.values:
        from dcl.services.collecte import ensure_levees

        ensure_levees(t, today.year)
    for d in Dimanche.objects.filter(j7_notifie_le__isnull=True, date__gte=today, date__lte=today + datetime.timedelta(days=7)):
        if d.tradition == Tradition.ADVENTISTE_SABBAT and calendar.pendant_sabbat():
            continue  # rattrape au prochain passage, apres le sabbat
        churches = (
            [d.eglise_hote_id]
            if d.type == TypeDimanche.MENSUEL
            else list(Eglise.objects.filter(tradition=d.tradition, statut=StatutEglise.ACTIVE).values_list("id", flat=True))
        )
        users = [u for cid in churches if cid for u in notify.church_users(cid, RoleEglise.PASTEUR, RoleEglise.AMBASSADEUR, RoleEglise.REFERENT)]
        kind = "rendez-vous mensuel" if d.type == TypeDimanche.MENSUEL else "levée de fonds"
        notify.notify(users, "J_MOINS_7", "Rendez-vous dans 7 jours", f"Votre {kind} a lieu le {d.date:%d/%m/%Y}.", (notify.SMS,), reminder=True)
        Dimanche.objects.filter(id=d.id).update(j7_notifie_le=now())
        count += 1
    return count


def watch_publication() -> int:
    from dcl.services.collecte import amounts

    today, count = calendar.today(), 0
    delay = datetime.timedelta(days=params.get("delai_publication_jours"))
    for d in Dimanche.objects.filter(type=TypeDimanche.LEVEE_FONDS, publication_notifiee_le__isnull=True, date__lte=today - delay):
        for projet in Projet.objects.filter(lignes_pv__pv__dimanche=d).distinct():
            notify.notify(
                [projet.porteur_id],
                "MONTANT_PUBLIE",
                "Montant réuni publié",
                f"Le montant réuni pour « {projet.titre} » est publié sur sa page de transparence.",
                (notify.IN_APP, notify.EMAIL),
            )
            with transaction.atomic():
                if (
                    projet.statut == StatutProjet.EN_COLLECTE
                    and projet.montant_cible_usd
                    and D(amounts(projet, published_only=False)["equivalent_usd"]) < projet.montant_cible_usd
                ):
                    change_status(projet, StatutProjet.PARTIELLEMENT_FINANCE, None, "Montant cible non atteint à la levée de fonds.")
        Dimanche.objects.filter(id=d.id).update(publication_notifiee_le=now())
        count += 1
    return count


def watch_milestones() -> int:
    today, count = calendar.today(), 0
    for jalon in Jalon.objects.filter(
        atteste_le__isnull=True, rappel_le__isnull=True, echeance__isnull=False, echeance__lte=today + datetime.timedelta(days=15)
    ).select_related("projet"):
        notify.notify(
            [jalon.projet.porteur_id, jalon.projet.mentor_id],
            "JALON_ECHEANCE",
            "Jalon à échéance",
            f"Le jalon {jalon.code} du projet « {jalon.projet.titre} » arrive à échéance le {jalon.echeance:%d/%m/%Y}.",
            (notify.IN_APP, notify.EMAIL, notify.SMS),
            reminder=True,
        )
        Jalon.objects.filter(id=jalon.id).update(rappel_le=now())
        count += 1
    return count


@shared_task
def daily_watch() -> dict:
    return {
        "demandes": watch_requests(),
        "pv": watch_pv(),
        "rendez_vous": watch_meetings(),
        "publication": watch_publication(),
        "jalons": watch_milestones(),
    }
