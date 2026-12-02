"""
Referentiels du module Sujets (livrable du 7 novembre 2026 ; plan d'integration §1, §3, decisions du 8 novembre).

Module sans dependance de modele. Le vocabulaire des domaines, des filieres et des secteurs est celui de
`matching.domains` (un seul referentiel) : il n'est jamais recopie ici.

Valeurs par defaut seulement : la table filiere -> guichet (sujets TRANSVERSAL) et la liste des sujets a validation
institutionnelle sont des TABLES en base (`FiliereGuichet`, `RegleInstitutionnelle`), amorcees a partir de ces
valeurs par `load_sujets` puis corrigeables par l'administrateur sans redeploiement.
"""

from __future__ import annotations

# --- Donnees du catalogue (fichier JSON, source de verite) ----------------------------------------------------------
REFERENCE = "GCL-SPEC-VAL-2026-01"
TRANSVERSAL = "TRANSVERSAL"
TOUTES_PROVINCES = "Toutes provinces"
GUICHET_PREFIX = "GCL-"

# Codes guichet du fichier (sans prefixe) : les 12 guichets de la plateforme, plus TRANSVERSAL (aucun guichet en base).
GUICHETS_FICHIER = ("MVCS", "BLAS", "GIC", "RAIT", "HGTT", "CEIDA", "DFIC", "ATRC", "HCRC", "SMAP", "SECE", "DSEC", TRANSVERSAL)

NIVEAU_FICHIER = {"léger": "LEGER", "moyen": "MOYEN", "lourd": "LOURD"}
NATURE_FICHIER = {"étude": "ETUDE", "prototype ou pilote": "PROTOTYPE_PILOTE"}
# Bareme : niveau d'investissement -> (apport de l'Incubateur en USD, porteurs admis). Controle a l'import.
BAREME = {"LEGER": (20000, "ETUDIANTS"), "MOYEN": (30000, "MIXTE"), "LOURD": (50000, "ENTREPRISES_PRIORITAIRES")}
STATUT_VALIDATION_INITIAL = "A_VALIDER"
STATUT_FINANCEMENT_INITIAL = "FINANCE_ET_OUVERT_DES_VALIDATION"

# Champs du cahier des charges, communs aux deux recueils (contenu versionne, `CahierVersion`).
CAHIER_FIELDS = (
    "titre",
    # Recueil des 189 sujets
    "verrou",
    "specifications",
    "criteres_trl",
    "nomenclature_bom",
    "protocole_essai",
    # Recueil complementaire (275 sujets)
    "problematique",
    "livrable",
    "methode_terrain",
    # Communs
    "profil_candidats",
    "porteurs_admis",
)

# --- Niveaux d'etudes admis (profil_candidats, section « niveau ») --------------------------------------------------
NIVEAUX_ETUDES = {
    "LICENCE": "Licence",
    "M1": "Master 1",
    "M2": "Master 2",
    "ING5": "Dernière année d'ingénieur civil (bac + 5)",
    "DOCTORANT": "Doctorant",
    "POSTDOC": "Post-doctorant",
    "CHERCHEUR": "Chercheur indépendant de niveau équivalent",
}
# Correspondance profil declare -> niveaux du sujet (routage etudiant et chercheur, Lot 2). Statut academique de la
# fiche FE-GCL-ETUDIANT : LICENCE / MASTER / DOCTORAT / DIPLOME ; la licence n'ouvre rien tant que
# `SUJETS_LICENCE_OUVERTE` est faux.
NIVEAUX_PAR_STATUT_ACADEMIQUE = {
    "LICENCE": ("LICENCE",),
    "MASTER": ("M1", "M2", "ING5"),
    "DOCTORAT": ("DOCTORANT",),
    "DIPLOME": ("CHERCHEUR",),
}

# --- Rattachement des sujets TRANSVERSAL (decision Q3 du 8 novembre 2026) --------------------------------------------
# Les 40 sujets TRANSVERSAL n'ont pas de filiere dans les donnees : une « filiere de rattachement » est deduite de
# leur titre (premier groupe de mots-cles reconnu, dans cet ordre), sinon la cle TRANSVERSAL s'applique. La table
# `FiliereGuichet` donne ensuite le guichet. Mots normalises (majuscules, sans accents), debut de mot.
FILIERE_TRANSVERSAL_MOTS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("TEXTILE", ("TEXTILE", "VETEMENT")),
    ("BTP", ("CIMENT",)),
    ("ENERGIE", ("BATTERIE",)),
    ("MECANIQUE", ("AUTOMOBILE",)),
    ("MINES", ("MINE", "MINIER", "MINIERE")),
    (
        "LOGISTIQUE",
        (
            "PORT",
            "CORRIDOR",
            "TRANSPORT",
            "NAVIGATION",
            "BALEINIER",
            "NAUFRAGE",
            "FLUVIA",
            "FERROVIAIRE",
            "LACUSTRE",
            "DEDOUANEMENT",
            "MARCHANDISES",
            "LOGISTIQUE",
        ),
    ),
)

# Filiere (ou cle TRANSVERSAL) -> guichet le plus proche. Valeur par defaut : guichet le plus frequent de la filiere
# dans les donnees (189 sujets) ; sujets sans filiere reconnue : Chaine de valeur miniere et approvisionnement local
# (sous-traitance, commande publique, contenu local). Table corrigeable par l'administrateur.
FILIERE_GUICHET_DEFAUT = {
    "MINES": "GCL-MVCS",
    "ENERGIE": "GCL-GIC",
    "AGRO_INDUSTRIE": "GCL-RAIT",
    "BTP": "GCL-CEIDA",
    "SANTE": "GCL-BLAS",
    "LOGISTIQUE": "GCL-MVCS",
    "EAU": "GCL-HCRC",
    "NUMERIQUE": "GCL-DFIC",
    "TEXTILE": "GCL-MVCS",
    "CHIMIE": "GCL-BLAS",
    "MECANIQUE": "GCL-MVCS",
    "DEFENSE": "GCL-DSEC",
    "BOIS": "GCL-CEIDA",
    TRANSVERSAL: "GCL-MVCS",
}

# --- Validation institutionnelle requise (decision Q2 du 8 novembre 2026) ---------------------------------------------
# Proposition initiale : filieres sante et defense-securite et guichets de meme nature (71 sujets). Liste modifiable par
# l'administrateur (table `RegleInstitutionnelle`) ; un sujet corrige a la main n'est plus touche par les regles.
REGLES_INSTITUTIONNELLES_DEFAUT: tuple[tuple[str, str, str], ...] = (
    ("FILIERE", "SANTE", "Autorité sanitaire compétente"),
    ("FILIERE", "DEFENSE", "Autorité de défense et de sécurité compétente"),
    ("GUICHET", "GCL-HCRC", "Autorité sanitaire compétente"),
    ("GUICHET", "GCL-SMAP", "Autorité sanitaire compétente"),
    ("GUICHET", "GCL-DSEC", "Autorité de défense et de sécurité compétente"),
)

# --- Tableau de suivi (fichier 7, colonne I « Acheteurs à consulter ») : un libelle par guichet ------------------------
ACHETEURS_PAR_GUICHET = {
    "MVCS": "sociétés minières, usines de traitement, sous-traitants miniers",
    "GIC": "énergéticiens, industriels, municipalités, opérateurs de déchets",
    "RAIT": "agro-industriels, coopératives, distributeurs alimentaires",
    "DFIC": "banques, IMF, opérateurs de paiement mobile, assureurs",
    "DSEC": "forces de défense et de sécurité, protection civile (dispositions DSEC)",
    "HCRC": "hôpitaux, zones de santé, programmes de santé publique",
    "CEIDA": "promoteurs immobiliers, BTP, éditeurs, industries culturelles",
    "BLAS": "laboratoires, industries chimiques et pharmaceutiques, REGIDESO",
    "SMAP": "clubs sportifs, centres de rééducation, entreprises",
    "HGTT": "hôtels, restaurants, bases-vies, opérateurs touristiques",
    "ATRC": "compagnies d'assurance, réassureurs",
    "SECE": "entreprises minières et industrielles, ONG, collectivités",
    TRANSVERSAL: "donneurs d'ordre, acheteurs publics, transitaires, fédérations professionnelles",
}

# --- Catalogue public : filtre « Échéance » (date limite des candidatures fixee a l'ouverture du sujet, Lot 3a) ----------
ECHEANCES = {
    "OUVERTE": "Candidatures ouvertes (date limite non dépassée)",
    "SOUS_7_JOURS": "Clôture dans les 7 jours",
    "SOUS_30_JOURS": "Clôture dans les 30 jours",
    "DEPASSEE": "Date limite dépassée",
    "SANS": "Aucune date limite fixée",
}
