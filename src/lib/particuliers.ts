/** Profil Particuliers (dossier v7.5, p. 207-209) : fiche FE-GCL-PARTICULIER-2026, libellés de la version papier. */

export const USAGE_LABELS: Record<string, string> = {
  DONATEUR: "Donateur citoyen",
  FOI_PROSPERITE: "Fidèle Foi et Prospérité",
  PORTEUR_IDEE: "Porteur d'idée",
  MENTOR: "Expert ou mentor bénévole",
  PARENT: "Parent ou tuteur (Guichet Adolescent)",
};
export const SEX_LABELS: Record<string, string> = { FEMME: "Femme", HOMME: "Homme" };
export const AGE_LABELS: Record<string, string> = { "18_35": "18-35 ans", "36_50": "36-50 ans", "50_PLUS": "Plus de 50 ans" };
export const LANGUAGE_LABELS: Record<string, string> = {
  FR: "Français",
  EN: "Anglais",
  LN: "Lingala",
  SW: "Swahili",
  KG: "Kikongo",
  LU: "Tshiluba",
};
export const STAGE_LABELS: Record<string, string> = { IDEE: "Idée", PROTOTYPE: "Prototype", INFORMELLE: "Activité informelle" };
export const ORIENTATION_LABELS: Record<string, string> = {
  PARCOURS_MPME: "Parcours MPME",
  GUICHET: "Guichet sectoriel",
  BOOTCAMP: "Bootcamp",
  AUTRE: "Autre orientation",
};
export const RUBRIQUE_LINKS: Record<string, { label: string; href: string | null; description: string }> = {
  MES_DONS: { label: "Mes dons", href: "/particulier/dons", description: "Historique, reçus et utilisation des fonds, selon le Protocole de transparence financière." },
  TRANSPARENCE: { label: "Transparence", href: "/transparence", description: "Utilisation des fonds du Programme." },
  MES_DOCUMENTS: { label: "Mes documents", href: "/particulier/documents", description: "Reçus, attestations et autorisations, vérifiables en ligne." },
  MON_PROJET: { label: "Mon projet", href: "/foi-et-prosperite/espace", description: "Votre projet Foi et Prospérité : étapes, décisions et accompagnement." },
  MA_COMMUNAUTE: { label: "Ma communauté", href: "/foi-et-prosperite/espace/profil", description: "Votre communauté de foi partenaire." },
  MON_IDEE: { label: "Mon idée", href: "/particulier/idee", description: "Présentez votre idée et soyez orienté vers le bon parcours." },
  ORIENTATION: { label: "Orientation", href: "/particulier/idee", description: "Parcours MPME, guichet sectoriel, Bootcamp." },
  MON_MENTORAT: { label: "Mon mentorat", href: "/particulier/mentorat", description: "Les MPME ou les jeunes chercheurs que vous accompagnez." },
  MON_ENFANT: { label: "Mon enfant", href: "/particulier/enfant", description: "Autorisation et suivi de la participation de votre enfant au Guichet Adolescent." },
};

export interface ParticulierFiche {
  formCode: string;
  completed: boolean;
  reference?: string;
  email: string;
  fullName?: string;
  sex?: string;
  ageRange?: string;
  nationality?: string;
  residence?: string;
  phone?: string;
  preferredLanguage?: string;
  usages?: string[];
  faithCommunity?: string;
  worshipPlace?: string;
  ideaSectorProvince?: string;
  ideaDescription?: string;
  ideaStage?: string;
  mentorDomains?: string;
  mentorExperience?: string;
  mentorAvailabilityLanguages?: string;
  mentorCompanyLink?: string;
  childName?: string;
  childAgeSchool?: string;
  childRelationship?: string;
  namePublication?: string;
  newsletter?: boolean;
}

export interface ParticulierDashboard {
  fiche: ParticulierFiche;
  usages: string[];
  rubriques: string[];
  rules: string[];
  cashFlowInterest: boolean;
  counts: Record<string, number>;
}
