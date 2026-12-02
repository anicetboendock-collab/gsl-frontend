"""
Referentiel unique des domaines de competence (plan d'integration du 6 novembre 2026, §2.2 point 5).

UNE seule liste, partagee par :
- la fiche FE-GCL-ETUDIANT-2026 (« Domaine de compétence principal » et « Autres domaines de compétence ») ;
- la fiche FE-GCL-ENCADREUR-2026 (« Domaine principal » et « Autres domaines d'expertise ») ;
- la fiche FE-GCL-LABORATOIRE-2026 (« Domaine principal ») ;
- les problematiques et les guichets, dont le domaine est deduit du guichet sectoriel (table `GUICHET_DOMAINS`)
  et, en complement, des mots du verrou (titre, competences recherchees).

Les codes historiques des fiches (INGENIERIE_MINES, INFORMATIQUE, AGRONOMIE, CHIMIE_ENVIRONNEMENT,
GESTION_FINANCE, GENIE_CIVIL) sont conserves a l'identique : les fiches deja remplies restent valides et
lisibles. Les domaines nommes par le client (énergie, environnement, agriculture, technologie) et ceux des
12 guichets sectoriels s'y ajoutent. Les paires proches (`RELATED`) comptent a moitie dans le matching.

Module sans dependance (pas d'import de modele) : la definition des fiches l'importe au chargement.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from functools import cache

from core.text import normalize_text


@dataclass(frozen=True)
class Domain:
    code: str
    label: str
    # Mots (sans accents, majuscules apres normalisation) qui, dans un texte libre, designent ce domaine.
    keywords: tuple[str, ...] = ()


DOMAINS: tuple[Domain, ...] = (
    # --- Domaines nommes par le client (plan d'integration, §2.2 point 5) ---
    Domain(
        "ENERGIE",
        "Énergie",
        (
            "ENERGIE",
            "ENERGETIQUE",
            "SOLAIRE",
            "PHOTOVOLTA",
            "HYDROELECTRI",
            "MINI-RESEAU",
            "MINI-CENTRALE",
            "ELECTRIFICATION",
            "GENIE ELECTRIQUE",
            "BATTERIE",
            "BIOGAZ",
            "RENOUVELABLE",
        ),
    ),  # fmt: skip
    Domain(
        "ENVIRONNEMENT",
        "Environnement",
        (
            "ENVIRONNEMENT",
            "POLLUTION",
            "DECHET",
            "CLIMAT",
            "CARBONE",
            "PHYTOREMEDIATION",
            "ASSAINISSEMENT",
            "RECYCLAGE",
            "BIODEGRADABLE",
            "FORESTERIE",
            "FORET",
            "TRAITEMENT DES EAUX",
            "EAUX USEES",
            "RESILIENCE CLIMATIQUE",
        ),
    ),  # fmt: skip
    Domain(
        "AGRICULTURE",
        "Agriculture et agro-industrie",
        (
            "AGRICULT",
            "AGRO-INDUSTR",
            "AGROALIMENTAIRE",
            "RECOLTE",
            "ELEVAGE",
            "SEMENCE",
            "PESTICIDE",
            "SECHAGE",
            "SECURITE ALIMENTAIRE",
            "SCIENCES DES ALIMENTS",
            "GENIE RURAL",
            "PISCICULTURE",
        ),
    ),  # fmt: skip
    Domain(
        "TECHNOLOGIE",
        "Technologie et numérique",
        (
            "NUMERIQUE",
            "LOGICIEL",
            "DIGITAL",
            "INTELLIGENCE ARTIFICIELLE",
            "BLOCKCHAIN",
            "TELEMEDECINE",
            "APPLICATION MOBILE",
            "MOBILE MONEY",
            "DONNEES SATELLITAIRES",
            "IMPRESSION 3D",
            "ELECTRONIQUE",
            "TRACABILITE",
            "SMS",
        ),
    ),  # fmt: skip
    # --- Codes historiques des fiches FE-GCL-*-2026 (conserves) ---
    Domain(
        "INGENIERIE_MINES",
        "Ingénierie / Mines",
        (
            "MINES",
            "MINIER",
            "MINIERE",
            "MINERAI",
            "METALLURG",
            "FLOTTATION",
            "BROYEUR",
            "GEOLOG",
            "CUIVRE",
            "COBALT",
            "EXTRACTIVE",
            "ELECTROMECANI",
            "GENIE MECANIQUE",
            "MAINTENANCE INDUSTRIELLE",
            "MAINTENANCE PREDICTIVE",
        ),
    ),  # fmt: skip
    Domain("INFORMATIQUE", "Informatique", ("INFORMATIQUE", "PROGRAMMATION", "DEVELOPPEMENT WEB", "RESEAUX INFORMATIQUES")),
    Domain("AGRONOMIE", "Agronomie", ("AGRONOM", "PHYTOTECHNIE", "PEDOLOG", "CULTURES VIVRIERES")),
    Domain(
        "CHIMIE_ENVIRONNEMENT",
        "Chimie / Environnement",
        ("CHIMIE", "CHIMIQUE", "REACTIF", "FLOCULANT", "HYDROMETALLURG", "PROCEDES"),
    ),
    Domain(
        "GESTION_FINANCE",
        "Gestion / Finance",
        (
            "FINANCE",
            "SCIENCES DE GESTION",
            "GESTION D'ENTREPRISE",
            "GESTION FINANCIERE",
            "COMPTAB",
            "BANQUE",
            "BANCAIRE",
            "CREDIT",
            "EPARGNE",
            "PAIEMENT",
            "ASSURANCE",
            "ACTUARIAT",
            "FACTURATION",
            "SCIENCES ECONOMIQUES",
            "ECONOMIE RURALE",
            "MICROFINANCE",
        ),
    ),  # fmt: skip
    Domain("GENIE_CIVIL", "Génie civil", ("GENIE CIVIL", "CONSTRUCTION", "BATIMENT", "MATERIAUX DE CONSTRUCTION", "ROUTE", "OUVRAGE")),
    # --- Domaines des guichets sectoriels (fiche B14) ---
    Domain(
        "SANTE",
        "Santé",
        ("SANTE", "MEDECIN", "MEDICAL", "VACCIN", "EPIDEMI", "DIAGNOSTIC", "PHARMAC", "PSYCHOLOG", "NUTRITION", "HYGIENE", "POTABILITE"),
    ),  # fmt: skip
    Domain(
        "BIOTECHNOLOGIES",
        "Biotechnologies et sciences de laboratoire",
        ("BIOTECH", "BIOLOG", "LABORATOIRE", "MICROBIO", "BIO-INDICATEUR", "MILIEUX DE CULTURE", "KIT DE DIAGNOSTIC"),
    ),
    Domain("TOURISME_HOTELLERIE", "Hôtellerie, gastronomie et tourisme", ("HOTEL", "TOURIS", "GASTRONOM", "CULINAIRE", "RESTAURATION")),
    Domain(
        "DESIGN_ARCHITECTURE",
        "Économie créative, design et architecture",
        ("DESIGN", "ARCHITECT", "EMBALLAGE", "MOBILIER", "ANIMATION", "GRAPHI", "BEAUX-ARTS", "COMMUNICATION VISUELLE"),
    ),
    Domain("SPORT", "Sport et performance physique", ("SPORT", "REEDUCATION", "KINESI", "ATHLET", "ERGONOMIE", "PERFORMANCE PHYSIQUE")),
    Domain(
        "SCIENCES_SOCIALES",
        "Sciences sociales, ESG et engagement communautaire",
        ("SOCIOLOG", "ANTHROPOLOG", "COMMUNAUT", "ESG", "FONCIER", "INCLUSION", "PSYCHOSOCIA", "SCIENCES POLITIQUES", "DROIT"),
    ),
    Domain("DEFENSE_SECURITE", "Défense et sécurité", ("DEFENSE", "TACTIQUE", "MILITAIRE", "FORCES DE SECURITE")),
)

# --- Livrable du 7 novembre 2026 (module Sujets, plan d'integration §3.3) -------------------------------------------
# Ajouts seulement : les codes et l'ordre des domaines existants sont inchanges (fiches deja remplies valides) ; les
# mots-cles ci-dessous completent ceux des domaines existants, les trois domaines nouveaux viennent EN FIN de liste.
# Effet signale : `infer()` reconnait davantage de textes, donc les suggestions du matching (recalculees a chaque
# lecture, jamais stockees) peuvent gagner des domaines ; aucune donnee n'est modifiee.
_SUJETS_KEYWORDS: dict[str, tuple[str, ...]] = {
    # « GESTION » : debut de mot (GESTION, GESTIONNAIRE) ; « gestion d'entreprise » etait deja reconnu.
    "GESTION_FINANCE": ("ECONOMIE", "GESTION", "STATISTIQUE"),
    "SCIENCES_SOCIALES": ("GEOGRAPHIE", "COMMUNICATION", "LETTRES", "SCIENCES SOCIALES"),
    "GENIE_CIVIL": ("URBANISME", "GEOTECHNI", "GENIE RURAL"),
    "TECHNOLOGIE": ("MECATRONIQUE", "AUTOMATIQUE", "ROBOTIQUE", "INSTRUMENTATION", "TRAITEMENT DU SIGNAL", "OPTIQUE", "TELECOMMUNICATION"),
    "INFORMATIQUE": ("CRYPTOGRAPHIE", "SECURITE INFORMATIQUE"),
    "CHIMIE_ENVIRONNEMENT": ("PLASTURGIE", "POLYMERE", "MATERIAUX", "ELECTROCHIMIE"),
    "SANTE": ("BIOMEDICAL", "IMMUNOLOG", "TOXICOLOG"),
    "ENVIRONNEMENT": ("HYDROLOG", "HYDROGEOLOG", "GENIE SANITAIRE", "EAU"),
    "AGRONOMIE": ("AQUACULTURE", "ZOOTECHNIE", "PROTECTION DES CULTURES"),
}
_SUJETS_DOMAINS: tuple[Domain, ...] = (
    Domain("TEXTILE_CUIR", "Textile, cuir et EPI", ("TEXTILE", "CUIR", "TANNERIE", "CONFECTION", "EQUIPEMENTS DE PROTECTION", "VETEMENT")),
    Domain(
        "LOGISTIQUE_TRANSPORT",
        "Logistique et transport",
        ("LOGISTIQUE", "TRANSPORT", "PORTUAIRE", "PORT SEC", "FERROVIAIRE", "GENIE NAVAL", "CORRIDOR", "GESTION DE FLOTTE", "ENTREPOSAGE"),
    ),
    Domain("SCIENCES_FONDAMENTALES", "Mathématiques, physique, statistique", ("MATHEMATIQUE", "PHYSIQUE", "STATISTIQUE")),
)
DOMAINS = tuple(Domain(d.code, d.label, d.keywords + _SUJETS_KEYWORDS.get(d.code, ())) for d in DOMAINS) + _SUJETS_DOMAINS

OTHER = "AUTRE"
OTHER_LABEL = "Autre"

BY_CODE: dict[str, Domain] = {d.code: d for d in DOMAINS}
CODES: tuple[str, ...] = tuple(BY_CODE)

# Domaines proches : comptent a moitie (un etudiant « Informatique » et un professeur « Technologie et numerique »).
_RELATED_PAIRS = (
    ("TECHNOLOGIE", "INFORMATIQUE"),
    ("AGRICULTURE", "AGRONOMIE"),
    ("ENVIRONNEMENT", "CHIMIE_ENVIRONNEMENT"),
    ("CHIMIE_ENVIRONNEMENT", "BIOTECHNOLOGIES"),
    ("ENERGIE", "ENVIRONNEMENT"),
    ("GENIE_CIVIL", "DESIGN_ARCHITECTURE"),
    ("INGENIERIE_MINES", "CHIMIE_ENVIRONNEMENT"),
    ("SANTE", "BIOTECHNOLOGIES"),
    ("SANTE", "SPORT"),
)
# Module Sujets (livrable du 7 novembre 2026) : paires des trois domaines ajoutes.
_RELATED_PAIRS += (
    ("TEXTILE_CUIR", "CHIMIE_ENVIRONNEMENT"),
    ("LOGISTIQUE_TRANSPORT", "GESTION_FINANCE"),
    ("SCIENCES_FONDAMENTALES", "TECHNOLOGIE"),
)
RELATED: dict[str, frozenset[str]] = {
    code: frozenset({b for a, b in _RELATED_PAIRS if a == code} | {a for a, b in _RELATED_PAIRS if b == code}) for code in CODES
}

# Domaines couverts par chaque guichet sectoriel (fiche B14 : sujets et disciplines de chaque guichet).
GUICHET_DOMAINS: dict[str, tuple[str, ...]] = {
    "GCL-MVCS": ("INGENIERIE_MINES", "CHIMIE_ENVIRONNEMENT", "TECHNOLOGIE"),
    "GCL-BLAS": ("BIOTECHNOLOGIES", "CHIMIE_ENVIRONNEMENT", "SANTE", "ENVIRONNEMENT"),
    "GCL-GIC": ("ENERGIE", "ENVIRONNEMENT", "AGRICULTURE", "GENIE_CIVIL"),
    "GCL-RAIT": ("AGRICULTURE", "AGRONOMIE", "ENERGIE", "TECHNOLOGIE"),
    "GCL-HGTT": ("TOURISME_HOTELLERIE", "GESTION_FINANCE", "TECHNOLOGIE"),
    "GCL-CEIDA": ("DESIGN_ARCHITECTURE", "GENIE_CIVIL", "TECHNOLOGIE"),
    "GCL-DFIC": ("GESTION_FINANCE", "TECHNOLOGIE", "INFORMATIQUE"),
    "GCL-ATRC": ("GESTION_FINANCE", "TECHNOLOGIE"),
    "GCL-HCRC": ("SANTE", "TECHNOLOGIE", "ENVIRONNEMENT"),
    "GCL-SMAP": ("SPORT", "SANTE"),
    "GCL-SECE": ("SCIENCES_SOCIALES",),
    "GCL-DSEC": ("DEFENSE_SECURITE",),
}


def label(code: str | None) -> str:
    if not code:
        return ""
    if code == OTHER:
        return OTHER_LABEL
    domain = BY_CODE.get(code)
    return domain.label if domain else code


def choices() -> tuple[tuple[str, str], ...]:
    """(code, libelle) dans l'ordre d'affichage, sans « Autre »."""
    return tuple((d.code, d.label) for d in DOMAINS)


@cache
def _pattern(code: str) -> re.Pattern:
    # Debut de mot : « MINES » reconnait « Génie des mines » mais pas « déterminés ».
    words = "|".join(re.escape(k) for k in BY_CODE[code].keywords)
    return re.compile(rf"(?<![A-Z0-9])(?:{words})")


# Ordre des cases dans les fiches : les six domaines historiques d'abord (premier choix inchange pour les fiches
# et outils existants), puis les domaines nommes par le client et ceux des guichets.
LEGACY_CODES = ("INGENIERIE_MINES", "INFORMATIQUE", "AGRONOMIE", "CHIMIE_ENVIRONNEMENT", "GESTION_FINANCE", "GENIE_CIVIL")


def fiche_choices() -> tuple[tuple[str, str], ...]:
    """(code, libelle) dans l'ordre des fiches FE-GCL-*-2026."""
    legacy = tuple((c, BY_CODE[c].label) for c in LEGACY_CODES)
    return legacy + tuple((d.code, d.label) for d in DOMAINS if d.code not in LEGACY_CODES)


def infer(*texts: str | None) -> list[str]:
    """Domaines reconnus dans des textes libres (profil, verrou, sous-specialite), dans l'ordre du referentiel."""
    haystack = " ".join(normalize_text(t) for t in texts if t)
    if not haystack:
        return []
    return [d.code for d in DOMAINS if d.keywords and _pattern(d.code).search(haystack)]


def from_label(value: str | None) -> str | None:
    """Libelle (ou code) d'un domaine, tel que recopie dans un profil, vers son code."""
    if not value:
        return None
    if value in BY_CODE:
        return value
    wanted = normalize_text(value)
    return next((d.code for d in DOMAINS if normalize_text(d.label) == wanted), None)


def for_guichet(code: str | None, *texts: str | None) -> list[str]:
    """Domaines d'un guichet : table des 12 guichets, sinon deduits de son nom et de son secteur."""
    known = GUICHET_DOMAINS.get(code or "")
    return list(known) if known else infer(*texts)


def guichets_for(code: str) -> list[str]:
    return [g for g, domains in GUICHET_DOMAINS.items() if code in domains]


# --- Module Sujets (livrable du 7 novembre 2026, plan d'integration §3.3) : tables de correspondance ----------------
# Les 13 filieres du Recueil des 189 sujets : code stable -> libelle affiche. Le libelle exact des donnees
# (`filiere` du fichier JSON) est rapproche par `filiere_from_label` (casse et accents ignores).
FILIERES: dict[str, str] = {
    "MINES": "Mines, extraction et métallurgie",
    "ENERGIE": "Énergie, gaz et transition énergétique",
    "AGRO_INDUSTRIE": "Agro-industrie, transformation et sécurité alimentaire",
    "BTP": "Matériaux de construction, BTP et infrastructures durables",
    "SANTE": "Pharmacie, santé publique et biomédical",
    "LOGISTIQUE": "Logistique multimodale, ports secs et corridors de transport",
    "EAU": "Eau, assainissement, dépollution et économie circulaire",
    "NUMERIQUE": "Technologies numériques et cybersécurité",
    "TEXTILE": "Textile industriel, cuir et équipements de protection individuelle (EPI)",
    "CHIMIE": "Chimie industrielle, plasturgie et caoutchouc",
    "MECANIQUE": "Fabrication mécanique, mécatronique et machines-outils",
    "DEFENSE": "Ingénierie de sécurité, défense et protection civile",
    "BOIS": "Bois, transformation, ameublement et papier",
}

# Filiere -> domaines du referentiel (domaines de recherche d'un sujet, routage des centres de recherche).
FILIERE_DOMAINS: dict[str, tuple[str, ...]] = {
    "MINES": ("INGENIERIE_MINES", "CHIMIE_ENVIRONNEMENT"),
    "ENERGIE": ("ENERGIE", "ENVIRONNEMENT"),
    "AGRO_INDUSTRIE": ("AGRICULTURE", "AGRONOMIE"),
    "BTP": ("GENIE_CIVIL", "DESIGN_ARCHITECTURE"),
    "SANTE": ("SANTE", "BIOTECHNOLOGIES"),
    "LOGISTIQUE": ("LOGISTIQUE_TRANSPORT", "GESTION_FINANCE"),
    "EAU": ("ENVIRONNEMENT", "CHIMIE_ENVIRONNEMENT"),
    "NUMERIQUE": ("INFORMATIQUE", "TECHNOLOGIE"),
    "TEXTILE": ("TEXTILE_CUIR", "CHIMIE_ENVIRONNEMENT"),
    "CHIMIE": ("CHIMIE_ENVIRONNEMENT",),
    "MECANIQUE": ("TECHNOLOGIE", "INGENIERIE_MINES"),
    "DEFENSE": ("DEFENSE_SECURITE", "TECHNOLOGIE"),
    "BOIS": ("ENVIRONNEMENT", "DESIGN_ARCHITECTURE"),
}

ALL_GUICHETS = tuple(GUICHET_DOMAINS)
# Secteur de la fiche FE-GCL-DONNEUR-ORDRES-2026 (champ `secteur`) -> guichets (routage des donneurs d'ordre).
SECTEUR_GUICHETS: dict[str, tuple[str, ...]] = {
    "MINES": ("GCL-MVCS",),
    "BTP": ("GCL-CEIDA",),
    "ENERGIE": ("GCL-GIC", "GCL-RAIT"),
    "AGRO_INDUSTRIE": ("GCL-RAIT",),
    "PECHE_AQUACULTURE": ("GCL-RAIT",),
    "SANTE": ("GCL-HCRC", "GCL-BLAS", "GCL-SMAP"),
    "NUMERIQUE": ("GCL-DFIC",),
    OTHER: ALL_GUICHETS,
}


def filiere_label(code: str | None) -> str:
    return FILIERES.get(code or "", code or "")


def filiere_from_label(value: str | None) -> str | None:
    """Libelle de filiere des donnees (« Textile industriel, cuir et ... (epi) ») ou code, vers son code."""
    if not value:
        return None
    if value in FILIERES:
        return value
    wanted = normalize_text(value)
    return next((code for code, text in FILIERES.items() if normalize_text(text) == wanted), None)


def for_filiere(code: str | None) -> list[str]:
    return list(FILIERE_DOMAINS.get(code or "", ()))


def guichets_for_secteur(secteur: str | None) -> list[str]:
    """Guichets d'un secteur de donneur d'ordres ; secteur inconnu ou vide : tous les guichets."""
    return list(SECTEUR_GUICHETS.get(secteur or OTHER, ALL_GUICHETS))
