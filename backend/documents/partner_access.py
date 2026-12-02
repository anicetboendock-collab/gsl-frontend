"""
Note GCL-SITE-2026-11-TRA (12 novembre 2026) : le budget previsionnel du Programme, sa repartition et les documents
qui en contiennent les montants sont reserves « aux comptes des donateurs, partenaires et autorites valides par la
Coordination Generale ».

Un compte est valide quand :
- il appartient a l'administration (Coordination Generale) ;
- c'est une autorite (role INSTITUTION : comptes ouverts uniquement par invitation de l'administration) ;
- c'est un donateur ou un partenaire rattache par l'Incubateur a un partenaire financier (adhesion
  `finance.PartnerMember` active, accordee depuis « Accès financiers »). Un compte PARTNER ou INVESTOR cree par
  inscription libre, sans ce rattachement, n'est pas valide.
"""

from core.permissions import AuthContext

VALIDATED_ROLES = ("ADMIN", "INSTITUTION")
NOT_VALIDATED_MESSAGE = (
    "Le budget du Programme et les documents qui en contiennent les montants sont réservés aux donateurs, partenaires et "
    "autorités dont le compte a été validé par la Coordination Générale."
)


def is_validated_partner(auth: AuthContext) -> bool:
    if any(role in VALIDATED_ROLES for role in auth.roles):
        return True
    from finance.models import PartnerMember

    return PartnerMember.objects.filter(user_id=auth.user_id, revoked_at__isnull=True).exists()
