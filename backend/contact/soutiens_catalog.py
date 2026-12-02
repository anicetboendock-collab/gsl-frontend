"""
Referentiels des deux fiches d'enregistrement « soutiens » (octobre 2026) :

- FE-GCL-CONTRIBUTEUR-SANTE-2026 : Fiche d'enregistrement Contributeur, campagne de financement
  participatif « Soutenir la Santé » — Fonds Populaire Santé — IS-Santé GCL ;
- FE-GCL-PARTENAIRE-2026 : Fiche d'enregistrement Partenaire et Sponsor, Collège des Parrains
  Institutionnels et Soutiens au Programme.

Les libelles sont repris mot pour mot des fiches (accents compris) : le front les affiche tels
quels et les accuses les reprennent. Les valeurs techniques sont stables (front, tests, exports).

Decisions du client (octobre 2026) :
- Contributeur : formulaire SANS paiement. La section 8 « Mode de versement » (mode et
  reference de transaction) n'est pas reprise ; aucune donnee de paiement n'est collectee.
- Contributeur : le seuil au-dela duquel les sections 4 et 5 deviennent obligatoires est
  « à confirmer » par GCL. Il est parametrable par l'administration (`SupportSettings`) ;
  tant qu'aucun seuil n'est fixe pour la devise, les sections 4 et 5 sont facultatives
  (« peut être demandé par GCL »).
- Partenaire : l'« ENCADRÉ DE VÉRIFICATION » (structure juridique destinataire des soutiens
  financiers) n'est jamais publie. La section 9 n'est collectee que pour un soutien financier ;
  le numero de compte et la banque sont chiffres au repos (AES-256-GCM, `core.crypto`).
"""

from django.db import models

FICHE_CONTRIBUTEUR = "FE-GCL-CONTRIBUTEUR-SANTE-2026"
FICHE_PARTENAIRE = "FE-GCL-PARTENAIRE-2026"

# Prefixes du N° de dossier (FE-SANTE-2026-000045, FE-PART-2026-000012).
PREFIX_CONTRIBUTION = "FE-SANTE"
PREFIX_PARTNER = "FE-PART"

# Codes de la table de routage (portee FORM) : adresse interne qui recoit chaque nouveau dossier.
ROUTING_CONTRIBUTION = "CONTRIBUTION_SANTE"
ROUTING_PARTNER = "PARTENAIRE_SPONSOR"

CONFIDENTIALITY_CONTRIBUTION = (
    "Les informations fournies dans cette fiche sont traitées de façon confidentielle et utilisées exclusivement pour "
    "l'enregistrement de votre contribution, l'émission d'une attestation le cas échéant, et le respect des obligations "
    "légales applicables à la collecte de fonds."
)
CONFIDENTIALITY_PARTNER = (
    "Les informations fournies dans cette fiche sont traitées de façon confidentielle par GCL et utilisées exclusivement "
    "pour l'examen de votre candidature et la structuration du soutien apporté au Programme."
)

# Devises proposees pour « Montant de la contribution (préciser la devise) ».
CURRENCIES = ["CDF", "USD", "EUR", "XAF", "ZAR", "GBP", "CHF", "CAD"]


# --- Contributeur santé -----------------------------------------------------------------------------


class ContributionSource(models.TextChoices):
    PORTAIL = "PORTAIL", "Portail en ligne"
    MOBILE_MONEY = "MOBILE_MONEY", "Mobile money direct"
    EVENEMENT = "EVENEMENT", "Événement ou campagne de collecte"
    AUTRE = "AUTRE", "Autre"


class ContributorType(models.TextChoices):
    PARTICULIER = "PARTICULIER", "Particulier"
    ENTREPRISE = "ENTREPRISE", "Entreprise ou institution"
    ASSOCIATION = "ASSOCIATION", "Association ou ONG"
    DIASPORA = "DIASPORA", "Membre de la diaspora congolaise"
    AUTRE = "AUTRE", "Autre"


class ContributionNature(models.TextChoices):
    PONCTUEL = "PONCTUEL", "Don ponctuel"
    RECURRENT = "RECURRENT", "Engagement récurrent"


class FundsOrigin(models.TextChoices):
    REVENUS_PRO = "REVENUS_PRO", "Revenus professionnels ou salariaux"
    EPARGNE = "EPARGNE", "Épargne personnelle"
    REVENUS_ENTREPRISE = "REVENUS_ENTREPRISE", "Revenus d'entreprise"
    AUTRE = "AUTRE", "Autre"


class Allocation(models.TextChoices):
    FONDS_POPULAIRE = (
        "FONDS_POPULAIRE",
        "Fonds Populaire Santé, affectation non déterminée (au choix de GCL selon les priorités du moment)",
    )
    PALUDISME = "PALUDISME", "Lutte antipaludique"
    SANTE_MENTALE = "SANTE_MENTALE", "Santé mentale et soutien psychosocial"
    EAH = "EAH", "Accès à l'eau, l'assainissement et l'hygiène (EAH / WASH)"
    AUTRE = "AUTRE", "Autre thématique de la Campagne IS-Santé GCL"


# Section 9 (« Déclaration et engagement — Obligatoire »), libelles exacts.
CONTRIBUTION_DECLARATIONS = {
    "SOURCE_LICITE": "Je certifie sur l'honneur que les fonds contribués proviennent d'une source licite.",
    "VERIFICATION": (
        "J'autorise GCL à vérifier les informations fournies dans ce dossier, notamment pour les contributions soumises "
        "aux sections 4 et 5."
    ),
    "DONNEES": (
        "J'autorise GCL à traiter mes données personnelles aux fins décrites dans l'encadré de confidentialité en tête "
        "de document."
    ),
}

CONTRIBUTION_PIECES = {
    "PIECE_IDENTITE": "Copie d'une pièce d'identité (particulier) ou du RCCM (entreprise/institution)",
    "ORIGINE_FONDS": "Justificatif de l'origine des fonds, si le montant le requiert (à la discrétion de GCL)",
}


# --- Partenaire et sponsor ----------------------------------------------------------------------------


class PartnerSource(models.TextChoices):
    SOLLICITATION = "SOLLICITATION", "Sollicitation directe par GCL"
    SPONTANEE = "SPONTANEE", "Candidature spontanée"
    RECOMMANDATION = "RECOMMANDATION", "Recommandation d'un membre du Collège des Parrains"
    AUTRE = "AUTRE", "Autre"


class PartnerType(models.TextChoices):
    PERSONNE = "PERSONNE", "Personne physique (personnalité publique, professionnelle ou académique)"
    ENTREPRISE = "ENTREPRISE", "Entreprise ou institution"
    FONDATION = "FONDATION", "Fondation ou organisation philanthropique"
    ORGANISATION_INTERNATIONALE = "ORGANISATION_INTERNATIONALE", "Organisation internationale ou agence de coopération"
    AUTRE = "AUTRE", "Autre"


class SupportNature(models.TextChoices):
    FINANCIER = "FINANCIER", "Soutien financier (mécénat, don institutionnel)"
    NATURE = "NATURE", "Soutien en nature (expertise, matériel, locaux, autre)"
    RESEAU = "RESEAU", "Soutien de réseau et de visibilité (mise en relation, communication, plaidoyer)"
    CAUTION = "CAUTION", "Caution morale et institutionnelle (siège au Collège des Parrains Institutionnels)"
    COMBINAISON = "COMBINAISON", "Combinaison de plusieurs formes de soutien"


# Formes combinables quand « Combinaison de plusieurs formes de soutien » est choisie.
COMBINABLE_SUPPORTS = [SupportNature.FINANCIER, SupportNature.NATURE, SupportNature.RESEAU, SupportNature.CAUTION]


class EngagementLevel(models.TextChoices):
    COLLEGE = (
        "COLLEGE",
        "Membre du Collège des Parrains Institutionnels : engagement de long terme, rôle de gouvernance éthique et stratégique",
    )
    SPONSOR = "SPONSOR", "Sponsor ponctuel : soutien limité dans le temps ou à un événement précis"
    PARTENAIRE_TECHNIQUE = "PARTENAIRE_TECHNIQUE", "Partenaire technique récurrent : appui régulier sans siège au Collège des Parrains"


class SupportFrequency(models.TextChoices):
    PONCTUELLE = "PONCTUELLE", "Ponctuelle"
    RECURRENTE = "RECURRENTE", "Récurrente"


class ExpectedReturn(models.TextChoices):
    VISIBILITE = "VISIBILITE", "Visibilité institutionnelle (mention dans les publications, événements GCL)"
    RAPPORT = "RAPPORT", "Rapport périodique sur l'utilisation du soutien apporté"
    AUCUNE = "AUCUNE", "Aucune contrepartie attendue"
    AUTRE = "AUTRE", "Autre"


class PaymentMethod(models.TextChoices):
    VIREMENT = "VIREMENT", "Virement bancaire"
    AUTRE = "AUTRE", "Autre"


INTEGRITY_DECLARATION = (
    "Je certifie sur l'honneur n'avoir fait l'objet d'aucune condamnation pénale, procédure judiciaire en cours, ou "
    "sanction réputationnelle majeure susceptible de porter atteinte à la crédibilité du Programme GCL."
)

PARTNER_DECLARATIONS = {
    "DEVISE": "J'accepte la devise « Incubateur des prospérités et valeurs partagées » et le principe de transparence du Programme GCL.",
    "EXACTITUDE": "Je certifie sur l'honneur l'exactitude des informations fournies dans la présente fiche.",
    "VERIFICATION": "J'autorise GCL à vérifier les informations fournies dans ce dossier.",
    "DONNEES": (
        "J'autorise GCL à traiter mes données personnelles aux fins décrites dans l'encadré de confidentialité en tête "
        "de document."
    ),
}

PARTNER_PIECES = {
    "CV_PRESENTATION": "Curriculum vitae ou présentation institutionnelle",
    "STATUTS": "Pour une entreprise ou institution : statuts ou preuve d'existence légale",
    "REFERENCES": "Références ou lettres de soutien antérieures, si applicable",
}


# --- Cadre réservé à GCL (usage interne) -----------------------------------------------------------------


class Admissibility(models.TextChoices):
    RECEVABLE = "RECEVABLE", "Recevable"
    AJOURNEE = "AJOURNEE", "Ajournée"
    REJETEE = "REJETEE", "Rejetée"


class ReviewTier(models.TextChoices):
    LEGER = "LEGER", "Léger"
    RENFORCE = "RENFORCE", "Renforcé"


class FundsCheck(models.TextChoices):
    EFFECTUEE = "EFFECTUEE", "Effectuée"
    SANS_OBJET = "SANS_OBJET", "Sans objet"


class AttestationIssued(models.TextChoices):
    OUI = "OUI", "Oui"
    NON = "NON", "Non"
    SANS_OBJET = "SANS_OBJET", "Sans objet"


class EngagementConfirmed(models.TextChoices):
    COLLEGE = "COLLEGE", "Collège des Parrains"
    SPONSOR = "SPONSOR", "Sponsor ponctuel"
    PARTENAIRE_TECHNIQUE = "PARTENAIRE_TECHNIQUE", "Partenaire technique"


class ReputationCheck(models.TextChoices):
    FAVORABLE = "FAVORABLE", "Effectuée, favorable"
    RESERVES = "RESERVES", "Effectuée, réserves"


class AttachmentChannel(models.TextChoices):
    LIEN = "LIEN", "Lien sécurisé envoyé au déposant"
    ADMIN = "ADMIN", "Ajoutée par l'administration"


class DossierKind(models.TextChoices):
    CONTRIBUTION = "CONTRIBUTION", "Contributeur santé"
    PARTENAIRE = "PARTENAIRE", "Partenaire et sponsor"


ADMISSIBILITY_MESSAGES = {
    Admissibility.RECEVABLE: "Votre dossier a été jugé recevable.",
    Admissibility.AJOURNEE: (
        "L'examen de votre dossier est ajourné : l'équipe de Génération Contenu Local reviendra vers vous si des "
        "informations complémentaires sont nécessaires."
    ),
    Admissibility.REJETEE: "Après examen, votre dossier n'a pas pu être retenu.",
}
