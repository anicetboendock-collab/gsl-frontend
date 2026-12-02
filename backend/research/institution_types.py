"""
Institutions — autorites et acheteurs publics (dossier v7.5, p. 157-158, 164-166).

- Le type est choisi a l'invitation (`PlatformInvitation.institution_type`) et valide par l'Incubateur.
- Autorites (ministeres, regulateurs, organismes de controle) : indicateurs agreges, rapports, verification ;
  aucun acces aux classeurs ISF et IIAC.
- Acheteurs publics (entreprises et etablissements publics) : une fois le type valide, role PUBLIC_BUYER
  (calculateur TCO donneur d'ordre ; classeurs ISF et IIAC, IIT, pour leurs propres achats).
"""

from django.db import transaction
from django.utils import timezone

from accounts.models import UserRoleAssignment
from core.audit import write_audit_log
from core.errors import NotFoundError
from core.serialization import to_json_value
from research.models import InstitutionClassification, InstitutionType, PlatformInvitation

BUYER_ROLE = "PUBLIC_BUYER"
TOOLS = {
    InstitutionType.AUTORITE: [
        "Indicateurs agrégés (SIM) par guichet et par province (26 provinces)",
        "Rapports du Baromètre citoyen (IAC) de leur ressort",
        "Vérification des Attestations et des Labels",
    ],
    InstitutionType.ACHETEUR_PUBLIC: [
        "Indicateurs nationaux",
        "Calculateur TCO donneur d'ordre",
        "Classeur ISF",
        "Matrice IIAC",
        "Indice d'intégrité (IIT)",
    ],
}
AUTHORITY_NOTICE = (
    "Les autorités n'ont pas accès aux classeurs ISF et IIAC, outils privés et indicatifs qui ne doivent pas être confondus "
    "avec des instruments officiels de contrôle ; seuls les acheteurs publics les utilisent, pour leurs propres achats. "
    "Dossiers individuels sur demande écrite et motivée."
)


def classify_from_invitation(invitation: PlatformInvitation, user) -> InstitutionClassification:
    wanted = invitation.institution_type or InstitutionType.AUTORITE
    classification, created = InstitutionClassification.objects.get_or_create(user=user, defaults={"institution_type": wanted})
    if not created and classification.institution_type != wanted and not classification.validated_at:
        classification.institution_type = wanted
        classification.save(update_fields=["institution_type", "updated_at"])
    return classification


def classification_dict(user_id) -> dict:
    c = InstitutionClassification.objects.filter(user_id=user_id).first()
    return {
        "institution_type": c.institution_type if c else None,
        "institution_type_validated_at": to_json_value(c.validated_at) if c else None,
    }


def my_classification(user_id) -> dict:
    c = InstitutionClassification.objects.filter(user_id=user_id).first()
    kind = c.institution_type if c else InstitutionType.AUTORITE
    validated = bool(c and c.validated_at)
    buyer = validated and kind == InstitutionType.ACHETEUR_PUBLIC
    return {
        **classification_dict(user_id),
        "label": InstitutionType(kind).label,
        "validated": validated,
        "buyer_tools": buyer,
        "tools": TOOLS[InstitutionType.ACHETEUR_PUBLIC if buyer else InstitutionType.AUTORITE],
        "notice": AUTHORITY_NOTICE,
    }


@transaction.atomic
def validate_type(admin_id, user_id, institution_type: str) -> dict:
    if not UserRoleAssignment.objects.filter(user_id=user_id, role="INSTITUTION").exists():
        raise NotFoundError("Compte « Institutions » introuvable.")
    c, _ = InstitutionClassification.objects.select_for_update().get_or_create(user_id=user_id, defaults={"institution_type": institution_type})
    before = {"type": c.institution_type, "validated": bool(c.validated_at)}
    c.institution_type = institution_type
    c.validated_by_id = admin_id
    c.validated_at = timezone.now()
    c.save()
    if institution_type == InstitutionType.ACHETEUR_PUBLIC:
        UserRoleAssignment.objects.get_or_create(user_id=user_id, role=BUYER_ROLE, guichet=None)
    else:
        UserRoleAssignment.objects.filter(user_id=user_id, role=BUYER_ROLE).delete()
    write_audit_log(
        user_id=admin_id,
        action="institution.type_validated",
        resource_type="InstitutionClassification",
        resource_id=c.id,
        before=before,
        after={"type": institution_type, "userId": str(user_id)},
    )
    return my_classification(user_id)
