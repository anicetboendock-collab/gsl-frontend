"""
Registre des fiches d'enregistrement : une definition par (type de fiche, version).

Une fiche enregistree garde la version de sa definition (`RegistrationFiche.schema_version`) :
une nouvelle version de la fiche du client s'ajoute ici sans modifier les precedentes, et
chaque fiche est relue et validee avec le serializer strict de SA version.
"""

from registration.definitions import donneur_ordres, encadreur, etudiant, laboratoire
from registration.definitions.base import FicheDefinition

_ALL = (etudiant.DEFINITION, encadreur.DEFINITION, laboratoire.DEFINITION, donneur_ordres.DEFINITION)

# Version courante de chaque type (nouvelles fiches).
CURRENT: dict[str, FicheDefinition] = {d.kind: d for d in _ALL}
VERSIONS: dict[tuple[str, str], FicheDefinition] = {(d.kind, d.version): d for d in _ALL}
BY_SLUG: dict[str, FicheDefinition] = {d.slug: d for d in _ALL}
KINDS = tuple(CURRENT)


def definition_for(kind: str, version: str | None = None) -> FicheDefinition:
    if version is None:
        return CURRENT[kind]
    return VERSIONS.get((kind, version)) or CURRENT[kind]


def kinds_for_roles(roles) -> list[str]:
    """Fiches que les roles de l'appelant peuvent remplir, dans l'ordre du registre."""
    return [d.kind for d in _ALL if any(r in d.roles for r in roles)]
