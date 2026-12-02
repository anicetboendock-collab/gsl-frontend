"""
Verrou publie sans le nom de l'entreprise (dossier des contenus v1.8 : B7 p. 43 et sa note,
charte de confidentialite §2 et §3).

L'entreprise reste identifiee aupres du Programme (elle est proprietaire du verrou), mais
son identite n'est montree qu'a l'administration (et aux referents habilites sur le guichet),
au proprietaire, et aux personnes qui en ont besoin pour traiter le verrou apres un
engagement de confidentialite (`problems.identity`). Partout ailleurs (catalogue, guichets,
candidatures, encadrement, notifications, espaces chercheur / detenteur / laboratoire),
l'entreprise apparait comme « Entreprise confidentielle », sans identifiant, RCCM ni nom.

Toute sortie destinee a ces publics passe par les fonctions de ce module.
"""
from core.permissions import AuthContext, can_access_guichet
from core.serialization import model_dict

CONFIDENTIAL_COMPANY_NAME = "Entreprise confidentielle"

# Champs d'un document joint qui designent son deposant (identifiant du compte, chemin de stockage).
_DOCUMENT_IDENTITY_FIELDS = ("owner_id", "storage_key")


def sees_identity(problem, auth: AuthContext | None) -> bool:
    """Vrai si l'appelant peut voir le nom de l'entreprise : verrou non anonyme, proprietaire ou revue du guichet."""
    if not problem.is_anonymous:
        return True
    if auth is None:
        return False
    if str(problem.company.user_id) == str(auth.user_id):
        return True
    return can_access_guichet(auth, str(problem.guichet_id), "problem:review-all", "problem:review-scoped")


def company_name(problem, *, reveal: bool = False) -> str:
    """Nom a afficher : le vrai nom si le verrou n'est pas anonyme ou si `reveal`."""
    if problem.is_anonymous and not reveal:
        return CONFIDENTIAL_COMPANY_NAME
    return problem.company.name


def company_summary(problem, *, reveal: bool = False) -> dict:
    """`{"name": ...}` : forme historique de l'entreprise dans les listes et resumes."""
    return {"name": company_name(problem, reveal=reveal)}


def problem_dict(problem, *, reveal: bool = False) -> dict:
    """`model_dict` d'un verrou, sans `company_id` lorsque l'identite est masquee."""
    data = model_dict(problem)
    if problem.is_anonymous and not reveal:
        data.pop("company_id", None)
        # La nature de l'organisation (institution publique) restreint son identite : masquee elle aussi.
        data.pop("is_public_institution", None)
    return data


def document_dict(document, *, hide_owner: bool) -> dict:
    """Piece jointe d'un verrou ; masque son deposant (l'entreprise) quand l'identite est masquee."""
    return model_dict(document, exclude=_DOCUMENT_IDENTITY_FIELDS if hide_owner else ())


def problem_summary(problem, *, reveal: bool = False) -> dict:
    """Resume d'un verrou (candidatures, encadrement, technologies) : identifiant, titre, entreprise affichable."""
    return {
        "id": str(problem.id),
        "title": problem.title,
        "is_anonymous": problem.is_anonymous,
        "company": company_summary(problem, reveal=reveal),
    }
