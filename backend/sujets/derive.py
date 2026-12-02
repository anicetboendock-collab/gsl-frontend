"""
Cles de routage derivees d'un sujet (GCL-SPEC-DASH-2026-01 §3 : « aucun de ces attributs ne doit être saisi deux
fois »). Une seule fonction, `apply`, les recalcule a partir des donnees du sujet et des tables de correspondance :

- guichet de suivi : `GCL-<code>` du fichier ; sujets TRANSVERSAL : filiere de rattachement -> `FiliereGuichet` ;
  une correction de l'administrateur (`guichet_source = ADMIN`) n'est jamais ecrasee ;
- hors ligne : guichet sensible (GCL-DSEC, decision Q4) ;
- domaines de recherche : `FILIERE_DOMAINS[filiere]` + domaines reconnus dans les disciplines ; a defaut, domaines du
  guichet ; `domaines_override` l'emporte ;
- competences / services MPME : domaines du sujet + domaines du guichet ; `competences_override` l'emporte ;
- validation institutionnelle requise : regles actives de `RegleInstitutionnelle` (filiere ou guichet), sauf
  correction de l'administrateur (`institution_source = ADMIN`).
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from core.text import normalize_text
from matching import domains as dom
from sujets import referentiels as ref
from sujets.models import FiliereGuichet, RegleInstitutionnelle, SourceDerivee, Sujet


@dataclass
class Tables:
    guichets: dict = field(default_factory=dict)  # code complet (GCL-MVCS) -> Guichet
    filiere_guichet: dict[str, str] = field(default_factory=dict)  # filiere -> code complet du guichet
    regles: list[tuple[str, str, str]] = field(default_factory=list)  # (portee, valeur, libelle) actives


def load_tables() -> Tables:
    from guichets.models import Guichet

    return Tables(
        guichets={g.code: g for g in Guichet.objects.all()},
        filiere_guichet={row.filiere: row.guichet.code for row in FiliereGuichet.objects.select_related("guichet")},
        regles=list(RegleInstitutionnelle.objects.filter(active=True).values_list("portee", "valeur", "institution_label")),
    )


def full_guichet_code(code: str | None) -> str | None:
    if not code or code == ref.TRANSVERSAL:
        return None
    return code if code.startswith(ref.GUICHET_PREFIX) else f"{ref.GUICHET_PREFIX}{code}"


def filiere_rattachement(titre: str | None) -> str:
    """Filiere deduite du titre d'un sujet TRANSVERSAL (premier groupe reconnu), sinon la cle TRANSVERSAL."""
    text = normalize_text(titre)
    for filiere, words in ref.FILIERE_TRANSVERSAL_MOTS:
        if re.search(r"(?<![A-Z0-9])(?:" + "|".join(re.escape(w) for w in words) + ")", text):
            return filiere
    return ref.TRANSVERSAL


def guichet_for(sujet: Sujet, tables: Tables):
    """Guichet de suivi calcule (sans tenir compte d'une correction de l'administrateur) et sa source."""
    code = full_guichet_code(sujet.guichet_code)
    if code:
        return tables.guichets.get(code), SourceDerivee.DONNEES
    target = tables.filiere_guichet.get(sujet.filiere_rattachement or ref.TRANSVERSAL) or tables.filiere_guichet.get(ref.TRANSVERSAL)
    return tables.guichets.get(target) if target else None, SourceDerivee.TABLE


def domaines_for(filiere: str | None, disciplines: list[str], guichet_code: str | None) -> list[str]:
    found = dom.for_filiere(filiere) + dom.infer(", ".join(disciplines))
    if not found:
        found = dom.for_guichet(guichet_code)
    return [code for code in dom.CODES if code in set(found)]


def competences_for(domaines: list[str], guichet_code: str | None) -> list[str]:
    found = set(domaines) | set(dom.for_guichet(guichet_code))
    return [code for code in dom.CODES if code in found]


def institution_for(filiere: str | None, guichet_code: str | None, tables: Tables) -> tuple[bool, str]:
    labels = [
        label
        for portee, valeur, label in tables.regles
        if (portee == "FILIERE" and valeur == filiere) or (portee == "GUICHET" and valeur == guichet_code)
    ]
    return bool(labels), next((label for label in labels if label), "")


def apply(sujet: Sujet, tables: Tables) -> set[str]:
    """Recalcule les cles derivees de `sujet` (sans l'enregistrer) ; renvoie les noms des champs modifies."""
    before = {name: getattr(sujet, name) for name in DERIVED_FIELDS}
    if sujet.guichet_code == ref.TRANSVERSAL:
        sujet.filiere_rattachement = filiere_rattachement(_titre(sujet))
    else:
        sujet.filiere_rattachement = None
    if sujet.guichet_source != SourceDerivee.ADMIN:
        guichet, source = guichet_for(sujet, tables)
        sujet.guichet_id, sujet.guichet_source = (guichet.id if guichet else None), source
    guichet = next((g for g in tables.guichets.values() if g.id == sujet.guichet_id), None)
    guichet_code = guichet.code if guichet else None
    sujet.hors_ligne = bool(guichet and guichet.is_sensitive)
    filiere = sujet.filiere_effective if sujet.filiere_effective != ref.TRANSVERSAL else None
    derived = domaines_for(filiere, sujet.disciplines or [], guichet_code)
    sujet.domaines = list(sujet.domaines_override) if sujet.domaines_override else derived
    sujet.competences = list(sujet.competences_override) if sujet.competences_override else competences_for(sujet.domaines, guichet_code)
    if sujet.institution_source != SourceDerivee.ADMIN:
        sujet.institution_requise, sujet.institution_label = institution_for(filiere, guichet_code, tables)
        sujet.institution_source = SourceDerivee.TABLE
    return {name for name in DERIVED_FIELDS if getattr(sujet, name) != before[name]}


def _titre(sujet: Sujet) -> str:
    titre = getattr(sujet, "_titre_import", None)
    if titre is not None:
        return titre
    return sujet.version_courante.titre if sujet.version_courante_id else ""


DERIVED_FIELDS = (
    "filiere_rattachement",
    "guichet_id",
    "guichet_source",
    "hors_ligne",
    "domaines",
    "competences",
    "institution_requise",
    "institution_label",
    "institution_source",
)
