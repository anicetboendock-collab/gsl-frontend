"""
Espaces connectes concernes par la Partie C du dossier des contenus.

Le dossier v3.1 decrit sept profils (messages de presentation) : les six tableaux de bord de la
v1.8 (messages de bienvenue, « Mes documents », outils) et les profils « Partenaires financiers »
et « Institutions » ; certains sont servis par deux espaces de la plateforme (etudiant et
chercheur ; donneur d'ordre et entreprise). Chaque espace indique :
- les roles qui y donnent acces ;
- le « profil » de pieces et de documents (partage entre espaces jumeaux) ;
- le message de bienvenue a utiliser (vide : le dossier n'en prevoit pas, seul le message de
  presentation s'affiche) ;
- son adresse de base dans le front.

Dossier v7.5 : les profils « Particuliers » (role PARTICULIER) et « Parrains » (role PARRAIN) sont crees
par un autre lot. Leurs textes (presentation, bienvenue, « Mes documents », « Vos outils ») sont deja
prets sous les profils "particulier" et "parrain" : il suffit de declarer ici leur espace, par exemple
`Space("particulier", "Particuliers", ("PARTICULIER",), "particulier", "particulier", "/particulier")` et
`Space("parrain", "Parrains", ("PARRAIN",), "parrain", "parrain", "/parrain")`.
"""

from dataclasses import dataclass

from core.errors import ForbiddenError, NotFoundError
from core.permissions import AuthContext


@dataclass(frozen=True)
class Space:
    code: str
    label: str
    roles: tuple[str, ...]
    profile: str
    welcome: str
    base: str


SPACES: dict[str, Space] = {
    s.code: s
    for s in (
        Space("etudiant", "Étudiants et chercheurs indépendants", ("STUDENT",), "candidat", "candidat", "/etudiant"),
        Space("chercheur", "Étudiants et chercheurs indépendants", ("RESEARCHER",), "candidat", "candidat", "/chercheur"),
        Space("pme", "MPME et start-up", ("SME",), "pme", "pme", "/tableau-de-bord/pme"),
        Space(
            "donneur-ordre",
            "Entreprises donneuses d'ordre",
            ("PRINCIPAL",),
            "donneur-ordre",
            "donneur-ordre",
            "/tableau-de-bord/donneur-ordre",
        ),
        Space("entreprise", "Entreprises donneuses d'ordre", ("COMPANY",), "donneur-ordre", "donneur-ordre", "/entreprise"),
        Space("professeur", "Encadreurs scientifiques", ("PROFESSOR", "EXPERT"), "encadreur", "encadreur", "/professeur"),
        Space(
            "centre-recherche",
            "Laboratoires et centres de recherche",
            ("RESEARCH_CENTER",),
            "laboratoire",
            "laboratoire",
            "/centre-recherche",
        ),
        Space(
            "detenteur",
            "Détenteurs de technologies et de brevets",
            ("TECH_HOLDER",),
            "detenteur",
            "detenteur",
            "/detenteur",
        ),
        # Dossier v3.1 : message de presentation seulement ; l'espace /partenaire est construit par le
        # module de transparence financiere (Partie E), qui y monte le panneau d'accueil.
        Space("partenaire", "Partenaires financiers", ("PARTNER",), "partenaire", "", "/partenaire"),
        # Dossier v3.1 : ministeres, regulateurs, organismes et entreprises publics.
        Space("institution", "Institutions", ("INSTITUTION",), "institution", "", "/institution"),
        # Dossier v7.5 : profils Particuliers et Parrains.
        Space("particulier", "Particuliers", ("PARTICULIER",), "particulier", "particulier", "/particulier"),
        Space("parrain", "Parrains", ("PARRAIN",), "parrain", "parrain", "/parrain"),
    )
}

PROFILES = sorted({s.profile for s in SPACES.values()})


def get_space(code: str) -> Space:
    space = SPACES.get(code)
    if space is None:
        raise NotFoundError("Espace inconnu.")
    return space


def assert_space(auth: AuthContext, code: str) -> Space:
    """L'appelant doit detenir l'un des roles de l'espace (403 sinon)."""
    space = get_space(code)
    if not any(role in auth.roles for role in space.roles):
        raise ForbiddenError("Cet espace n'est pas le votre.")
    return space


def spaces_of(roles) -> list[Space]:
    return [s for s in SPACES.values() if any(r in roles for r in s.roles)]


def profiles_of(roles) -> set[str]:
    return {s.profile for s in spaces_of(roles)}
