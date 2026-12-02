"""
Notifications du Registre (Partie F §12) : toutes partent de registre@generationcontenulocal.cd
(`OWNERSHIP_REGISTRY_FROM_EMAIL`). Chaque modele se termine par une action claire et par les coordonnees de la
Cellule. Aucun modele ne presente le Registre comme un registre officiel ou un service de l'Etat.

Destinataire avec compte : notification dans l'application (cloche) + courriel du Registre, apres validation de la
transaction. Beneficiaire effectif sans compte : courriel ou SMS seulement.
"""

from django.conf import settings
from django.db import transaction

from core.enums import NotificationChannel, NotificationType
from notifications.services import enqueue_notification

CONTACT = (
    "Cellule de vérification du Registre GCL de la propriété réelle, Incubateur Génération Contenu Local\n"
    "Courriel : registre@generationcontenulocal.cd · Données personnelles : protection.donnees@generationcontenulocal.cd"
)

# code -> (titre, corps, action) ; les {champs} sont remplis par `render`.
TEMPLATES = {
    "DEPOT": (
        "Accusé de dépôt de votre déclaration des bénéficiaires effectifs",
        "Votre déclaration n° {file_number} (version {version}) a été déposée le {date}. La Cellule de vérification va en "
        "contrôler la recevabilité ; le délai indicatif d'instruction est de trente jours ouvrés à compter de la recevabilité.",
        "Suivez l'avancement depuis votre espace, rubrique « Propriété réelle ».",
    ),
    "INCOMPLET": (
        "Votre déclaration est incomplète",
        "La Cellule de vérification a constaté que la déclaration n° {file_number} est incomplète :\n{items}",
        "Complétez votre déclaration dans votre espace (rubrique « Propriété réelle »), puis déposez-la de nouveau.",
    ),
    "DEMANDE": (
        "Demande de pièces ou d'explications",
        "Dans le cadre de l'instruction de la déclaration n° {file_number}, la Cellule vous demande :\n{message}\n"
        "Le délai indicatif d'instruction est suspendu jusqu'à votre réponse.",
        "Répondez avant le {due} depuis votre espace, rubrique « Propriété réelle ».",
    ),
    "ENTRETIEN": (
        "Invitation à un entretien",
        "La Cellule de vérification souhaite s'entretenir avec le ou les bénéficiaires effectifs congolais de {company} "
        "(déclaration n° {file_number}) :\n{message}",
        "Confirmez le rendez-vous en répondant depuis votre espace, rubrique « Propriété réelle », avant le {due}.",
    ),
    "CONSENTEMENT": (
        "Votre consentement est demandé : Registre GCL de la propriété réelle",
        "{company} vous a déclaré(e) comme bénéficiaire effectif dans le Registre GCL de la propriété réelle, outil propre "
        "au Programme Génération Contenu Local. Vérifiez les informations qui vous concernent, puis signez votre "
        "consentement. Ce lien est personnel et utilisable une seule fois ; il expire le {expires}.",
        "Ouvrez ce lien : {link}",
    ),
    "DECISION": (
        "Décision sur votre déclaration des bénéficiaires effectifs",
        "La déclaration n° {file_number} (version {version}) est « {outcome} ».\nMotivation : {motivation}{reserve}",
        "Consultez la décision dans votre espace. Vous pouvez former un recours devant le Comité de recours dans les "
        "quinze jours suivant la présente notification.",
    ),
    "CONSULTATION": (
        "Votre dossier a été consulté par un donneur d'ordres",
        "{organisation} a consulté la déclaration n° {file_number} le {date}.\nMotif : {motive} (marché ou référencement : {market}).",
        "Retrouvez la liste des consultations dans votre espace, rubrique « Propriété réelle ».",
    ),
    "RAPPEL": (
        "Rappel d'échéance : Registre GCL de la propriété réelle",
        "{what} de {company} : échéance le {due}.",
        "{action}",
    ),
    "FAITS": (
        "Notification des faits avant une mesure",
        "Le Responsable du Registre envisage une mesure ({measure}) à l'égard de {company}. Faits reprochés :\n{facts}\n"
        "Vous disposez de quinze jours, jusqu'au {deadline}, pour présenter vos observations (Art. 25 du règlement).",
        "Présentez vos observations depuis votre espace, rubrique « Propriété réelle ».",
    ),
    "MESURE": (
        "Décision du Responsable du Registre",
        "Mesure « {measure} » à l'égard de {company} : {decision}.\nMotivation : {motivation}",
        "Consultez la décision dans votre espace. Un recours est possible devant le Comité de recours dans les quinze jours.",
    ),
    "COMITE": (
        "Décision du Comité de recours",
        "Le Comité de recours a statué sur votre recours (déclaration n° {file_number}) : {outcome}.\nMotivation : {motivation}",
        "Consultez la décision motivée dans votre espace, rubrique « Propriété réelle ».",
    ),
    "INFORMATION_DO": (
        "Information sur une entreprise consultée",
        "Vous avez consulté au cours des douze derniers mois le dossier de {company}. Le Responsable du Registre a prononcé "
        "la mesure suivante : {measure}.",
        "Tenez-en compte dans le marché ou le référencement concerné ; la fiche à jour est consultable depuis votre espace.",
    ),
    "INTERNE": ("{title}", "{body}", "Ouvrez le tableau de bord du Registre pour traiter ce dossier."),
}


class _Safe(dict):
    def __missing__(self, key):
        return ""


def render(code: str, **context) -> tuple[str, str]:
    title, body, action = TEMPLATES[code]
    ctx = _Safe({k: ("" if v is None else v) for k, v in context.items()})
    title, body, action = title.format_map(ctx), body.format_map(ctx), action.format_map(ctx)
    return title, f"{body}\n\n{action}\n\n{CONTACT}"


def to_user(user_id, code: str, *, metadata: dict | None = None, reminder: bool = False, **context) -> None:
    if not user_id:
        return
    title, body = render(code, **context)
    enqueue_notification(
        user_id=user_id,
        type=NotificationType.DEADLINE_REMINDER if reminder else NotificationType.STATUS_CHANGED,
        channel=NotificationChannel.IN_APP,
        title=title,
        body=body,
        metadata={"module": "propriete-reelle", **(metadata or {})},
    )
    from accounts.models import User

    email = User.objects.filter(id=user_id).values_list("email", flat=True).first()
    if email:
        to_address(email, title, body)


def to_address(email: str, title: str, body: str) -> None:
    from ownership_registry import tasks

    payload = {"email": email, "title": title, "body": body}
    transaction.on_commit(lambda: tasks.send_registry_email.delay(payload))


def to_external(*, email: str = "", phone: str = "", code: str, **context) -> None:
    title, body = render(code, **context)
    if email:
        to_address(email, title, body)
    elif phone:
        from ussd.sms import send_sms

        action = TEMPLATES[code][2].format_map(_Safe({k: ("" if v is None else v) for k, v in context.items()}))
        transaction.on_commit(lambda: send_sms(phone, f"Registre GCL : {title}. {action}"))


def from_email() -> str:
    return settings.OWNERSHIP_REGISTRY_FROM_EMAIL
