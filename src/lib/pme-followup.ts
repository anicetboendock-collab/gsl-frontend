/**
 * Suivi-évaluation du Parcours MPME (tableau de bord interne PME_OFFICER, dossier v3.1 Partie C §2) :
 * types des réponses de `/api/v1/suivi-pme/*` (clés camelCase) et libellés.
 */

export type StepCode =
  | "INSCRIPTION"
  | "DIAGNOSTIC"
  | "MISE_A_NIVEAU"
  | "FORMATION"
  | "ATTESTATION"
  | "SUIVI_ANNUEL"
  | "REFERENCEMENT"
  | "CONTRATS";
export type ClosableStep = "DIAGNOSTIC" | "MISE_A_NIVEAU" | "FORMATION";
export type AlertKind = "ATTESTATION_A_RENOUVELER" | "PME_INACTIVE" | "PLAN_EN_RETARD";
export type DossierStatus = "PREPARE" | "SOUMIS" | "ACCORDEE" | "REFUSEE";
export type ActionStatus = "A_FAIRE" | "EN_COURS" | "REALISEE" | "ABANDONNEE";
export type TrainingStatus = "INSCRITE" | "SUIVIE" | "ABANDONNEE";
export type ReferralStatus = "TRANSMIS" | "RETENU" | "NON_RETENU";

export const STEP_LABELS: Record<StepCode, string> = {
  INSCRIPTION: "Inscription",
  DIAGNOSTIC: "Diagnostic IVP-MPME",
  MISE_A_NIVEAU: "Plan de mise à niveau",
  FORMATION: "Formations suivies",
  ATTESTATION: "Attestation GCL",
  SUIVI_ANNUEL: "Suivi annuel",
  REFERENCEMENT: "Référencement auprès des donneurs d'ordre",
  CONTRATS: "Contrats obtenus",
};
export const STEP_ORDER = Object.keys(STEP_LABELS) as StepCode[];
export const CLOSABLE_STEPS: ClosableStep[] = ["DIAGNOSTIC", "MISE_A_NIVEAU", "FORMATION"];

export const CLASS_LABELS: Record<string, string> = {
  A: "A : Exemplaire (85 et plus)",
  B: "B : Conformité conditionnelle (60 à 84)",
  C: "C : Risque élevé (35 à 59)",
  D: "D : Non conforme (moins de 35)",
  DISQUALIFIE: "Disqualifiée (verrou)",
  NON_DIAGNOSTIQUEE: "Sans diagnostic validé",
};
export const CLASS_TONES: Record<string, "success" | "primary" | "warning" | "danger" | "muted"> = {
  A: "success",
  B: "primary",
  C: "warning",
  D: "danger",
  DISQUALIFIE: "danger",
};

export const ALERT_LABELS: Record<AlertKind, string> = {
  ATTESTATION_A_RENOUVELER: "Attestation à renouveler",
  PME_INACTIVE: "MPME inactive",
  PLAN_EN_RETARD: "Plan de mise à niveau en retard",
};

export const DOSSIER_STATUS_LABELS: Record<DossierStatus, string> = {
  PREPARE: "En préparation",
  SOUMIS: "Soumis à l'Incubateur",
  ACCORDEE: "Attestation accordée",
  REFUSEE: "Attestation refusée",
};
export const DOSSIER_TONES: Record<DossierStatus, "muted" | "warning" | "success" | "danger"> = {
  PREPARE: "muted",
  SOUMIS: "warning",
  ACCORDEE: "success",
  REFUSEE: "danger",
};

export const ACTION_STATUS_LABELS: Record<ActionStatus, string> = {
  A_FAIRE: "À faire",
  EN_COURS: "En cours",
  REALISEE: "Réalisée",
  ABANDONNEE: "Abandonnée",
};
export const ACTION_AREAS: Record<string, string> = {
  LEGAL: "Documents légaux",
  FISCAL_SOCIAL: "Obligations fiscales et sociales",
  GOUVERNANCE: "Gouvernance",
  QUALITE: "Qualité",
  SECURITE: "Sécurité",
  COMPTABILITE: "Tenue des comptes",
  AUTRE: "Autre",
};
export const TRAINING_STATUS_LABELS: Record<TrainingStatus, string> = {
  INSCRITE: "Inscrite",
  SUIVIE: "Suivie",
  ABANDONNEE: "Abandonnée",
};
export const REFERRAL_STATUS_LABELS: Record<ReferralStatus, string> = {
  TRANSMIS: "Dossier transmis",
  RETENU: "Fournisseur retenu",
  NON_RETENU: "Non retenu",
};

export interface PmeFile {
  id: string;
  fileName: string;
  sizeBytes: number;
  href: string;
}
export interface StepRef {
  code: StepCode;
  label: string;
}
export interface PmeAlert {
  kind: AlertKind;
  label: string;
  message: string;
  dueDate: string | null;
}
export interface PmeAttestation {
  id: string;
  number: string;
  issuedAt: string;
  validUntil: string | null;
  status: "VALID" | "EXPIRED" | "REVOKED";
  statusLabel: string;
  daysLeft: number | null;
}

export interface PmeItem {
  id: string;
  entity: {
    id: string;
    name: string;
    sector: string | null;
    territory: string | null;
    rccm?: string | null;
    nif?: string | null;
    arspNumber?: string | null;
  };
  step: StepRef;
  nextStep: StepRef | null;
  classification: string | null;
  classificationLabel: string | null;
  score: string | null;
  diagnosticsCount: number;
  attestation: PmeAttestation | null;
  upgrade: { total: number; done: number; remaining: number; overdue: number };
  alerts: PmeAlert[];
  registeredAt: string;
  lastActivityAt: string;
}

export interface Closure {
  id: string;
  step: ClosableStep;
  outcome: "VALIDEE" | "REJETEE";
  outcomeLabel: string;
  motivation: string;
  validatedBy: string;
  createdAt: string;
  pieceIds: string[];
}
export interface StepRow {
  code: StepCode;
  label: string;
  completedAt: string | null;
  closable: boolean;
  piecesCount?: number;
  canValidate?: boolean;
  lastClosure?: Closure | null;
}
export interface StepPiece {
  id: string;
  step: ClosableStep;
  note: string | null;
  file: PmeFile;
  depositedBy: string;
  depositedAt: string;
  uploadedByPme: boolean;
  mine: boolean;
}
export interface UpgradeAction {
  id: string;
  order: number;
  title: string;
  area: string;
  areaLabel: string;
  dueDate: string;
  status: ActionStatus;
  statusLabel: string;
  doneOn: string | null;
  note: string | null;
  proof: PmeFile | null;
  isLate: boolean;
}
export interface AttestationDossier {
  id: string;
  status: DossierStatus;
  statusLabel: string;
  summary: string | null;
  classification: string | null;
  score: string | null;
  isRenewal: boolean;
  preparedBy: string;
  createdAt: string;
  submittedBy: string | null;
  submittedAt: string | null;
  decidedAt: string | null;
  decision: { outcome: "ACCORDEE" | "REFUSEE"; motivation: string; decidedBy: string; createdAt: string } | null;
  validUntil: string | null;
  officialDocumentNumber: string | null;
  pieces: { id: string; note: string | null; file: PmeFile; depositedBy: string; depositedAt: string }[];
  canDecide: boolean;
  canSubmit: boolean;
  journey?: { id: string; entityName: string };
}

export interface PmeDetail extends PmeItem {
  manager?: { fullName: string; email: string; phone: string | null };
  diagnostics: {
    id: string;
    period: string;
    score: string | null;
    classification: string;
    classificationLabel: string;
    validatedAt: string | null;
  }[];
  steps: StepRow[];
  pieces: StepPiece[];
  closures: Closure[];
  plan: {
    id: string;
    summary: string | null;
    targetClass: string | null;
    establishedOn: string;
    actions: UpgradeAction[];
  } | null;
  trainings: {
    id: string;
    title: string;
    provider: string | null;
    startDate: string;
    endDate: string | null;
    hours: number | null;
    status: TrainingStatus;
    statusLabel: string;
    certificate: PmeFile | null;
  }[];
  annualReviews: {
    id: string;
    year: number;
    reviewDate: string;
    summary: string;
    recommendations: string | null;
    reviewedBy: string | null;
  }[];
  referrals: {
    id: string;
    principalName: string;
    referredOn: string;
    status: ReferralStatus;
    statusLabel: string;
    note: string | null;
  }[];
  contracts: {
    id: string;
    title: string;
    principalName: string;
    signedOn: string;
    amount: string | null;
    currency: string | null;
    proof: PmeFile | null;
  }[];
  jobs: { year: number; jobsCount: number; note: string | null }[];
  attestationDossiers: AttestationDossier[];
  documents: {
    pmePieces: { code: string; label: string; status: string; file: PmeFile; submittedAt: string }[];
    official: {
      id: string;
      kind: string;
      label: string;
      number: string;
      issuedAt: string;
      validUntil: string | null;
      status: string;
    }[];
  };
  events: { id: string; kind: string; summary: string; actor: string | null; createdAt: string }[];
  viewer: { canManage: boolean; canDecide: boolean };
}

export interface PmeIndicators {
  pmeTotal: number;
  byStep: { step: StepCode; label: string; count: number }[];
  byClass: { class: "A" | "B" | "C" | "D"; count: number }[];
  notDiagnosed: number;
  averageClassProgression: number;
  classProgressionSample: number;
  averageDelays: { step: StepCode; label: string; averageDays: number | null; count: number }[];
  attested: number;
  attestationsIssued: number;
  referenced: number;
  contractsSigned: number;
  contractAmounts: { currency: string; total: string }[];
  jobsDeclared: number;
  costPerPme: {
    available: boolean;
    message?: string;
    accompanied?: number;
    amounts?: { currency: string; total: string; perPme: string | null }[];
  };
  alerts: { kind: AlertKind; label: string; count: number }[];
  facets: { sectors: { value: string; label: string }[]; territories: { value: string; label: string }[] };
}

export interface PmeAlertRow extends PmeAlert {
  journeyId: string;
  entityName: string;
}

/** Montant décimal (chaîne de l'API) affiché à la française. */
export function formatAmount(value: string | null | undefined, currency?: string | null): string {
  if (value === null || value === undefined) return "-";
  const number = Number(value);
  const text = Number.isFinite(number) ? number.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) : value;
  return currency ? `${text} ${currency}` : text;
}

/** Chemin pour `apiClient` (préfixe `/api/v1` retiré). */
export function apiPath(href: string): string {
  return href.replace(/^\/api\/v1/, "");
}
