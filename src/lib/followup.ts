/**
 * Suivi des boursiers et versements par livrable : types et libelles des reponses de
 * `/api/v1/suivis/*` et `/api/v1/admin/suivis/*`. Les montants sont ABSENTS des reponses
 * destinees a l'encadreur et au centre (sauf decision du Programme) : tous les champs de
 * montant sont donc facultatifs.
 */

export type Tone = "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted";

export type FollowUpStatus = "EN_PREPARATION" | "CONVENTION_SIGNEE" | "EN_COURS" | "SUSPENDU" | "TERMINE" | "ABANDONNE";
export type DeliverableStatus = "A_VENIR" | "DEPOSE" | "EN_EVALUATION" | "A_CORRIGER" | "VALIDE" | "REJETE";
export type DeliverableType = "PLAN_RECHERCHE" | "RAPPORT_MI_PARCOURS" | "MEMOIRE" | "LIVRABLE_TECHNIQUE" | "AUTRE";
/** Dossier v3.1 : en attente, livrable deposé, validé (demande de paiement transmise), payé, refusé. */
export type TrancheStatus = "EN_ATTENTE" | "LIVRABLE_DEPOSE" | "VALIDE" | "PAYE" | "REFUSE";
export type FollowUpStep =
  | "CANDIDATURE"
  | "MISE_EN_RELATION"
  | "CONVENTION_SIGNEE"
  | "PLAN_RECHERCHE"
  | "MI_PARCOURS"
  | "LIVRABLE_FINAL"
  | "JURY_SPECIAL"
  | "ISSUE";
export type FollowUpOutcome = "CREATION_ENTREPRISE" | "EMBAUCHE" | "BOOTCAMP";
export type OpinionRole = "ENCADREUR" | "TUTEUR" | "CENTRE";
export type Recommendation = "VALIDER" | "CORRIGER" | "REJETER";
export type ViewerRole = "ADMIN" | "SCHOLAR" | "FUNDER" | "TUTOR" | "SUPERVISOR" | "CENTER";
export type FollowUpScope = "own" | "supervised" | "funded";

export interface Person {
  id: string;
  fullName: string;
  email?: string;
}

export interface Criterion {
  code: string;
  label: string;
  max: number;
}

export interface FollowUpHeader {
  id: string;
  status: FollowUpStatus;
  statusLabel: string;
  projectTitle: string;
  technicalObjective: string | null;
  guichet: { id: string; code: string; name: string };
  problem: { id: string; title: string; isAnonymous: boolean; company: { name: string } } | null;
  applicationId: string | null;
  scholar: Person;
  funder: { kind: "COMPANY" | "PROGRAMME"; name: string; companyId: string | null };
  supervisor: Person | null;
  researchCenter: { id: string; name: string; acronym: string | null } | null;
  tutor: { fullName: string; hasAccount: boolean; email?: string } | null;
  startDate: string | null;
  plannedEndDate: string | null;
  createdAt: string;
  tutorValidationRequired: boolean;
  promotion: string | null;
  officer?: Person | null;
  step: FollowUpStep;
  stepLabel: string;
  outcome: { code: FollowUpOutcome; label: string; decidedAt: string | null } | null;
  progress: { validated: number; total: number };
  nextDeliverable: { id: string; title: string; dueDate: string; status: DeliverableStatus } | null;
  lateCount: number;
  toReviewCount: number;
  totalAmount?: string;
  currency?: "USD" | "CDF";
  paidAmount?: string;
  remainingAmount?: string;
}

export interface FollowUpItem extends FollowUpHeader {
  viewerRole: ViewerRole;
  toPayCount?: number;
}

export interface Version {
  id: string;
  number: number;
  fileName: string;
  sizeBytes: number;
  note: string | null;
  depositedAt: string;
  href: string;
}

export interface Opinion {
  id: string;
  role: OpinionRole;
  roleLabel: string;
  authorName: string;
  versionNumber: number;
  scores: Record<string, number>;
  gridVersion: number;
  comment: string;
  recommendation: Recommendation;
  recommendationLabel: string;
  createdAt: string;
}

export interface Decision {
  id: string;
  outcome: "VALIDE" | "A_CORRIGER" | "REJETE";
  outcomeLabel: string;
  motivation: string;
  corrections: string | null;
  versionNumber: number;
  newDueDate: string | null;
  decidedAt: string;
}

export interface Payment {
  id: string;
  kind: "VERSEMENT" | "CONTREPASSATION";
  amount: string;
  currency: "USD" | "CDF";
  paidOn: string;
  means: "VIREMENT" | "MOBILE_MONEY" | "AUTRE" | "CIRCUIT_DEPENSE";
  meansLabel: string;
  reference: string | null;
  reason?: string | null;
  reversesId: string | null;
  isReversed: boolean;
  source: "MANUEL" | "FINANCE";
  sourceLabel: string;
  paymentRequestId: string | null;
  hasProof: boolean;
  proofHref: string | null;
  recordedAt: string;
}

export interface Deliverable {
  id: string;
  order: number;
  type: DeliverableType;
  typeLabel: string;
  title: string;
  expectedContent: string | null;
  dueDate: string;
  status: DeliverableStatus;
  statusLabel: string;
  isLate: boolean;
  correctionReason: string | null;
  validatedAt: string | null;
  versions: Version[];
  opinions: Opinion[];
  decisions: Decision[];
  expectedOpinions: OpinionRole[];
  missingOpinions: OpinionRole[];
  canDeposit: boolean;
  canGiveOpinion: boolean;
  canDecide: boolean;
  /** Validations du directeur de mémoire et (si la convention l'exige) du tuteur industriel. */
  supervision: { director: Recommendation | null; tutor: Recommendation | null; tutorRequired: boolean; complete: boolean };
  canValidateTranche: boolean;
  decisionBlockedReason: string | null;
  trancheAmount?: string;
  paidAmount?: string;
  remainingAmount?: string;
  trancheStatus?: TrancheStatus;
  trancheStatusLabel?: string;
  lastPaidOn?: string | null;
  payments?: Payment[];
  paymentRequest?: { id: string; status: string | null; requestedAt: string | null } | null;
}

export interface FollowUpEvent {
  id: string;
  kind: string;
  fromStatus: string | null;
  toStatus: string | null;
  reason: string | null;
  payload: Record<string, unknown>;
  actorName: string | null;
  createdAt: string;
}

export interface FollowUpDetail extends FollowUpHeader {
  convention: { reference: string | null; signedAt: string | null; hasDocument: boolean; href: string | null; fileName: string | null };
  grid: { version: number; criteria: Criterion[] };
  viewer: { role: ViewerRole; roles: ViewerRole[]; opinionRole: OpinionRole | null; amountsVisible: boolean; canMessage: boolean };
  deliverables: Deliverable[];
  amountsVisibleToSupervision?: boolean;
  planSumMatches?: boolean;
  allowedTransitions?: FollowUpStatus[];
  events?: FollowUpEvent[];
}

export interface FollowUpKpis {
  running: number;
  lateDeliverables: number;
  deliverablesToReview: number;
  tranchesToPay: number;
  tranchesToValidate: number;
  eligibleApplications: number;
  amounts: { currency: "USD" | "CDF"; committed: string; paid: string; remaining: string }[];
  facets: { guichets: { value: string; label: string }[]; funders: { value: string; label: string }[] };
}

export interface EligibleApplication {
  id: string;
  scholar: Person;
  applicantProfile: string;
  guichet: { id: string; code: string; name: string };
  problem: { id: string; title: string; company: { name: string } } | null;
  decidedAt: string | null;
}

export interface Grid {
  id: string;
  version: number;
  criteria: Criterion[];
  note: string | null;
  isActive: boolean;
  createdAt: string;
}

export const FOLLOWUP_STATUS: Record<FollowUpStatus, { label: string; tone: Tone }> = {
  EN_PREPARATION: { label: "En préparation", tone: "muted" },
  CONVENTION_SIGNEE: { label: "Convention signée", tone: "primary" },
  EN_COURS: { label: "En cours", tone: "accent" },
  SUSPENDU: { label: "Suspendu", tone: "warning" },
  TERMINE: { label: "Terminé", tone: "success" },
  ABANDONNE: { label: "Abandonné", tone: "danger" },
};

export const DELIVERABLE_STATUS: Record<DeliverableStatus, { label: string; tone: Tone }> = {
  A_VENIR: { label: "À venir", tone: "muted" },
  DEPOSE: { label: "Déposé", tone: "primary" },
  EN_EVALUATION: { label: "En évaluation", tone: "accent" },
  A_CORRIGER: { label: "À corriger", tone: "warning" },
  VALIDE: { label: "Validé", tone: "success" },
  REJETE: { label: "Rejeté", tone: "danger" },
};

export const TRANCHE_STATUS: Record<TrancheStatus, { label: string; tone: Tone }> = {
  EN_ATTENTE: { label: "En attente", tone: "muted" },
  LIVRABLE_DEPOSE: { label: "Livrable déposé", tone: "primary" },
  VALIDE: { label: "Validé", tone: "accent" },
  PAYE: { label: "Payé", tone: "success" },
  REFUSE: { label: "Refusé", tone: "danger" },
};

export const STEP_TONE: Record<FollowUpStep, Tone> = {
  CANDIDATURE: "muted",
  MISE_EN_RELATION: "muted",
  CONVENTION_SIGNEE: "primary",
  PLAN_RECHERCHE: "primary",
  MI_PARCOURS: "accent",
  LIVRABLE_FINAL: "accent",
  JURY_SPECIAL: "warning",
  ISSUE: "success",
};

export const OUTCOME_LABELS: Record<FollowUpOutcome, string> = {
  CREATION_ENTREPRISE: "Création d'entreprise",
  EMBAUCHE: "Embauche",
  BOOTCAMP: "Bootcamp de renforcement",
};

export interface ProjectMessage {
  id: string;
  kind: "MESSAGE" | "COMPTE_RENDU" | "RELANCE";
  kindLabel: string;
  authorName: string;
  authorRole: string;
  authorRoleLabel: string;
  body: string;
  meetingDate: string | null;
  attachment: { fileName: string; sizeBytes: number; href: string } | null;
  createdAt: string;
}

export interface Facet {
  value: string;
  label: string;
}

export interface OfficerItem extends FollowUpItem {
  university: { id: string; name: string } | null;
  toValidateCount: number;
  tranches: { deliverableId: string; title: string; status: TrancheStatus }[];
}

export interface OfficerIndicators {
  projectsTotal: number;
  eligibleApplications: number;
  byStep: { step: FollowUpStep; label: string; count: number }[];
  byGuichet: { guichetId: string; code: string; name: string; count: number }[];
  runningProjects: number;
  lateProjects: number;
  lateRate: number;
  validatedDeliverables: number;
  deliverablesTotal: number;
  paymentRequests: number;
  bourses: { currency: "USD" | "CDF"; planned: string; paid: string; rate: number }[];
  outcomes: { outcome: FollowUpOutcome; label: string; count: number }[];
  tranchesToValidate: number;
  tranchesInPayment: number;
  deliverablesToReview: number;
  financeAvailable: boolean;
  facets: {
    guichets: Facet[];
    entreprises: Facet[];
    laboratoires: Facet[];
    universites: Facet[];
    promotions: Facet[];
    etapes: Facet[];
    officers: Facet[];
  };
}

export interface DirectoryEntry {
  kind: "UNIVERSITE" | "ENTREPRISE" | "CENTRE";
  id: string;
  name: string;
  contacts: { name: string; role: string; email: string | null }[];
  projects: { id: string; title: string; scholarName: string; status: FollowUpStatus; step: FollowUpStep; stepLabel: string; promotion: string | null }[];
  projectCount: number;
}

export const DELIVERABLE_TYPES: { value: DeliverableType; label: string }[] = [
  { value: "PLAN_RECHERCHE", label: "Plan de recherche validé" },
  { value: "RAPPORT_MI_PARCOURS", label: "Rapport à mi-parcours" },
  { value: "MEMOIRE", label: "Mémoire ou chapitre de thèse" },
  { value: "LIVRABLE_TECHNIQUE", label: "Livrable technique pour l'entreprise" },
  { value: "AUTRE", label: "Autre livrable" },
];

export const OPINION_ROLE_LABELS: Record<OpinionRole, string> = {
  ENCADREUR: "Encadreur scientifique",
  TUTEUR: "Tuteur industriel",
  CENTRE: "Laboratoire d'accueil",
};

export const RECOMMENDATIONS: { value: Recommendation; label: string }[] = [
  { value: "VALIDER", label: "Valider" },
  { value: "CORRIGER", label: "Demander une correction" },
  { value: "REJETER", label: "Rejeter" },
];


export const STATUS_ACTIONS: Record<FollowUpStatus, string> = {
  EN_PREPARATION: "Remettre en préparation",
  CONVENTION_SIGNEE: "Marquer la convention signée",
  EN_COURS: "Démarrer / reprendre le projet",
  SUSPENDU: "Suspendre",
  TERMINE: "Clore le projet (terminé)",
  ABANDONNE: "Arrêter le projet (abandon)",
};

/** Montant decimal (chaine de l'API) mis en forme « 1 000,00 $US » ; tiret si absent. */
export function formatMoney(amount: string | number | null | undefined, currency: string | undefined = "USD"): string {
  if (amount === null || amount === undefined || amount === "") return "-";
  const value = typeof amount === "number" ? amount : Number(amount);
  if (Number.isNaN(value)) return "-";
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: currency || "USD", maximumFractionDigits: 2 }).format(value);
}

/** Espace de tableau de bord -> adresse de base des pages « suivi ». */
export const FOLLOWUP_BASE = {
  etudiant: "/etudiant/suivi",
  chercheur: "/chercheur/suivi",
  professeur: "/professeur/suivi",
  "centre-recherche": "/centre-recherche/suivi",
  entreprise: "/entreprise/suivi",
  "donneur-ordre": "/tableau-de-bord/donneur-ordre/suivi",
} as const;

export type FollowUpSpace = keyof typeof FOLLOWUP_BASE;
