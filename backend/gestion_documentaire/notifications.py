"""
Notifications et alertes du module Documents (note GCL-SITE-2026-11-DOC, chapitres 9, 10 et 11).

- Adoption d'une nouvelle version : notification (plateforme et courriel) aux personnes concernées qui peuvent la lire,
  avec les notes de version. Les usagers (bénéficiaires) ne sont pas notifiés un par un : leurs documents sont annoncés
  par les pages des espaces.
- Révision : alerte aux titulaires de la fonction propriétaire et au Secrétariat Général 30 jours avant la date.
- Accusés de lecture : relance unique après sept jours.
- Sécurité : alerte à F4 et au Référent lors de l'ouverture d'un document strictement confidentiel hors des heures de
  travail, ou de téléchargements massifs.

Types de notification existants réutilisés (aucune migration de `notifications`) : STATUS_CHANGED (adoption, alertes de
sécurité), DEADLINE_REMINDER (révision, accusés de lecture) ; `metadata.module` = « documents ».
"""

import datetime
import logging

from django.conf import settings
from django.utils import timezone

from core.enums import NotificationChannel, NotificationType, UserStatus
from gestion_documentaire import access
from gestion_documentaire.models import FicheDocument, Profil, Statut, VersionDocument

logger = logging.getLogger("documents")

PROFILS_NOTIFIES = {p for p in Profil.values if p not in (Profil.VISITEUR, Profil.USAGER)}
HEURE_DEBUT, HEURE_FIN = 7, 18
SEUIL_TELECHARGEMENTS = 30  # par personne et par heure


def _envoyer(user_id, type_: str, titre: str, corps: str, metadata: dict) -> None:
    from notifications.services import enqueue_notification

    enqueue_notification(user_id=user_id, type=type_, channel=NotificationChannel.EMAIL, title=titre, body=corps, metadata=metadata)


def _lecteur_de(user) -> access.Lecteur:
    return access.Lecteur(user_id=str(user.id), roles=[r.role for r in user.roles.all()], mfa=bool(user.mfa_enabled), nom=user.full_name)


def comptes_internes(roles: tuple[str, ...]):
    from accounts.models import User

    return User.objects.filter(status=UserStatus.ACTIVE, roles__role__in=roles).distinct()


def destinataires_adoption(fiche: FicheDocument, version: VersionDocument) -> list:
    from accounts.models import User

    roles = tuple(r for r, p in access.ROLE_PROFILS.items() if p in PROFILS_NOTIFIES)
    designes = list(fiche.designations.values_list("user_id", flat=True))
    candidats = (
        User.objects.filter(status=UserStatus.ACTIVE).filter(models_q(roles=roles, designes=designes)).prefetch_related("roles").distinct()
    )
    resultat = []
    for user in candidats:
        if access.decide(_lecteur_de(user), fiche, version, cache=access.designations_de(user.id)).autorise:
            resultat.append(user)
    return resultat


def models_q(*, roles, designes):
    from django.db.models import Q

    return Q(roles__role__in=roles) | Q(id__in=designes)


def annoncer_adoption(fiche: FicheDocument, version: VersionDocument, remplacee: VersionDocument | None) -> int:
    titre = f"Nouvelle version adoptée : {fiche.reference} v{version.numero}"
    corps = (
        f"{fiche.titre}\nVersion {version.numero} adoptée le {version.date_adoption:%d/%m/%Y} ({version.deliberation})."
        + (f"\nElle remplace la version {remplacee.numero}." if remplacee else "")
        + (f"\n\nNotes de version :\n{version.notes_de_version}" if version.notes_de_version else "")
        + f"\n\nConsulter : {settings.APP_URL.rstrip('/')}/documents/{fiche.reference}"
    )
    meta = {"module": "documents", "reference": fiche.reference, "version": version.numero}
    destinataires = destinataires_adoption(fiche, version)
    for user in destinataires:
        _envoyer(user.id, NotificationType.STATUS_CHANGED, titre, corps, meta)
    return len(destinataires)


def alerter_securite(titre: str, corps: str, metadata: dict) -> None:
    for user in comptes_internes((access.ROLE_F4, access.ROLE_REFERENT)):
        _envoyer(user.id, NotificationType.STATUS_CHANGED, titre, corps, {"module": "documents", **metadata})


def alerter_si_hors_heures(
    lecteur: access.Lecteur, fiche: FicheDocument, version: VersionDocument, moment: datetime.datetime | None = None
) -> bool:
    moment = timezone.localtime(moment or timezone.now())
    if moment.weekday() < 5 and HEURE_DEBUT <= moment.hour < HEURE_FIN:
        return False
    from gestion_documentaire.services import journal

    journal("alerte.hors-heures", user_id=lecteur.user_id, fiche=fiche, version=version, heure=moment.isoformat())
    alerter_securite(
        "Alerte : document strictement confidentiel ouvert hors des heures de travail",
        f"{fiche.reference} v{version.numero} ouvert le {moment:%d/%m/%Y à %H:%M} par le compte {lecteur.nom or lecteur.user_id}.",
        {"reference": fiche.reference, "alerte": "hors-heures"},
    )
    return True


def alerter_si_telechargements_massifs(lecteur: access.Lecteur) -> bool:
    """Compteur Redis par personne et par heure : au-delà du seuil, une alerte (une seule par heure)."""
    from core.ratelimit import get_redis

    if not lecteur.user_id:
        return False
    redis = get_redis()
    cle = f"gd:telechargements:{lecteur.user_id}:{timezone.now():%Y%m%d%H}"
    total = redis.incr(cle)
    redis.expire(cle, 3700)
    if total != SEUIL_TELECHARGEMENTS + 1:
        return False
    from gestion_documentaire.services import journal

    journal("alerte.telechargements-massifs", user_id=lecteur.user_id, total=total)
    alerter_securite(
        "Alerte : téléchargements massifs de documents",
        f"Plus de {SEUIL_TELECHARGEMENTS} documents non publics téléchargés en une heure par le compte {lecteur.nom or lecteur.user_id}.",
        {"alerte": "telechargements-massifs"},
    )
    return True


# --- Tâches périodiques --------------------------------------------------------------------------------------------------


def alertes_revision(aujourd_hui: datetime.date | None = None) -> int:
    """Alerte unique, 30 jours avant `prochaine_revision`, aux titulaires de la fonction et au Secrétariat Général."""
    aujourd_hui = aujourd_hui or timezone.localdate()
    limite = aujourd_hui + datetime.timedelta(days=30)
    envoyees = 0
    fiches = FicheDocument.objects.filter(prochaine_revision__isnull=False, prochaine_revision__lte=limite, prochaine_revision__gte=aujourd_hui)
    for fiche in fiches.exclude(revision_alerte_le__gte=aujourd_hui - datetime.timedelta(days=30)):
        destinataires = {u.id for u in fiche.titulaires.filter(status=UserStatus.ACTIVE)}
        destinataires |= {u.id for u in comptes_internes((access.ROLE_SECRETARIAT,))}
        for user_id in destinataires:
            _envoyer(
                user_id,
                NotificationType.DEADLINE_REMINDER,
                f"Révision à prévoir : {fiche.reference}",
                f"{fiche.titre} ({fiche.proprietaire}) doit être révisé au plus tard le {fiche.prochaine_revision:%d/%m/%Y}.",
                {"module": "documents", "reference": fiche.reference, "alerte": "revision"},
            )
            envoyees += 1
        fiche.revision_alerte_le = aujourd_hui
        fiche.save(update_fields=["revision_alerte_le"])
    return envoyees


def personnes_attendues(fiche: FicheDocument, version: VersionDocument) -> list:
    """Comptes des profils de `lecture_profils` qui peuvent lire la version et n'ont pas encore accusé lecture."""
    from accounts.models import User

    roles = tuple(r for r, p in access.ROLE_PROFILS.items() if p in set(fiche.lecture_profils or []))
    deja = set(version.accuses.values_list("user_id", flat=True))
    resultat = []
    for user in User.objects.filter(status=UserStatus.ACTIVE, roles__role__in=roles).prefetch_related("roles").distinct():
        if user.id in deja:
            continue
        if access.decide(_lecteur_de(user), fiche, version, cache=access.designations_de(user.id)).autorise:
            resultat.append(user)
    return resultat


def relances_lecture(maintenant: datetime.datetime | None = None) -> int:
    """Relance unique, sept jours après l'adoption (ou la création du compte), des accusés de lecture attendus."""
    from gestion_documentaire.models import RelanceLecture

    maintenant = maintenant or timezone.now()
    delai = datetime.timedelta(days=7)
    envoyees = 0
    for version in VersionDocument.objects.filter(statut=Statut.ADOPTE, fiche__lecture_obligatoire=True).select_related("fiche"):
        depuis = version.statut_modifie_le or version.depose_le
        deja = set(RelanceLecture.objects.filter(version=version).values_list("user_id", flat=True))
        for user in personnes_attendues(version.fiche, version):
            if user.id in deja or maintenant - max(depuis, user.created_at) < delai:
                continue
            RelanceLecture.objects.create(version=version, user=user)
            _envoyer(
                user.id,
                NotificationType.DEADLINE_REMINDER,
                f"Accusé de lecture attendu : {version.fiche.reference}",
                f"Merci de lire et d'accepter « {version.fiche.titre} » (version {version.numero}) : "
                f"{settings.APP_URL.rstrip('/')}/documents/{version.fiche.reference}",
                {"module": "documents", "reference": version.fiche.reference, "alerte": "accuse-lecture"},
            )
            envoyees += 1
    return envoyees
