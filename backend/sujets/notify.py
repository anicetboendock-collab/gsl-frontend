"""
Notifications du circuit de validation (GCL-SPEC-VAL-2026-01 §8, notifications de base du Lot 1) et relance d'une
validation en attente (texte de doc 2 §9.4, a l'identique, tiret long remplace par deux-points : decision Q15).

Chaque notification passe par `notifications.services.enqueue_notification` avec le canal EMAIL : elle est enregistree
dans le tableau de bord (cloche) PUIS envoyee par courriel, apres validation de la transaction. Types utilises (Lot 0) :
SUJET_VALIDATION_RECUE, SUJET_VALIDATION_VERIFIEE, SUJET_VERSION_A_CONFIRMER, SUJET_PROPOSITION, SUJET_INVITATION.
Rien n'est envoye a la publication d'un sujet (decision Q11).

`accepter_confirmations_tacites` : tache Celery (beat, toutes les heures) de l'acceptation tacite a sept jours.
"""

from __future__ import annotations

from celery import shared_task
from django.conf import settings
from django.db import transaction

from core.audit import write_audit_log
from core.enums import NotificationChannel, NotificationType
from core.errors import ValidationError
from notifications.services import enqueue_external_email, enqueue_notification
from sujets import history
from sujets.models import Evenement, RelanceValidation, Sujet
from sujets.routing import responsable_for

# GCL-SPEC-VAL-2026-01 §9.4 (objet : tiret long remplace par deux-points, decision Q15 « aucun tiret long »).
RELANCE_OBJET = "{organisation}, ces sujets correspondent à vos achats : votre avis en dix minutes"
RELANCE_CORPS = (
    "Madame, Monsieur,\n"
    "L'Incubateur Génération Contenu Local finance des étudiants-chercheurs, des MPME et des start-up congolaises pour "
    "qu'ils développent des produits et des services aujourd'hui importés. Les sujets ci-dessous correspondent à votre "
    "secteur. Chacun est financé et ouvert dès qu'une entreprise ou une institution confirme le besoin.\n"
    "{sujets}\n"
    "Votre avis, en ligne, nous permettra de corriger les spécifications et d'orienter les travaux vers des solutions "
    "que vous pourrez acheter. Vos réponses restent confidentielles.\n"
    "Valider en ligne : {lien_valider}\n"
    "L'équipe de l'Incubateur Génération Contenu Local"
)


def _url(path: str) -> str:
    return f"{settings.APP_URL.rstrip('/')}{path}"


def _send(user_id, type_: str, title: str, body: str, metadata: dict | None = None) -> None:
    enqueue_notification(user_id=user_id, type=type_, channel=NotificationChannel.EMAIL, title=title, body=body, metadata=metadata)


def _responsable(sujet: Sujet, type_: str, title: str, body: str, metadata: dict) -> None:
    responsable = responsable_for(sujet)
    if responsable:
        _send(responsable.id, type_, title, body, metadata)


def validation_recue(validation, accuse: str) -> None:
    sujet = validation.sujet
    meta = {"sujet": sujet.code, "validation": validation.numero}
    _send(validation.user_id, NotificationType.SUJET_VALIDATION_RECUE, f"Validation n° {validation.numero} reçue", accuse, meta)
    _responsable(
        sujet,
        NotificationType.SUJET_VALIDATION_RECUE,
        f"Validation à vérifier : {sujet.code}",
        f"La validation n° {validation.numero} du sujet {sujet.code} est arrivée dans la file de vérification "
        "(délai cible : cinq jours ouvrés).",
        meta,
    )


def validation_verifiee(validation, decision) -> None:
    from sujets.models import DecisionVerification

    sujet = validation.sujet
    if decision.decision == DecisionVerification.CONFIRMEE:
        title = f"Validation n° {validation.numero} vérifiée"
        body = f"Votre validation n° {validation.numero} du sujet {sujet.code} a été vérifiée et confirmée par l'Incubateur."
    elif decision.decision == DecisionVerification.PRECISION_DEMANDEE:
        title = f"Validation n° {validation.numero} : précision demandée"
        body = (
            f"L'Incubateur vous demande une précision sur votre validation n° {validation.numero} du sujet {sujet.code} : "
            f"{decision.motif}\nVous pouvez compléter ou renvoyer votre validation depuis la rubrique « Mes validations et mes sujets »."
        )
    else:
        title = f"Validation n° {validation.numero} non retenue"
        body = f"Votre validation n° {validation.numero} du sujet {sujet.code} n'a pas été retenue. Motif : {decision.motif}"
    _send(validation.user_id, NotificationType.SUJET_VALIDATION_VERIFIEE, title, body, {"sujet": sujet.code, "validation": validation.numero})


def version_a_confirmer(invitation) -> None:
    validation = invitation.validation
    sujet = validation.sujet
    _send(
        validation.user_id,
        NotificationType.SUJET_VERSION_A_CONFIRMER,
        f"Nouvelle version du cahier à confirmer : {sujet.code}",
        f"Le cahier des charges du sujet {sujet.code} a été mis à jour (version {invitation.version.numero}). Merci de "
        "confirmer la nouvelle version en ligne, dans la rubrique « Mes validations et mes sujets ». Sans réponse sous sept "
        "jours, elle sera réputée acceptée.",
        {"sujet": sujet.code, "validation": validation.numero, "version": invitation.version.numero},
    )


def confirmation_recue(invitation, row) -> None:
    sujet = invitation.validation.sujet
    _responsable(
        sujet,
        NotificationType.SUJET_VERSION_A_CONFIRMER,
        f"Réponse à la version {invitation.version.numero} : {sujet.code}",
        f"Le valideur (validation n° {invitation.validation.numero}) a répondu : {row.get_reponse_display().lower()}."
        + (f" Commentaire : {row.commentaire}" if row.commentaire else ""),
        {"sujet": sujet.code, "version": invitation.version.numero},
    )


def proposition(sujet: Sujet, auteur_id, title: str, body: str) -> None:
    meta = {"sujet": sujet.code}
    _send(auteur_id, NotificationType.SUJET_PROPOSITION, title, body, meta)
    _responsable(sujet, NotificationType.SUJET_PROPOSITION, f"{title} ({sujet.code})", body, meta)


def invitation_sujet(user_id, sujet: Sujet, title: str, body: str) -> None:
    _send(user_id, NotificationType.SUJET_INVITATION, title, body, {"sujet": sujet.code})


# --- Relance d'une validation en attente (doc 1 §4.9 ; texte de doc 2 §9.4) ----------------------------------------


def relance_texte(organisation: str, sujets: list[Sujet]) -> tuple[str, str]:
    lignes = "\n".join(f"- {s.code} : {s.version_courante.titre if s.version_courante_id else ''} ({_url(f'/sujets/{s.code}')})" for s in sujets)
    return (
        RELANCE_OBJET.format(organisation=organisation or "Madame, Monsieur"),
        RELANCE_CORPS.format(sujets=lignes, lien_valider=_url("/connexion?next=/entreprise/sujets")),
    )


def relance_candidats(sujet: Sujet) -> list[dict]:
    """Valideurs en attente : brouillon non envoye, precision demandee, nouvelle version a confirmer."""
    from sujets import validation as val
    from sujets.models import ValidationBrouillon, VersionAConfirmer

    found: dict[str, dict] = {}

    def add(user, motif: str) -> None:
        entry = found.setdefault(str(user.id), {"user_id": str(user.id), "full_name": user.full_name, "email": user.email, "motifs": []})
        if motif not in entry["motifs"]:
            entry["motifs"].append(motif)

    for b in ValidationBrouillon.objects.filter(sujet=sujet).select_related("user"):
        add(b.user, "Formulaire commencé, non envoyé")
    for v in sujet.validations.select_related("user").prefetch_related("verifications"):
        if val.statut_verification(v) == "PRECISION_DEMANDEE":
            add(v.user, f"Précision demandée (validation n° {v.numero})")
    for inv in VersionAConfirmer.objects.filter(validation__sujet=sujet, reponse__isnull=True).select_related("validation__user", "version"):
        add(inv.validation.user, f"Version {inv.version.numero} à confirmer")
    return list(found.values())


@transaction.atomic
def relancer(code: str, user_ids: list, emails: list[str], acteur_id) -> dict:
    from accounts.models import CompanyProfile, User

    sujet = Sujet.objects.select_related("version_courante").filter(code=code).first()
    if sujet is None:
        from core.errors import NotFoundError

        raise NotFoundError("Sujet introuvable.")
    users = list(User.objects.filter(id__in=user_ids, status="ACTIVE"))
    emails = sorted({e.strip().lower() for e in emails if e and e.strip()})
    if not users and not emails:
        raise ValidationError("Choisissez au moins un destinataire.")
    known = {u.email.lower() for u in users}
    profiles = {p.user_id: p.name for p in CompanyProfile.objects.filter(user__in=users)}
    for user in users:
        title, body = relance_texte(profiles.get(user.id) or user.full_name, [sujet])
        invitation_sujet(user.id, sujet, title, body)
    for email in emails:
        if email in known:
            continue
        title, body = relance_texte("", [sujet])
        enqueue_external_email(email=email, title=title, body=body)
    destinataires = [{"userId": str(u.id)} for u in users] + [{"email": e} for e in emails if e not in known]
    RelanceValidation.objects.create(sujet=sujet, acteur_id=acteur_id, destinataires=destinataires)
    history.record(
        sujet,
        evenement=Evenement.RELANCE,
        acteur_id=acteur_id,
        motif=f"Relance de la validation envoyée à {len(destinataires)} destinataire(s).",
        de_statut=sujet.statut,
        de_phase=sujet.phase,
        details={"destinataires": len(destinataires)},
    )
    write_audit_log(
        action="sujet.validation.relance",
        resource_type="sujet",
        resource_id=sujet.id,
        user_id=acteur_id,
        after={"code": sujet.code, "destinataires": destinataires},
    )
    return {"envoyees": len(destinataires)}


@shared_task
def accepter_confirmations_tacites() -> int:
    from sujets import access
    from sujets.validation import accepter_tacitement

    if not access.enabled():
        return 0
    return accepter_tacitement()
