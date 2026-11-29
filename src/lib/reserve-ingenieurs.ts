/**
 * Réserve des ingénieurs du transfert technologique (note GCL-SITE-2026-11-RIT, livrable du 30 novembre 2026) : profil
 * « Ingénieur, Réserve du transfert » (rôle RESERVE_ENGINEER), fiche FE-GCL-INGENIEUR-2026 en huit étapes, pièces PDF,
 * recommandation de la PME, tableau de bord de l'ingénieur et écran minimal de l'administration.
 *
 * Les listes (secteurs, fonctions, langues, provinces...) et les textes à signer viennent du serveur (`catalog`) : une seule
 * source de vérité, `backend/reserve_ingenieurs/catalog.py`.
 */

export const RESERVE_API = "/reserve-ingenieurs/mon-dossier";
export const RESERVE_ADMIN_API = "/admin/reserve-ingenieurs";
/** Espace connecté de l'ingénieur et formulaire. */
export const ENGINEER_SPACE_PATH = "/ingenieur";
export const ENGINEER_FORM_PATH = "/ingenieur/candidature";
export const ENGINEER_DATA_PATH = "/ingenieur/mes-donnees";
/** Adresse du bouton « Je candidate » de la page publique /reserve-ingenieurs. */
export const RESERVE_CANDIDATURE_PATH = "/reserve-ingenieurs/candidature";
/** Libellé du profil (le nom de la note comporte un tiret long, remplacé ici par des parenthèses). */
export const ENGINEER_PROFILE_LABEL = "Ingénieur (Réserve du transfert)";
export const DATA_PROTECTION_EMAIL = "protection.donnees@generationcontenulocal.cd";
export const PRIVACY_POLICY_PATH = "/confidentialite";

export type EngineerStatus =
  | "DRAFT"
  | "INSCRIT"
  | "VERIFIE"
  | "QUALIFIE"
  | "MOBILISABLE"
  | "EN_MISSION"
  | "REFERENT"
  | "SUSPENDU"
  | "EXCLU";

export interface Option {
  value: string;
  label: string;
}

export interface SlotInfo {
  code: string;
  label: string;
  required: boolean;
  help: string;
}

export interface Catalog {
  secteurs: Option[];
  maxSecteurs: number;
  fonctions: Option[];
  niveaux: Option[];
  autresLangues: Option[];
  sexes: Option[];
  nationalites: Option[];
  provinces: string[];
  diplomes: Option[];
  disponibilites: Option[];
  situations: Option[];
  liensPme: Option[];
  slots: SlotInfo[];
  maxFilesPerSlot: number;
  maxPieceBytes: number;
  allowedMimeTypes: string[];
  engagements: Option[];
  declarations: Option[];
  textsVersion: string;
  rccmExample: string;
  steps: { step: number; label: string }[];
  statuses: Option[];
}

/** Réponses de la fiche, par nom de champ (clés snake_case conservées telles quelles par l'API). */
export type Answers = Record<string, unknown>;

export interface Issue {
  field: string;
  step: number;
  message: string;
}

export interface Piece {
  id: string;
  slot: string;
  slotLabel: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  scanStatus: string;
  createdAt: string;
}

export interface StatusChange {
  fromStatus: EngineerStatus;
  toStatus: EngineerStatus;
  toStatusLabel: string;
  reason: string;
  changedBy?: string;
  createdAt: string;
}

export interface Dossier {
  id: string;
  status: EngineerStatus;
  statusLabel: string;
  editable: boolean;
  reference: string | null;
  canal: string;
  answers: Answers;
  pieces: Piece[];
  issues: Issue[];
  steps: { step: number; label: string; complete: boolean }[];
  path: { status: EngineerStatus; label: string; reached: boolean; current: boolean }[];
  nextStep: string;
  recommendation: { state: string; label: string; companyName: string; letterUploaded: boolean };
  history: StatusChange[];
  submittedAt: string | null;
  updatedAt: string;
}

export interface Overview {
  account: { fullName: string; email: string; phone: string };
  window: { isOpen: boolean; opensAt: string; opensLabel: string; firstWaveLabel: string };
  catalog: Catalog;
  dossier: Dossier | null;
  deletionRequest: { status: string; statusLabel: string; createdAt: string } | null;
}

export interface AdminItem {
  id: string;
  reference: string;
  status: EngineerStatus;
  statusLabel: string;
  fullName: string;
  sex: string;
  province: string;
  sectors: string[];
  sectorLabels: string[];
  diplomaLevel: string;
  pmeName: string;
  pmeExcluded: boolean;
  recommendationState: string;
  piecesCount: number;
  canal: string;
  submittedAt: string;
}

export interface AdminList {
  counts: { drafts: number; submitted: number; byStatus: Record<string, number> };
  statuses: Option[];
  page: number;
  pageSize: number;
  pages: number;
  total: number;
  items: AdminItem[];
}

export interface AdminDetail extends Dossier {
  accountEmail: string;
  accountName: string;
  statusReason: string;
  pme: {
    id: string;
    name: string;
    rccm: string;
    recommendationsCount: number;
    excluded: boolean;
    excludedReason: string;
    confirmation: string;
    confirmationLabel: string;
    alerts: string[];
    signatoryName: string;
    signatoryFunction: string;
    phone: string;
    email: string;
    relationship: string;
    relationshipLabel: string;
    hostWilling: boolean;
  } | null;
  dataRequests: { kind: string; status: string; message: string; createdAt: string }[];
}

export interface PmeCard {
  id: string;
  name: string;
  rccm: string;
  idNat: string;
  taxNumber: string;
  recommendationsCount: number;
  excluded: boolean;
  excludedReason: string;
  excludedAt: string | null;
}

export const PME_ALERT_LABELS: Record<string, string> = {
  NOM_CANDIDAT_PROCHE_DU_DIRIGEANT: "Nom du candidat proche de celui d'un dirigeant signataire de la PME",
  NOMBRE_INHABITUEL_DE_RECOMMANDATIONS: "Nombre inhabituel de recommandations pour cette PME",
};

export function statusTone(status: string): "default" | "primary" | "success" | "warning" | "danger" | "muted" {
  if (status === "DRAFT") return "muted";
  if (status === "INSCRIT") return "primary";
  if (status === "SUSPENDU" || status === "EXCLU") return "danger";
  return "success";
}

export function formatBytes(size: number): string {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} Ko`;
  return `${(size / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Kinshasa" }).format(new Date(value));
}

// --- Canal d'arrivée (?canal= des QR codes, note chapitre 1.1) -------------------------------------------------------------

const CANAL_KEY = "gcl_rit_canal";
const CANAL_FORMAT = /^[A-Z0-9_-]{1,16}$/;

export function normalizeCanal(value: string | null | undefined): string | null {
  const text = (value ?? "").trim().toUpperCase();
  return CANAL_FORMAT.test(text) ? text : null;
}

/** Garde le canal dans le navigateur le temps de créer le compte et de valider l'adresse (le serveur conserve le premier). */
export function storeCanal(value: string | null | undefined): void {
  const canal = normalizeCanal(value);
  if (!canal) return;
  try {
    window.localStorage.setItem(CANAL_KEY, canal);
  } catch {
    // Stockage indisponible (navigation privée) : le canal reste dans l'adresse du formulaire.
  }
}

export function readStoredCanal(): string | null {
  try {
    return normalizeCanal(window.localStorage.getItem(CANAL_KEY));
  } catch {
    return null;
  }
}

export function clearStoredCanal(): void {
  try {
    window.localStorage.removeItem(CANAL_KEY);
  } catch {
    // Rien à faire.
  }
}

export function withCanal(path: string, canal: string | null | undefined): string {
  const code = normalizeCanal(canal);
  return code ? `${path}?canal=${encodeURIComponent(code)}` : path;
}
