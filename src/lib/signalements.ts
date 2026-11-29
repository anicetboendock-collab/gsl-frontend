/** Registre unique des plaintes et signalements (RUP) : rubrique « Signaler » (dossier v7.5, p. 162). */

export const RUP_CATEGORY_LABELS: Record<string, string> = {
  HARASSMENT: "Harcèlement",
  CORRUPTION: "Corruption, prête-nom ou fraude",
  LATE_PAYMENT: "Retard de paiement",
  NUISANCE: "Nuisance",
  QUALITY: "Qualité",
  DATA: "Données personnelles",
};
export const RUP_ORGAN_LABELS: Record<string, string> = {
  ETHICS: "Cellule Éthique et Équité",
  ANTICORRUPTION: "Cellule anticorruption",
  INCUBATOR: "Incubateur Génération Contenu Local",
};
export const RUP_MODE_LABELS: Record<string, string> = {
  NOMINATIVE: "Nominatif",
  PSEUDONYM: "Sous pseudonyme",
  ANONYMOUS: "Anonyme",
};
export const RUP_STATUS_LABELS: Record<string, string> = {
  RECEIVED: "Reçu",
  ACKNOWLEDGED: "Accusé de réception envoyé",
  IN_PROGRESS: "En traitement",
  CLOSED: "Clos",
};
export const RUP_ORIGIN_LABELS: Record<string, string> = {
  ETUDIANTS_CHERCHEURS: "Étudiants et chercheurs",
  ENCADREURS_LABORATOIRES: "Encadreurs et laboratoires",
  MPME: "MPME",
  ENTREPRISES: "Entreprises",
  INSTITUTIONS: "Institutions",
  PARTENAIRES: "Partenaires",
  PARTICULIERS: "Particuliers",
  PARRAINS: "Parrains",
  JURYS: "Jurys",
  EQUIPE_PROGRAMME: "Équipe du Programme",
  COMMUNAUTES: "Communautés (doléances citoyennes)",
};

export interface RupTracking {
  trackingCode: string;
  category: string;
  organ: string;
  identityMode: string;
  status: string;
  createdAt: string;
  acknowledgeDueAt: string;
  acknowledgedAt: string | null;
  closedAt: string | null;
  response: string;
}
export interface RupRow extends RupTracking {
  id: string;
  origin: string;
  concernsMinor: boolean;
  acknowledgementOverdue: boolean;
}
export interface RupDetail extends RupRow {
  reporter: { fullName: string | null; email: string | null; pseudonym: string | null };
  description: string;
  contact: string;
  notes: { id: string; content: string; author: string | null; createdAt: string }[];
}
