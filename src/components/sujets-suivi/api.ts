/**
 * Lot 3b (module Sujets) : types et libellés du tableau de suivi, des indicateurs et des campagnes d'invitation.
 * Routes : `/admin/sujets-suivi*`, `/admin/sujets-campagnes*`, `/sujets-campagnes/*` (voir backend/sujets/api_suivi.py).
 */

export type StatutSuivi = "VALIDE" | "VALIDE_MODIFICATIONS" | "VALIDE_PROGRAMME" | "NON_CONFIRME" | "A_VALIDER";

/** Colonne M du fichier 7 : libellés exacts du modèle. */
export const STATUT_SUIVI_LABELS: Record<StatutSuivi, string> = {
  VALIDE: "Validé",
  VALIDE_MODIFICATIONS: "Validé avec modifications",
  VALIDE_PROGRAMME: "Validé par le Programme",
  NON_CONFIRME: "Non confirmé",
  A_VALIDER: "À valider",
};

export const STATUT_SUIVI_TONES: Record<StatutSuivi, "success" | "primary" | "accent" | "danger" | "warning"> = {
  VALIDE: "success",
  VALIDE_MODIFICATIONS: "primary",
  VALIDE_PROGRAMME: "accent",
  NON_CONFIRME: "danger",
  A_VALIDER: "warning",
};

/** Colonne S : liste de validation du modèle. */
export const PORTEUR_RETENU_LABELS: Record<string, string> = {
  ETUDIANTS: "Étudiants-chercheurs",
  BINOME: "Binôme entreprise-étudiant",
  MPME: "MPME",
  START_UP: "Start-up",
  CO_INCUBATION: "Co-incubation",
  CO_RESEARCH: "Co-Research & Tech Transfer",
};

export const GUICHETS_SYNTHESE = ["MVCS", "BLAS", "GIC", "RAIT", "HGTT", "CEIDA", "DFIC", "ATRC", "HCRC", "SMAP", "SECE", "DSEC", "TRANSVERSAL"];

export interface LigneSuivi {
  code: string;
  titre: string;
  recueil: string;
  guichet: string;
  province: string;
  niveau: string;
  apportUsd: number;
  financement: string;
  acheteurs: string;
  entreprisesConsultees: string;
  dateEnvoi: string;
  dateReponse: string;
  statutValidation: string;
  modificationsDemandees: string;
  lettreInteret: string;
  engagementObtenu: string;
  observations: string;
  porteursAdmis: string;
  porteurRetenu: string;
  participationUsd: string | null;
  statutSuivi: StatutSuivi;
  statut: string;
  phase: string;
  publie: boolean;
  horsLigne: boolean;
  guichetSuivi: string | null;
  institutionRequise: boolean;
  validationsEntreprise: number;
  validationsInstitution: number;
  validationsEnAttente: number;
  responsableId: string | null;
  responsable: string | null;
}

export interface Portefeuille {
  responsableId: string | null;
  responsable: string;
  guichets: string[];
  sujets: number;
  apportTotalUsd: number;
  parStatut: Record<StatutSuivi, number>;
}

export interface Synthese {
  parStatut: { statut: StatutSuivi; libelle: string; nombre: number; part: number }[];
  total: number;
  partValideeProgramme: number;
  lettresInteret: number;
  parGuichet: { guichet: string; cahiers: number; valides: number; apportEngageUsd: number; apportTotalUsd: number }[];
  totauxGuichets: { cahiers: number; valides: number; apportEngageUsd: number; apportTotalUsd: number };
  sujetsPortesEntreprise: number;
  participationConvenueUsd: string | null;
  portefeuilles: Portefeuille[];
}

export interface Repartition {
  cle: string;
  libelle: string;
  nombre: number;
}

export interface InvitationsStats {
  destinataires: number;
  aEnvoyer: number;
  envoyees: number;
  echecs: number;
  opposition: number;
  relances: number;
  consultees: number;
  utilisees: number;
  repondues: number;
  tauxConsultation: number | null;
  tauxReponse: number | null;
}

export interface Indicateurs {
  total: number;
  parStatut: Repartition[];
  parPhase: Repartition[];
  parStatutSuivi: Repartition[];
  parGuichet: Repartition[];
  parProvince: Repartition[];
  invitations: InvitationsStats;
  programme: {
    validesProgramme: number;
    valides: number;
    finances: number;
    partSurValides: number | null;
    partSurFinances: number | null;
    plafond: number;
    seuilAlerte: number;
    alerte: boolean;
  };
  apport: {
    engageUsd: number;
    sourceEngage: string;
    enveloppeExerciceUsd: number | null;
    restantUsd: number | null;
    siTousValidesUsd: number;
    restantAEngagerUsd: number;
  };
  mpmeCapables: number | null;
  lettresInteret: number | null;
  sujetsPortesEntreprises: number;
  participationConvenueUsd: string | null;
}

export type CampagneStatut = "BROUILLON" | "ENVOYEE" | "ANNULEE";

export const CAMPAGNE_STATUT_LABELS: Record<CampagneStatut, string> = {
  BROUILLON: "Brouillon",
  ENVOYEE: "Envoyée",
  ANNULEE: "Annulée",
};

export const BASE_LEGALE_LABELS: Record<string, string> = {
  CONSENTEMENT: "Consentement des personnes concernées",
  INTERET_LEGITIME: "Intérêt légitime (prospection professionnelle B2B)",
  MISSION_INTERET_PUBLIC: "Mission d'intérêt public du Programme",
  CONTRAT: "Exécution d'une convention ou d'un partenariat",
};

export const INVITATION_STATUT_LABELS: Record<string, string> = {
  A_ENVOYER: "À envoyer",
  ENVOYEE: "Envoyée",
  ECHEC: "Échec d'envoi",
  OPPOSITION: "Désinscrite",
  ANNULEE: "Annulée",
};

export const TYPE_CONTACT_LABELS: Record<string, string> = {
  ENTREPRISE: "Entreprise",
  INSTITUTION: "Institution",
  FEDERATION: "Fédération",
  CHAMBRE: "Chambre de commerce",
  REGIE: "Régie",
  AUTRE: "Autre",
};

export interface Campagne {
  id: string;
  nom: string;
  statut: CampagneStatut;
  baseLegale: string;
  baseLegaleDetails: string;
  origineFichier: string;
  sujetsCodes: string[];
  guichets: string[];
  province: string;
  lien: "SUJETS" | "SECTEUR";
  relancesActives: boolean;
  nbLignes: number;
  creeLe: string;
  lanceeLe: string | null;
  annuleeLe: string | null;
  statistiques: InvitationsStats;
  rejets?: { ligne: number; motif: string }[];
  sujets?: string[];
}

export interface Destinataire {
  id: string;
  organisation: string;
  emailMasque: string;
  typeContact: string;
  province: string;
  compteExistant: boolean;
  statut: string;
  envoyeeLe: string | null;
  relances: number;
  consulteeLe: string | null;
  utiliseeLe: string | null;
  expireLe: string | null;
}

export interface InvitationPublique {
  campagne: string;
  organisation: string;
  expireLe: string;
  sujets: { code: string; titre: string; guichet: string; province: string; apportUsd: number }[];
}

export const usd = (n: number | string | null | undefined): string =>
  n === null || n === undefined || n === "" ? "Non disponible" : `${Number(n).toLocaleString("fr-FR")} USD`;

export const pct = (n: number | null | undefined): string =>
  n === null || n === undefined ? "Non disponible" : `${(n * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;

export const shortDate = (iso: string | null | undefined): string =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "";

/** Paramètres de filtre partagés par le tableau, la synthèse, les indicateurs et les exports. */
export interface FiltresSuivi {
  q: string;
  guichet: string;
  statutSuivi: string;
  province: string;
  niveau: string;
  recueil: string;
  responsable: string;
}

export const FILTRES_VIDES: FiltresSuivi = { q: "", guichet: "", statutSuivi: "", province: "", niveau: "", recueil: "", responsable: "" };

/** Offres d'appui reçues sur les sujets (`GET /admin/sujets-suivi/appuis`). */
export type NatureAppui = "ENCADRER" | "PORTER" | "CO_PORTER" | "ACCUEILLIR_ESSAIS" | "CONTRIBUER";

export const NATURE_APPUI_LABELS: Record<NatureAppui, string> = {
  ENCADRER: "Encadrement",
  PORTER: "Portage",
  CO_PORTER: "Co-portage",
  ACCUEILLIR_ESSAIS: "Accueil des essais",
  CONTRIBUER: "Contribution de partenaire",
};

export interface OffreAppui {
  id: string;
  sujet: { code: string; titre: string; guichet: string | null };
  nature: NatureAppui;
  natureLabel: string;
  statut: "ACTIVE" | "RETIREE";
  statutLabel: string;
  contributions: { value: string; label: string }[];
  message: string;
  acteur: { id: string; fullName: string; email: string; organisation: string };
  creeLe: string;
  modifieLe: string;
}
