/**
 * Libelles des fiches FE-GCL-CONTRIBUTEUR-SANTE-2026 et FE-GCL-PARTENAIRE-2026, repris mot pour mot
 * (miroir de `backend/contact/soutiens_catalog.py` : le serveur reste seul juge des valeurs).
 */

export type Option = { value: string; label: string };

export const FICHE_CONTRIBUTEUR = "FE-GCL-CONTRIBUTEUR-SANTE-2026";
export const FICHE_PARTENAIRE = "FE-GCL-PARTENAIRE-2026";

export const CONFIDENTIALITY_CONTRIBUTION =
  "Les informations fournies dans cette fiche sont traitées de façon confidentielle et utilisées exclusivement pour l'enregistrement de votre contribution, l'émission d'une attestation le cas échéant, et le respect des obligations légales applicables à la collecte de fonds.";
export const CONFIDENTIALITY_PARTNER =
  "Les informations fournies dans cette fiche sont traitées de façon confidentielle par GCL et utilisées exclusivement pour l'examen de votre candidature et la structuration du soutien apporté au Programme.";

export const CURRENCIES = ["CDF", "USD", "EUR", "XAF", "ZAR", "GBP", "CHF", "CAD"] as const;

const opts = (entries: [string, string][]): Option[] => entries.map(([value, label]) => ({ value, label }));
export const labelsOf = (options: Option[]): Record<string, string> => Object.fromEntries(options.map((o) => [o.value, o.label]));

// --- Contributeur santé ---------------------------------------------------------------------------------

export const CONTRIBUTION_SOURCES = opts([
  ["PORTAIL", "Portail en ligne"],
  ["MOBILE_MONEY", "Mobile money direct"],
  ["EVENEMENT", "Événement ou campagne de collecte"],
  ["AUTRE", "Autre"],
]);

export const CONTRIBUTOR_TYPES = opts([
  ["PARTICULIER", "Particulier"],
  ["ENTREPRISE", "Entreprise ou institution"],
  ["ASSOCIATION", "Association ou ONG"],
  ["DIASPORA", "Membre de la diaspora congolaise"],
  ["AUTRE", "Autre"],
]);

export const CONTRIBUTION_NATURES = opts([
  ["PONCTUEL", "Don ponctuel"],
  ["RECURRENT", "Engagement récurrent (préciser la périodicité)"],
]);

export const FUNDS_ORIGINS = opts([
  ["REVENUS_PRO", "Revenus professionnels ou salariaux"],
  ["EPARGNE", "Épargne personnelle"],
  ["REVENUS_ENTREPRISE", "Revenus d'entreprise"],
  ["AUTRE", "Autre"],
]);

export const ALLOCATIONS = opts([
  ["FONDS_POPULAIRE", "Fonds Populaire Santé, affectation non déterminée (au choix de GCL selon les priorités du moment)"],
  ["PALUDISME", "Lutte antipaludique"],
  ["SANTE_MENTALE", "Santé mentale et soutien psychosocial"],
  ["EAH", "Accès à l'eau, l'assainissement et l'hygiène (EAH / WASH)"],
  ["AUTRE", "Autre thématique de la Campagne IS-Santé GCL"],
]);

export const CONTRIBUTION_DECLARATIONS = opts([
  ["SOURCE_LICITE", "Je certifie sur l'honneur que les fonds contribués proviennent d'une source licite."],
  [
    "VERIFICATION",
    "J'autorise GCL à vérifier les informations fournies dans ce dossier, notamment pour les contributions soumises aux sections 4 et 5.",
  ],
  ["DONNEES", "J'autorise GCL à traiter mes données personnelles aux fins décrites dans l'encadré de confidentialité en tête de document."],
]);

export const CONTRIBUTION_PIECES = opts([
  ["PIECE_IDENTITE", "Copie d'une pièce d'identité (particulier) ou du RCCM (entreprise/institution)"],
  ["ORIGINE_FONDS", "Justificatif de l'origine des fonds, si le montant le requiert (à la discrétion de GCL)"],
]);

// --- Partenaire et sponsor -------------------------------------------------------------------------------

export const PARTNER_SOURCES = opts([
  ["SOLLICITATION", "Sollicitation directe par GCL"],
  ["SPONTANEE", "Candidature spontanée"],
  ["RECOMMANDATION", "Recommandation d'un membre du Collège des Parrains"],
  ["AUTRE", "Autre"],
]);

export const PARTNER_TYPES = opts([
  ["PERSONNE", "Personne physique (personnalité publique, professionnelle ou académique)"],
  ["ENTREPRISE", "Entreprise ou institution"],
  ["FONDATION", "Fondation ou organisation philanthropique"],
  ["ORGANISATION_INTERNATIONALE", "Organisation internationale ou agence de coopération"],
  ["AUTRE", "Autre"],
]);

export const SUPPORT_NATURES = opts([
  ["FINANCIER", "Soutien financier (mécénat, don institutionnel)"],
  ["NATURE", "Soutien en nature (expertise, matériel, locaux, autre)"],
  ["RESEAU", "Soutien de réseau et de visibilité (mise en relation, communication, plaidoyer)"],
  ["CAUTION", "Caution morale et institutionnelle (siège au Collège des Parrains Institutionnels)"],
  ["COMBINAISON", "Combinaison de plusieurs formes de soutien (préciser)"],
]);
export const COMBINABLE_SUPPORTS = SUPPORT_NATURES.filter((o) => o.value !== "COMBINAISON");

export const ENGAGEMENT_LEVELS = opts([
  ["COLLEGE", "Membre du Collège des Parrains Institutionnels : engagement de long terme, rôle de gouvernance éthique et stratégique"],
  ["SPONSOR", "Sponsor ponctuel : soutien limité dans le temps ou à un événement précis"],
  ["PARTENAIRE_TECHNIQUE", "Partenaire technique récurrent : appui régulier sans siège au Collège des Parrains"],
]);

export const SUPPORT_FREQUENCIES = opts([
  ["PONCTUELLE", "Ponctuelle"],
  ["RECURRENTE", "Récurrente (préciser la périodicité)"],
]);

export const EXPECTED_RETURNS = opts([
  ["VISIBILITE", "Visibilité institutionnelle (mention dans les publications, événements GCL)"],
  ["RAPPORT", "Rapport périodique sur l'utilisation du soutien apporté"],
  ["AUCUNE", "Aucune contrepartie attendue"],
  ["AUTRE", "Autre (préciser)"],
]);

export const PAYMENT_METHODS = opts([
  ["VIREMENT", "Virement bancaire"],
  ["AUTRE", "Autre"],
]);

export const INTEGRITY_DECLARATION =
  "Je certifie sur l'honneur n'avoir fait l'objet d'aucune condamnation pénale, procédure judiciaire en cours, ou sanction réputationnelle majeure susceptible de porter atteinte à la crédibilité du Programme GCL.";

export const PARTNER_DECLARATIONS = opts([
  ["DEVISE", "J'accepte la devise « Incubateur des prospérités et valeurs partagées » et le principe de transparence du Programme GCL."],
  ["EXACTITUDE", "Je certifie sur l'honneur l'exactitude des informations fournies dans la présente fiche."],
  ["VERIFICATION", "J'autorise GCL à vérifier les informations fournies dans ce dossier."],
  ["DONNEES", "J'autorise GCL à traiter mes données personnelles aux fins décrites dans l'encadré de confidentialité en tête de document."],
]);

export const PARTNER_PIECES = opts([
  ["CV_PRESENTATION", "Curriculum vitae ou présentation institutionnelle"],
  ["STATUTS", "Pour une entreprise ou institution : statuts ou preuve d'existence légale"],
  ["REFERENCES", "Références ou lettres de soutien antérieures, si applicable"],
]);

// --- Cadre réservé à GCL (usage interne) -------------------------------------------------------------------

export const ADMISSIBILITY = opts([
  ["RECEVABLE", "Recevable"],
  ["AJOURNEE", "Ajournée"],
  ["REJETEE", "Rejetée"],
]);
export const REVIEW_TIERS = opts([
  ["LEGER", "Léger"],
  ["RENFORCE", "Renforcé"],
]);
export const FUNDS_CHECKS = opts([
  ["EFFECTUEE", "Effectuée"],
  ["SANS_OBJET", "Sans objet"],
]);
export const ATTESTATION_ISSUED = opts([
  ["OUI", "Oui"],
  ["NON", "Non"],
  ["SANS_OBJET", "Sans objet"],
]);
export const ENGAGEMENT_CONFIRMED = opts([
  ["COLLEGE", "Collège des Parrains"],
  ["SPONSOR", "Sponsor ponctuel"],
  ["PARTENAIRE_TECHNIQUE", "Partenaire technique"],
]);
export const REPUTATION_CHECKS = opts([
  ["FAVORABLE", "Effectuée, favorable"],
  ["RESERVES", "Effectuée, réserves (préciser)"],
]);
