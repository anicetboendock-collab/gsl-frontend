/**
 * Tableaux de bord (dossier des contenus v1.8 puis v3.1, Partie C) : types et requetes des messages
 * de presentation et de bienvenue et de l'espace « Mes documents ». Les textes et les regles sont calcules par le
 * serveur (`/api/v1/tableau-de-bord/<espace>/...`).
 */

export type DashboardSpace =
  | "etudiant"
  | "chercheur"
  | "pme"
  | "donneur-ordre"
  | "entreprise"
  | "professeur"
  | "centre-recherche"
  | "detenteur"
  | "partenaire"
  | "institution"
  | "particulier"
  | "parrain";

/** Adresse de base de chaque espace dans le front. */
export const SPACE_BASE: Record<DashboardSpace, string> = {
  etudiant: "/etudiant",
  chercheur: "/chercheur",
  pme: "/tableau-de-bord/pme",
  "donneur-ordre": "/tableau-de-bord/donneur-ordre",
  entreprise: "/entreprise",
  professeur: "/professeur",
  "centre-recherche": "/centre-recherche",
  detenteur: "/detenteur",
  partenaire: "/partenaire",
  institution: "/institution",
  particulier: "/particulier",
  parrain: "/parrain",
};

export interface DashboardLink {
  label: string;
  href: string;
}

/** Message de presentation du profil (dossier v3.1) : premiere connexion, puis « À propos de mon espace ». */
export interface PresentationMessage {
  heading: string;
  title: string;
  paragraphs: string[];
  itemsIntro: string;
  items: string[];
  closing: string;
  signature: string;
}

export interface WelcomeData {
  space: DashboardSpace;
  firstLogin: boolean;
  firstSeenAt: string | null;
  /** Null pour les detenteurs de technologies (le dossier ne prevoit pas de message de presentation). */
  presentation: PresentationMessage | null;
  /** Null pour les partenaires et les institutions (le dossier ne prevoit pas de message de bienvenue). */
  welcome: {
    title: string;
    paragraphs: string[];
    stepsIntro: string;
    steps: string[];
    closing: string;
    buttons: DashboardLink[];
  } | null;
  short: { text: string; stage: string; action: string | null; link: DashboardLink } | null;
}

/** COMING_SOON : « À paraître » ; ON_REQUEST : « Sur demande » (jamais téléchargeable depuis un tableau de bord). */
export type ConsultStatus = "AVAILABLE" | "COMING_SOON" | "ON_REQUEST";

export interface ConsultItem {
  code: string;
  title: string;
  kind: "library" | "public" | "tool" | "template" | "link" | "request";
  status: ConsultStatus;
  href: string | null;
  fileName?: string;
  version?: string | null;
  description?: string | null;
  companion: { code: string; title: string; status: ConsultStatus; href: string | null } | null;
  /** Plusieurs fichiers sur la même ligne (« Notes méthodologiques ISF et IIAC »). */
  links?: DashboardLink[];
  /** Encadré « À quoi sert ce document ? » (MPME et donneurs d'ordre). */
  purpose?: string[] | null;
}

export type PieceStatus = "TO_SUBMIT" | "PROVIDED" | "IN_REVIEW" | "VALIDATED" | "CORRECTION";

export interface PieceDocument {
  id: string;
  originalName: string;
  sizeBytes: number;
  mimeType: string;
  scanStatus: string;
  createdAt: string;
}

export interface RequiredPiece {
  code: string;
  label: string;
  nature: "admin" | "travaux";
  optional: boolean;
  formats: string[];
  formatsLabel: string;
  maxBytes: number;
  maxSizeLabel: string;
  status: PieceStatus;
  statusLabel: string;
  reason: string | null;
  reuseLabel: string | null;
  canUpload: boolean;
  lockedReason: string | null;
  hint: string | null;
  /** Fiche ou formulaire à télécharger pour préparer la pièce. */
  download?: DashboardLink | null;
  purpose?: string[] | null;
  document: PieceDocument | null;
  submittedAt: string | null;
  reviewedAt: string | null;
}

export type OfficialStatus = "VALID" | "EXPIRED" | "REVOKED";

export interface OfficialDocument {
  id: string;
  number: string;
  verificationCode: string;
  kind: string;
  kindLabel: string;
  title: string;
  object: string;
  holderName: string;
  issuedAt: string;
  validUntil: string | null;
  status: OfficialStatus;
  statusLabel: string;
  revokedAt: string | null;
  revocationReason: string | null;
  hasAttachment: boolean;
  sourceType: string | null;
}

export interface OfficialDocumentAdmin extends OfficialDocument {
  holderId: string;
  holderEmail: string;
  contentHash: string;
  issuedByName: string | null;
}

export interface StudentWork {
  id: string;
  studentName: string;
  pieceLabel: string;
  pieceCode: string;
  status: string;
  statusLabel: string;
  fileName: string;
  submittedAt: string;
  href: string;
}

export interface MyDocuments {
  space: DashboardSpace;
  profile: string;
  /** « Vous remplissez une fois, vous vous en servez partout. » (MPME et donneurs d'ordre). */
  onceMessage?: string | null;
  purposeSheet?: DashboardLink | null;
  consult: ConsultItem[];
  pieces: RequiredPiece[];
  official: {
    sections: { kind: string; label: string; purpose?: string[] | null; documents: OfficialDocument[] }[];
    others: OfficialDocument[];
  };
  studentWorks: StudentWork[] | null;
}

export interface PieceSubmission {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  profile: string;
  pieceCode: string;
  pieceLabel: string;
  status: "IN_REVIEW" | "VALIDATED" | "CORRECTION" | "REPLACED";
  statusLabel: string;
  reason: string | null;
  document: PieceDocument;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface PublicVerification {
  code: string;
  holder: string;
  title: string;
  object: string;
  issuedAt: string;
  validUntil: string | null;
  status: OfficialStatus;
  statusLabel: string;
}

export const PIECE_STATUS_TONE: Record<PieceStatus, "default" | "primary" | "success" | "warning" | "danger" | "muted"> = {
  TO_SUBMIT: "muted",
  PROVIDED: "success",
  IN_REVIEW: "primary",
  VALIDATED: "success",
  CORRECTION: "danger",
};

export const OFFICIAL_STATUS_TONE: Record<OfficialStatus, "success" | "warning" | "danger"> = {
  VALID: "success",
  EXPIRED: "warning",
  REVOKED: "danger",
};

/** Libelles d'espace pour l'administration. */
export const PROFILE_LABELS: Record<string, string> = {
  candidat: "Étudiant ou chercheur",
  pme: "MPME",
  "donneur-ordre": "Donneur d'ordre",
  encadreur: "Encadreur",
  laboratoire: "Laboratoire",
  detenteur: "Détenteur de technologie",
  institution: "Institution publique",
  partenaire: "Partenaire financier",
  particulier: "Particulier",
  parrain: "Parrain",
};

export const SPACE_LABELS: Record<DashboardSpace, string> = {
  etudiant: "Étudiants",
  chercheur: "Chercheurs",
  pme: "MPME et start-up",
  "donneur-ordre": "Donneurs d'ordre",
  entreprise: "Entreprises",
  professeur: "Encadreurs",
  "centre-recherche": "Laboratoires",
  detenteur: "Détenteurs de technologies",
  partenaire: "Partenaires financiers",
  institution: "Institutions",
  particulier: "Particuliers",
  parrain: "Parrains",
};

/** Telechargement stable d'un document de la bibliotheque par son code (outils integres). */
export function libraryFileByCode(code: string): string {
  return `/api/v1/bibliotheque/code/${code}/fichier`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}

export function formatBytes(size: number): string {
  if (size < 1024) return `${size} o`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} Ko`;
  return `${(size / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}

/** Mention obligatoire des calculateurs TCO (note methodologique version 2026.10). */
export const TCO_INDICATIVE_NOTICE = "Outil indicatif, en attente de revue indépendante";
export const TCO_TOOL_VERSION = "2026.10";

/** Rubrique « Vos outils » (dossier v7.5) : textes et cartes servis par `/tableau-de-bord/<espace>/outils`. */
export interface ToolCard {
  code: string;
  /** Sigle ou nom de l'outil (titre) et sa signification (sous-titre). */
  title: string;
  subtitle: string | null;
  fullTitle: string;
  rubriques: { label: string; text: string }[];
  sigles: string[];
  href: string | null;
  hrefLabel: string | null;
  downloads: DashboardLink[];
  /** Faux : « Outil en cours d'intégration ». */
  integrated: boolean;
  indicativeNotice: string | null;
  status: string | null;
  updatedOn: string;
  isNew: boolean;
}

export interface GlossaryEntry {
  sigle: string;
  meaning: string;
  measures: string;
  audience: string;
}

export interface YourTools {
  space: DashboardSpace;
  profile: string;
  welcome: { title: string; paragraphs: string[]; rule: string } | null;
  glossary: GlossaryEntry[];
  cards: ToolCard[];
}
