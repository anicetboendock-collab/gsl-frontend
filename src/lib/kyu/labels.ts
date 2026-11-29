import type { ApplicantStatusCode, DossierStatus, PieceKind } from "@/lib/kyu/types";

type Tone = "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted";

/**
 * Vocabulaire du demandeur (KYU-NOT-04) : le libelle affiche est toujours celui
 * renvoye par l'API (`label`) ; seule la couleur du badge est choisie ici.
 */
export const APPLICANT_STATUS_TONE: Record<ApplicantStatusCode, Tone> = {
  BROUILLON: "muted",
  SOUMIS: "primary",
  COMPLEMENT_DEMANDE: "warning",
  VALIDE: "success",
  REJETE: "danger",
  CLOS: "muted",
  DESACTIVE: "danger",
};

/** Etats internes : ecrans des agents uniquement. */
export const DOSSIER_STATUS_LABELS: Record<DossierStatus, { label: string; tone: Tone }> = {
  DRAFT: { label: "Brouillon", tone: "muted" },
  SUBMITTED: { label: "Soumis", tone: "primary" },
  IN_REVIEW: { label: "En revue", tone: "accent" },
  COMPLEMENT_REQUESTED: { label: "Complément demandé", tone: "warning" },
  PENDING_COUNTER_VALIDATION: { label: "À contre-valider", tone: "warning" },
  VALIDATED: { label: "Validé", tone: "success" },
  REJECTED: { label: "Rejeté", tone: "danger" },
  CLOSED: { label: "Clos", tone: "muted" },
  REVOKED: { label: "Révoqué", tone: "danger" },
};

export const PIECE_LABELS: Record<PieceKind, string> = {
  ID_FRONT: "Pièce d'identité (recto)",
  ID_BACK: "Pièce d'identité (verso)",
  STUDENT_CARD_FRONT: "Carte d'étudiant (recto)",
  STUDENT_CARD_BACK: "Carte d'étudiant (verso)",
  ATTESTATION: "Attestation de fréquentation",
  TRANSCRIPT: "Relevé de cotes",
  VIDEO: "Vidéo de présence",
};

/** KYU-REV-07 : motifs internes codes (jamais montres au demandeur). */
export const REJECT_REASONS: { code: string; label: string }[] = [
  { code: "INVALID_DOCUMENT", label: "Pièce invalide" },
  { code: "IDENTITY_MISMATCH", label: "Incohérence d'identité" },
  { code: "PRESENCE_FAILURE", label: "Échec de présence" },
  { code: "STUDENT_STATUS_NOT_PROVEN", label: "Statut étudiant non prouvé" },
  { code: "DOCUMENT_FRAUD", label: "Fraude documentaire" },
  { code: "DUPLICATE", label: "Doublon" },
  { code: "EXCLUSION", label: "Exclusion" },
];

export const PROPOSAL_LABELS: Record<string, string> = {
  VALIDATE_WITH_ALERT: "Validation avec alerte levée",
  VALIDATE_BY_SUPERVISOR: "Validation instruite par un superviseur",
  REJECT: "Rejet",
};

export const EXCLUSION_KIND_LABELS: Record<string, string> = {
  ID_NUMBER: "Numéro de pièce",
  PHONE: "Téléphone",
  EMAIL: "E-mail",
  DEVICE: "Empreinte de l'appareil",
  STUDENT_NUMBER: "Matricule",
};

export const AGENT_ROLE_LABELS: Record<string, string> = {
  KYU_VERIFIER: "Vérificateur KYU",
  KYU_SUPERVISOR: "Superviseur KYU",
};

export const DIVISION_LEVEL_LABELS: Record<string, string> = {
  PROVINCE: "Province",
  VILLE: "Ville",
  TERRITOIRE: "Territoire",
  COMMUNE: "Commune",
  SECTEUR: "Secteur",
  CHEFFERIE: "Chefferie",
};

const dateFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const dateTimeFormatter = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : dateFormatter.format(d);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : dateTimeFormatter.format(d);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} Kio`;
  return `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} Mio`;
}

/** Annee academique en cours, AAAA-AAAA (rentree au 1er septembre). */
export function currentAcademicYear(today = new Date()): string {
  const y = today.getFullYear();
  return today.getMonth() >= 8 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}
