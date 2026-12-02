"""Constantes du Manifeste GCL-MAN-2026-01 : premiere signature permanente et ordre d'affichage des categories."""

from manifeste.models import SignatureCategory

MANIFESTE_REF = "GCL-MAN-2026-01"

# Premiere signature (« Les Pionniers Fondateurs », derniere page du Manifeste) : constante, toujours comptee.
FOUNDER = {
    "full_name": "Henrys ZAWADI ZAGABE",
    "quality": "Président du Conseil d'Administration",
    "organisation": "Incubateur Génération Contenu Local",
    "group": "Les Pionniers Fondateurs (initiateurs du Programme GCL)",
}

# Intitule des rubriques de la derniere page du Manifeste, dans son ordre.
GROUP_TITLES = {
    SignatureCategory.MPME_ATTESTATION: "Les MPME titulaires de l'Attestation GCL",
    SignatureCategory.UNIVERSITE: "Les Universités et Centres de Recherche Partenaires",
    SignatureCategory.ENTREPRISE_PUBLIQUE: "Les Entreprises Publiques Engagées",
    SignatureCategory.MULTINATIONALE: "Les Multinationales et Donneurs d'Ordres Signataires",
    SignatureCategory.CONFESSION: "Les Confessions Religieuses Partenaires",
    SignatureCategory.INSTITUTION_FINANCIERE: "Les Institutions Financières Partenaires",
    SignatureCategory.INSTITUTION_PUBLIQUE: "Les Institutions publiques partenaires",
    SignatureCategory.CITOYEN: "Les Citoyens",
}

# Categories pour lesquelles l'organisation est facultative ; toutes les autres sont des organisations dont
# l'identite est verifiee par l'Incubateur avant publication.
ORGANISATION_OPTIONAL = {SignatureCategory.CITOYEN}
