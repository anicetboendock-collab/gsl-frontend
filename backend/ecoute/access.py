"""
Cloisonnement du dispositif d'ecoute et des organes du RUP (dossier v7.5, p. 162 et 212-213).

- `assert_compartment_compatible` : l'equipe d'ecoute et les cellules du RUP (Ethique et Equite,
  anticorruption) sont des comptes nominatifs distincts. Aucun de ces roles ne se cumule avec un autre
  role (administrateur compris) : un administrateur ne peut donc jamais s'attribuer l'acces au contenu.
  Seules les deux cellules du RUP peuvent etre tenues par une meme personne.
- `seal` / `unseal` : chiffrement AES-256-GCM (core.crypto) de tout contenu (JSON).
- `lookup` : empreinte HMAC non reversible d'un identifiant de compte, propre a un usage (`scope`).
"""

import json

from django.conf import settings

from core.crypto import decrypt_text, encrypt_text, hmac_sha256_hex
from core.errors import ConflictError

LISTENING_ROLE = "LISTENING_TEAM"
RUP_CELL_ROLES = ("ETHICS_CELL", "ANTICORRUPTION_CELL")
COMPARTMENT_ROLES = (LISTENING_ROLE, *RUP_CELL_ROLES)
COMPARTMENT_MESSAGE = (
    "Les comptes de l'équipe d'écoute et des cellules Éthique et anticorruption sont nominatifs et cloisonnés : "
    "ils ne peuvent cumuler aucun autre rôle (administrateur compris)."
)


def _allowed_together(a: str, b: str) -> bool:
    return a in RUP_CELL_ROLES and b in RUP_CELL_ROLES


def assert_compartment_compatible(user_id, role: str) -> None:
    from accounts.models import UserRoleAssignment

    held = set(UserRoleAssignment.objects.filter(user_id=user_id).values_list("role", flat=True)) - {role}
    if not held:
        return
    if role in COMPARTMENT_ROLES and any(not _allowed_together(role, h) for h in held):
        raise ConflictError(COMPARTMENT_MESSAGE)
    if role not in COMPARTMENT_ROLES and held & set(COMPARTMENT_ROLES):
        raise ConflictError(COMPARTMENT_MESSAGE)


ROLE_LABELS = {
    LISTENING_ROLE: "équipe d'écoute et de soutien",
    "ETHICS_CELL": "Cellule Éthique et Équité",
    "ANTICORRUPTION_CELL": "Cellule anticorruption",
}


def notify_compartment_assignment(user, role: str, actor_id) -> None:
    """Toute attribution d'un role cloisonne est signalee aux membres deja en place de ce role (in-app et e-mail).

    Un administrateur ne peut pas se donner ce role, mais il pourrait creer un autre compte et le lui attribuer :
    l'alerte permet a l'equipe de le voir et de le contester. Aucun contenu n'est transmis, seulement qui a recu
    le role et qui l'a attribue.
    """
    if role not in COMPARTMENT_ROLES:
        return
    from accounts.models import User, UserRoleAssignment
    from core.enums import NotificationChannel, NotificationType
    from notifications.services import enqueue_notification

    actor = User.objects.filter(id=actor_id).first()
    actor_name = actor.full_name if actor else "un administrateur"
    label = ROLE_LABELS.get(role, role)
    title = f"Nouveau membre : {label}"
    body = (
        f"{user.full_name} ({user.email}) a reçu le rôle « {label} », attribué par {actor_name}. "
        "Si cette attribution ne correspond pas à une décision connue de l'équipe, signalez-le sans délai "
        "à la direction de l'Incubateur."
    )
    holders = UserRoleAssignment.objects.filter(role=role).exclude(user_id=user.id).values_list("user_id", flat=True).distinct()
    for holder_id in holders:
        for channel in (NotificationChannel.IN_APP, NotificationChannel.EMAIL):
            enqueue_notification(user_id=holder_id, type=NotificationType.STATUS_CHANGED, channel=channel, title=title, body=body)


def seal(value) -> str:
    if value in (None, "", {}):
        return ""
    return encrypt_text(json.dumps(value, ensure_ascii=False))


def unseal(cipher: str, default=None):
    if not cipher:
        return default
    return json.loads(decrypt_text(cipher))


def lookup(scope: str, user_id) -> str:
    return hmac_sha256_hex(settings.AUDIT_LOG_SIGNING_KEY, f"{scope}:{user_id}")
