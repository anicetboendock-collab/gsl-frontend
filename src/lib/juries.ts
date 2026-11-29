/**
 * Organisation des jurys et suivi-évaluation consolidé (dossier v3.1, Partie C, section 3) :
 * types des routes `/suivi-jurys/*` (responsable des jurys) et `/jurys/*` (membres d'un jury),
 * libellés et utilitaires partagés.
 */

import { apiClient } from "@/lib/api-client";

export type SessionKind = "JURY_SPECIAL" | "SELECTION_CANDIDATURES" | "BOOTCAMP_NMVF";
export type SessionMode = "PRESENTIEL" | "VISIO";
export type SessionStatus =
  | "PLANIFIEE"
  | "CONVOQUEE"
  | "EN_EVALUATION"
  | "PV_EN_SIGNATURE"
  | "PV_SIGNE"
  | "PUBLIEE"
  | "ANNULEE";
export type College =
  | "REFERENT_SCIENTIFIQUE"
  | "ENTREPRISE_PARTENAIRE"
  | "INVESTISSEUR"
  | "REGULATEUR"
  | "PROGRAMME";
export type CertificationStatus =
  | "A_TRANSMETTRE"
  | "TRANSMIS"
  | "EN_COURS"
  | "CERTIFIE"
  | "CERTIFIE_RESERVES"
  | "REFUSE";
export type DossierAccess =
  | "OK"
  | "ACKNOWLEDGEMENT_REQUIRED"
  | "CONFIDENTIALITY_REQUIRED"
  | "COI_DECLARATION_REQUIRED"
  | "RECUSED";
type Tone = "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted";

export const KIND_LABELS: Record<SessionKind, string> = {
  JURY_SPECIAL: "Jury Spécial",
  SELECTION_CANDIDATURES: "Sélection des candidatures",
  BOOTCAMP_NMVF: "Bootcamp industriel NMVF",
};

export const STATUS: Record<SessionStatus, { label: string; tone: Tone }> = {
  PLANIFIEE: { label: "Planifiée", tone: "muted" },
  CONVOQUEE: { label: "Convocations envoyées", tone: "primary" },
  EN_EVALUATION: { label: "En évaluation", tone: "accent" },
  PV_EN_SIGNATURE: { label: "PV en signature", tone: "warning" },
  PV_SIGNE: { label: "PV signé", tone: "success" },
  PUBLIEE: { label: "Décisions publiées", tone: "success" },
  ANNULEE: { label: "Annulée", tone: "danger" },
};

export const COLLEGE_LABELS: Record<College, string> = {
  REFERENT_SCIENTIFIQUE: "Référent scientifique",
  ENTREPRISE_PARTENAIRE: "Entreprise partenaire",
  INVESTISSEUR: "Investisseur",
  REGULATEUR: "Régulateur",
  PROGRAMME: "Représentant du Programme",
};

export const CERTIFICATION_LABELS: Record<CertificationStatus, string> = {
  A_TRANSMETTRE: "À transmettre",
  TRANSMIS: "Transmis au cabinet",
  EN_COURS: "Vérification en cours",
  CERTIFIE: "Certifié",
  CERTIFIE_RESERVES: "Certifié avec réserves",
  REFUSE: "Certification refusée",
};

export const ACCESS_LABELS: Record<DossierAccess, string> = {
  OK: "Accessible",
  ACKNOWLEDGEMENT_REQUIRED: "Accusé de réception requis",
  CONFIDENTIALITY_REQUIRED: "Engagement de confidentialité requis",
  COI_DECLARATION_REQUIRED: "Déclaration de conflit d'intérêts requise",
  RECUSED: "Retiré(e) de l'évaluation",
};

export interface Criterion {
  code: string;
  label: string;
  max: number;
}

export interface ScoreItem {
  criterion: string;
  value: number;
}

export interface SessionItem {
  id: string;
  reference: string;
  kind: SessionKind;
  kindLabel: string;
  title: string;
  scheduledAt: string;
  endsAt: string | null;
  mode: SessionMode;
  modeLabel: string;
  place: string;
  videoLink: string;
  status: SessionStatus;
  statusLabel: string;
  membersCount?: number;
  dossiersCount?: number;
  compositionComplete?: boolean;
}

export interface CollegeCount {
  college: College;
  label: string;
  required: number;
  present: number;
}

export interface MemberState {
  convocation: { number: number; sentAt: string; acknowledgedAt: string | null } | null;
  confidentialityAt: string | null;
  coi: {
    complete: boolean;
    declaredAt: string | null;
    conflictDossierIds: string[];
    uncoveredDossierIds: string[];
  };
}

export interface MemberRow extends MemberState {
  id: string;
  user: { id: string; fullName: string; email?: string };
  college: College;
  collegeLabel: string;
  hasVote: boolean;
  organisation: string;
  isPresident: boolean;
  withdrawnAt: string | null;
  withdrawnReason: string;
  signedAt: string | null;
}

export interface Decision {
  id: string;
  outcome: string;
  outcomeLabel: string;
  average: string | null;
  evaluationsCount: number;
  votesFor: number | null;
  votesAgainst: number | null;
  abstentions: number | null;
  motivation: string;
  createdAt: string;
}

export interface DossierRow {
  id: string;
  order: number;
  title: string;
  candidateName: string;
  summary: string;
  followUpId: string | null;
  applicationId: string | null;
  participantId: string | null;
  hasDocument: boolean;
  recusals: { memberId: string; memberName: string; reason: string }[];
  evaluations: {
    memberId: string;
    memberName: string;
    total: string;
    comment: string;
    scores: ScoreItem[];
    counted: boolean;
    createdAt: string;
  }[];
  stats: {
    eligibleVoters: number;
    evaluations: number;
    excludedEvaluations: number;
    quorum: number;
    average: string | null;
  };
  decision: Decision | null;
}

/** Contenu figé du procès-verbal (clés en français, telles que signées). */
export interface MinutesContent {
  numero: string;
  session: { reference: string; typeLibelle: string; titre: string; date: string; modalite: string; lieu: string };
  membres: { membreId: string; nom: string; collegeLibelle: string; voixDeliberative: boolean; president: boolean; organisation: string }[];
  dossiers: {
    dossierId: string;
    titre: string;
    candidat: string;
    moyenne: string | null;
    evaluations: number;
    retraits: string[];
    decisionLibelle: string;
    motivation: string;
  }[];
  preparePar: string;
  prepareLe: string;
}

export interface Minutes {
  id: string;
  number: string;
  contentHash: string;
  content: MinutesContent;
  preparedBy: { id: string; fullName: string };
  createdAt: string;
  signatures: { memberId: string; signerName: string; signedHash: string; signedAt: string }[];
  requiredSigners: { memberId: string; fullName: string; signed: boolean }[];
  complete: boolean;
}

export interface Certification {
  id: string;
  firm: string;
  status: CertificationStatus;
  statusLabel: string;
  dueDate: string;
  overdue: boolean;
  transmittedAt: string | null;
  certifiedAt: string | null;
  comment: string;
  hasReport: boolean;
  events: { status: CertificationStatus; statusLabel: string; comment: string; actor: string; createdAt: string }[];
}

export interface Grid {
  id: string;
  kind: SessionKind;
  version: number;
  criteria: Criterion[];
  note: string;
  isActive: boolean;
  createdAt: string;
}

export interface SessionDetail extends SessionItem {
  notes: string;
  cancelledReason: string;
  publishedAt: string | null;
  createdAt: string;
  grid: Grid;
  outcomes: { value: string; label: string }[];
  composition: {
    complete: boolean;
    colleges: CollegeCount[];
    votingMembers: number;
    minVotingMembers: number;
    missing: CollegeCount[];
    issues: string[];
  };
  members: MemberRow[];
  dossiers: DossierRow[];
  minutes: Minutes | null;
  certification: Certification | null;
  alerts: string[];
}

export interface Overview {
  sessions: SessionItem[];
  upcoming: SessionItem[];
  alerts: { sessionId: string; reference: string; title: string; message: string }[];
  counts: Record<SessionStatus, number>;
}

export interface MemberCandidate {
  id: string;
  fullName: string;
  email: string;
  roles: string[];
  suggestedCollege: College | null;
}

export interface AvailableDossier {
  id: string;
  type: "FOLLOW_UP" | "APPLICATION";
  title: string;
  candidateName: string;
  guichet: string;
}

export interface MyEvaluation {
  total: string;
  comment: string;
  scores: ScoreItem[];
  createdAt: string;
}

export interface MemberSession extends SessionItem {
  cancelledReason: string;
  me: MemberState & {
    memberId: string;
    college: College;
    collegeLabel: string;
    hasVote: boolean;
    isPresident: boolean;
  };
  confidentialityText: string;
  confidentialityVersion: string;
  confidentialityHash: string;
  composition: { fullName: string; college: College; collegeLabel: string; hasVote: boolean; isPresident: boolean }[];
  dossiersCount: number;
  dossiers: {
    id: string;
    title: string;
    candidateName: string;
    access: DossierAccess;
    decided: boolean;
    myEvaluation: MyEvaluation | null;
  }[];
  grid: { version: number; criteria: Criterion[] };
  minutes: {
    number: string;
    contentHash: string;
    content: MinutesContent;
    createdAt: string;
    signatures: { signerName: string; signedAt: string }[];
    mySignatureAt: string | null;
    isPreparer: boolean;
    canSign: boolean;
    complete: boolean;
  } | null;
}

export interface MemberDossier {
  id: string;
  sessionId: string;
  sessionTitle: string;
  sessionStatus: SessionStatus;
  title: string;
  candidateName: string;
  summary: string;
  details: Record<string, string>;
  hasDocument: boolean;
  grid: { version: number; criteria: Criterion[] };
  canScore: boolean;
  myEvaluation: MyEvaluation | null;
}

export interface Indicator {
  code: string;
  label: string;
  dispositif: string;
  dispositifLabel: string;
  available: boolean;
  value: number | null;
  target: string | null;
  targetNote: string;
  rate: number | null;
}

export interface CostRow {
  dispositif: string;
  label: string;
  available: boolean;
  message?: string;
  spending: { currency: string; amount: string }[];
  costs: { label: string; results: number; currency: string; amount: string | null }[];
}

export interface ActivityReport {
  id: string;
  title: string;
  periodStart: string;
  periodEnd: string;
  fileHash: string;
  dataHash: string;
  generatedBy: string;
  createdAt: string;
}

export interface ResultsFramework {
  period: string;
  computedAt: string;
  indicators: Indicator[];
  pmeAvailable: boolean;
  pmeMessage: string;
  bootcamp: Record<string, number>;
  jurys: Record<string, number>;
  costPerResult: CostRow[];
  reports: ActivityReport[];
  canConfigure: boolean;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  return new Date(value).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Valeur d'un champ `datetime-local` (heure locale) à partir d'une date ISO. */
export function toLocalInput(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function sessionPlace(s: Pick<SessionItem, "mode" | "place" | "videoLink">): string {
  if (s.mode === "VISIO") return s.videoLink ? `Visioconférence` : "Visioconférence (lien à venir)";
  return s.place || "Lieu à préciser";
}

/** Télécharge un fichier protégé de l'API (jamais d'URL directe dans le DOM). */
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  const { blob, headers } = await apiClient.getBlob(path);
  const disposition = headers.get("content-disposition") ?? "";
  const match = /filename\*=UTF-8''([^;]+)/.exec(disposition);
  const name = match?.[1] ? decodeURIComponent(match[1]) : fallbackName;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
